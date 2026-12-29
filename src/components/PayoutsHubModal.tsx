import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  FeedPost,
  PaymentAccount,
  PaymentAccountStatus,
  PayoutAdminEntry,
  PublicUser,
  Reel,
  TaxVerificationStatus,
  WithdrawalRequest,
  WithdrawalStatus,
} from '../types/socialx';
import {
  clearLocalPayoutDraftCache,
  createWithdrawalRequest,
  maskPaymentDetails,
  maskTail,
  resetPaymentAccountPayoutDetails,
  savePaymentAccount,
  subscribePaymentAccount,
  subscribeWithdrawals,
  updatePayoutSettings,
} from '../lib/socialxService';
import { getSettlementCurrencyForCountry } from '../lib/bankPayoutCountries';
import { formatRelativeTime, sanitizePlaceholderPayoutField } from '../lib/validation';
import { Avatar } from './Avatar';
import {
  BankPayoutSetupForm,
  type BankPayoutFormValues,
} from './BankPayoutSetupForm';

export type PayoutHubInitialView = 'other-tools' | 'payouts' | 'settings' | 'method';

type InternalView =
  | 'other-tools'
  | 'calendar'
  | 'ad-centre'
  | 'payouts'
  | 'settings'
  | 'method'
  | 'edit-method'
  | 'edit-tax'
  | 'edit-account-info'
  | 'edit-owner'
  | 'edit-admins';

type PayoutTab = 'overview' | 'transactions' | 'tax-forms';

const MIN_PAYOUT = 25;
const MAX_PAYOUT = 10000;
const PROCESSING_NOTE = 'Bank processing: 5–7 business days (direct to your bank account)';

const EMPTY_BANK_FORM: BankPayoutFormValues = {
  holderName: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  bankCountry: '',
  bankCurrency: '',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
};

function getAccountStatusMeta(status: PaymentAccountStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'verified':
      return { label: 'Verified', classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'pending_verification':
      return { label: 'Pending verification', classes: 'bg-amber-50 text-amber-700 border-amber-200' };
    case 'paused':
      return { label: 'Paused', classes: 'bg-red-50 text-red-700 border-red-200' };
    default:
      return { label: 'Not set', classes: 'bg-[#F0F2F5] text-[#65676B] border-[#E4E6EB]' };
  }
}

const TAX_FORMS = [
  'W-8 for services',
  'W-8BEN (Individual)',
  'W-8BEN-E (Entity)',
  'W-9 (US Person)',
  'Local Tax Declaration',
];

const BUSINESS_TYPES = [
  'Individual',
  'Sole Proprietorship',
  'Partnership',
  'Private Company / LLC',
  'Non-profit',
];

const AVAILABLE_EARNING_SOURCES: Array<{
  id: string;
  label: string;
  description: string;
  kind: 'stars' | 'content' | 'subscriptions';
}> = [
  {
    id: 'SocialX Stars (web)',
    label: 'SocialX Stars (web)',
    description: 'Viewer gifts and Stars sent on your public Reels.',
    kind: 'stars',
  },
  {
    id: 'Content monetisation',
    label: 'Content monetisation',
    description: 'Eligible earnings from well-performing posts and Reels.',
    kind: 'content',
  },
  {
    id: 'Subscriptions',
    label: 'Subscriptions',
    description: 'Monthly supporter memberships when enabled.',
    kind: 'subscriptions',
  },
];

function getTaxStatusMeta(status?: TaxVerificationStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'verified':
      return { label: 'Verified', classes: 'bg-emerald-50 text-emerald-700' };
    case 'pending_review':
      return { label: 'Pending review', classes: 'bg-amber-50 text-amber-700' };
    default:
      return { label: 'Not provided', classes: 'bg-[#F0F2F5] text-[#65676B]' };
  }
}

function getWithdrawalStatusMeta(status: WithdrawalStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'paid':
      return { label: 'Paid', classes: 'bg-emerald-50 text-emerald-700' };
    case 'processing':
      return { label: 'Processing', classes: 'bg-[#EAF2FE] text-[#1877F2]' };
    case 'rejected':
      return { label: 'Rejected', classes: 'bg-red-50 text-red-700' };
    case 'failed':
      return { label: 'Failed', classes: 'bg-red-50 text-red-700' };
    default:
      return { label: 'Pending', classes: 'bg-amber-50 text-amber-700' };
  }
}

function getAccountStatusLabel(status?: PaymentAccount['status']): string {
  switch (status) {
    case 'verified':
      return 'Verified';
    case 'pending_verification':
      return 'Pending verification';
    case 'paused':
      return 'Paused';
    default:
      return 'Not set';
  }
}

function getPromoDismissKey(uid: string): string {
  return `socialx_payout_promo_dismissed_${uid}`;
}

function toTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  return 0;
}

function maskAddress(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Not provided';
  const parts = clean.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return `••••, ${parts[parts.length - 1]}`;
  }
  return maskTail(clean, Math.min(4, clean.length));
}

function maskDob(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Not provided';
  return '••/••/••••';
}

