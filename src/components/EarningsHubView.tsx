import { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clapperboard,
  Clock,
  Heart,
  Landmark,
  Lock,
  ShieldCheck,
  Video,
  Wallet,
} from 'lucide-react';
import type { PaymentAccount, PayoutRequest, PublicUser } from '../types/socialx';
import type { SecurityStatusRecord } from '../types/security';
import { auth } from '../lib/firebase';
import {
  createZeroCreatorDashboard,
  subscribeCreatorDashboard,
  type CreatorDashboardData,
  type DashboardRangeKey,
} from '../lib/creatorDashboardService';
import {
  calculateCreatorShareEarnings,
  createDefaultCreatorEarnings,
  formatUsdAmount,
  MAX_WITHDRAWAL_USD,
  MIN_WITHDRAWAL_USD,
  PROCESSING_NOTE_TEXT,
  RPM_RATE_USD,
  subscribeCreatorEarnings,
  type CreatorEarningsRecord,
} from '../lib/earningsService';
import {
  getPayoutStatusMeta,
  submitCreatorPayoutRequest,
  subscribeMyPayoutRequests,
} from '../lib/payoutRequestsService';
import { maskBankAccountStrict } from '../lib/paymentRoutes';
import {
  formatCompactCount,
  formatFullDateTime,
  sanitizePlaceholderPayoutField,
} from '../lib/validation';

const RANGE_OPTIONS: Array<{ key: DashboardRangeKey; label: string }> = [
  { key: '30d', label: '30 days' },
  { key: '7d', label: '7 days' },
  { key: 'today', label: 'Today' },
];

