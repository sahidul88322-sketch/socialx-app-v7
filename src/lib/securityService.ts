import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { ref as rtdbRef, set as rtdbSet } from 'firebase/database';
import { db, handleFirestoreError, OperationType, rtdb } from './firebase';
import {
  createDefaultSecurityStatus,
  type IdentityIdType,
  type SecurityStatusRecord,
  type TwoFactorMethod,
  type VerificationStatus,
} from '../types/security';

const SECURITY_COLLECTION = 'securityStatus';

export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return 's***@example.com';
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(5, local.length - 2))}@${domain}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.length < 4) return '••••';
  const tail = digits.slice(-2);
  const prefix = digits.startsWith('+') ? digits.slice(0, 3) : '';
  return `${prefix} ••••••${tail}`;
}

export function maskIdLast4(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!cleaned) return '';
  return cleaned.slice(-4);
}

export function subscribeSecurityStatus(
  uid: string,
  onChange: (status: SecurityStatusRecord) => void,
  onError?: (err: unknown) => void
): () => void {
  const ref = doc(db, SECURITY_COLLECTION, uid);
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange(createDefaultSecurityStatus(uid));
        return;
      }
      const data = snapshot.data() as Partial<SecurityStatusRecord>;
      onChange({
        uid,
        twoFactorEnabled: Boolean(data.twoFactorEnabled),
        twoFactorMethod: (data.twoFactorMethod as TwoFactorMethod) || 'none',
        twoFactorTargetMasked:
          typeof data.twoFactorTargetMasked === 'string'
            ? data.twoFactorTargetMasked.slice(0, 120)
            : '',
        country: typeof data.country === 'string' ? data.country.slice(0, 80) : '',
        idType: (data.idType as IdentityIdType) || '',
        idLast4: typeof data.idLast4 === 'string' ? data.idLast4.slice(0, 4) : '',
        addressCompleted: Boolean(data.addressCompleted),
        verificationStatus:
          (data.verificationStatus as VerificationStatus) || 'not_started',
        submittedAt: data.submittedAt,
        updatedAt: data.updatedAt,
      });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function saveSecurityStatus(
  uid: string,
  current: SecurityStatusRecord,
  patch: Partial<Omit<SecurityStatusRecord, 'uid' | 'updatedAt'>>,
  options?: { markSubmitted?: boolean }
): Promise<SecurityStatusRecord> {
  const next: SecurityStatusRecord = {
    uid,
    twoFactorEnabled: patch.twoFactorEnabled ?? current.twoFactorEnabled,
    twoFactorMethod: patch.twoFactorMethod ?? current.twoFactorMethod,
    twoFactorTargetMasked: (
      patch.twoFactorTargetMasked ?? current.twoFactorTargetMasked
    ).slice(0, 120),
    country: (patch.country ?? current.country).slice(0, 80),
    idType: patch.idType ?? current.idType,
    idLast4: maskIdLast4(patch.idLast4 ?? current.idLast4),
    addressCompleted: patch.addressCompleted ?? current.addressCompleted,
    verificationStatus: patch.verificationStatus ?? current.verificationStatus,
  };

  const firestorePayload: Record<string, unknown> = {
    uid,
    twoFactorEnabled: next.twoFactorEnabled,
    twoFactorMethod: next.twoFactorMethod,
    twoFactorTargetMasked: next.twoFactorTargetMasked,
    country: next.country,
    idType: next.idType,
    idLast4: next.idLast4,
    addressCompleted: next.addressCompleted,
    verificationStatus: next.verificationStatus,
    updatedAt: serverTimestamp(),
  };

  if (options?.markSubmitted) {
    firestorePayload.submittedAt = serverTimestamp();
  } else if (current.submittedAt) {
    firestorePayload.submittedAt = current.submittedAt;
  }

  try {
    await setDoc(doc(db, SECURITY_COLLECTION, uid), firestorePayload, {
      merge: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${SECURITY_COLLECTION}/${uid}`);
  }

  // Optional mirror to Firebase Realtime Database when configured.
  if (rtdb) {
    try {
      await rtdbSet(rtdbRef(rtdb, `users/${uid}/security`), {
        twoFactorEnabled: next.twoFactorEnabled,
        country: next.country,
        idType: next.idType,
        verificationStatus: next.verificationStatus,
        updatedAt: Date.now(),
      });
    } catch {
      // Firestore remains the primary source of truth if RTDB is unavailable.
    }
  }

  return next;
}