function getLastSixMonths(): Array<{ key: string; label: string; year: number; month: number }> {
  const now = new Date();
  const months: Array<{ key: string; label: string; year: number; month: number }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${d.getMonth()}`,
      label: d.toLocaleString('en-US', { month: 'short' }),
      year: d.getFullYear(),
      month: d.getMonth(),
    });
  }
  return months;
}

interface PayoutsHubModalProps {
  open: boolean;
  initialView: PayoutHubInitialView;
  currentUser: PublicUser | null;
  myReels: Reel[];
  myPosts: FeedPost[];
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenMonetise: () => void;
  onOpenPaymentAccount: () => void;
  onCreateContent: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export function PayoutsHubModal({
  open,
  initialView,
  currentUser,
  myReels,
  myPosts,
  onClose,
  onOpenMonetise,
  onCreateContent,
  onRequireAuth,
  onNotify,
}: PayoutsHubModalProps) {
  const [view, setView] = useState<InternalView>(initialView);
  const [payoutTab, setPayoutTab] = useState<PayoutTab>('overview');
  const [classicView, setClassicView] = useState(false);
  const [promoDismissed, setPromoDismissed] = useState(false);

  const [account, setAccount] = useState<PaymentAccount | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Reveal toggles (owner-only inside Payout settings)
  const [revealPhone, setRevealPhone] = useState(false);
  const [revealEmail, setRevealEmail] = useState(false);
  const [revealTin, setRevealTin] = useState(false);
  const [revealVat, setRevealVat] = useState(false);
  const [revealDob, setRevealDob] = useState(false);
  const [revealAddress, setRevealAddress] = useState(false);

  // Withdraw request form
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawNote, setWithdrawNote] = useState('');
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  // Edit Payout Method fields
  const [bankFormValues, setBankFormValues] = useState<BankPayoutFormValues>(EMPTY_BANK_FORM);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Edit Tax Info fields
  const [taxFormType, setTaxFormType] = useState('W-8 for services');
  const [tinNumber, setTinNumber] = useState('');
  const [vatGstNumber, setVatGstNumber] = useState('');
  const [showEditTin, setShowEditTin] = useState(false);

  // Edit Payout Account Info fields
  const [country, setCountry] = useState('');
  const [businessType, setBusinessType] = useState('Individual');
  const [businessPhone, setBusinessPhone] = useState('');
  const [payoutEmail, setPayoutEmail] = useState('');

  // Edit Owner fields
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerDob, setOwnerDob] = useState('');
  const [ownerAddress, setOwnerAddress] = useState('');

  // Edit Admins fields
  const [adminDrafts, setAdminDrafts] = useState<PayoutAdminEntry[]>([]);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<PayoutAdminEntry['role']>('Finance');

  useEffect(() => {
    if (!open) return;
    setView(initialView);
    setPayoutTab('overview');
    setError(null);
    setSuccess(null);
    setRevealPhone(false);
    setRevealEmail(false);
    setRevealTin(false);
    setRevealVat(false);
    setRevealDob(false);
    setRevealAddress(false);
    if (currentUser?.uid) {
      try {
        setPromoDismissed(localStorage.getItem(getPromoDismissKey(currentUser.uid)) === '1');
      } catch {
        setPromoDismissed(false);
      }
    } else {
      setPromoDismissed(false);
    }
  }, [open, initialView, currentUser?.uid]);

  useEffect(() => {
    if (!open || !currentUser?.uid) {
      setAccount(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    clearLocalPayoutDraftCache(currentUser.uid);
    const unsub = subscribePaymentAccount(
      currentUser.uid,
      (data) => {
        setAccount(data);
        setLoading(false);
        if (data) {
          const isConfigured = data.status !== 'not_configured';
          if (isConfigured) {
            const bankCountry = data.bankCountry || '';
            setBankFormValues({
              holderName: data.accountHolderName || '',
              addressLine1: data.ownerAddress || '',
              addressLine2: data.addressLine2 || '',
              city: data.addressCity || '',
              state: data.addressState || '',
              postalCode: data.addressPinCode || '',
              bankCountry,
              bankCurrency: data.bankCurrency || getSettlementCurrencyForCountry(bankCountry),
              bankName: data.bankName || '',
              accountNumber: sanitizePlaceholderPayoutField(
                data.bankAccountDetails ?? data.paymentDetails
              ),
              ifscCode: data.bankIfscCode || '',
            });
          } else {
            setBankFormValues(EMPTY_BANK_FORM);
          }
          setTaxFormType(data.taxFormType || 'W-8 for services');
          setTinNumber(data.tinNumber || '');
          setVatGstNumber(data.vatGstNumber || '');
          setCountry(data.country || '');
          setBusinessType(data.businessType || 'Individual');
          setBusinessPhone(data.businessPhone || '');
          setPayoutEmail(data.payoutEmail || '');
          setOwnerFullName(data.ownerFullName || data.accountHolderName || currentUser.displayName || '');
          setOwnerDob(data.ownerDob || '');
          setOwnerAddress(data.ownerAddress || '');
          setAdminDrafts(Array.isArray(data.payoutAdmins) ? data.payoutAdmins : []);
        } else {
          setBankFormValues(EMPTY_BANK_FORM);
          setTaxFormType('W-8 for services');
          setTinNumber('');
          setVatGstNumber('');
          setCountry('');
          setBusinessType('Individual');
          setBusinessPhone('');
          setPayoutEmail('');
          setOwnerFullName(currentUser.displayName || '');
          setOwnerDob('');
          setOwnerAddress('');
          setAdminDrafts([]);
        }
      },
      (err) => {
        setLoading(false);
        setError(err instanceof Error ? err.message : 'Unable to load payout details.');
      }
    );
    return unsub;
  }, [open, currentUser?.uid, currentUser?.displayName]);

  useEffect(() => {
    if (!open || !currentUser?.uid || !account) {
      setWithdrawals([]);
      return;
    }
    const unsubW = subscribeWithdrawals(currentUser.uid, setWithdrawals, () => {});
    return unsubW;
  }, [open, currentUser?.uid, Boolean(account)]);

  // Real 6-month payout chart from actual Firestore transactions only (zero fake earnings)
  const monthlyChart = useMemo(() => {
    const months = getLastSixMonths();
    const totals = new Map<string, number>();
    months.forEach((m) => totals.set(m.key, 0));
    withdrawals.forEach((w) => {
      if (w.status === 'rejected') return;
      const ms = toTimestampMs(w.createdAt);
      if (!ms) return;
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (totals.has(key)) {
        totals.set(key, (totals.get(key) || 0) + Number(w.amount || 0));
      }
    });
    const rows = months.map((m) => ({
      ...m,
      value: Math.round((totals.get(m.key) || 0) * 100) / 100,
    }));
    const maxVal = Math.max(0, ...rows.map((r) => r.value));
    return { rows, maxVal };
  }, [withdrawals]);

  const calendarItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'Reel' | 'Post';
      title: string;
      thumb: string;
      dateLabel: string;
      scheduled: boolean;
      sortMs: number;
    }> = [];

    myReels.forEach((r) => {
      const scheduledMs = r.scheduledFor ? Date.parse(r.scheduledFor) : 0;
      const createdMs = toTimestampMs(r.createdAt);
      const sortMs = Number.isFinite(scheduledMs) && scheduledMs > 0 ? scheduledMs : createdMs;
      items.push({
        id: `reel-${r.id}`,
        kind: 'Reel',
        title: r.caption || 'Untitled Reel',
        thumb: r.thumbnailURL || (r.mediaType === 'image' ? r.mediaURL : ''),
        dateLabel: r.scheduledFor
          ? `Scheduled · ${new Date(scheduledMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
          : createdMs
            ? new Date(createdMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
            : 'Published',
        scheduled: Boolean(r.scheduledFor && scheduledMs > Date.now()),
        sortMs,
      });
    });

    myPosts.forEach((p) => {
      const createdMs = toTimestampMs(p.createdAt);
      items.push({
        id: `post-${p.id}`,
        kind: 'Post',
        title: p.text || 'Photo/Video post',
        thumb: p.mediaType === 'image' ? p.mediaURL : '',
        dateLabel: createdMs
          ? new Date(createdMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          : 'Published',
        scheduled: false,
        sortMs: createdMs,
      });
    });

    return items.sort((a, b) => b.sortMs - a.sortMs);
  }, [myReels, myPosts]);

  if (!open) return null;

  const availableBalance = Number(account?.availableBalance ?? account?.earningsBalance ?? 0);
  const totalEarnings = Number(account?.totalEarnings ?? account?.earningsBalance ?? 0);
  const progressPct = Math.min(100, Math.max(0, (availableBalance / MIN_PAYOUT) * 100));
  const linkedSources =
    Array.isArray(account?.linkedEarningSources) && account.linkedEarningSources.length > 0
      ? account.linkedEarningSources
      : ['SocialX Stars (web)'];

  const rawDestination =
    account && account.status !== 'not_configured'
      ? sanitizePlaceholderPayoutField(account.bankAccountDetails || account.paymentDetails || '')
      : '';
  const hasRealPayoutMethod = Boolean(
    account && account.status !== 'not_configured' && rawDestination.length >= 4
  );
  const maskedDestinationSummary = hasRealPayoutMethod
    ? `${account?.bankName?.trim() || account?.paymentMethod || 'Bank'} ${maskTail(rawDestination, 4)}`
    : 'Not set';

  const taxMeta = getTaxStatusMeta(account?.taxStatus);
  const ownerDisplayName =
    account?.ownerFullName || currentUser?.displayName || 'Account owner';

  const parsedWithdrawAmount = Number(withdrawAmount);
  const canSubmitWithdraw =
    Boolean(currentUser) &&
    hasRealPayoutMethod &&
    Number.isFinite(parsedWithdrawAmount) &&
    parsedWithdrawAmount >= MIN_PAYOUT &&
    parsedWithdrawAmount <= MAX_PAYOUT &&
    parsedWithdrawAmount <= availableBalance &&
    !submittingWithdraw;

  function dismissPromo() {
    setPromoDismissed(true);
    if (currentUser?.uid) {
      try {
        localStorage.setItem(getPromoDismissKey(currentUser.uid), '1');
      } catch {
        // ignore storage errors
      }
    }
  }

  function clearFeedback() {
    setError(null);
    setSuccess(null);
  }

  function navigateTo(next: InternalView) {
    clearFeedback();
    setView(next);
  }

  function handleBack() {
    clearFeedback();
    if (view === 'edit-method') {
      setView('method');
      return;
    }
    if (
      view === 'edit-tax' ||
      view === 'edit-account-info' ||
      view === 'edit-owner' ||
      view === 'edit-admins'
    ) {
      setView('settings');
      return;
    }
    if (view === 'method') {
      setView('settings');
      return;
    }
    if (view === 'settings') {
      setView('payouts');
      return;
    }
    if (view === 'calendar' || view === 'ad-centre') {
      setView('other-tools');
      return;
    }
    if (view === 'payouts' && initialView === 'other-tools') {
      setView('other-tools');
      return;
    }
    onClose();
  }

  async function handleSaveMethod(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    clearFeedback();
    setSaving(true);
    try {
      await savePaymentAccount(currentUser.uid, {
        accountHolderName: bankFormValues.holderName,
        paymentMethod: 'Bank Transfer',
        bankName: bankFormValues.bankName,
        bankAccountDetails: bankFormValues.accountNumber,
        bankIfscCode: bankFormValues.ifscCode,
        bankCountry: bankFormValues.bankCountry,
        bankCurrency: bankFormValues.bankCurrency,
        addressLine1: bankFormValues.addressLine1,
        addressLine2: bankFormValues.addressLine2,
        addressCity: bankFormValues.city,
        addressState: bankFormValues.state,
        addressPinCode: bankFormValues.postalCode,
        upiId: '',
      });
      onNotify('Payout method updated securely');
      setView('method');
      setSuccess('Payout method saved privately in Firebase (Pending verification).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update payout method.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmResetPayout() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    clearFeedback();
    setResetting(true);
    try {
      await resetPaymentAccountPayoutDetails(currentUser.uid);
      setBankFormValues(EMPTY_BANK_FORM);
      setConfirmResetOpen(false);
      onNotify('Payout details cleared');
      setSuccess('Payout details cleared and reset to Not set. Balances and earnings rules were preserved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset payout details.');
    } finally {
      setResetting(false);
    }
  }

  async function handleSaveTax(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    clearFeedback();
    setSaving(true);
    try {
      await updatePayoutSettings(currentUser.uid, currentUser.displayName, {
        taxFormType,
        tinNumber,
        vatGstNumber,
      });
      setShowEditTin(false);
      onNotify('Tax information saved privately');
      setView('settings');
      setSuccess('Tax information saved privately for review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save tax information.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAccountInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    clearFeedback();
    setSaving(true);
    try {
      await updatePayoutSettings(currentUser.uid, currentUser.displayName, {
        country,
        businessType,
        businessPhone,
        payoutEmail,
        tinNumber,
        vatGstNumber,
      });
      onNotify('Payout account info updated');
      setView('settings');
      setSuccess('Payout account info saved securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update payout account info.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveOwner(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    clearFeedback();
    setSaving(true);
    try {
      await updatePayoutSettings(currentUser.uid, currentUser.displayName, {
        ownerFullName,
        ownerDob,
        ownerAddress,
      });
      onNotify('Payout account owner updated');
      setView('settings');
      setSuccess('Payout account owner details saved securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update owner details.');
    } finally {
      setSaving(false);
    }
  }

  function handleAddAdminDraft() {
    const cleanName = newAdminName.trim();
    const cleanEmail = newAdminEmail.trim();
    if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid name and email address to add a payout admin.');
      return;
    }
    if (adminDrafts.length >= 10) {
      setError('Maximum 10 payout admins can be stored.');
      return;
    }
    clearFeedback();
    setAdminDrafts((prev) => [...prev, { name: cleanName, role: newAdminRole, email: cleanEmail }]);
    setNewAdminName('');
    setNewAdminEmail('');
  }

  async function handleSaveAdmins(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    clearFeedback();
    setSaving(true);
    try {
      await updatePayoutSettings(currentUser.uid, currentUser.displayName, {
        payoutAdmins: adminDrafts,
      });
      onNotify('Payout account admins saved');
      setView('settings');
      setSuccess('Payout account admins updated privately.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update payout admins.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleEarningSource(sourceId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const exists = linkedSources.includes(sourceId);
    const next = exists
      ? linkedSources.filter((s) => s !== sourceId)
      : [...linkedSources, sourceId];
    if (next.length === 0) {
      onNotify('Keep at least one linked earning source active');
      return;
    }
    clearFeedback();
    try {
      await updatePayoutSettings(currentUser.uid, currentUser.displayName, {
        linkedEarningSources: next,
      });
      onNotify(exists ? `${sourceId} unlinked` : `${sourceId} linked`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update earning sources.');
    }
  }

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!account || !hasRealPayoutMethod) {
      setError('Please add your payout method first.');
      navigateTo('edit-method');
      return;
    }
    clearFeedback();
    setSubmittingWithdraw(true);
    try {
      await createWithdrawalRequest(account, {
        amount: parsedWithdrawAmount,
        note: withdrawNote,
      });
      setWithdrawAmount('');
      setWithdrawNote('');
      setSuccess('Withdrawal request submitted and marked as Pending.');
      onNotify('Withdrawal request submitted');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit withdrawal request.');
    } finally {
      setSubmittingWithdraw(false);
    }
  }

  function renderPromoCard() {
    if (promoDismissed) return null;
    return (
      <div className="rounded-2xl border border-[#C9DDFB] bg-gradient-to-r from-[#E8F1FF] via-[#F4F5F0] to-[#FFF6DC] p-4 space-y-3 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="w-10 h-10 rounded-full bg-white/85 border border-[#C9DDFB]/70 text-[#0B4FD6] flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5 stroke-[1.85]" />
          </div>
          <button
            type="button"
            onClick={dismissPromo}
            aria-label="Dismiss promotion"
            className="w-8 h-8 rounded-full bg-[#E5E7EB]/90 hover:bg-[#D1D5DB] flex items-center justify-center text-[#1F2937] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-1">
          <h3 className="text-[17px] font-bold text-[#111827] leading-snug">
            Grow your business with ads
          </h3>
          <p className="text-[14px] text-[#374151] leading-snug">
            Create ads to grow your audience and build your community.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('ad-centre')}
          className="px-4 h-9 rounded-lg bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold cursor-pointer"
        >
          Try it now
        </button>
      </div>
    );
  }

  function renderFeedback() {
    return (
      <>
        {error && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-700 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}
      </>
    );
  }

  function renderHeader() {
    if (view === 'other-tools') {
      return (
        <header className="px-3 h-14 flex items-center gap-2 shrink-0 bg-[#0B4FD6] text-white shadow-xs">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[17px] font-bold text-white leading-tight">
              Creator Dashboard
            </h1>
            <p className="text-[12.5px] text-white/80 leading-tight">Other tools</p>
          </div>
        </header>
      );
    }

    if (view === 'payouts') {
      return (
        <header className="px-2.5 h-14 flex items-center justify-between gap-2 shrink-0 bg-[#0B4FD6] text-white shadow-xs">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-[18px] font-bold text-white flex-1 text-center pl-6">
            Payouts
          </h1>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onNotify('Synced live payout data from Firebase')}
              aria-label="Refresh payouts"
              className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
            >
              <RefreshCw className="w-4.5 h-4.5 stroke-[2]" />
            </button>
            <button
              type="button"
              onClick={() => navigateTo('settings')}
              aria-label="Payout settings"
              className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
            >
              <Settings className="w-5 h-5 stroke-[2]" />
            </button>
            <button
              type="button"
              onClick={() => navigateTo('settings')}
              aria-label="Account profile"
              className="h-9 pl-1 pr-1.5 rounded-full hover:bg-white/15 flex items-center gap-0.5 cursor-pointer"
            >
              <Avatar
                src={currentUser?.photoURL || ''}
                name={currentUser?.displayName || 'Creator'}
                size="sm"
              />
              <ChevronDown className="w-3.5 h-3.5 text-white" />
            </button>
          </div>
        </header>
      );
    }

    const titleMap: Record<Exclude<InternalView, 'other-tools' | 'payouts'>, string> = {
      calendar: 'Calendar',
      'ad-centre': 'Ad Centre',
      settings: 'Payout settings',
      method: 'Payout method',
      'edit-method': 'Update payout method',
      'edit-tax': 'Tax information',
      'edit-account-info': 'Payout account info',
      'edit-owner': 'Payout account owner',
      'edit-admins': 'Payout account admins',
    };

    return (
      <header className="px-3 h-14 flex items-center justify-between gap-2 shrink-0 bg-[#0B4FD6] text-white shadow-xs">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Back"
          className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h1 className="text-[17px] font-bold text-white truncate">{titleMap[view]}</h1>
        <div className="w-10 flex justify-end">
          {(view === 'settings' || view === 'method') && (
            <Avatar
              src={currentUser?.photoURL || ''}
              name={currentUser?.displayName || 'Creator'}
              size="sm"
            />
          )}
        </div>
      </header>
    );
  }

  function renderAuthGate() {
    return (
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-8 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#F0F2F5] text-[#050505] flex items-center justify-center">
          <Landmark className="w-7 h-7 stroke-[1.75]" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#050505]">Sign in to view Payouts</h2>
          <p className="text-sm text-[#65676B]">
            Your bank details, tax forms, and payout records are kept strictly private to your signed-in account.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            onClose();
            onRequireAuth();
          }}
          className="w-full h-11 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold cursor-pointer"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  const activeFieldClass =
    'w-full h-11 px-3 rounded-xl border border-[#D8DCE3] bg-white text-[14.5px] text-[#050505] focus:outline-none focus:border-[#1877F2]';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 sm:flex sm:items-center sm:justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Creator Payouts"
    >
      <div className="relative h-full w-full sm:h-auto sm:max-h-[92vh] sm:max-w-[460px] bg-white sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden">
        {renderHeader()}

        <div className="flex-1 overflow-y-auto bg-white">
          {/* 1. OTHER TOOLS LIST (matches Screenshot_2026-12-21-04-23-03-02) */}
          {view === 'other-tools' && (
            <div className="divide-y divide-[#F0F2F5] py-1">
              {[
                {
                  key: 'dashboards',
                  icon: LayoutDashboard,
                  title: 'Dashboards',
                  subtitle: 'Choose which dashboard version is best for your needs.',
                  onClick: () => {
                    onClose();
                    onNotify('You are using the SocialX Creator Dashboard');
                  },
                },
                {
                  key: 'suite',
                  icon: Briefcase,
                  title: 'Business Suite',
                  subtitle: 'Manage your public presence on SocialX.',
                  onClick: () => {
                    onClose();
                    onOpenMonetise();
                  },
                },
                {
                  key: 'support',
                  icon: LifeBuoy,
                  title: 'Business Support Home',
                  subtitle:
                    'Update your payment information, manage ads and find help for your business.',
                  onClick: () => navigateTo('settings'),
                },
                {
                  key: 'ads',
                  icon: Megaphone,
                  title: 'Ad Centre',
                  subtitle: 'Create ads and manage campaigns.',
                  onClick: () => navigateTo('ad-centre'),
                },
                {
                  key: 'payouts',
                  icon: Landmark,
                  title: 'Payouts',
                  subtitle: 'Get an overview of your earnings and transactions.',
                  onClick: () => navigateTo('payouts'),
                },
                {
                  key: 'calendar',
                  icon: CalendarDays,
                  title: 'Calendar',
                  subtitle:
                    'See all of your posts, sorted by the date that they were posted or are scheduled.',
                  onClick: () => navigateTo('calendar'),
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    className="w-full px-4 py-4 flex items-center gap-3.5 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-full bg-[#F0F2F5] text-[#050505] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 stroke-[1.8]" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15.5px] font-semibold text-[#050505]">{item.title}</p>
                      <p className="text-[13px] text-[#65676B] leading-snug mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
                  </button>
                );
              })}
            </div>
          )}

          {/* 2. CALENDAR (real posts & scheduled reels) */}
          {view === 'calendar' && (
            <div className="p-4 space-y-3.5 pb-8">
              <div className="flex items-center justify-between">
                <p className="text-sm text-[#65676B]">
                  {calendarItems.length} item{calendarItems.length === 1 ? '' : 's'} sorted by date
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCreateContent();
                  }}
                  className="px-3 h-8 rounded-full bg-[#EAF2FE] text-[#1877F2] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create
                </button>
              </div>
              {calendarItems.length === 0 ? (
                <div className="rounded-2xl border border-[#E4E6EB] p-8 text-center space-y-2">
                  <CalendarDays className="w-9 h-9 text-[#050505]/40 mx-auto stroke-[1.75]" />
                  <p className="text-sm font-semibold text-[#050505]">No posts scheduled yet</p>
                  <p className="text-xs text-[#65676B]">
                    Your published and scheduled Reels and posts will appear here by date.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E4E6EB] divide-y divide-[#F0F2F5] overflow-hidden">
                  {calendarItems.map((item) => (
                    <div key={item.id} className="p-3.5 flex items-center gap-3">
                      {item.thumb ? (
                        <img
                          src={item.thumb}
                          alt={item.title}
                          className="w-12 h-12 rounded-xl object-cover bg-[#F0F2F5] shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#F0F2F5] text-[#050505] flex items-center justify-center shrink-0">
                          <Clapperboard className="w-5 h-5 stroke-[1.75]" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F0F2F5] text-[#050505]">
                            {item.kind}
                          </span>
                          {item.scheduled && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#EAF2FE] text-[#1877F2]">
                              Scheduled
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-[#050505] truncate mt-1">
                          {item.title}
                        </p>
                        <p className="text-xs text-[#65676B]">{item.dateLabel}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Ad Centre honest info */}
          {view === 'ad-centre' && (
            <div className="p-4 space-y-4 pb-8">
              <div className="rounded-2xl border border-[#E4E6EB] p-5 space-y-3 text-center">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center">
                  <Megaphone className="w-6 h-6 stroke-[1.75]" />
                </div>
                <h2 className="text-base font-bold text-[#050505]">Ad Centre</h2>
                <p className="text-sm text-[#65676B] leading-relaxed">
                  Paid advertising campaigns are not active on your account yet. Continue sharing Reels and growing your audience on SocialX.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCreateContent();
                  }}
                  className="w-full h-11 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold cursor-pointer"
                >
                  Create a Reel
                </button>
              </div>
            </div>
          )}

          {/* 3. PAYOUTS OVERVIEW (matches Screenshot_2026-12-21-04-23-23-16) */}
          {view === 'payouts' && (
            <div className="p-4 space-y-4 pb-10">
              {!currentUser ? (
                renderAuthGate()
              ) : loading ? (
                <div className="py-16 flex flex-col items-center gap-2 text-[#65676B]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#050505]" />
                  <p className="text-sm">Loading payouts...</p>
                </div>
              ) : (
                <>
                  {/* Pill Tabs: Overview | Transactions | Tax forms */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    {(
                      [
                        { id: 'overview', label: 'Overview' },
                        { id: 'transactions', label: 'Transactions' },
                        { id: 'tax-forms', label: 'Tax forms' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          clearFeedback();
                          setPayoutTab(tab.id);
                        }}
                        className={`px-4 h-9 rounded-full text-[14.5px] font-semibold shrink-0 transition-colors cursor-pointer ${
                          payoutTab === tab.id
                            ? 'bg-[#0B4FD6] text-white shadow-xs'
                            : 'bg-white text-[#111827] border border-[#E2E8F0] hover:bg-[#EEF2F7]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {renderFeedback()}

                  {payoutTab === 'overview' && (
                    <div className="space-y-4">
                      {renderPromoCard()}

                      {/* On the way Card */}
                      <div className="rounded-2xl border border-[#C9DDFB] bg-gradient-to-r from-[#E8F1FF]/55 via-white to-[#FFF6DC]/55 p-4 space-y-4 shadow-xs">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-[18px] font-bold text-[#111827]">On the way</h2>
                          <button
                            type="button"
                            onClick={() => setPayoutTab('transactions')}
                            className="text-[14px] font-semibold text-[#0B4FD6] hover:underline cursor-pointer"
                          >
                            View all
                          </button>
                        </div>

                        <div>
                          <p className="text-[32px] font-extrabold tracking-tight text-[#111827] tabular-nums leading-none">
                            {availableBalance > 0 ? `$${availableBalance.toFixed(2)}` : '$--.--'}
                          </p>
                          <p className="text-[13px] text-[#5F6368] mt-2">
                            Minimum earnings ${MIN_PAYOUT.toFixed(2)} is required.
                          </p>
                          <div className="mt-2.5 h-2 rounded-full bg-[#E5E7EB] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0B4FD6] transition-all"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11.5px] text-[#65676B] mt-1 tabular-nums">
                            <span>${availableBalance.toFixed(2)} available</span>
                            <span>${MIN_PAYOUT.toFixed(2)} goal</span>
                          </div>
                        </div>

                        {/* Honest 6-Month Chart (real payout records only) */}
                        <div className="pt-2 border-t border-[#F0F2F5]">
                          <div className="h-24 flex items-end gap-2.5 px-1 pt-2">
                            {monthlyChart.rows.map((row) => {
                              const barHeight =
                                monthlyChart.maxVal > 0
                                  ? Math.max(4, Math.round((row.value / monthlyChart.maxVal) * 100))
                                  : 0;
                              return (
                                <div
                                  key={row.key}
                                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                                >
                                  <div className="w-full h-16 flex items-end justify-center border-b border-[#E4E6EB]">
                                    {barHeight > 0 ? (
                                      <div
                                        title={`${row.label}: $${row.value.toFixed(2)}`}
                                        className="w-full max-w-[26px] rounded-t-md bg-[#1877F2]"
                                        style={{ height: `${barHeight}%` }}
                                      />
                                    ) : (
                                      <div className="w-full max-w-[26px] h-[2px] bg-[#E4E6EB]" />
                                    )}
                                  </div>
                                  <span className="text-[11px] font-medium text-[#65676B]">
                                    {row.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                          {monthlyChart.maxVal === 0 && (
                            <p className="text-[11px] text-[#8A8D91] text-center mt-2">
                              No recorded payouts in the last 6 months.
                            </p>
                          )}
                        </div>

                        {classicView && (
                          <div className="pt-3 border-t border-[#E4E6EB] grid grid-cols-2 gap-2.5 text-xs">
                            <div className="rounded-xl bg-[#F5F6F8] p-2.5">
                              <p className="text-[#65676B]">Total earnings</p>
                              <p className="text-sm font-bold text-[#050505] tabular-nums mt-0.5">
                                ${totalEarnings.toFixed(2)}
                              </p>
                            </div>
                            <div className="rounded-xl bg-[#F5F6F8] p-2.5">
                              <p className="text-[#65676B]">Available</p>
                              <p className="text-sm font-bold text-[#050505] tabular-nums mt-0.5">
                                ${availableBalance.toFixed(2)}
                              </p>
                            </div>
                            <div className="rounded-xl bg-[#F5F6F8] p-2.5">
                              <p className="text-[#65676B]">Payout status</p>
                              <p className="text-sm font-semibold text-[#050505] mt-0.5">
                                {getAccountStatusLabel(account?.status)}
                              </p>
                            </div>
                            <div className="rounded-xl bg-[#F5F6F8] p-2.5">
                              <p className="text-[#65676B]">Tax status</p>
                              <p className="text-sm font-semibold text-[#050505] mt-0.5">
                                {taxMeta.label}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Switch to classic view pill toggle */}
                      <button
                        type="button"
                        onClick={() => setClassicView((c) => !c)}
                        className="w-full h-11 px-4 rounded-2xl border border-[#E4E6EB] bg-white hover:bg-[#F7F8FA] flex items-center justify-between cursor-pointer"
                      >
                        <span className="text-[14px] font-semibold text-[#050505]">
                          Switch to classic view
                        </span>
                        <span
                          className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                            classicView ? 'bg-[#1877F2] justify-end' : 'bg-[#CCD0D5] justify-start'
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                        </span>
                      </button>

                      {/* Recent activity */}
                      <section className="space-y-2.5 pt-1">
                        <h3 className="text-[18px] font-bold text-[#050505]">Recent activity</h3>
                        {withdrawals.length === 0 ? (
                          <div className="rounded-2xl border border-[#E4E6EB] bg-[#F9FAFB] p-6 text-center space-y-1.5">
                            <Clock className="w-7 h-7 text-[#65676B] mx-auto stroke-[1.75]" />
                            <p className="text-sm font-semibold text-[#050505]">
                              No recent activity yet
                            </p>
                            <p className="text-xs text-[#65676B]">
                              Real earnings and withdrawal updates will appear here once recorded.
                            </p>
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-[#E4E6EB] divide-y divide-[#F0F2F5] overflow-hidden">
                            {withdrawals.slice(0, 5).map((w) => {
                              const badge = getWithdrawalStatusMeta(w.status);
                              return (
                                <div
                                  key={w.id}
                                  className="p-3.5 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-[15px] font-bold text-[#050505] tabular-nums">
                                      ${Number(w.amount).toFixed(2)}
                                    </p>
                                    <p className="text-xs text-[#65676B] truncate">
                                      {w.paymentMethod} · {w.accountMasked}
                                    </p>
                                    <p className="text-[11px] text-[#8A8D91] mt-0.5">
                                      {formatRelativeTime(w.createdAt)}
                                    </p>
                                  </div>
                                  <span
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${badge.classes}`}
                                  >
                                    {badge.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>

                      {/* Direct links to Payout settings & Payout method */}
                      <div className="rounded-2xl border border-[#E4E6EB] divide-y divide-[#F0F2F5] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => navigateTo('settings')}
                          className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                        >
                          <span className="flex items-center gap-3">
                            <Settings className="w-5 h-5 text-[#050505] stroke-[1.75]" />
                            <span className="text-[14.5px] font-semibold text-[#050505]">
                              Payout settings
                            </span>
                          </span>
                          <ChevronRight className="w-4.5 h-4.5 text-[#65676B]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateTo('method')}
                          className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                        >
                          <span className="flex items-center gap-3">
                            <Landmark className="w-5 h-5 text-[#050505] stroke-[1.75]" />
                            <span className="text-[14.5px] font-semibold text-[#050505]">
                              Payout method
                            </span>
                          </span>
                          <ChevronRight className="w-4.5 h-4.5 text-[#65676B]" />
                        </button>
                      </div>
                    </div>
                  )}

                  {payoutTab === 'transactions' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-2xl bg-gradient-to-br from-[#E8F1FF] to-white border border-[#C9DDFB]/80 p-3.5">
                          <p className="text-[11.5px] font-medium text-[#374151]">Total earnings</p>
                          <p className="text-xl font-extrabold text-[#111827] tabular-nums mt-0.5">
                            ${totalEarnings.toFixed(2)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-gradient-to-br from-[#FFF6DC] to-white border border-[#F3DC9B]/80 p-3.5">
                          <p className="text-[11.5px] font-medium text-[#374151]">Available</p>
                          <p className="text-xl font-extrabold text-[#111827] tabular-nums mt-0.5">
                            ${availableBalance.toFixed(2)}
                          </p>
                        </div>
                      </div>

                      <form
                        onSubmit={(e) => void handleWithdraw(e)}
                        className="rounded-2xl border border-[#D8DCE3] bg-white p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[15px] font-bold text-[#050505] flex items-center gap-2">
                            <ArrowDownToLine className="w-4.5 h-4.5 stroke-[2]" />
                            Request payout
                          </h3>
                          <span className="text-[11.5px] text-[#65676B]">
                            Min ${MIN_PAYOUT.toFixed(2)} · Max ${MAX_PAYOUT.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        </div>

                        <div className="text-xs text-[#65676B] flex items-center justify-between">
                          <span>Destination</span>
                          <span className="font-semibold text-[#050505] truncate max-w-[190px]">
                            {maskedDestinationSummary}
                          </span>
                        </div>

                        <div className="rounded-xl bg-[#EAF2FE] border border-[#C9DDFB] px-3 py-2 text-[11.5px] font-medium text-[#0B4FD6]">
                          {PROCESSING_NOTE} · Manual owner approval
                        </div>

                        <input
                          type="number"
                          step="0.01"
                          min={MIN_PAYOUT}
                          max={MAX_PAYOUT}
                          value={withdrawAmount}
                          onChange={(e) => setWithdrawAmount(e.target.value)}
                          placeholder="25.00"
                          className={`${activeFieldClass} tabular-nums font-semibold`}
                        />
                        <input
                          type="text"
                          maxLength={200}
                          value={withdrawNote}
                          onChange={(e) => setWithdrawNote(e.target.value)}
                          placeholder="Optional note for payout review"
                          className={activeFieldClass}
                        />

                        {!hasRealPayoutMethod ? (
                          <button
                            type="button"
                            onClick={() => navigateTo('edit-method')}
                            className="w-full h-10 rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-sm font-semibold cursor-pointer"
                          >
                            Add payout method first
                          </button>
                        ) : availableBalance < MIN_PAYOUT ? (
                          <p className="text-xs text-[#65676B] text-center">
                            Minimum available balance of ${MIN_PAYOUT.toFixed(2)} is required before submitting a withdrawal request.
                          </p>
                        ) : null}

                        <button
                          type="submit"
                          disabled={!canSubmitWithdraw}
                          className={`w-full h-11 rounded-full text-sm font-semibold flex items-center justify-center gap-2 ${
                            canSubmitWithdraw
                              ? 'bg-[#0B4FD6] hover:bg-[#0A42B5] text-white cursor-pointer'
                              : 'bg-[#9DC4F6] text-white cursor-not-allowed'
                          }`}
                        >
                          {submittingWithdraw && <Loader2 className="w-4 h-4 animate-spin" />}
                          Submit withdraw request
                        </button>
                      </form>

                      <section className="space-y-2.5">
                        <h3 className="text-[16px] font-bold text-[#050505]">Payment history</h3>
                        {withdrawals.length === 0 ? (
                          <div className="rounded-2xl border border-[#E4E6EB] p-8 text-center space-y-1.5">
                            <Clock className="w-8 h-8 text-[#65676B] mx-auto stroke-[1.75]" />
                            <p className="text-sm font-semibold text-[#050505]">
                              No transactions yet
                            </p>
                            <p className="text-xs text-[#65676B]">
                              Completed payouts and pending withdrawal requests appear here with real status.
                            </p>
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-[#E4E6EB] divide-y divide-[#F0F2F5] overflow-hidden">
                            {withdrawals.map((w) => {
                              const badge = getWithdrawalStatusMeta(w.status);
                              return (
                                <div
                                  key={w.id}
                                  className="p-3.5 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-[15px] font-bold text-[#050505] tabular-nums">
                                      ${Number(w.amount).toFixed(2)}
                                    </p>
                                    <p className="text-xs text-[#65676B] truncate">
                                      {w.paymentMethod} · {w.accountMasked}
                                    </p>
                                    {w.note && (
                                      <p className="text-xs text-[#4E555F] truncate mt-0.5">
                                        {w.note}
                                      </p>
                                    )}
                                    <p className="text-[11px] text-[#8A8D91] mt-0.5">
                                      {formatRelativeTime(w.createdAt)}
                                    </p>
                                  </div>
                                  <span
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${badge.classes}`}
                                  >
                                    {badge.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    </div>
                  )}

                  {payoutTab === 'tax-forms' && (
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-[#D8DCE3] bg-white p-4 space-y-3">
                        <div className="flex items-start gap-3">
                          <span className="w-10 h-10 rounded-full bg-[#F0F2F5] text-[#050505] flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5 stroke-[1.8]" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[15.5px] font-bold text-[#050505]">
                                {account?.taxFormType || 'Tax form not submitted'}
                              </p>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${taxMeta.classes}`}
                              >
                                {taxMeta.label}
                              </span>
                            </div>
                            <p className="text-xs text-[#65676B] mt-1">
                              TIN: {account?.tinNumber ? maskTail(account.tinNumber, 4) : 'Not provided'}
                            </p>
                            <p className="text-xs text-[#65676B] mt-0.5">
                              {linkedSources.length} earning source
                              {linkedSources.length === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => navigateTo('edit-tax')}
                          className="w-full h-10 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-sm font-semibold cursor-pointer"
                        >
                          Update tax information
                        </button>
                      </div>

                      <p className="text-xs text-[#65676B] leading-relaxed px-1">
                        Annual downloadable tax forms will appear here only after your tax details are verified and real payout thresholds are reached. Sensitive tax numbers are never shown publicly.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 4. PAYOUT SETTINGS (matches Screenshot_2026-12-21-04-23-41-19 + IMG_20261221_042701) */}
          {view === 'settings' && (
            <div className="p-4 space-y-5 pb-10">
              {!currentUser ? (
                renderAuthGate()
              ) : loading ? (
                <div className="py-16 flex flex-col items-center gap-2 text-[#65676B]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#050505]" />
                  <p className="text-sm">Loading settings...</p>
                </div>
              ) : (
                <>
                  {renderFeedback()}
                  {renderPromoCard()}

                  {/* Payout method row */}
                  <button
                    type="button"
                    onClick={() => navigateTo('method')}
                    className="w-full flex items-center gap-3.5 py-2 text-left hover:bg-[#F7F8FA] rounded-xl px-1 -mx-1 cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#F0F2F5] text-[#050505] flex items-center justify-center shrink-0">
                      <Landmark className="w-5 h-5 stroke-[1.8]" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15.5px] font-bold text-[#050505]">Payout method</p>
                      <p className="text-[13.5px] text-[#4E555F] truncate">
                        {account?.accountHolderName || currentUser.displayName}
                      </p>
                      <p className="text-[13px] text-[#65676B] truncate">
                        {maskedDestinationSummary}
                      </p>
                      <p className="text-[12px] text-[#65676B] mt-0.5">
                        {linkedSources.length} earning source{linkedSources.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
                  </button>

                  {/* Tax info row */}
                  <button
                    type="button"
                    onClick={() => navigateTo('edit-tax')}
                    className="w-full flex items-center gap-3.5 py-2 text-left hover:bg-[#F7F8FA] rounded-xl px-1 -mx-1 cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#F0F2F5] text-[#050505] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 stroke-[1.8]" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15.5px] font-bold text-[#050505]">Tax info</p>
                      <p className="text-[13.5px] text-[#4E555F] truncate">
                        {account?.taxFormType || 'Not submitted'}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${taxMeta.classes}`}
                        >
                          {taxMeta.label}
                        </span>
                        <span className="text-[12px] text-[#65676B]">
                          {linkedSources.length} earning source
                          {linkedSources.length === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
                  </button>

                  <div className="border-t border-[#E4E6EB]" />

                  {/* Payout account info */}
                  <section className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[17px] font-bold text-[#050505]">Payout account info</h2>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#65676B]">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#050505]" />
                        Private
                      </span>
                    </div>

                    <div className="space-y-3 text-[14px]">
                      <div>
                        <p className="text-[12.5px] font-semibold text-[#050505]">Country</p>
                        <p className="text-[#65676B] mt-0.5">
                          {account?.country || 'Not provided'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[12.5px] font-semibold text-[#050505]">Business type</p>
                        <p className="text-[#65676B] mt-0.5">
                          {account?.businessType || 'Not provided'}
                        </p>
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-semibold text-[#050505]">
                            Business phone number
                          </p>
                          <p className="text-[#65676B] mt-0.5">
                            {account?.businessPhone
                              ? revealPhone
                                ? account.businessPhone
                                : maskTail(account.businessPhone, 4)
                              : 'Not provided'}
                          </p>
                        </div>
                        {account?.businessPhone && (
                          <button
                            type="button"
                            onClick={() => setRevealPhone((v) => !v)}
                            className="text-xs font-semibold text-[#050505] inline-flex items-center gap-1 cursor-pointer mt-1"
                          >
                            {revealPhone ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            {revealPhone ? 'Hide' : 'Show'}
                          </button>
                        )}
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-semibold text-[#050505]">Email address</p>
                          <p className="text-[#65676B] mt-0.5 break-all">
                            {account?.payoutEmail
                              ? revealEmail
                                ? account.payoutEmail
                                : maskPaymentDetails(account.payoutEmail)
                              : 'Not provided'}
                          </p>
                        </div>
                        {account?.payoutEmail && (
                          <button
                            type="button"
                            onClick={() => setRevealEmail((v) => !v)}
                            className="text-xs font-semibold text-[#050505] inline-flex items-center gap-1 cursor-pointer mt-1 shrink-0"
                          >
                            {revealEmail ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            {revealEmail ? 'Hide' : 'Show'}
                          </button>
                        )}
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-semibold text-[#050505]">
                            Tax identification number (TIN)
                          </p>
                          <p className="text-[#65676B] mt-0.5 font-mono text-[13px]">
                            {account?.tinNumber
                              ? revealTin
                                ? account.tinNumber
                                : maskTail(account.tinNumber, 4)
                              : 'Not provided'}
                          </p>
                        </div>
                        {account?.tinNumber && (
                          <button
                            type="button"
                            onClick={() => setRevealTin((v) => !v)}
                            className="text-xs font-semibold text-[#050505] inline-flex items-center gap-1 cursor-pointer mt-1"
                          >
                            {revealTin ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            {revealTin ? 'Hide' : 'Show'}
                          </button>
                        )}
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-semibold text-[#050505]">
                            VAT/GST registration number
                          </p>
                          <p className="text-[#65676B] mt-0.5 font-mono text-[13px]">
                            {account?.vatGstNumber
                              ? revealVat
                                ? account.vatGstNumber
                                : maskTail(account.vatGstNumber, 4)
                              : 'Not provided'}
                          </p>
                        </div>
                        {account?.vatGstNumber && (
                          <button
                            type="button"
                            onClick={() => setRevealVat((v) => !v)}
                            className="text-xs font-semibold text-[#050505] inline-flex items-center gap-1 cursor-pointer mt-1"
                          >
                            {revealVat ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            {revealVat ? 'Hide' : 'Show'}
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigateTo('edit-account-info')}
                      className="w-full h-10 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-sm font-semibold cursor-pointer"
                    >
                      Update
                    </button>
                  </section>

                  <div className="border-t border-[#E4E6EB]" />

                  {/* Payout account owner */}
                  <section className="space-y-3.5">
                    <h2 className="text-[17px] font-bold text-[#050505]">Payout account owner</h2>
                    <div className="space-y-3 text-[14px]">
                      <div>
                        <p className="text-[12.5px] font-semibold text-[#050505]">Full name</p>
                        <p className="text-[#65676B] mt-0.5">{ownerDisplayName}</p>
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-semibold text-[#050505]">
                            Owner date of birth
                          </p>
                          <p className="text-[#65676B] mt-0.5">
                            {account?.ownerDob
                              ? revealDob
                                ? account.ownerDob
                                : maskDob(account.ownerDob)
                              : 'Not provided'}
                          </p>
                        </div>
                        {account?.ownerDob && (
                          <button
                            type="button"
                            onClick={() => setRevealDob((v) => !v)}
                            className="text-xs font-semibold text-[#050505] inline-flex items-center gap-1 cursor-pointer mt-1"
                          >
                            {revealDob ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            {revealDob ? 'Hide' : 'Show'}
                          </button>
                        )}
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-semibold text-[#050505]">Address</p>
                          <p className="text-[#65676B] mt-0.5 break-words">
                            {account?.ownerAddress
                              ? revealAddress
                                ? account.ownerAddress
                                : maskAddress(account.ownerAddress)
                              : 'Not provided'}
                          </p>
                        </div>
                        {account?.ownerAddress && (
                          <button
                            type="button"
                            onClick={() => setRevealAddress((v) => !v)}
                            className="text-xs font-semibold text-[#050505] inline-flex items-center gap-1 cursor-pointer mt-1 shrink-0"
                          >
                            {revealAddress ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            {revealAddress ? 'Hide' : 'Show'}
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigateTo('edit-owner')}
                      className="w-full h-10 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-sm font-semibold cursor-pointer"
                    >
                      Update
                    </button>
                  </section>

                  <div className="border-t border-[#E4E6EB]" />

                  {/* Payout account admins */}
                  <section className="space-y-3.5">
                    <h2 className="text-[17px] font-bold text-[#050505]">Payout account admins</h2>
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar
                          src={currentUser.photoURL}
                          name={ownerDisplayName}
                          size="sm"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-[14.5px] font-semibold text-[#050505] truncate">
                            {ownerDisplayName}
                          </p>
                          <p className="text-xs text-[#65676B]">Account owner</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EAF2FE] text-[#1877F2]">
                          Owner
                        </span>
                      </div>
                      {(account?.payoutAdmins || []).map((admin, idx) => (
                        <div key={`${admin.email}-${idx}`} className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-full bg-[#F0F2F5] text-[#050505] flex items-center justify-center shrink-0">
                            <Users className="w-4 h-4 stroke-[1.8]" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-[14px] font-semibold text-[#050505] truncate">
                              {admin.name}
                            </p>
                            <p className="text-xs text-[#65676B] truncate">
                              {maskPaymentDetails(admin.email)}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0F2F5] text-[#050505]">
                            {admin.role}
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => navigateTo('edit-admins')}
                      className="w-full h-10 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-sm font-semibold cursor-pointer"
                    >
                      Update
                    </button>
                  </section>
                </>
              )}
            </div>
          )}

          {/* 5. PAYOUT METHOD (matches Screenshot_2026-12-21-04-24-51-16) */}
          {view === 'method' && (
            <div className="p-4 space-y-5 pb-10">
              {!currentUser ? (
                renderAuthGate()
              ) : (
                <>
                  {renderFeedback()}
                  <div className="flex items-center gap-3.5 py-1">
                    <span className="w-11 h-11 rounded-full bg-[#F0F2F5] text-[#050505] flex items-center justify-center shrink-0">
                      <Landmark className="w-5 h-5 stroke-[1.8]" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15.5px] font-bold text-[#050505] truncate">
                        {account?.accountHolderName || currentUser.displayName}
                      </p>
                      <p className="text-[13.5px] text-[#65676B] truncate">
                        {maskedDestinationSummary}
                      </p>
                      <p className="text-[11.5px] text-[#8A8D91] mt-0.5">
                        {getAccountStatusLabel(account?.status)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('edit-method')}
                      className="px-4 h-9 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-[13.5px] font-semibold shrink-0 cursor-pointer"
                    >
                      Update
                    </button>
                  </div>

                  <div className="border-t border-[#E4E6EB]" />

                  <section className="space-y-3.5">
                    <h2 className="text-[17px] font-bold text-[#050505]">
                      Linked earning sources
                    </h2>
                    <div className="space-y-2.5">
                      {AVAILABLE_EARNING_SOURCES.map((source) => {
                        const isLinked = linkedSources.includes(source.id);
                        return (
                          <button
                            key={source.id}
                            type="button"
                            onClick={() => void handleToggleEarningSource(source.id)}
                            className="w-full p-3 rounded-2xl border border-[#E4E6EB] hover:bg-[#F7F8FA] flex items-center gap-3 text-left transition-colors cursor-pointer"
                          >
                            <span className="w-10 h-10 rounded-full bg-[#F0F2F5] text-[#050505] flex items-center justify-center shrink-0">
                              {source.kind === 'stars' ? (
                                <Star className="w-5 h-5 stroke-[1.8]" />
                              ) : source.kind === 'content' ? (
                                <Clapperboard className="w-5 h-5 stroke-[1.8]" />
                              ) : (
                                <Shield className="w-5 h-5 stroke-[1.8]" />
                              )}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-[14.5px] font-bold text-[#050505] truncate">
                                {currentUser.displayName}
                              </p>
                              <p className="text-[13px] text-[#4E555F] truncate">
                                {source.label}
                              </p>
                            </div>
                            <span
                              className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                isLinked
                                  ? 'bg-[#1877F2] justify-end'
                                  : 'bg-[#CCD0D5] justify-start'
                              }`}
                            >
                              <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}

          {/* 6. EDIT PAYOUT METHOD */}
          {view === 'edit-method' && (
            <div className="p-4 space-y-4 pb-10">
              {renderFeedback()}
              <BankPayoutSetupForm
                values={bankFormValues}
                statusMeta={getAccountStatusMeta(account?.status ?? 'not_configured')}
                status={account?.status ?? 'not_configured'}
                savedAccountMasked={rawDestination ? maskPaymentDetails(rawDestination) : ''}
                hasSavedAccount={Boolean(account)}
                saving={saving}
                resetting={resetting}
                onChange={(patch) => setBankFormValues((prev) => ({ ...prev, ...patch }))}
                onSubmit={(e) => void handleSaveMethod(e)}
                onRequestReset={() => setConfirmResetOpen(true)}
              />
              {confirmResetOpen && (
                <div
                  className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4"
                  role="alertdialog"
                  aria-modal="true"
                  aria-label="Reset payout details confirmation"
                >
                  <div className="w-full max-w-[360px] bg-white rounded-2xl border border-[#E4E6EB] shadow-2xl p-5 space-y-3.5">
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-[#050505]">
                        Reset &amp; clear all payout details?
                      </h3>
                      <p className="text-xs text-[#65676B] leading-relaxed">
                        This clears your saved account holder name, address details, bank/provider name, bank account details, IFSC/routing/SWIFT, and payout drafts, and resets status to <strong className="text-[#050505]">Not set</strong>.
                      </p>
                      <p className="text-[11.5px] text-[#0B4FD6] leading-relaxed pt-1">
                        Balances, withdrawal history, $0.20 / 1,000 views RPM, $25–$10,000 limits, 5–7 business days note, and weeklyTargets are preserved.
                      </p>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={resetting}
                        onClick={() => setConfirmResetOpen(false)}
                        className="h-9 px-4 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505] text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={resetting}
                        onClick={() => void handleConfirmResetPayout()}
                        className="h-9 px-4 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {resetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Confirm reset
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 7. EDIT TAX INFO */}
          {view === 'edit-tax' && (
            <form onSubmit={(e) => void handleSaveTax(e)} className="p-4 space-y-4 pb-10">
              {renderFeedback()}
              <div className="rounded-2xl border border-[#E4E6EB] p-4 space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    Tax form type
                  </label>
                  <select
                    value={taxFormType}
                    onChange={(e) => setTaxFormType(e.target.value)}
                    className={`${activeFieldClass} cursor-pointer`}
                  >
                    {TAX_FORMS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-[#65676B]">
                      Tax identification number (TIN / PAN)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowEditTin((v) => !v)}
                      className="text-xs font-semibold text-[#050505] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showEditTin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showEditTin ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <input
                    type={showEditTin ? 'text' : 'password'}
                    maxLength={40}
                    value={tinNumber}
                    onChange={(e) => setTinNumber(e.target.value)}
                    placeholder="Enter TIN or PAN"
                    className={activeFieldClass}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    VAT/GST registration number (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={vatGstNumber}
                    onChange={(e) => setVatGstNumber(e.target.value)}
                    placeholder="Not provided"
                    className={activeFieldClass}
                  />
                </div>
              </div>
              <p className="text-xs text-[#65676B] px-1">
                Submitted tax details are marked as Pending review until verified. Tax numbers are stored strictly owner-only.
              </p>
              <button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save tax information
              </button>
            </form>
          )}

          {/* 8. EDIT PAYOUT ACCOUNT INFO */}
          {view === 'edit-account-info' && (
            <form onSubmit={(e) => void handleSaveAccountInfo(e)} className="p-4 space-y-4 pb-10">
              {renderFeedback()}
              <div className="rounded-2xl border border-[#E4E6EB] p-4 space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">Country</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g. India, Bangladesh, United States"
                    className={activeFieldClass}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    Business type
                  </label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className={`${activeFieldClass} cursor-pointer`}
                  >
                    {BUSINESS_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    Business phone number
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={businessPhone}
                    onChange={(e) => setBusinessPhone(e.target.value)}
                    placeholder="+91 ..."
                    className={activeFieldClass}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    Email address
                  </label>
                  <input
                    type="email"
                    maxLength={254}
                    value={payoutEmail}
                    onChange={(e) => setPayoutEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={activeFieldClass}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    Tax identification number (TIN)
                  </label>
                  <input
                    type="password"
                    maxLength={40}
                    value={tinNumber}
                    onChange={(e) => setTinNumber(e.target.value)}
                    placeholder="Optional"
                    className={activeFieldClass}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    VAT/GST registration number
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={vatGstNumber}
                    onChange={(e) => setVatGstNumber(e.target.value)}
                    placeholder="Optional"
                    className={activeFieldClass}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save payout account info
              </button>
            </form>
          )}

          {/* 9. EDIT PAYOUT ACCOUNT OWNER */}
          {view === 'edit-owner' && (
            <form onSubmit={(e) => void handleSaveOwner(e)} className="p-4 space-y-4 pb-10">
              {renderFeedback()}
              <div className="rounded-2xl border border-[#E4E6EB] p-4 space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    Full name
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={ownerFullName}
                    onChange={(e) => setOwnerFullName(e.target.value)}
                    placeholder="Legal full name"
                    className={activeFieldClass}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    Owner date of birth
                  </label>
                  <input
                    type="date"
                    maxLength={20}
                    value={ownerDob}
                    onChange={(e) => setOwnerDob(e.target.value)}
                    className={activeFieldClass}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#65676B] block mb-1">
                    Residential address
                  </label>
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={ownerAddress}
                    onChange={(e) => setOwnerAddress(e.target.value)}
                    placeholder="Street, city, state, postal code"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D8DCE3] bg-white text-[14.5px] text-[#050505] focus:outline-none focus:border-[#1877F2] resize-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save owner information
              </button>
            </form>
          )}

          {/* 10. EDIT PAYOUT ACCOUNT ADMINS */}
          {view === 'edit-admins' && (
            <form onSubmit={(e) => void handleSaveAdmins(e)} className="p-4 space-y-4 pb-10">
              {renderFeedback()}
              <div className="rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#65676B]">Add payout admin</p>
                <input
                  type="text"
                  maxLength={80}
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="Full name"
                  className={activeFieldClass}
                />
                <input
                  type="email"
                  maxLength={254}
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Email address"
                  className={activeFieldClass}
                />
                <div className="flex items-center gap-2">
                  <select
                    value={newAdminRole}
                    onChange={(e) =>
                      setNewAdminRole(e.target.value as PayoutAdminEntry['role'])
                    }
                    className={`${activeFieldClass} flex-1 cursor-pointer`}
                  >
                    <option value="Finance">Finance</option>
                    <option value="Admin">Admin</option>
                    <option value="Owner">Owner</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddAdminDraft}
                    className="h-11 px-4 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add
                  </button>
                </div>
              </div>

              {adminDrafts.length > 0 && (
                <div className="rounded-2xl border border-[#E4E6EB] divide-y divide-[#F0F2F5] overflow-hidden">
                  {adminDrafts.map((admin, idx) => (
                    <div key={`${admin.email}-${idx}`} className="p-3.5 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#050505] truncate">
                          {admin.name}
                        </p>
                        <p className="text-xs text-[#65676B] truncate">
                          {admin.role} · {admin.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAdminDrafts((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${admin.name}`}
                        className="w-8 h-8 rounded-full hover:bg-red-50 text-[#65676B] hover:text-red-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save admins
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