interface EarningsHubViewProps {
  currentUser: PublicUser | null;
  paymentAccount: PaymentAccount | null;
  securityStatus?: SecurityStatusRecord | null;
  range: DashboardRangeKey;
  onChangeRange: (range: DashboardRangeKey) => void;
  onOpenPayouts?: () => void;
  onOpenPaymentAccount?: () => void;
  onOpenSecurity?: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export function EarningsHubView({
  currentUser,
  paymentAccount,
  securityStatus,
  range,
  onChangeRange,
  onOpenPaymentAccount,
  onOpenSecurity,
  onRequireAuth,
  onNotify,
}: EarningsHubViewProps) {
  const [earnings, setEarnings] = useState<CreatorEarningsRecord>(() =>
    createDefaultCreatorEarnings()
  );
  const [dashboard, setDashboard] = useState<CreatorDashboardData>(() =>
    createZeroCreatorDashboard()
  );
  const [withdrawFormOpen, setWithdrawFormOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequest[]>([]);

  const authUid = auth.currentUser?.uid ?? null;
  const isAuthenticatedOwner = Boolean(
    currentUser && authUid && authUid === currentUser.uid
  );

  useEffect(() => {
    if (!isAuthenticatedOwner || !currentUser?.uid) {
      setEarnings(createDefaultCreatorEarnings());
      setDashboard(createZeroCreatorDashboard());
      setPayoutRequests([]);
      return;
    }
    const uid = currentUser.uid;
    const unsubEarnings = subscribeCreatorEarnings(uid, setEarnings);
    const unsubDashboard = subscribeCreatorDashboard(uid, setDashboard);
    const unsubRequests = subscribeMyPayoutRequests(
      uid,
      setPayoutRequests,
      () => setPayoutRequests([])
    );
    return () => {
      unsubEarnings();
      unsubDashboard();
      unsubRequests();
    };
  }, [isAuthenticatedOwner, currentUser?.uid]);

  const minPayout = Math.max(MIN_WITHDRAWAL_USD, earnings.minPayoutUSD || MIN_WITHDRAWAL_USD);
  const maxPayout = Math.max(minPayout, earnings.maxPayoutUSD || MAX_WITHDRAWAL_USD);

  const rangeCards = dashboard.analytics[range];
  const viewsForRange = rangeCards[0]?.value ?? 0;
  const dashboardEarningsRaw = rangeCards[1]?.value ?? 0;
  const estimatedShareForRange = calculateCreatorShareEarnings(
    viewsForRange,
    earnings.rpmRate
  );
  const approximateEarnings =
    dashboardEarningsRaw > 0 ? dashboardEarningsRaw : estimatedShareForRange;

  const isIdentityConfirmed = securityStatus?.verificationStatus === 'confirmed';
  const isTwoFactorEnabled = Boolean(securityStatus?.twoFactorEnabled);

  const rawAccountDetails = sanitizePlaceholderPayoutField(
    paymentAccount?.bankAccountDetails || paymentAccount?.paymentDetails || ''
  );
  const rawIfscCode = sanitizePlaceholderPayoutField(
    paymentAccount?.bankIfscCode || ''
  ).toUpperCase();
  const rawHolderName = sanitizePlaceholderPayoutField(
    paymentAccount?.accountHolderName || currentUser?.displayName || ''
  );
  const hasBankNumber = rawAccountDetails.length >= 4;
  const hasIfsc = rawIfscCode.length >= 3;
  const hasPayoutMethod = Boolean(
    paymentAccount &&
      paymentAccount.status !== 'not_configured' &&
      hasBankNumber &&
      hasIfsc &&
      rawHolderName.length > 0
  );
  const maskedBankAccount = hasBankNumber
    ? maskBankAccountStrict(rawAccountDetails)
    : 'Not set';

  const displayBalance =
    earnings.balance > 0
      ? earnings.balance
      : typeof paymentAccount?.availableBalance === 'number' && paymentAccount.availableBalance > 0
        ? paymentAccount.availableBalance
        : estimatedShareForRange;

  const totalMyEarnings =
    typeof paymentAccount?.totalEarnings === 'number' && paymentAccount.totalEarnings > 0
      ? paymentAccount.totalEarnings
      : Math.max(displayBalance, approximateEarnings);

  const pendingCommitted = payoutRequests
    .filter((r) => r.status === 'pending' || r.status === 'processing')
    .reduce((sum, r) => sum + (Number.isFinite(r.amount) ? r.amount : 0), 0);

  const availableAfterPending = Math.max(
    0,
    Math.round((displayBalance - pendingCommitted) * 100) / 100
  );

  const latestRequest = payoutRequests[0] ?? null;
  const hasActiveRequest = Boolean(
    latestRequest &&
      (latestRequest.status === 'pending' || latestRequest.status === 'processing')
  );

  const statusMeta = latestRequest
    ? getPayoutStatusMeta(latestRequest.status)
    : earnings.status === 'locked'
      ? {
          label: 'Locked',
          classes: 'bg-[#FEE2E2] text-[#DC2626] border-[#FECACA]',
        }
      : availableAfterPending >= minPayout && hasPayoutMethod
        ? {
            label: 'Ready for payout',
            classes: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
          }
        : {
            label: `Min ${formatUsdAmount(minPayout)} to request`,
            classes: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
          };

  const canRequestPayout =
    isAuthenticatedOwner &&
    earnings.status !== 'locked' &&
    hasPayoutMethod &&
    availableAfterPending >= minPayout;

  const withdrawHelper = !isAuthenticatedOwner
    ? 'Sign in to request a payout.'
    : earnings.status === 'locked'
      ? 'Payouts are currently locked.'
      : !hasPayoutMethod
        ? 'Add your Bank Account Number, IFSC Code, and Account Holder Name first.'
        : availableAfterPending < minPayout
          ? `Minimum payout is ${formatUsdAmount(minPayout)}. Keep growing your views!`
          : '';

  async function handleSubmitWithdraw(e: React.FormEvent) {
    e.preventDefault();
    if (!isAuthenticatedOwner || !currentUser || !canRequestPayout || submitting) return;
    setWithdrawError(null);

    const parsed = Number(withdrawAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setWithdrawError('Enter a valid payout amount in USD.');
      return;
    }
    if (parsed < minPayout) {
      setWithdrawError(`Minimum payout is ${formatUsdAmount(minPayout)} USD.`);
      return;
    }
    if (parsed > maxPayout) {
      setWithdrawError(`Maximum payout is ${formatUsdAmount(maxPayout)} USD.`);
      return;
    }
    if (parsed > availableAfterPending + 0.001) {
      setWithdrawError('Amount exceeds your available balance.');
      return;
    }

    setSubmitting(true);
    try {
      await submitCreatorPayoutRequest({
        userId: currentUser.uid,
        userName: currentUser.displayName || rawHolderName,
        userEmail: auth.currentUser?.email || undefined,
        amount: Math.round(parsed * 100) / 100,
        bankName: paymentAccount?.bankName || undefined,
        bankAccountNumber: rawAccountDetails,
        ifscCode: rawIfscCode,
        accountHolderName: rawHolderName,
        availableBalance: availableAfterPending,
      });
      setWithdrawFormOpen(false);
      setWithdrawAmount('');
      onNotify('Payout request submitted! Bank Processing (Up to 7 Days).');
    } catch (err) {
      let msg = 'Could not submit payout request. Please try again.';
      if (err instanceof Error && err.message) {
        try {
          const parsedErr = JSON.parse(err.message) as { error?: string };
          msg = parsedErr.error || err.message;
        } catch {
          msg = err.message;
        }
      }
      setWithdrawError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  function toMillis(value: unknown): number {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (
      value &&
      typeof value === 'object' &&
      'toMillis' in value &&
      typeof (value as { toMillis: () => number }).toMillis === 'function'
    ) {
      return (value as { toMillis: () => number }).toMillis();
    }
    return 0;
  }

  if (!isAuthenticatedOwner) {
    return (
      <div className="pt-4 space-y-4">
        <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-6 text-center space-y-3">
          <span className="w-12 h-12 rounded-full bg-white border border-[#BFDBFE] text-[#0A58CA] flex items-center justify-center mx-auto shadow-xs">
            <Lock className="w-5.5 h-5.5" />
          </span>
          <div className="space-y-1">
            <h2 className="text-[17px] font-bold text-[#0F172A]">
              Private creator earnings
            </h2>
            <p className="text-[13px] text-[#334155] leading-relaxed">
              Only the authenticated account owner can view earnings, payout history, or bank details. Sign in to access your private dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="h-10 px-5 rounded-xl bg-[#0A58CA] hover:bg-[#0846A3] text-white text-[13.5px] font-bold cursor-pointer transition-colors"
          >
            Sign in
          </button>
        </div>

        <div className="rounded-2xl border border-[#E2E9F3] bg-white p-3.5 flex items-start gap-3">
          <ShieldCheck className="w-4.5 h-4.5 text-[#0A58CA] shrink-0 mt-0.5" />
          <p className="text-[12px] text-[#475569] leading-relaxed">
            Your information is private. Each user&apos;s Earnings and Payout details are separate and secure. No other user can see your balance or bank information.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pt-2">
      {/* Balance Hero Card (Soft Blue-Gold Gradient) */}
      <div className="p-[1.5px] rounded-2xl bg-gradient-to-r from-[#87B9FF] via-[#DCE7F7] to-[#F3D58D] shadow-xs">
        <div className="rounded-[14.5px] bg-gradient-to-r from-[#E4F0FF] via-[#F7FAFE] to-[#FFF4D1] p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FDE047] via-[#FACC15] to-[#EAB308] border border-[#CA8A04]/40 flex items-center justify-center text-[#854D0E] shadow-xs shrink-0">
                <CircleDollarSign className="w-5.5 h-5.5 stroke-[2.2]" />
              </span>
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[#475569]">
                  My Available Balance
                </p>
                <div className="flex items-baseline gap-1.5">
                  <p className="text-[28px] font-extrabold text-[#0F172A] leading-none tabular-nums tracking-tight">
                    {formatUsdAmount(availableAfterPending)}
                  </p>
                  <span className="text-[12px] font-bold text-[#475569]">
                    {earnings.currency}
                  </span>
                </div>
              </div>
            </div>

            <span
              className={`px-2.5 py-1 rounded-full border text-[11px] font-bold whitespace-nowrap shrink-0 ${statusMeta.classes}`}
            >
              {statusMeta.label}
            </span>
          </div>

          {/* My Earnings Summary Strip */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-white/85 border border-[#BFDBFE] px-3 py-2">
              <p className="text-[11px] font-semibold text-[#64748B]">My Earnings</p>
              <p className="text-[16px] font-extrabold text-[#0F172A] tabular-nums">
                {formatUsdAmount(totalMyEarnings)}
              </p>
            </div>
            <div className="rounded-xl bg-white/85 border border-[#F3D58D] px-3 py-2">
              <p className="text-[11px] font-semibold text-[#854D0E]">Minimum Payout</p>
              <p className="text-[16px] font-extrabold text-[#0F172A] tabular-nums">
                {formatUsdAmount(minPayout)}
              </p>
            </div>
          </div>

          {pendingCommitted > 0 && (
            <p className="text-[11.5px] font-semibold text-[#0A4FD6] tabular-nums">
              Pending payout requests: {formatUsdAmount(pendingCommitted)}
            </p>
          )}

          {/* Bank Processing Timeline Note */}
          <div className="rounded-xl bg-white/80 border border-[#C9DDFB] px-3 py-2 flex items-start gap-2 text-[12px] text-[#1E3A8A]">
            <Building2 className="w-4 h-4 text-[#0A58CA] shrink-0 mt-0.5" />
            <div className="leading-snug">
              <p className="font-semibold">{PROCESSING_NOTE_TEXT}</p>
              <p className="text-[11.5px] text-[#3B5998]">
                Direct bank transfer after review · {hasActiveRequest ? 'Active request in progress' : 'Ready when balance reaches $25.00'}
              </p>
            </div>
          </div>

          {/* Primary CTAs */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canRequestPayout}
                onClick={() => {
                  if (!currentUser) {
                    onRequireAuth();
                    return;
                  }
                  setWithdrawError(null);
                  setWithdrawAmount((prev) =>
                    prev || String(Math.min(maxPayout, Math.max(minPayout, availableAfterPending)))
                  );
                  setWithdrawFormOpen((v) => !v);
                }}
                className={`h-10 rounded-xl text-[12.5px] font-extrabold tracking-wide flex items-center justify-center gap-1.5 transition-colors ${
                  canRequestPayout
                    ? 'bg-[#0A58CA] hover:bg-[#0846A3] text-white cursor-pointer'
                    : 'bg-[#CBD5E1] text-[#64748B] cursor-not-allowed'
                }`}
              >
                <Wallet className="w-4 h-4 shrink-0" />
                <span>REQUEST PAYOUT</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!currentUser) {
                    onRequireAuth();
                    return;
                  }
                  onOpenPaymentAccount?.();
                }}
                className="h-10 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-[13px] font-bold text-[#0F172A] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Landmark className="w-4 h-4 text-[#0A58CA] shrink-0" />
                <span>Bank account</span>
              </button>
            </div>
            {withdrawHelper && (
              <p className="text-[11.5px] font-medium text-[#64748B]">
                {withdrawHelper}
              </p>
            )}
          </div>

          {/* Inline Bank Payout Request Form */}
          {withdrawFormOpen && canRequestPayout && (
            <form
              onSubmit={(e) => void handleSubmitWithdraw(e)}
              className="rounded-xl bg-white border border-[#C9DDFB] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="font-bold text-[#0F172A]">Request bank payout</span>
                <span className="text-[#64748B] tabular-nums truncate">
                  {maskedBankAccount} · {rawIfscCode}
                </span>
              </div>
              <input
                type="number"
                step="0.01"
                min={minPayout}
                max={Math.min(maxPayout, availableAfterPending)}
                value={withdrawAmount}
                onChange={(e) => {
                  setWithdrawAmount(e.target.value);
                  setWithdrawError(null);
                }}
                placeholder={`${minPayout}.00 – ${maxPayout}.00 USD`}
                className="w-full h-10 rounded-lg border border-[#CBD5E1] px-3 text-sm font-semibold text-[#0F172A] tabular-nums focus:outline-none focus:border-[#0A58CA]"
              />
              {withdrawError && (
                <p className="text-[12px] font-semibold text-[#E41E3F]">{withdrawError}</p>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#64748B]">{PROCESSING_NOTE_TEXT}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setWithdrawFormOpen(false)}
                    className="h-8 px-3 rounded-lg bg-[#E4E6EB] text-xs font-semibold text-[#0F172A] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-8 px-3.5 rounded-lg bg-[#0A58CA] hover:bg-[#0846A3] disabled:opacity-60 text-xs font-bold text-white cursor-pointer"
                  >
                    {submitting ? 'Submitting...' : 'Submit request'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* My Bank Account Card */}
      <button
        type="button"
        onClick={() => {
          if (!currentUser) {
            onRequireAuth();
            return;
          }
          onOpenPaymentAccount?.();
        }}
        className="w-full rounded-2xl border border-[#E2E9F3] bg-white hover:bg-[#F8FAFC] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-[#E8F1FF] text-[#0A58CA] flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-[#0F172A] truncate">
              My Bank Account
            </p>
            <p className="text-[12px] text-[#64748B] truncate tabular-nums">
              {hasBankNumber
                ? `${paymentAccount?.bankName || 'Bank'} · ${maskedBankAccount}${rawIfscCode ? ` · IFSC ${rawIfscCode}` : ''}`
                : 'Not configured — tap to add bank details & IFSC'}
            </p>
          </div>
        </div>
        <ChevronRight className="w-4.5 h-4.5 text-[#94A3B8] shrink-0" />
      </button>

      {/* Latest Payment Status Card */}
      {latestRequest && (
        <section className="rounded-2xl border border-[#BFDBFE] bg-[#E8F1FF]/70 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[#0A4FD6]">
              Payment Status
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${getPayoutStatusMeta(latestRequest.status).classes}`}
            >
              {getPayoutStatusMeta(latestRequest.status).label}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[18px] font-extrabold text-[#0F172A] tabular-nums">
              {formatUsdAmount(latestRequest.amount)}
            </span>
            <span className="text-[12px] text-[#475569] tabular-nums">
              {toMillis(latestRequest.createdAt)
                ? formatFullDateTime(toMillis(latestRequest.createdAt))
                : 'Just submitted'}
            </span>
          </div>
          <p className="text-[11.5px] text-[#1E3A8A]">
            {latestRequest.bankAccountMasked} · IFSC {latestRequest.ifscCode} ·{' '}
            {latestRequest.processingNote || PROCESSING_NOTE_TEXT}
          </p>
          {latestRequest.transactionRef && (
            <p className="text-[11.5px] font-semibold text-[#15803D] break-all">
              Transaction Ref: {latestRequest.transactionRef}
            </p>
          )}
          {latestRequest.adminNote && (
            <p className="text-[11.5px] text-[#334155] break-words">
              Note: {latestRequest.adminNote}
            </p>
          )}
        </section>
      )}

      {/* Payout History */}
      {payoutRequests.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-[16px] font-bold text-[#0F172A]">
            Payout history
          </h3>
          <div className="rounded-2xl border border-[#E2E9F3] bg-white divide-y divide-[#F1F5F9] overflow-hidden">
            {payoutRequests.map((req) => {
              const meta = getPayoutStatusMeta(req.status);
              return (
                <div key={req.id} className="px-4 py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14.5px] font-extrabold text-[#0F172A] tabular-nums">
                      {formatUsdAmount(req.amount)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${meta.classes}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#64748B]">
                    <span className="tabular-nums truncate">
                      {req.bankAccountMasked} · {req.ifscCode}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {toMillis(req.createdAt)
                        ? formatFullDateTime(toMillis(req.createdAt))
                        : 'Pending'}
                    </span>
                  </div>
                  {req.transactionRef && (
                    <p className="text-[11px] font-semibold text-[#15803D] break-all">
                      Ref: {req.transactionRef}
                    </p>
                  )}
                  {req.adminNote && req.status === 'rejected' && (
                    <p className="text-[11px] text-[#DC2626] break-words">
                      {req.adminNote}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Time-Range Sync Section */}
      <section className="rounded-2xl border border-[#E2E9F3] bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15.5px] font-bold text-[#0F172A]">
            My earnings overview
          </h3>
          <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
            {formatCompactCount(viewsForRange)} views
          </span>
        </div>

        <div className="flex items-center gap-2">
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onChangeRange(opt.key)}
                className={`h-8 px-3.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0A58CA] text-white'
                    : 'bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#0F172A]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-baseline justify-between gap-2 pt-1">
          <p className="text-[26px] font-extrabold text-[#0F172A] tabular-nums tracking-tight leading-none">
            {formatUsdAmount(approximateEarnings)}
          </p>
          <span className="text-[11.5px] font-medium text-[#64748B]">
            Estimated creator earnings
          </span>
        </div>
      </section>

      {/* Breakdown Cards */}
      <section className="space-y-2.5">
        <h3 className="text-[16px] font-bold text-[#0F172A]">
          Earnings breakdown
        </h3>

        <div className="rounded-2xl border border-[#E2E9F3] bg-white divide-y divide-[#F1F5F9] overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#E8F1FF] text-[#0A58CA] flex items-center justify-center shrink-0">
                <Clapperboard className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-[#0F172A] truncate">
                  Reels Earnings
                </p>
                <p className="text-[11.5px] text-[#64748B]">Based on eligible views</p>
              </div>
            </div>
            <span className="text-[15px] font-extrabold text-[#0F172A] tabular-nums shrink-0">
              {formatUsdAmount(earnings.breakdown.reels)}
            </span>
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#7C3AED] flex items-center justify-center shrink-0">
                <Video className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-[#0F172A] truncate">
                  Vlog &amp; Video Earnings
                </p>
                <p className="text-[11.5px] text-[#64748B]">Long-form watch views</p>
              </div>
            </div>
            <span className="text-[15px] font-extrabold text-[#0F172A] tabular-nums shrink-0">
              {formatUsdAmount(earnings.breakdown.vlogs)}
            </span>
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#FFF6DC] text-[#D97706] flex items-center justify-center shrink-0">
                <Heart className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-[#0F172A] truncate">
                  Post Engagement &amp; Tips
                </p>
                <p className="text-[11.5px] text-[#64748B]">Interactions &amp; creator stars</p>
              </div>
            </div>
            <span className="text-[15px] font-extrabold text-[#0F172A] tabular-nums shrink-0">
              {formatUsdAmount(earnings.breakdown.engagement)}
            </span>
          </div>
        </div>
      </section>

      {/* Privacy & Security */}
      <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 flex items-start gap-3">
        <span className="w-9 h-9 rounded-full bg-white border border-[#BFDBFE] text-[#0A58CA] flex items-center justify-center shrink-0 mt-0.5">
          <Lock className="w-4 h-4" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="text-[13.5px] font-bold text-[#0F172A]">
            Privacy notice
          </p>
          <p className="text-[12px] text-[#334155] leading-relaxed">
            Your earnings and bank account details are private. Only you and the platform payout system can access your payout information.
          </p>
        </div>
      </div>

      {/* Eligibility & Security Checklist */}
      <section className="space-y-2.5">
        <h3 className="text-[16px] font-bold text-[#0F172A]">
          Eligibility &amp; security
        </h3>

        <div className="rounded-2xl border border-[#E2E9F3] bg-white divide-y divide-[#F1F5F9] overflow-hidden">
          <button
            type="button"
            onClick={() => onOpenPaymentAccount?.()}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Landmark className="w-4.5 h-4.5 text-[#0A58CA] shrink-0" />
              <span className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                Bank Account &amp; IFSC
              </span>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                hasPayoutMethod
                  ? 'bg-[#DCFCE7] text-[#16A34A]'
                  : 'bg-[#FEF3C7] text-[#D97706]'
              }`}
            >
              {hasPayoutMethod ? 'Added' : 'Not set'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSecurity?.()}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4.5 h-4.5 text-[#0A58CA] shrink-0" />
              <span className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                Identity Confirmation
              </span>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
                isIdentityConfirmed
                  ? 'bg-[#DCFCE7] text-[#16A34A]'
                  : 'bg-[#FEF3C7] text-[#D97706]'
              }`}
            >
              {isIdentityConfirmed ? (
                <>
                  <CheckCircle2 className="w-3 h-3" />
                  Confirmed
                </>
              ) : (
                <>
                  <Clock className="w-3 h-3" />
                  Pending
                </>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSecurity?.()}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Lock className="w-4.5 h-4.5 text-[#0A58CA] shrink-0" />
              <span className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                Two-Factor Authentication
              </span>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                isTwoFactorEnabled
                  ? 'bg-[#DCFCE7] text-[#16A34A]'
                  : 'bg-[#F1F5F9] text-[#64748B]'
              }`}
            >
              {isTwoFactorEnabled ? 'Enabled' : 'Off'}
            </span>
          </button>
        </div>
      </section>

      <p className="text-[11px] text-center text-[#94A3B8] pb-2">
        Base rate: ${RPM_RATE_USD.toFixed(2)} per 1,000 eligible views · {PROCESSING_NOTE_TEXT}
      </p>
    </div>
  );
}
