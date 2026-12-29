import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  MIN_WITHDRAWAL_USD,
  MAX_WITHDRAWAL_USD,
  PROCESSING_NOTE_TEXT,
} from './earningsService';
import type {
  PaymentAccount,
  PayoutRequest,
  PayoutRequestStatus,
} from '../types/socialx';
import { maskBankAccountStrict } from './paymentRoutes';

export const PLATFORM_OWNER_EMAIL = 'sahidul88322@gmail.com';

export function isPlatformOwnerEmail(
  email?: string | null,
  emailVerified?: boolean | null
): boolean {
  if (!email) return false;
  if (emailVerified === false) return false;
  return email.trim().toLowerCase() === PLATFORM_OWNER_EMAIL.toLowerCase();
}

function makeSafeRequestId(prefix = 'pr'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

function clamp(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function toMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export interface SubmitPayoutRequestInput {
  userId: string;
  userName: string;
  userEmail?: string;
  amount: number;
  bankName?: string;
  bankAccountNumber: string;
  ifscCode: string;
  accountHolderName: string;
  availableBalance: number;
}

export async function submitCreatorPayoutRequest(
  input: SubmitPayoutRequestInput
): Promise<string> {
  const authUid = auth.currentUser?.uid;
  if (!authUid || authUid !== input.userId) {
    throw new Error('Please sign in with your account to request a payout.');
  }
  if (!auth.currentUser?.emailVerified) {
    throw new Error('Please verify your email address before requesting a payout.');
  }

  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount < MIN_WITHDRAWAL_USD) {
    throw new Error(`Minimum payout amount is $${MIN_WITHDRAWAL_USD.toFixed(2)} USD.`);
  }
  if (amount > MAX_WITHDRAWAL_USD) {
    throw new Error(`Maximum payout amount is $${MAX_WITHDRAWAL_USD.toLocaleString('en-US')}.00 USD.`);
  }
  if (amount > input.availableBalance + 0.001) {
    throw new Error('Requested amount exceeds your available balance.');
  }

  const acct = clamp(input.bankAccountNumber.replace(/\s+/g, ''), 60);
  const ifsc = clamp(input.ifscCode.toUpperCase(), 24);
  const holder = clamp(input.accountHolderName, 80);
  if (acct.length < 4) {
    throw new Error('Please add a valid bank account number before requesting a payout.');
  }
  if (ifsc.length < 3) {
    throw new Error('Please add a valid IFSC / routing code before requesting a payout.');
  }
  if (!holder) {
    throw new Error('Please add your bank account holder name first.');
  }

  const id = makeSafeRequestId('pr');
  const path = `payoutRequests/${id}`;
  const docData: Record<string, unknown> = {
    id,
    userId: authUid,
    userName: clamp(input.userName || holder, 80) || 'Creator',
    amount,
    currency: 'USD',
    bankAccountNumber: acct,
    bankAccountMasked: maskBankAccountStrict(acct),
    ifscCode: ifsc,
    accountHolderName: holder,
    status: 'pending' as PayoutRequestStatus,
    processingNote: PROCESSING_NOTE_TEXT,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.userEmail) docData.userEmail = clamp(input.userEmail, 254);
  if (input.bankName) docData.bankName = clamp(input.bankName, 80);

  try {
    await setDoc(doc(db, 'payoutRequests', id), docData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMyPayoutRequests(
  uid: string | null | undefined,
  onData: (items: PayoutRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const authUid = auth.currentUser?.uid;
  if (!uid || !authUid || authUid !== uid) {
    onData([]);
    return () => {};
  }
  const path = 'payoutRequests';
  const q = query(
    collection(db, 'payoutRequests'),
    where('userId', '==', authUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as PayoutRequest)
        .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeAllPayoutRequestsForOwner(
  onData: (items: PayoutRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'payoutRequests';
  const q = query(collection(db, 'payoutRequests'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as PayoutRequest)
        .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeAllPaymentAccountsForOwner(
  onData: (accounts: PaymentAccount[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'paymentAccounts';
  const q = query(collection(db, 'paymentAccounts'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as PaymentAccount));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function updatePayoutRequestDecision(
  request: PayoutRequest,
  input: {
    status: 'processing' | 'paid' | 'rejected';
    transactionRef?: string;
    adminNote?: string;
    processingNote?: string;
  }
): Promise<void> {
  const ownerUid = auth.currentUser?.uid;
  if (!ownerUid) {
    throw new Error('Owner authentication required.');
  }
  const path = `payoutRequests/${request.id}`;
  const patch: Record<string, unknown> = {
    status: input.status,
    processedBy: ownerUid,
    processedAt: serverTimestamp(),
    processingNote:
      input.processingNote ||
      (input.status === 'paid'
        ? 'Paid by platform owner'
        : input.status === 'rejected'
          ? 'Request rejected'
          : PROCESSING_NOTE_TEXT),
    updatedAt: serverTimestamp(),
  };
  if (typeof input.transactionRef === 'string') {
    patch.transactionRef = clamp(input.transactionRef, 120);
  }
  if (typeof input.adminNote === 'string') {
    patch.adminNote = clamp(input.adminNote, 300);
  }
  try {
    await updateDoc(doc(db, 'payoutRequests', request.id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function getPayoutStatusMeta(status: PayoutRequestStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'paid':
      return {
        label: 'Paid',
        classes: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
      };
    case 'processing':
      return {
        label: 'Approved · Bank Processing',
        classes: 'bg-[#E8F1FF] text-[#0A58CA] border-[#BFDBFE]',
      };
    case 'rejected':
      return {
        label: 'Rejected',
        classes: 'bg-[#FEE2E2] text-[#DC2626] border-[#FECACA]',
      };
    default:
      return {
        label: 'Pending review',
        classes: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
      };
  }
}
