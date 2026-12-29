import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clapperboard,
  FileText,
  Handshake,
  Landmark,
  Plus,
  Shield,
  Sparkles,
  Star,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { FeedPost, PaymentAccount, PublicUser, Reel } from '../types/socialx';
import type { SecurityStatusRecord } from '../types/security';
import type { DashboardRangeKey } from '../lib/creatorDashboardService';
import { subscribeCreatorEarnings } from '../lib/earningsService';
import { auth } from '../lib/firebase';
import { maskPaymentDetails, subscribePaymentAccount } from '../lib/socialxService';
import { formatCompactCount, sanitizePlaceholderPayoutField } from '../lib/validation';
import { EarningsHubView } from './EarningsHubView';
import {
  TaxInformationSetupWizard,
  readTaxSetupSummary,
  type TaxSetupSummary,
} from './TaxInformationSetupWizard';

type MonetiseTab = 'overview' | 'earnings' | 'ways' | 'start';
type MonetiseSubView = 'none' | 'interest' | 'partnership' | 'content' | 'stars' | 'subscriptions';

interface MonetiseState {
  updateDismissed: boolean;
  interestSubmitted: boolean;
  interestCategory: string;
  interestEmail: string;
  partnershipEnabled: boolean;
  starsEnabled: boolean;
}

const DEFAULT_STATE: MonetiseState = {
  updateDismissed: false,
  interestSubmitted: false,
  interestCategory: 'Digital creator',
  interestEmail: '',
  partnershipEnabled: false,
  starsEnabled: false,
};

const CONTENT_CATEGORIES = [
  'Digital creator',
  'Entertainment & Reels',
  'Education & Tech',
  'Lifestyle & Travel',
  'Gaming',
  'Food & Cooking',
  'Music & Arts',
];

function getStorageKey(uid: string): string {
  return `socialx_monetise_${uid}`;
}

