import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircleDollarSign,
  Eye,
  EyeOff,
  Landmark,
  Lock,
  LogOut,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  calculateRevenueSplit,
  formatUsdAmount,
  MIN_WITHDRAWAL_USD,
  OWNER_COMMISSION_RATE,
  PROCESSING_NOTE_TEXT,
  RPM_RATE_USD,
  USER_SHARE_RATE,
} from '../lib/earningsService';
import {
  getPayoutStatusMeta,
  isPlatformOwnerEmail,
  subscribeAllPaymentAccountsForOwner,
  subscribeAllPayoutRequestsForOwner,
  updatePayoutRequestDecision,
} from '../lib/payoutRequestsService';
import { formatCompactCount, formatFullDateTime } from '../lib/validation';
import type {
  FeedPost,
  PaymentAccount,
  PayoutRequest,
  PublicUser,
  Reel,
} from '../types/socialx';

type AdminTab = 'earnings' | 'payouts';
type PayoutFilter = 'pending' | 'processing' | 'all';

interface OwnerAdminConsoleModalProps {
  open: boolean;
  posts: FeedPost[];
  reels: Reel[];
  users: PublicUser[];
  onClose: () => void;
  onNotify: (msg: string) => void;
}

interface OwnerStatusResponse {
  configured: boolean;
  source?: string;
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

export function OwnerAdminConsoleModal({
  open,
  posts,
  reels,
  users,
  onClose,
  onNotify,
}: OwnerAdminConsoleModalProps) {
  // Token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('earnings');
  const [payoutFilter, setPayoutFilter] = useState<PayoutFilter>('pending');
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequest[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>([]);
  const [dataError, setDataError] = useState<string | null>(null);

  const [payFormId, setPayFormId] = useState<string | null>(null);
  const [transactionRef, setTransactionRef] = useState('');
  const [rejectFormId, setRejectFormId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const isVerifiedOwner = isPlatformOwnerEmail(
    auth.currentUser?.email,
    auth.currentUser?.emailVerified
  );

  useEffect(() => {
    if (!open || !isVerifiedOwner) return;
    let active = true;
    setAuthError(null);
    setStatusLoading(true);

    async function checkOwnerAuth() {
      try {
        const res = await fetch('/api/owner/status', { cache: 'no-store' });
        if (!res.ok) throw new Error('Unable to reach owner authentication service.');
        const data = (await res.json()) as OwnerStatusResponse;
        if (!active) return;
        setConfigured(Boolean(data.configured));

        if (ownerToken) {
          const sessRes = await fetch('/api/owner/session', {
            headers: { Authorization: `Bearer ${ownerToken}` },
            cache: 'no-store',
          });
          if (!sessRes.ok && active) {
            setOwnerToken(null);
          }
        }
      } catch (err) {
        if (active) {
          setConfigured(null);
          setAuthError(
            err instanceof Error ? err.message : 'Unable to check owner login status.'
          );
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    }

    void checkOwnerAuth();
    return () => {
      active = false;
    };
  }, [open, isVerifiedOwner, ownerToken]);

  useEffect(() => {
    if (!open || !isVerifiedOwner || !ownerToken) {
      setPayoutRequests([]);
      setPaymentAccounts([]);
      setDataError(null);
      return;
    }

    const unsubReq = subscribeAllPayoutRequestsForOwner(
      (items) => {
        setPayoutRequests(items);
        setDataError(null);
      },
      () => {
        setDataError('Could not load payout requests. Check Firestore owner rules.');
      }
    );

    const unsubAcc = subscribeAllPaymentAccountsForOwner(
      (accounts) => setPaymentAccounts(accounts),
      () => setPaymentAccounts([])
    );

    return () => {
      unsubReq();
      unsubAcc();
    };
  }, [open, isVerifiedOwner, ownerToken]);

  const earningsSummary = useMemo(() => {
    const viewsByUser = new Map<string, number>();
    const nameByUser = new Map<string, string>();

    users.forEach((u) => nameByUser.set(u.uid, u.displayName || u.username || u.uid));
    posts.forEach((p) => {
      if (!p.authorId || p.isFeatured) return;
      viewsByUser.set(p.authorId, (viewsByUser.get(p.authorId) || 0) + (p.viewsCount || 0));
      if (p.authorName && !nameByUser.has(p.authorId)) {
        nameByUser.set(p.authorId, p.authorName);
      }
    });
    reels.forEach((r) => {
      if (!r.authorId || r.isFeatured) return;
      viewsByUser.set(r.authorId, (viewsByUser.get(r.authorId) || 0) + (r.viewsCount || 0));
      if (r.authorName && !nameByUser.has(r.authorId)) {
        nameByUser.set(r.authorId, r.authorName);
      }
    });

    const accountMap = new Map<string, PaymentAccount>();
    paymentAccounts.forEach((a) => accountMap.set(a.userId, a));

    const paidByUser = new Map<string, number>();
    const pendingByUser = new Map<string, number>();
    let totalPaidOut = 0;
    let totalPendingPayouts = 0;

    payoutRequests.forEach((req) => {
      if (req.status === 'paid') {
        paidByUser.set(req.userId, (paidByUser.get(req.userId) || 0) + req.amount);
        totalPaidOut += req.amount;
      } else if (req.status === 'pending' || req.status === 'processing') {
        pendingByUser.set(req.userId, (pendingByUser.get(req.userId) || 0) + req.amount);
        totalPendingPayouts += req.amount;
      }
    });

    const allUserIds = new Set<string>();
    viewsByUser.forEach((_v, uid) => allUserIds.add(uid));
    accountMap.forEach((_a, uid) => allUserIds.add(uid));
    payoutRequests.forEach((r) => allUserIds.add(r.userId));

    const rows = Array.from(allUserIds).map((uid) => {
      const views = viewsByUser.get(uid) || 0;
      const split = calculateRevenueSplit(views, RPM_RATE_USD);
      const acct = accountMap.get(uid);
      const paid = Math.round((paidByUser.get(uid) || 0) * 100) / 100;
      const pending = Math.round((pendingByUser.get(uid) || 0) * 100) / 100;
      const acctAvail = typeof acct?.availableBalance === 'number' ? acct.availableBalance : 0;
      const available = Math.max(0, Math.round((Math.max(split.userShare, acctAvail) - paid - pending) * 100) / 100);
      return {
        uid,
        name: nameByUser.get(uid) || acct?.accountHolderName || uid.slice(0, 10),
        views,
        gross: split.grossEarnings,
        commission: split.ownerCommission,
        userShare: split.userShare,
        paid,
        available,
      };
    });

    rows.sort((a, b) => b.gross - a.gross || b.views - a.views);

    const totalViews = rows.reduce((s, r) => s + r.views, 0);
    const totalGross = Math.round(rows.reduce((s, r) => s + r.gross, 0) * 100) / 100;
    const totalCommission = Math.round(rows.reduce((s, r) => s + r.commission, 0) * 100) / 100;
    const totalUserEarnings = Math.round(rows.reduce((s, r) => s + r.userShare, 0) * 100) / 100;
    const platformAvailable = Math.max(
      0,
      Math.round((totalGross - totalPaidOut - totalPendingPayouts) * 100) / 100
    );

    return {
      rows,
      totalViews,
      totalGross,
      totalCommission,
      totalUserEarnings,
      totalPaidOut: Math.round(totalPaidOut * 100) / 100,
      totalPendingPayouts: Math.round(totalPendingPayouts * 100) / 100,
      platformAvailable,
    };
  }, [posts, reels, users, paymentAccounts, payoutRequests]);

  const filteredRequests = useMemo(() => {
    if (payoutFilter === 'all') return payoutRequests;
    return payoutRequests.filter((r) => r.status === payoutFilter);
  }, [payoutRequests, payoutFilter]);

  const historyRequests = useMemo(
    () => payoutRequests.filter((r) => r.status === 'paid' || r.status === 'rejected'),
    [payoutRequests]
  );

  if (!open) return null;

  async function handleOwnerSetup(e: React.FormEvent) {
    e.preventDefault();
    if (authBusy) return;
    setAuthError(null);
    if (passwordInput.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/owner/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: auth.currentUser?.email || '',
          password: passwordInput,
        }),
      });
      const payload = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !payload.token) {
        throw new Error(payload.error || 'Could not set up owner password.');
      }
      setConfigured(true);
      setOwnerToken(payload.token);
      setPasswordInput('');
      setConfirmPasswordInput('');
      onNotify('Owner password configured and session unlocked.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleOwnerLogin(e: React.FormEvent) {
    e.preventDefault();
    if (authBusy) return;
    setAuthError(null);
    if (!passwordInput) {
      setAuthError('Enter your owner password.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: auth.currentUser?.email || '',
          password: passwordInput,
        }),
      });
      const payload = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !payload.token) {
        throw new Error(payload.error || 'Invalid password.');
      }
      setOwnerToken(payload.token);
      setPasswordInput('');
      onNotify('Owner Admin unlocked.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleOwnerLogout() {
    const token = ownerToken;
    setOwnerToken(null);
    setRevealedIds(new Set());
    if (token) {
      try {
        await fetch('/api/owner/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network error on logout; token is already dropped from memory.
      }
    }
    onNotify('Owner Admin locked.');
  }

  function toggleReveal(id: string) {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleApprove(req: PayoutRequest) {
    if (actionBusyId) return;
    setActionBusyId(req.id);
    try {
      await updatePayoutRequestDecision(req, {
        status: 'processing',
        processingNote: PROCESSING_NOTE_TEXT,
      });
      onNotify(`Approved payout for ${req.userName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not approve request.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleMarkPaid(req: PayoutRequest) {
    if (actionBusyId) return;
    const ref = transactionRef.trim();
    if (ref.length < 3) {
      onNotify('Enter a bank transaction reference / UTR number first.');
      return;
    }
    setActionBusyId(req.id);
    try {
      await updatePayoutRequestDecision(req, {
        status: 'paid',
        transactionRef: ref,
        processingNote: 'Paid by platform owner',
      });
      setPayFormId(null);
      setTransactionRef('');
      onNotify(`Marked ${formatUsdAmount(req.amount)} paid to ${req.userName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not mark request paid.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleReject(req: PayoutRequest) {
    if (actionBusyId) return;
    const note = rejectReason.trim() || 'Rejected by platform owner.';
    setActionBusyId(req.id);
    try {
      await updatePayoutRequestDecision(req, {
        status: 'rejected',
        adminNote: note,
        processingNote: 'Request rejected',
      });
      setRejectFormId(null);
      setRejectReason('');
      onNotify(`Rejected payout request for ${req.userName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not reject request.');
    } finally {
      setActionBusyId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Owner Admin Console"
    >
      <div className="w-full h-dvh sm:h-auto sm:max-h-[90dvh] sm:max-w-3xl bg-[#F4F7FB] sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <header className="bg-white border-b border-[#E2E9F3] px-4 py-3 flex items-center justify-between gap-2 shrink-0 pt-safe">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#0A58CA] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-extrabold text-[#0F172A] truncate">
                Owner Admin Console
              </h2>
              <p className="text-[11.5px] text-[#64748B] truncate">
                SocialX Earnings &amp; Payout Control
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {ownerToken && (
              <button
                type="button"
                onClick={() => void handleOwnerLogout()}
                className="h-9 px-3 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[12px] font-bold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Lock</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Owner Admin"
              className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#0F172A] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 pb-safe space-y-4">
          {!isVerifiedOwner ? (
            <div className="bg-white rounded-2xl border border-[#FECACA] p-6 text-center space-y-2">
              <Lock className="w-8 h-8 text-[#DC2626] mx-auto" />
              <h3 className="text-[16px] font-bold text-[#0F172A]">
                Owner access only
              </h3>
              <p className="text-[13px] text-[#475569]">
                Sign in with the verified platform owner account to open earnings and payout controls.
              </p>
            </div>
          ) : !ownerToken ? (
            <div className="max-w-md mx-auto bg-white rounded-2xl border border-[#E2E9F3] p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-[#EFF6FF] text-[#0A58CA] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-[16px] font-bold text-[#0F172A]">
                    {configured === false
                      ? 'Set up owner password'
                      : 'Owner password login'}
                  </h3>
                  <p className="text-[12px] text-[#64748B]">
                    Verified on the server before showing commission or bank data.
                  </p>
                </div>
              </div>

              {statusLoading ? (
                <p className="text-[13px] text-[#64748B] py-4 text-center">
                  Checking owner session...
                </p>
              ) : configured === false ? (
                <form onSubmit={(e) => void handleOwnerSetup(e)} className="space-y-3">
                  <p className="text-[12px] text-[#475569] bg-[#F8FAFC] border border-[#E2E9F3] rounded-xl p-3">
                    Create your initial owner admin password (at least 8 characters). You can also manage this via the server environment secret <span className="font-semibold">OWNER_ADMIN_PASSWORD</span>.
                  </p>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="New owner password (min 8 chars)"
                    autoComplete="new-password"
                    className="w-full h-11 rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0A58CA]"
                  />
                  <input
                    type="password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Confirm owner password"
                    autoComplete="new-password"
                    className="w-full h-11 rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0A58CA]"
                  />
                  {authError && (
                    <p className="text-[12px] font-semibold text-[#DC2626]">{authError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full h-11 rounded-xl bg-[#0A58CA] hover:bg-[#0846A3] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                  >
                    {authBusy ? 'Saving...' : 'Save password & unlock'}
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleOwnerLogin(e)} className="space-y-3">
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter owner password"
                    autoComplete="current-password"
                    className="w-full h-11 rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0A58CA]"
                  />
                  {authError && (
                    <p className="text-[12px] font-semibold text-[#DC2626]">{authError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full h-11 rounded-xl bg-[#0A58CA] hover:bg-[#0846A3] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                  >
                    {authBusy ? 'Verifying...' : 'Unlock Owner Admin'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <>
              {/* Admin Tabs */}
              <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-xl border border-[#E2E9F3]">
                <button
                  type="button"
                  onClick={() => setTab('earnings')}
                  className={`h-10 rounded-lg text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    tab === 'earnings'
                      ? 'bg-[#0A58CA] text-white'
                      : 'text-[#475569] hover:bg-[#F0F2F5]'
                  }`}
                >
                  <CircleDollarSign className="w-4 h-4" />
                  <span>Owner Earnings</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('payouts')}
                  className={`h-10 rounded-lg text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    tab === 'payouts'
                      ? 'bg-[#0A58CA] text-white'
                      : 'text-[#475569] hover:bg-[#F0F2F5]'
                  }`}
                >
                  <Landmark className="w-4 h-4" />
                  <span>Admin Payouts</span>
                  {payoutRequests.filter((r) => r.status === 'pending').length > 0 && (
                    <span className="min-w-[18px] h-4.5 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                      {payoutRequests.filter((r) => r.status === 'pending').length}
                    </span>
                  )}
                </button>
              </div>

              {dataError && (
                <div className="rounded-xl bg-[#FEE2E2] border border-[#FECACA] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#DC2626]">
                  {dataError}
                </div>
              )}

              {tab === 'earnings' ? (
                <div className="space-y-4">
                  {/* Rules Banner */}
                  <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#1E3A8A]">
                    <span className="font-bold">
                      1,000 Views = ${RPM_RATE_USD.toFixed(2)}
                    </span>
                    <span className="font-semibold">
                      Owner {Math.round(OWNER_COMMISSION_RATE * 100)}% · User{' '}
                      {Math.round(USER_SHARE_RATE * 100)}% · Min Payout ${MIN_WITHDRAWAL_USD}
                    </span>
                  </div>

                  {/* KPI Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="bg-white rounded-2xl border border-[#E2E9F3] p-3.5">
                      <p className="text-[11.5px] font-semibold text-[#64748B]">
                        Total Platform Earnings
                      </p>
                      <p className="text-[20px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                        {formatUsdAmount(earningsSummary.totalGross)}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#BFDBFE] p-3.5">
                      <p className="text-[11.5px] font-semibold text-[#0A58CA]">
                        Owner Commission (20%)
                      </p>
                      <p className="text-[20px] font-extrabold text-[#0A58CA] tabular-nums mt-0.5">
                        {formatUsdAmount(earningsSummary.totalCommission)}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#E2E9F3] p-3.5">
                      <p className="text-[11.5px] font-semibold text-[#64748B]">
                        User Earnings (80%)
                      </p>
                      <p className="text-[20px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                        {formatUsdAmount(earningsSummary.totalUserEarnings)}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#E2E9F3] p-3.5">
                      <p className="text-[11.5px] font-semibold text-[#64748B]">
                        Total Commission
                      </p>
                      <p className="text-[20px] font-extrabold text-[#15803D] tabular-nums mt-0.5">
                        {formatUsdAmount(earningsSummary.totalCommission)}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#FDE68A] p-3.5">
                      <p className="text-[11.5px] font-semibold text-[#B45309]">
                        Available Balance
                      </p>
                      <p className="text-[20px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                        {formatUsdAmount(earningsSummary.platformAvailable)}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#E2E9F3] p-3.5">
                      <p className="text-[11.5px] font-semibold text-[#64748B]">
                        Pending Payouts
                      </p>
                      <p className="text-[20px] font-extrabold text-[#D97706] tabular-nums mt-0.5">
                        {formatUsdAmount(earningsSummary.totalPendingPayouts)}
                      </p>
                    </div>
                  </div>

                  {/* All Users Earnings Details */}
                  <section className="bg-white rounded-2xl border border-[#E2E9F3] overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
                      <h3 className="text-[14.5px] font-bold text-[#0F172A] flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#0A58CA]" />
                        All Users Earnings Details
                      </h3>
                      <span className="text-[11.5px] font-semibold text-[#64748B] tabular-nums">
                        {earningsSummary.rows.length} users ·{' '}
                        {formatCompactCount(earningsSummary.totalViews)} views
                      </span>
                    </div>

                    {earningsSummary.rows.length === 0 ? (
                      <p className="p-6 text-center text-[13px] text-[#64748B]">
                        No creator earnings recorded yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[12px]">
                          <thead className="bg-[#F8FAFC] text-[#64748B] font-semibold border-b border-[#E2E9F3]">
                            <tr>
                              <th className="px-3.5 py-2.5">User</th>
                              <th className="px-3 py-2.5 text-right">Views</th>
                              <th className="px-3 py-2.5 text-right">Gross</th>
                              <th className="px-3 py-2.5 text-right">User 80%</th>
                              <th className="px-3 py-2.5 text-right">Comm 20%</th>
                              <th className="px-3 py-2.5 text-right">Paid</th>
                              <th className="px-3.5 py-2.5 text-right">Available</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F1F5F9]">
                            {earningsSummary.rows.map((row) => (
                              <tr key={row.uid} className="hover:bg-[#F8FAFC]">
                                <td className="px-3.5 py-2.5">
                                  <p className="font-bold text-[#0F172A] truncate max-w-[140px]">
                                    {row.name}
                                  </p>
                                  <p className="text-[10.5px] text-[#94A3B8] font-mono truncate max-w-[140px]">
                                    {row.uid}
                                  </p>
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-[#334155]">
                                  {formatCompactCount(row.views)}
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-[#0F172A]">
                                  {formatUsdAmount(row.gross)}
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-[#15803D] font-semibold">
                                  {formatUsdAmount(row.userShare)}
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-[#0A58CA] font-semibold">
                                  {formatUsdAmount(row.commission)}
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-[#64748B]">
                                  {formatUsdAmount(row.paid)}
                                </td>
                                <td className="px-3.5 py-2.5 text-right tabular-nums font-bold text-[#0F172A]">
                                  {formatUsdAmount(row.available)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Filter Pills */}
                  <div className="flex items-center gap-2">
                    {(['pending', 'processing', 'all'] as PayoutFilter[]).map((key) => {
                      const active = payoutFilter === key;
                      const label =
                        key === 'pending'
                          ? 'Pending'
                          : key === 'processing'
                            ? 'Processing'
                            : 'All';
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPayoutFilter(key)}
                          className={`h-8 px-3.5 rounded-lg text-[12.5px] font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#0A58CA] text-white'
                              : 'bg-white border border-[#E2E9F3] text-[#475569] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Payout Queue Cards */}
                  {filteredRequests.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-[#E2E9F3] p-6 text-center text-[13px] text-[#64748B]">
                      No {payoutFilter === 'all' ? '' : payoutFilter} payout requests right now.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredRequests.map((req) => {
                        const meta = getPayoutStatusMeta(req.status);
                        const isRevealed = revealedIds.has(req.id);
                        const isTerminal =
                          req.status === 'paid' || req.status === 'rejected';
                        const isBusy = actionBusyId === req.id;

                        return (
                          <div
                            key={req.id}
                            className="bg-white rounded-2xl border border-[#E2E9F3] p-4 space-y-3 shadow-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[15px] font-bold text-[#0F172A] truncate">
                                  {req.userName}
                                </p>
                                <p className="text-[11px] font-mono text-[#64748B] truncate">
                                  ID: {req.userId}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-[18px] font-extrabold text-[#0F172A] tabular-nums leading-tight">
                                  {formatUsdAmount(req.amount)}
                                </p>
                                <span
                                  className={`inline-block mt-1 px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${meta.classes}`}
                                >
                                  {meta.label}
                                </span>
                              </div>
                            </div>

                            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E9F3] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
                              <div>
                                <p className="text-[#64748B] text-[11px] font-semibold">
                                  Bank Account
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                                    {isRevealed
                                      ? req.bankAccountNumber
                                      : req.bankAccountMasked}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleReveal(req.id)}
                                    aria-label={
                                      isRevealed
                                        ? 'Hide bank account number'
                                        : 'Reveal bank account number'
                                    }
                                    className="text-[#0A58CA] hover:text-[#0846A3] cursor-pointer"
                                  >
                                    {isRevealed ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                                {req.bankName && (
                                  <p className="text-[11px] text-[#64748B]">
                                    {req.bankName} · {req.accountHolderName}
                                  </p>
                                )}
                              </div>

                              <div>
                                <p className="text-[#64748B] text-[11px] font-semibold">
                                  IFSC Code
                                </p>
                                <p className="font-mono font-bold text-[#0F172A] mt-0.5">
                                  {req.ifscCode}
                                </p>
                                <p className="text-[11px] text-[#64748B] tabular-nums">
                                  {toMs(req.createdAt)
                                    ? formatFullDateTime(toMs(req.createdAt))
                                    : 'Just submitted'}
                                </p>
                              </div>
                            </div>

                            {req.transactionRef && (
                              <p className="text-[11.5px] font-semibold text-[#15803D]">
                                Transaction Ref: {req.transactionRef}
                              </p>
                            )}
                            {req.adminNote && (
                              <p className="text-[11.5px] text-[#475569]">
                                Note: {req.adminNote}
                              </p>
                            )}

                            {!isTerminal && (
                              <div className="space-y-2 pt-1">
                                <div className="flex flex-wrap gap-2">
                                  {req.status === 'pending' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleApprove(req)}
                                      className="h-9 px-3.5 rounded-lg bg-[#E8F1FF] hover:bg-[#DBEAFE] text-[#0A58CA] text-[12px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      APPROVE
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setRejectFormId(null);
                                      setPayFormId((prev) =>
                                        prev === req.id ? null : req.id
                                      );
                                      setTransactionRef('');
                                    }}
                                    className="h-9 px-3.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <CircleDollarSign className="w-3.5 h-3.5" />
                                    PAY USER
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setPayFormId(null);
                                      setRejectFormId((prev) =>
                                        prev === req.id ? null : req.id
                                      );
                                      setRejectReason('');
                                    }}
                                    className="h-9 px-3.5 rounded-lg bg-[#FEE2E2] hover:bg-[#FECACA] text-[#DC2626] text-[12px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    REJECT
                                  </button>
                                </div>

                                {payFormId === req.id && (
                                  <div className="rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] p-3 space-y-2">
                                    <input
                                      type="text"
                                      value={transactionRef}
                                      onChange={(e) => setTransactionRef(e.target.value)}
                                      placeholder="Enter bank UTR / transaction reference"
                                      className="w-full h-9 rounded-lg border border-[#86EFAC] bg-white px-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#16A34A]"
                                    />
                                    <div className="flex justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setPayFormId(null)}
                                        className="h-8 px-3 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleMarkPaid(req)}
                                        className="h-8 px-3 rounded-lg bg-[#16A34A] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                      >
                                        {isBusy ? 'Saving...' : 'Confirm Paid'}
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {rejectFormId === req.id && (
                                  <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 space-y-2">
                                    <input
                                      type="text"
                                      value={rejectReason}
                                      onChange={(e) => setRejectReason(e.target.value)}
                                      placeholder="Reason for rejecting (shown to user)"
                                      className="w-full h-9 rounded-lg border border-[#FCA5A5] bg-white px-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#DC2626]"
                                    />
                                    <div className="flex justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setRejectFormId(null)}
                                        className="h-8 px-3 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleReject(req)}
                                        className="h-8 px-3 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                      >
                                        {isBusy ? 'Saving...' : 'Confirm Reject'}
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Payment History */}
                  <section className="bg-white rounded-2xl border border-[#E2E9F3] overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#F1F5F9]">
                      <h3 className="text-[14.5px] font-bold text-[#0F172A]">
                        Payment History
                      </h3>
                    </div>
                    {historyRequests.length === 0 ? (
                      <p className="p-5 text-center text-[12.5px] text-[#64748B]">
                        Completed and rejected payouts will appear here.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#F1F5F9]">
                        {historyRequests.map((req) => {
                          const meta = getPayoutStatusMeta(req.status);
                          return (
                            <div
                              key={req.id}
                              className="px-4 py-3 flex items-center justify-between gap-3 text-[12.5px]"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-[#0F172A] truncate">
                                  {req.userName}{' '}
                                  <span className="font-normal text-[#64748B]">
                                    ({req.bankAccountMasked})
                                  </span>
                                </p>
                                <p className="text-[11px] text-[#64748B] truncate">
                                  {req.transactionRef
                                    ? `Ref: ${req.transactionRef}`
                                    : req.adminNote || 'Processed'}{' '}
                                  ·{' '}
                                  {toMs(req.processedAt || req.updatedAt)
                                    ? formatFullDateTime(
                                        toMs(req.processedAt || req.updatedAt)
                                      )
                                    : ''}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-extrabold text-[#0F172A] tabular-nums">
                                  {formatUsdAmount(req.amount)}
                                </p>
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${meta.classes}`}
                                >
                                  {meta.label}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