function readMonetiseState(uid: string): MonetiseState {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<MonetiseState>;
    return {
      updateDismissed: Boolean(parsed.updateDismissed),
      interestSubmitted: Boolean(parsed.interestSubmitted),
      interestCategory:
        typeof parsed.interestCategory === 'string'
          ? parsed.interestCategory
          : DEFAULT_STATE.interestCategory,
      interestEmail:
        typeof parsed.interestEmail === 'string' ? parsed.interestEmail : '',
      partnershipEnabled: Boolean(parsed.partnershipEnabled),
      starsEnabled: Boolean(parsed.starsEnabled),
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function writeMonetiseState(uid: string, state: MonetiseState): void {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

interface MonetiseModalProps {
  open: boolean;
  currentUser: PublicUser | null;
  myReels: Reel[];
  myPosts: FeedPost[];
  securityStatus?: SecurityStatusRecord | null;
  selectedRange?: DashboardRangeKey;
  onChangeRange?: (range: DashboardRangeKey) => void;
  onClose: () => void;
  onCreateContent: () => void;
  onOpenPaymentAccount?: () => void;
  onOpenPayouts?: () => void;
  onOpenSecurity?: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export function MonetiseModal({
  open,
  currentUser,
  myReels,
  myPosts,
  securityStatus,
  selectedRange,
  onChangeRange,
  onClose,
  onCreateContent,
  onOpenPaymentAccount,
  onOpenPayouts,
  onOpenSecurity,
  onRequireAuth,
  onNotify,
}: MonetiseModalProps) {
  const [activeTab, setActiveTab] = useState<MonetiseTab>('overview');
  const [localRange, setLocalRange] = useState<DashboardRangeKey>('30d');
  const [subView, setSubView] = useState<MonetiseSubView>('none');
  const [state, setState] = useState<MonetiseState>(DEFAULT_STATE);
  const [formEmail, setFormEmail] = useState('');
  const [formCategory, setFormCategory] = useState('Digital creator');
  const [paymentAccount, setPaymentAccount] = useState<PaymentAccount | null>(null);
  const [earningsBalance, setEarningsBalance] = useState(0);
  const [dismissedUpdateIds, setDismissedUpdateIds] = useState<Set<string>>(new Set());
  const [showTaxWizard, setShowTaxWizard] = useState(false);
  const [taxSummary, setTaxSummary] = useState<TaxSetupSummary>(() =>
    readTaxSetupSummary(currentUser?.uid)
  );

  const effectiveRange = selectedRange ?? localRange;
  const handleRangeChange = (next: DashboardRangeKey) => {
    setLocalRange(next);
    onChangeRange?.(next);
  };

  const authUid = auth.currentUser?.uid ?? null;
  const isAuthenticatedOwner = Boolean(
    currentUser && authUid && authUid === currentUser.uid
  );

  useEffect(() => {
    if (!open || !isAuthenticatedOwner || !currentUser?.uid) {
      setPaymentAccount(null);
      setEarningsBalance(0);
      return;
    }
    const unsubPay = subscribePaymentAccount(
      currentUser.uid,
      setPaymentAccount,
      () => setPaymentAccount(null)
    );
    const unsubEarn = subscribeCreatorEarnings(currentUser.uid, (record) => {
      setEarningsBalance(record.balance ?? 0);
    });
    return () => {
      unsubPay();
      unsubEarn();
    };
  }, [open, isAuthenticatedOwner, currentUser?.uid]);

  useEffect(() => {
    if (!open) return;
    setActiveTab('overview');
    setSubView('none');
    setShowTaxWizard(false);
    setDismissedUpdateIds(new Set());
    setTaxSummary(readTaxSetupSummary(currentUser?.uid));
    if (currentUser) {
      const loaded = readMonetiseState(currentUser.uid);
      setState(loaded);
      setFormEmail(loaded.interestEmail || '');
      setFormCategory(loaded.interestCategory || 'Digital creator');
    } else {
      setState(DEFAULT_STATE);
    }
  }, [open, currentUser]);

  const metrics = useMemo(() => {
    const followers = Math.max(0, currentUser?.followersCount ?? 0);
    const reelsCount = myReels.length;
    const postsCount = myPosts.length;
    const totalContent = reelsCount + postsCount;
    const totalLikes =
      myReels.reduce((s, r) => s + (r.likesCount || 0), 0) +
      myPosts.reduce((s, p) => s + (p.likesCount || 0), 0);

    // 3 real criteria for Subscriptions
    const critProfileReady = Boolean(currentUser?.photoURL && currentUser?.displayName);
    const critFollowers = followers >= 500;
    const critContent = totalContent >= 5;
    const subscriptionCriteriaMet =
      (critProfileReady ? 1 : 0) + (critFollowers ? 1 : 0) + (critContent ? 1 : 0);

    return {
      followers,
      reelsCount,
      postsCount,
      totalContent,
      totalLikes,
      critProfileReady,
      critFollowers,
      critContent,
      subscriptionCriteriaMet,
      starsFollowersTarget: 500,
      contentFollowersTarget: 1000,
    };
  }, [currentUser, myReels, myPosts]);

  if (!open) return null;

  function persist(next: MonetiseState) {
    setState(next);
    if (currentUser) {
      writeMonetiseState(currentUser.uid, next);
    }
  }

  function handleDismissUpdate() {
    persist({ ...state, updateDismissed: true });
    onNotify('Update dismissed — tap See all to view again');
  }

  function handleRestoreUpdate() {
    persist({ ...state, updateDismissed: false });
  }

  function handleSubmitInterest(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const cleanEmail = formEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      onNotify('Please enter a valid contact email');
      return;
    }
    persist({
      ...state,
      interestSubmitted: true,
      interestEmail: cleanEmail,
      interestCategory: formCategory,
    });
    onNotify('Interest form submitted for review');
    setSubView('none');
  }

  function handleBack() {
    if (subView !== 'none') {
      setSubView('none');
      return;
    }
    if (activeTab !== 'overview') {
      setActiveTab('overview');
      return;
    }
    onClose();
  }

  const nowDate = new Date();
  const monthLabel = nowDate.toLocaleString('en-US', { month: 'long' });
  const earningsPeriodLabel = `1 ${monthLabel}-${nowDate.getDate()}`;
  const formattedBalance = `$${Math.max(0, earningsBalance).toFixed(2)}`;
  const remainingToMin = `$${Math.max(0, 25 - earningsBalance).toFixed(2)}`;
  const payoutProgressPct = Math.max(0, Math.min(100, (earningsBalance / 25) * 100));
  const updateCards = [
    {
      id: 'reels',
      title: 'Turn ideas into reels',
      body: 'Create, edit and share vertical reels straight from your phone on SocialX.',
      icon: Users,
    },
    {
      id: 'privacy',
      title: 'Private payout security',
      body: 'Only you can see your balance, payout bank details and withdrawal history.',
      icon: Shield,
    },
    {
      id: 'rpm',
      title: 'Earn $0.20 per 1,000 views',
      body: 'Publish original reels and vlogs to grow your approximate earnings.',
      icon: Sparkles,
    },
  ].filter((c) => !dismissedUpdateIds.has(c.id));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/35 sm:flex sm:items-center sm:justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Monetise"
    >
      <div className="relative h-full w-full sm:h-auto sm:max-h-[90vh] sm:max-w-[460px] bg-white sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar — Clean white for Monetise overview, vivid cobalt blue for Private Earnings */}
        <header
          className={`px-3 py-2.5 min-h-[56px] flex items-center justify-between gap-2 shrink-0 ${
            subView === 'none' && activeTab === 'earnings'
              ? 'bg-gradient-to-r from-[#0A4FD6] via-[#0B63F6] to-[#0057E7] text-white shadow-xs'
              : 'bg-white text-[#050505] border-b border-[#F0F2F5]'
          }`}
        >
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              subView === 'none' && activeTab === 'earnings'
                ? 'hover:bg-white/15 text-white'
                : 'hover:bg-[#F0F2F5] text-[#050505]'
            }`}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <div className="text-center min-w-0 flex-1">
            {subView === 'none' && activeTab === 'earnings' && (
              <p className="text-[10.5px] font-bold uppercase tracking-widest text-white/80 leading-none mb-0.5">
                SocialX
              </p>
            )}
            <h1
              className={`text-[18px] font-bold tracking-tight leading-tight truncate ${
                subView === 'none' && activeTab === 'earnings' ? 'text-white' : 'text-[#050505]'
              }`}
            >
              {subView === 'interest'
                ? 'Interest form'
                : subView === 'partnership'
                  ? 'Partnership ads'
                  : subView === 'content'
                    ? 'Content monetisation'
                    : subView === 'stars'
                      ? 'Stars'
                      : subView === 'subscriptions'
                        ? 'Subscriptions'
                        : activeTab === 'earnings'
                          ? 'Earnings'
                          : 'Monetise'}
            </h1>
            {subView === 'none' && activeTab === 'earnings' && (
              <p className="text-[11.5px] text-white/85 leading-tight truncate mt-0.5">
                Track your earnings and manage payouts.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateContent();
            }}
            aria-label="Create content"
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              subView === 'none' && activeTab === 'earnings'
                ? 'hover:bg-white/15 text-white'
                : 'hover:bg-[#F0F2F5] text-[#050505]'
            }`}
          >
            <Plus className="w-6 h-6" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-8 bg-white">
          {subView === 'none' && (
            <>
              {/* Private notice inside detailed Earnings view */}
              {activeTab === 'earnings' && (
                <div className="pt-3 pb-1 flex items-center">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] text-[12px] font-semibold text-[#475569]">
                    <span aria-hidden="true">🔒</span>
                    <span>Only you can see this.</span>
                  </span>
                </div>
              )}

              {/* Pill Tabs shown only inside sub-tabs (not on clean Monetise overview) */}
              {activeTab !== 'overview' && (
                <div className="flex items-center gap-2 pt-2.5 pb-4 border-b border-[#F1F5F9] overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setActiveTab('overview')}
                    className="px-4 h-9 rounded-full text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer bg-transparent text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    Overview
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('earnings')}
                    className={`px-4 h-9 rounded-full text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      activeTab === 'earnings'
                        ? 'bg-[#0066FF] text-white shadow-xs'
                        : 'bg-transparent text-[#0F172A] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    Earnings
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ways')}
                    className={`px-4 h-9 rounded-full text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      activeTab === 'ways'
                        ? 'bg-[#0066FF] text-white shadow-xs'
                        : 'bg-transparent text-[#0F172A] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    Ways to earn
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('start')}
                    className={`px-4 h-9 rounded-full text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      activeTab === 'start'
                        ? 'bg-[#0066FF] text-white shadow-xs'
                        : 'bg-transparent text-[#0F172A] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    Where to start
                  </button>
                </div>
              )}

              {activeTab === 'overview' ? (
                <div className="pt-4 space-y-6">
                  {/* Approximate earnings */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
                        Approximate earnings
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('earnings')}
                        className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                      >
                        See all
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('earnings')}
                      className="w-full rounded-2xl border border-[#E4E6EB] bg-white p-4 text-left space-y-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <p className="text-[13px] font-medium text-[#65676B]">
                        {earningsPeriodLabel}
                      </p>
                      <p className="text-[26px] font-extrabold text-[#050505] leading-none tabular-nums">
                        {formattedBalance}
                      </p>
                      <div className="h-2 rounded-full bg-[#D8DADF] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#1877F2] transition-all"
                          style={{ width: `${payoutProgressPct}%` }}
                        />
                      </div>
                      <p className="text-[13px] text-[#65676B] tabular-nums">
                        {remainingToMin} to payout minimum
                      </p>
                    </button>
                  </section>

                  {/* Tax Information Setup Card */}
                  <section className="space-y-2.5">
                    <div className="rounded-2xl border border-[#C9DDFB] bg-gradient-to-r from-[#F0F6FF] via-white to-[#FFF9E8] p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-[#EBF3FF] text-[#1877F2] flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[16px] font-bold text-[#050505] leading-snug">
                              Tax Information Setup
                            </p>
                            <p className="text-[12.5px] text-[#65676B] leading-snug mt-0.5">
                              {taxSummary.status === 'submitted'
                                ? `${taxSummary.taxCountry || 'Country saved'}${taxSummary.maskedTin ? ` · TIN ${taxSummary.maskedTin}` : ''}`
                                : 'Complete tax permission, TIN details, certification & signature.'}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                            taxSummary.status === 'submitted'
                              ? 'bg-emerald-50 text-emerald-700'
                              : taxSummary.status === 'draft'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-[#F0F2F5] text-[#65676B]'
                          }`}
                        >
                          {taxSummary.status === 'submitted'
                            ? 'Submitted ✓'
                            : taxSummary.status === 'draft'
                              ? 'In progress'
                              : 'Not started'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowTaxWizard(true)}
                        className="w-full h-10 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[14px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>
                          {taxSummary.status === 'submitted'
                            ? 'View / Edit'
                            : taxSummary.status === 'draft'
                              ? 'Continue'
                              : 'Start setup'}
                        </span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </section>

                  {/* Updates horizontal carousel */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
                        Updates
                      </h2>
                      <button
                        type="button"
                        onClick={() => setDismissedUpdateIds(new Set())}
                        className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                      >
                        See all
                      </button>
                    </div>

                    {updateCards.length > 0 ? (
                      <div className="flex gap-3 overflow-x-auto pb-1 -mx-4 px-4 no-scrollbar">
                        {updateCards.map((item) => {
                          const Icon = item.icon;
                          return (
                            <div
                              key={item.id}
                              className="w-[82%] shrink-0 rounded-2xl border border-[#E4E6EB] bg-white p-4 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <Icon className="w-6 h-6 text-[#050505] stroke-[1.8]" />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDismissedUpdateIds((prev) => {
                                      const next = new Set(prev);
                                      next.add(item.id);
                                      return next;
                                    })
                                  }
                                  aria-label="Dismiss update"
                                  className="w-7 h-7 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] flex items-center justify-center text-[#050505] cursor-pointer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                              <p className="text-[16px] font-bold text-[#050505] leading-snug">
                                {item.title}
                              </p>
                              <p className="text-[13.5px] text-[#65676B] leading-snug">
                                {item.body}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-[#E4E6EB] bg-[#F8FAFC] p-4 text-center text-[13px] text-[#65676B]">
                        All caught up! Tap{' '}
                        <button
                          type="button"
                          onClick={() => setDismissedUpdateIds(new Set())}
                          className="text-[#1877F2] font-semibold cursor-pointer hover:underline"
                        >
                          See all
                        </button>{' '}
                        to view updates.
                      </div>
                    )}
                  </section>

                  {/* Your programmes */}
                  <section className="space-y-3">
                    <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
                      Your programmes
                    </h2>

                    {/* Stars card */}
                    <div className="rounded-2xl border border-[#E4E6EB] bg-white p-4 space-y-3">
                      <button
                        type="button"
                        onClick={() => setSubView('stars')}
                        className="w-full flex items-center justify-between text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <Star className="w-5.5 h-5.5 text-[#050505] stroke-[1.9]" />
                          <span className="text-[17px] font-semibold text-[#050505]">
                            Stars
                          </span>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#65676B]" />
                      </button>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-[#F5F6F7] px-3.5 py-3">
                          <p className="text-[17px] font-bold text-[#050505] tabular-nums">
                            {formattedBalance}
                          </p>
                          <p className="text-[12.5px] text-[#65676B] leading-snug mt-0.5">
                            Approximate earnings
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#F5F6F7] px-3.5 py-3">
                          <p className="text-[17px] font-bold text-[#050505] tabular-nums">
                            0
                          </p>
                          <p className="text-[12.5px] text-[#65676B] leading-snug mt-0.5">
                            Stars received
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Partnership ads card */}
                    <div className="rounded-2xl border border-[#E4E6EB] bg-white p-4 space-y-3">
                      <button
                        type="button"
                        onClick={() => setSubView('partnership')}
                        className="w-full flex items-center justify-between text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <Handshake className="w-5.5 h-5.5 text-[#050505] stroke-[1.9]" />
                          <span className="text-[17px] font-semibold text-[#050505]">
                            Partnership ads
                          </span>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#65676B]" />
                      </button>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-[#F5F6F7] px-3.5 py-3">
                          <p className="text-[17px] font-bold text-[#050505] tabular-nums">
                            0
                          </p>
                          <p className="text-[12.5px] text-[#65676B] leading-snug mt-0.5">
                            Creator requests
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#F5F6F7] px-3.5 py-3">
                          <p className="text-[17px] font-bold text-[#050505] tabular-nums">
                            0
                          </p>
                          <p className="text-[12.5px] text-[#65676B] leading-snug mt-0.5">
                            Active partner ads
                          </p>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Not yet available */}
                  <section className="space-y-3">
                    <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
                      Not yet available
                    </h2>

                    <div className="rounded-2xl border border-[#E4E6EB] bg-white divide-y divide-[#F0F2F5]">
                      <button
                        type="button"
                        onClick={() => setSubView('content')}
                        className="w-full p-4 flex items-start gap-3 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <Clapperboard className="w-5.5 h-5.5 text-[#050505] stroke-[1.9] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[16.5px] font-semibold text-[#050505]">
                            Content monetisation
                          </p>
                          <p className="text-[13.5px] text-[#1C1E21] leading-snug mt-0.5">
                            Earn money from SocialX for all of your well-performing, eligible content.
                          </p>
                          <p className="text-[12.5px] text-[#65676B] mt-1">
                            {state.interestSubmitted ? 'Interest submitted' : 'Invitation only'}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0 mt-1" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setSubView('subscriptions')}
                        className="w-full p-4 flex items-start gap-3 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <Shield className="w-5.5 h-5.5 text-[#050505] stroke-[1.9] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[16.5px] font-semibold text-[#050505]">
                            Subscriptions
                          </p>
                          <p className="text-[13.5px] text-[#1C1E21] leading-snug mt-0.5">
                            Generate income monthly with exclusive content.
                          </p>
                          <p className="text-[12.5px] text-[#65676B] mt-1 tabular-nums">
                            {metrics.subscriptionCriteriaMet} of 3 criteria met
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0 mt-1" />
                      </button>
                    </div>
                  </section>

                  {/* Compact Private Payout Access Row */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('earnings')}
                    className="w-full rounded-2xl border border-[#E4E6EB] bg-[#F8FAFC] hover:bg-[#F0F2F5] px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer"
                  >
                    <Landmark className="w-5 h-5 text-[#1877F2] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold text-[#050505]">
                        Earnings & Payout settings
                      </p>
                      <p className="text-[12px] text-[#65676B]">
                        🔒 Only you can see this.
                      </p>
                    </div>
                    <ChevronRight className="w-4.5 h-4.5 text-[#65676B] shrink-0" />
                  </button>
                </div>
              ) : activeTab === 'earnings' ? (
                <EarningsHubView
                  currentUser={currentUser}
                  paymentAccount={paymentAccount}
                  securityStatus={securityStatus}
                  range={effectiveRange}
                  onChangeRange={handleRangeChange}
                  onOpenPayouts={
                    onOpenPayouts
                      ? () => {
                          onClose();
                          onOpenPayouts();
                        }
                      : undefined
                  }
                  onOpenPaymentAccount={
                    onOpenPaymentAccount
                      ? () => {
                          onClose();
                          onOpenPaymentAccount();
                        }
                      : undefined
                  }
                  onOpenSecurity={
                    onOpenSecurity
                      ? () => {
                          onClose();
                          onOpenSecurity();
                        }
                      : undefined
                  }
                  onRequireAuth={onRequireAuth}
                  onNotify={onNotify}
                />
              ) : activeTab === 'ways' ? (
                <div className="space-y-6">
                  {/* Updates Section */}
                  <section className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[20px] font-bold text-[#0F172A]">Updates</h2>
                      <button
                        type="button"
                        onClick={handleRestoreUpdate}
                        className="text-[15px] font-semibold text-[#0066FF] hover:underline cursor-pointer"
                      >
                        See all
                      </button>
                    </div>

                    {!state.updateDismissed ? (
                      <div className="p-[1.5px] rounded-2xl bg-gradient-to-r from-[#87B9FF] via-[#DCE7F7] to-[#F3D58D] shadow-xs">
                        <div className="relative rounded-[14.5px] bg-gradient-to-r from-[#E4F0FF] via-[#F7FAFE] to-[#FFF4D1] p-4">
                          <div className="flex items-start justify-between gap-2 mb-2.5">
                            <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#FDE047] via-[#FACC15] to-[#EAB308] border border-[#CA8A04]/40 flex items-center justify-center text-[#854D0E] shadow-xs">
                              <CircleDollarSign className="w-5.5 h-5.5 stroke-[2]" />
                            </span>
                            <button
                              type="button"
                              onClick={handleDismissUpdate}
                              aria-label="Dismiss update"
                              className="w-8 h-8 -mt-0.5 -mr-0.5 rounded-full bg-[#E5E7EB]/90 hover:bg-[#D1D5DB] flex items-center justify-center text-[#1F2937] transition-colors cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSubView('interest')}
                            className="w-full text-left cursor-pointer"
                          >
                            <h3 className="text-[17px] font-bold text-[#0F172A] leading-snug">
                              {state.interestSubmitted
                                ? 'Content monetisation interest submitted'
                                : 'Submit your interest form for content monetisation'}
                            </h3>
                            <p className="text-[14.5px] text-[#374151] leading-[1.45] mt-1">
                              {state.interestSubmitted
                                ? 'Thanks for submitting! We will notify you once your SocialX creator account becomes eligible.'
                                : "We'll review your interest form and notify you when you're eligible to earn on SocialX through content monetisation."}
                            </p>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-[#93C5FD] bg-gradient-to-r from-[#E4F0FF]/60 to-[#FFF4D1]/60 p-4 text-center">
                        <p className="text-sm text-[#374151]">
                          All caught up! Tap{' '}
                          <button
                            type="button"
                            onClick={handleRestoreUpdate}
                            className="text-[#0066FF] font-semibold cursor-pointer hover:underline"
                          >
                            See all
                          </button>{' '}
                          to view updates.
                        </p>
                      </div>
                    )}
                  </section>

                  {/* Monetisation programmes Section */}
                  <section className="space-y-1.5">
                    <h2 className="text-[20px] font-bold text-[#0F172A] pb-1">
                      Monetisation programmes
                    </h2>

                    <div className="bg-white divide-y divide-[#E9EDF2]">
                      {/* Partnership ads */}
                      <button
                        type="button"
                        onClick={() => setSubView('partnership')}
                        className="w-full py-3.5 px-1 flex items-center gap-3.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <span className="w-9 h-9 rounded-xl bg-[#FFF1E6] text-[#EA580C] flex items-center justify-center shrink-0 self-start mt-0.5">
                          <Handshake className="w-5.5 h-5.5 stroke-[2]" />
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[16.5px] font-semibold text-[#0F172A]">Partnership ads</p>
                          <p className="text-[14px] text-[#5F6368] leading-snug mt-0.5">
                            View and manage your partner permissions.
                          </p>
                          <p className="text-[13.5px] mt-1 font-semibold text-[#15803D]">
                            {state.partnershipEnabled ? 'Active' : 'Ready to set up'}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#6B7280] shrink-0" />
                      </button>

                      {/* Content monetisation */}
                      <button
                        type="button"
                        onClick={() => setSubView('content')}
                        className="w-full py-3.5 px-1 flex items-center gap-3.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <span className="w-9 h-9 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center shrink-0 self-start mt-0.5">
                          <Clapperboard className="w-5.5 h-5.5 stroke-[2]" />
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[16.5px] font-semibold text-[#0F172A]">
                            Content monetisation
                          </p>
                          <p className="text-[14px] text-[#5F6368] leading-snug mt-0.5">
                            Earn money from SocialX on well-performing content.
                          </p>
                          <p
                            className={`text-[13.5px] mt-1 font-semibold ${
                              state.interestSubmitted ? 'text-[#0066FF]' : 'text-[#D97706]'
                            }`}
                          >
                            {state.interestSubmitted ? 'Interest submitted' : 'Invitation only'}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#6B7280] shrink-0" />
                      </button>

                      {/* Stars */}
                      <button
                        type="button"
                        onClick={() => setSubView('stars')}
                        className="w-full py-3.5 px-1 flex items-center gap-3.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <span className="w-9 h-9 rounded-xl bg-[#FEF9C3] text-[#EAB308] flex items-center justify-center shrink-0 self-start mt-0.5">
                          <Star className="w-5.5 h-5.5 fill-[#FACC15] stroke-[1.8]" />
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[16.5px] font-semibold text-[#0F172A]">Stars</p>
                          <p className="text-[14px] text-[#5F6368] leading-snug mt-0.5">
                            Let your audience support you by sending stars and gifts.
                          </p>
                          {state.starsEnabled && (
                            <p className="text-[13.5px] mt-1 font-semibold text-[#15803D]">
                              Enabled
                            </p>
                          )}
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#6B7280] shrink-0" />
                      </button>

                      {/* Subscriptions */}
                      <button
                        type="button"
                        onClick={() => setSubView('subscriptions')}
                        className="w-full py-3.5 px-1 flex items-center gap-3.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <span className="relative w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0 self-start mt-0.5">
                          <Shield className="w-5.5 h-5.5 fill-[#38BDF8]/30 stroke-[1.9]" />
                          <span className="absolute text-[9px] font-bold text-[#EAB308]">★</span>
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[16.5px] font-semibold text-[#0F172A]">Subscriptions</p>
                          <p className="text-[14px] text-[#5F6368] leading-snug mt-0.5">
                            Let your audience support your work with monthly payments.
                          </p>
                          <p className="text-[13.5px] mt-1 text-[#15803D] font-semibold tabular-nums">
                            {metrics.subscriptionCriteriaMet} of 3 criteria met
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#6B7280] shrink-0" />
                      </button>

                    </div>
                  </section>

                  {/* Payment Account Section directly below Monetise (Strictly Owner-Only) */}
                  {onOpenPaymentAccount && isAuthenticatedOwner && (
                    <section className="space-y-2.5 pt-1">
                      <h2 className="text-[20px] font-bold text-[#111827]">Payment Account</h2>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPaymentAccount();
                        }}
                        className="w-full rounded-2xl border border-[#C9DDFB] bg-gradient-to-r from-[#E8F1FF]/55 via-white to-[#FFF6DC]/55 hover:brightness-[0.98] p-4 text-left transition-all cursor-pointer space-y-3 shadow-xs"
                      >
                        <div className="flex items-start gap-3">
                          <Wallet className="w-6 h-6 text-[#050505] shrink-0 mt-0.5 stroke-[1.75]" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[16px] font-bold text-[#050505]">
                                Payout settings
                              </p>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  paymentAccount?.status === 'verified'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : paymentAccount?.status === 'pending_verification'
                                      ? 'bg-amber-50 text-amber-700'
                                      : 'bg-[#F0F2F5] text-[#65676B]'
                                }`}
                              >
                                {paymentAccount?.status === 'verified'
                                  ? 'Verified'
                                  : paymentAccount?.status === 'pending_verification'
                                    ? 'Pending verification'
                                    : paymentAccount?.status === 'paused'
                                      ? 'Paused'
                                      : 'Not set'}
                              </span>
                            </div>
                            <p className="text-[13.5px] text-[#65676B] leading-snug mt-0.5">
                              {(() => {
                                if (!paymentAccount) {
                                  return 'Add bank account details and view payout status.';
                                }
                                const cleanedDetail = sanitizePlaceholderPayoutField(
                                  paymentAccount.bankAccountDetails ||
                                    paymentAccount.paymentDetails ||
                                    ''
                                );
                                return cleanedDetail
                                  ? `Bank Transfer · ${maskPaymentDetails(cleanedDetail)}`
                                  : 'Bank Transfer';
                              })()}
                            </p>
                          </div>
                          <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0 mt-0.5" />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[#F0F2F5]">
                          <div className="rounded-xl bg-[#F5F6F8] px-3 py-2">
                            <p className="text-[11px] font-medium text-[#65676B]">Total Earnings</p>
                            <p className="text-[15px] font-bold text-[#050505] tabular-nums">
                              ${Number(paymentAccount?.totalEarnings ?? paymentAccount?.earningsBalance ?? 0).toFixed(2)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#F5F6F8] px-3 py-2">
                            <p className="text-[11px] font-medium text-[#65676B]">Available Balance</p>
                            <p className="text-[15px] font-bold text-[#050505] tabular-nums">
                              ${Number(paymentAccount?.availableBalance ?? paymentAccount?.earningsBalance ?? 0).toFixed(2)}
                            </p>
                          </div>
                        </div>
                      </button>

                      {onOpenPayouts && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPayouts();
                          }}
                          className="w-full rounded-2xl border border-[#D8DCE3] bg-white hover:bg-[#F7F8FA] px-4 py-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer"
                        >
                          <Landmark className="w-5.5 h-5.5 text-[#050505] stroke-[1.75] shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-[15px] font-semibold text-[#050505]">
                              Payouts &amp; Tax Forms
                            </p>
                            <p className="text-[12.5px] text-[#65676B]">
                              Overview, transactions, payout method &amp; tax info
                            </p>
                          </div>
                          <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
                        </button>
                      )}
                    </section>
                  )}
                </div>
              ) : (
                /* Where to start tab */
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-2xl bg-gradient-to-br from-[#E8F1FF] to-white border border-[#C9DDFB]/70 p-3 text-center">
                      <p className="text-lg font-bold text-[#111827] tabular-nums">
                        {formatCompactCount(metrics.followers)}
                      </p>
                      <p className="text-[11px] text-[#5F6368] font-medium">Followers</p>
                    </div>
                    <div className="rounded-2xl bg-gradient-to-br from-[#E8F1FF] to-white border border-[#C9DDFB]/70 p-3 text-center">
                      <p className="text-lg font-bold text-[#0B4FD6] tabular-nums">
                        {metrics.reelsCount}
                      </p>
                      <p className="text-[11px] text-[#5F6368] font-medium">Reels</p>
                    </div>
                    <div className="rounded-2xl bg-gradient-to-br from-[#FFF6DC] to-white border border-[#F3DC9B]/70 p-3 text-center">
                      <p className="text-lg font-bold text-[#111827] tabular-nums">
                        {formatCompactCount(metrics.totalLikes)}
                      </p>
                      <p className="text-[11px] text-[#5F6368] font-medium">Likes</p>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-[#E5E7EB] divide-y divide-[#EEF1F5] overflow-hidden shadow-xs">
                    <div className="p-4 flex items-start gap-3">
                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          metrics.critProfileReady ? 'text-[#16A34A]' : 'text-[#BCC0C4]'
                        }`}
                      />
                      <div>
                        <p className="text-[15px] font-semibold text-[#111827]">
                          Complete your creator profile
                        </p>
                        <p className="text-xs text-[#5F6368] mt-0.5">
                          Add a clear display name and profile picture so people recognize you.
                        </p>
                      </div>
                    </div>
                    <div className="p-4 flex items-start gap-3">
                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          metrics.totalContent >= 5 ? 'text-[#16A34A]' : 'text-[#BCC0C4]'
                        }`}
                      />
                      <div className="flex-1">
                        <p className="text-[15px] font-semibold text-[#111827]">
                          Publish 5 original Reels or posts
                        </p>
                        <p className="text-xs text-[#16A34A] font-medium mt-0.5 tabular-nums">
                          {Math.min(metrics.totalContent, 5)} of 5 published
                        </p>
                        <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden mt-2">
                          <div
                            className="h-full bg-[#0B4FD6] rounded-full transition-all"
                            style={{ width: `${Math.min(100, (metrics.totalContent / 5) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="p-4 flex items-start gap-3">
                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          metrics.followers >= 500 ? 'text-[#16A34A]' : 'text-[#BCC0C4]'
                        }`}
                      />
                      <div className="flex-1">
                        <p className="text-[15px] font-semibold text-[#111827]">
                          Reach 500 followers
                        </p>
                        <p className="text-xs text-[#16A34A] font-medium mt-0.5 tabular-nums">
                          {formatCompactCount(metrics.followers)} of 500 followers
                        </p>
                        <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden mt-2">
                          <div
                            className="h-full bg-[#0B4FD6] rounded-full transition-all"
                            style={{ width: `${Math.min(100, (metrics.followers / 500) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onCreateContent();
                    }}
                    className="w-full h-11 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-[15px] font-semibold cursor-pointer shadow-xs"
                  >
                    Create a Reel
                  </button>
                </div>
              )}
            </>
          )}

          {subView === 'interest' && (
            <form onSubmit={handleSubmitInterest} className="space-y-4 pt-3">
              <div className="rounded-2xl border border-[#C9DDFB] bg-gradient-to-r from-[#E8F1FF] via-[#F4F5F0] to-[#FFF6DC] p-4 space-y-1">
                <p className="text-[15px] font-bold text-[#111827]">
                  Content monetisation interest form
                </p>
                <p className="text-xs text-[#374151] leading-relaxed">
                  Share your email and content category so we can notify you when your profile is invited.
                </p>
              </div>

              <div className="rounded-2xl border border-[#D8DCE3] divide-y divide-[#E4E6EB] overflow-hidden">
                <div className="px-4 py-3">
                  <label htmlFor="monetise-email" className="text-xs text-[#65676B] block mb-1">
                    Contact email
                  </label>
                  <input
                    id="monetise-email"
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full text-[15px] text-[#050505] bg-transparent focus:outline-none"
                  />
                </div>
                <div className="px-4 py-3">
                  <label htmlFor="monetise-cat" className="text-xs text-[#65676B] block mb-1">
                    Content category
                  </label>
                  <select
                    id="monetise-cat"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full text-[15px] font-medium text-[#050505] bg-transparent focus:outline-none cursor-pointer"
                  >
                    {CONTENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-[15px] font-semibold cursor-pointer"
              >
                {state.interestSubmitted ? 'Update interest form' : 'Submit interest form'}
              </button>
            </form>
          )}

          {subView === 'partnership' && (
            <div className="space-y-4 pt-2">
              <div className="rounded-2xl border border-[#D8DCE3] p-4 space-y-2">
                <div className="flex items-center gap-3">
                  <Handshake className="w-7 h-7 text-[#1877F2]" />
                  <div>
                    <h3 className="text-[16px] font-bold text-[#050505]">Partner permissions</h3>
                    <p className="text-xs text-[#65676B]">
                      Allow trusted brand partners to promote your Reels & posts.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !state.partnershipEnabled;
                    persist({ ...state, partnershipEnabled: next });
                    onNotify(next ? 'Partnership ads enabled' : 'Partnership ads turned off');
                  }}
                  className={`mt-3 w-full h-11 rounded-full text-[15px] font-semibold cursor-pointer transition-colors ${
                    state.partnershipEnabled
                      ? 'bg-[#E5E7EB] text-[#111827] hover:bg-[#D1D5DB]'
                      : 'bg-[#0B4FD6] text-white hover:bg-[#0A42B5]'
                  }`}
                >
                  {state.partnershipEnabled ? 'Turn off Partnership ads' : 'Set up Partnership ads'}
                </button>
              </div>
            </div>
          )}

          {subView === 'content' && (
            <div className="space-y-4 pt-3">
              <div className="rounded-2xl border border-[#C9DDFB] bg-gradient-to-r from-[#E8F1FF]/55 via-white to-[#FFF6DC]/55 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[16px] font-bold text-[#111827]">Content monetisation</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#D97706] text-[11px] font-semibold">
                    Invitation only
                  </span>
                </div>
                <p className="text-sm text-[#374151] leading-relaxed">
                  Earn on public Reels and feed posts that follow SocialX originality guidelines. Access is currently invitation only.
                </p>
                <div className="pt-2 space-y-1.5 text-xs text-[#5F6368] tabular-nums">
                  <div className="flex justify-between">
                    <span>Followers progress</span>
                    <span className="font-semibold text-[#111827]">
                      {formatCompactCount(metrics.followers)} / {metrics.contentFollowersTarget}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#E5E7EB] overflow-hidden">
                    <div
                      className="h-full bg-[#0B4FD6] rounded-full"
                      style={{
                        width: `${Math.min(100, (metrics.followers / metrics.contentFollowersTarget) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubView('interest')}
                className="w-full h-12 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-[15px] font-semibold cursor-pointer"
              >
                {state.interestSubmitted ? 'View submitted interest' : 'Submit interest form'}
              </button>
            </div>
          )}

          {subView === 'stars' && (
            <div className="space-y-4 pt-2">
              <div className="rounded-2xl border border-[#D8DCE3] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <Star className="w-7 h-7 text-[#1877F2]" />
                  <div>
                    <h3 className="text-[16px] font-bold text-[#050505]">SocialX Stars</h3>
                    <p className="text-xs text-[#65676B]">
                      Viewers can send Stars on your Reels to support your work.
                    </p>
                  </div>
                </div>
                <div className="space-y-1.5 text-xs text-[#65676B] tabular-nums">
                  <div className="flex justify-between">
                    <span>Minimum 500 followers</span>
                    <span className="font-semibold text-[#050505]">
                      {formatCompactCount(metrics.followers)} / {metrics.starsFollowersTarget}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#E4E6EB] overflow-hidden">
                    <div
                      className="h-full bg-[#0B4FD6] rounded-full"
                      style={{
                        width: `${Math.min(100, (metrics.followers / metrics.starsFollowersTarget) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !state.starsEnabled;
                    persist({ ...state, starsEnabled: next });
                    onNotify(next ? 'Stars preference saved' : 'Stars turned off');
                  }}
                  className={`w-full h-11 rounded-full text-[15px] font-semibold cursor-pointer ${
                    state.starsEnabled
                      ? 'bg-[#E5E7EB] text-[#111827]'
                      : 'bg-[#0B4FD6] text-white hover:bg-[#0A42B5]'
                  }`}
                >
                  {state.starsEnabled ? 'Turn off Stars interest' : 'Enable Stars when eligible'}
                </button>
              </div>
            </div>
          )}

          {subView === 'subscriptions' && (
            <div className="space-y-4 pt-3">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] divide-y divide-[#EEF1F5] overflow-hidden shadow-xs">
                {[
                  {
                    label: 'Complete profile with name & photo',
                    met: metrics.critProfileReady,
                    detail: metrics.critProfileReady ? 'Completed' : 'Add photo & name in Settings',
                  },
                  {
                    label: 'Have at least 500 followers',
                    met: metrics.critFollowers,
                    detail: `${formatCompactCount(metrics.followers)} / 500 followers`,
                  },
                  {
                    label: 'Share at least 5 Reels or posts',
                    met: metrics.critContent,
                    detail: `${metrics.totalContent} / 5 published`,
                  },
                ].map((c) => (
                  <div key={c.label} className="p-4 flex items-start gap-3">
                    <span
                      className={`w-5 h-5 rounded-full shrink-0 mt-0.5 flex items-center justify-center ${
                        c.met ? 'bg-[#16A34A] text-white' : 'bg-[#E5E7EB] text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold text-[#111827]">{c.label}</p>
                      <p className={`text-xs mt-0.5 tabular-nums ${c.met ? 'text-[#16A34A] font-medium' : 'text-[#5F6368]'}`}>{c.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs font-semibold text-[#16A34A] text-center">
                {metrics.subscriptionCriteriaMet} of 3 eligibility criteria met
              </p>
            </div>
          )}
        </div>
      </div>

      <TaxInformationSetupWizard
        open={showTaxWizard}
        currentUser={currentUser}
        onClose={() => {
          setShowTaxWizard(false);
          setTaxSummary(readTaxSetupSummary(currentUser?.uid));
        }}
        onSubmitted={(summary) => setTaxSummary(summary)}
        onNotify={onNotify}
      />
    </div>
  );
}
