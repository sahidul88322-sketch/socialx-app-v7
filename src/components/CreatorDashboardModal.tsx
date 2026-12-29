import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  FileText,
  Globe,
  HeartHandshake,
  Search,
  Settings,
  Target,
  X,
} from 'lucide-react';
import type { AppTab, FeedPost, PublicUser, Reel } from '../types/socialx';
import {
  createZeroCreatorDashboard,
  subscribeCreatorDashboard,
  type CreatorDashboardData,
  type DashboardRangeKey,
} from '../lib/creatorDashboardService';
import {
  calculateEstimatedEarnings,
  subscribeCreatorEarnings,
} from '../lib/earningsService';
import { Avatar } from './Avatar';
import { CreatorUploadCard } from './CreatorUploadCard';
import {
  TaxInformationSetupWizard,
  readTaxSetupSummary,
  type TaxSetupSummary,
} from './TaxInformationSetupWizard';
import {
  PayoutAccountSetupWizard,
  readPayoutSetupSummary,
  type PayoutSetupSummary,
} from './PayoutAccountSetupWizard';
import { CreatorPayoutsCenter } from './CreatorPayoutsCenter';

interface CreatorDashboardModalProps {
  open: boolean;
  currentUser: PublicUser | null;
  posts?: FeedPost[];
  reels?: Reel[];
  unreadNotificationsCount: number;
  onClose: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenMenu: () => void;
  onOpenMonetise: () => void;
  onOpenSearch: () => void;
  onOpenProfile: (uid: string) => void;
  onOpenQuickUpload?: () => void;
  onPublishedCreatorUpload?: (kind: 'vlog' | 'reel') => void;
  range?: DashboardRangeKey;
  onChangeRange?: (range: DashboardRangeKey) => void;
  onRequireAuth: () => void;
}

type SectionKey = 'analytics' | 'content' | 'community' | 'monetise' | 'tax';

const SECTION_CHIPS: Array<{ key: SectionKey; label: string }> = [
  { key: 'analytics', label: 'Analytics' },
  { key: 'content', label: 'Content' },
  { key: 'community', label: 'Community' },
  { key: 'monetise', label: 'Monetise' },
  { key: 'tax', label: 'Tax info' },
];

const RANGE_OPTIONS: Array<{ key: DashboardRangeKey; label: string }> = [
  { key: '30d', label: '30 days' },
  { key: '7d', label: '7 days' },
  { key: 'today', label: 'Today' },
];

const PAYOUT_MINIMUM_USD = 25;

interface ProgressRingProps {
  current: number;
  target: number;
  label: string;
  strokeColor: string;
  trackColor: string;
}

function ProgressRing({
  current,
  target,
  label,
  strokeColor,
  trackColor,
}: ProgressRingProps) {
  const size = 90;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTarget = target > 0 ? target : 1;
  const ratio = Math.max(0, Math.min(1, current / safeTarget));
  const offset = circumference * (1 - ratio);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative w-[90px] h-[90px] flex items-center justify-center shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={trackColor}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute text-[16px] font-bold text-[#050505] tabular-nums tracking-tight">
          {current}/{safeTarget}
        </span>
      </div>
      <span className="text-[13px] font-medium text-[#1C1E21]">{label}</span>
    </div>
  );
}

function formatMetricCount(value: number): string {
  const safe = Math.max(0, Math.round(value));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return safe.toLocaleString('en-US');
}

function formatCurrency(value: number): string {
  return `$${Math.max(0, value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && val !== null) {
    if ('toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
      return (val as { seconds: number }).seconds * 1000;
    }
  }
  return 0;
}

function formatPostTimestamp(ms: number): string {
  if (!ms) return 'Recently';
  const date = new Date(ms);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  const timeStr = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  if (isToday) return `Today at ${timeStr}`;
  const dateStr = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${dateStr} at ${timeStr}`;
}

function getCurrentMonthRangeLabel(): string {
  const now = new Date();
  const monthName = now.toLocaleString('en-US', { month: 'long' });
  return `1 ${monthName}-${now.getDate()}`;
}

export function CreatorDashboardModal({
  open,
  currentUser,
  posts = [],
  reels = [],
  onClose,
  onNavigateTab,
  onOpenMenu,
  onOpenMonetise,
  onOpenSearch,
  onOpenProfile,
  onOpenQuickUpload,
  onPublishedCreatorUpload,
  range: controlledRange,
  onChangeRange,
  onRequireAuth,
}: CreatorDashboardModalProps) {
  const [localRange, setLocalRange] = useState<DashboardRangeKey>('30d');
  const range = controlledRange ?? localRange;
  const setRange = (next: DashboardRangeKey) => {
    setLocalRange(next);
    onChangeRange?.(next);
  };
  const [activeSection, setActiveSection] = useState<SectionKey>('analytics');
  const [data, setData] = useState<CreatorDashboardData>(() =>
    createZeroCreatorDashboard()
  );
  const [monetiseBalance, setMonetiseBalance] = useState(0);
  const [uploadSheetOpen, setUploadSheetOpen] = useState(false);
  const [showTaxWizard, setShowTaxWizard] = useState(false);
  const [showPayoutWizard, setShowPayoutWizard] = useState(false);
  const [showOtherTools, setShowOtherTools] = useState(false);
  const [taxSummary, setTaxSummary] = useState<TaxSetupSummary>(() =>
    readTaxSetupSummary(currentUser?.uid)
  );
  const [payoutSummary, setPayoutSummary] = useState<PayoutSetupSummary>(() =>
    readPayoutSetupSummary(currentUser?.uid)
  );

  const analyticsRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLElement | null>(null);
  const communityRef = useRef<HTMLElement | null>(null);
  const monetiseRef = useRef<HTMLElement | null>(null);
  const taxRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setShowTaxWizard(false);
    setShowPayoutWizard(false);
    setShowOtherTools(false);
    setTaxSummary(readTaxSetupSummary(currentUser?.uid));
    setPayoutSummary(readPayoutSetupSummary(currentUser?.uid));
    const unsub = subscribeCreatorDashboard(currentUser?.uid ?? null, setData);
    return unsub;
  }, [open, currentUser?.uid]);

  useEffect(() => {
    if (!open || !currentUser?.uid) {
      setMonetiseBalance(0);
      return;
    }
    const unsub = subscribeCreatorEarnings(currentUser.uid, (earnings) => {
      setMonetiseBalance(earnings.balance ?? 0);
    });
    return unsub;
  }, [open, currentUser?.uid]);

  const latestContent = useMemo(() => {
    if (!currentUser) return null;
    const myPosts = posts.filter((p) => p.authorId === currentUser.uid);
    const myReels = reels.filter((r) => r.authorId === currentUser.uid);

    type Candidate = {
      id: string;
      kind: 'reel' | 'post';
      thumbnailUrl: string;
      createdMs: number;
      views: number;
      engagement: number;
      comments: number;
    };

    const candidates: Candidate[] = [];
    myPosts.forEach((p) => {
      const thumb =
        p.thumbnailURL ||
        (p.mediaType === 'image' ? p.mediaURL : '') ||
        '';
      candidates.push({
        id: p.id,
        kind: p.postType === 'vlog' ? 'reel' : 'post',
        thumbnailUrl: thumb,
        createdMs: toTimestampMs(p.createdAt),
        views: 0,
        engagement: (p.likesCount ?? 0) + (p.commentsCount ?? 0) + (p.sharesCount ?? 0),
        comments: p.commentsCount ?? 0,
      });
    });
    myReels.forEach((r) => {
      candidates.push({
        id: r.id,
        kind: 'reel',
        thumbnailUrl: r.thumbnailURL || (r.mediaType === 'image' ? r.mediaURL : '') || '',
        createdMs: toTimestampMs(r.createdAt),
        views: r.viewsCount ?? 0,
        engagement: (r.likesCount ?? 0) + (r.commentsCount ?? 0) + (r.sharesCount ?? 0),
        comments: r.commentsCount ?? 0,
      });
    });

    candidates.sort((a, b) => b.createdMs - a.createdMs);
    return candidates[0] ?? null;
  }, [currentUser, posts, reels]);

  if (!open) return null;

  const cards = data.analytics[range];
  const metricLabels = [
    'Views',
    'Approximate earnings',
    'Engagement',
    'Net followers',
  ];

  const handleTapUpload = () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (onOpenQuickUpload) {
      onOpenQuickUpload();
    } else {
      setUploadSheetOpen(true);
    }
  };

  const scrollToSection = (key: SectionKey) => {
    setActiveSection(key);
    const map: Record<SectionKey, HTMLElement | null> = {
      analytics: analyticsRef.current,
      content: contentRef.current,
      community: communityRef.current,
      monetise: monetiseRef.current,
      tax: taxRef.current,
    };
    map[key]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const payoutProgressPct = Math.max(
    0,
    Math.min(100, (monetiseBalance / PAYOUT_MINIMUM_USD) * 100)
  );
  const followersCount = currentUser?.followersCount ?? 0;

  return (
    <div
      className="fixed inset-0 z-[70] bg-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Creator Dashboard"
    >
      {/* Clean Header matching Facebook Creator Dashboard */}
      <header className="bg-white border-b border-[#F0F2F5] shrink-0">
        <div className="max-w-2xl mx-auto h-14 px-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <h1 className="text-[18px] font-bold text-[#050505] tracking-tight truncate">
            Creator Dashboard
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSearch();
              }}
              aria-label="Search"
              className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                if (currentUser) onOpenProfile(currentUser.uid);
                else onRequireAuth();
              }}
              aria-label="Profile"
              className="relative cursor-pointer"
            >
              <Avatar
                src={currentUser?.photoURL}
                name={currentUser?.displayName || 'S'}
                size="sm"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white border border-[#E4E6EB] flex items-center justify-center text-[#050505]">
                <ChevronDown className="w-2.5 h-2.5 stroke-[2.5]" />
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Quick-Nav Chips */}
        <div className="max-w-2xl mx-auto px-3 pb-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {SECTION_CHIPS.map((chip) => {
            const active = activeSection === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => scrollToSection(chip.key)}
                className={`h-8 px-4 rounded-full text-[13px] font-semibold shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E7F3FF] text-[#1877F2]'
                    : 'bg-[#EBEDF0] hover:bg-[#E4E6EB] text-[#050505]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="flex-1 overflow-y-auto bg-white">
        <div className="max-w-2xl mx-auto px-4 py-4 space-y-6 pb-10">
          {/* Creator Identity Row */}
          <button
            type="button"
            onClick={() => {
              onClose();
              if (currentUser) onOpenProfile(currentUser.uid);
              else onRequireAuth();
            }}
            className="w-full flex items-center gap-3 text-left cursor-pointer"
          >
            <div className="relative shrink-0">
              <Avatar
                src={currentUser?.photoURL}
                name={currentUser?.displayName || 'Creator'}
                size="md"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#16A34A] ring-2 ring-white flex items-center justify-center text-white">
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[17px] font-bold text-[#050505] leading-tight inline-flex items-center gap-1">
                <span className="truncate">{currentUser?.displayName || 'Creator'}</span>
                <ChevronRight className="w-4 h-4 text-[#65676B] shrink-0" />
              </p>
              <p className="text-[13px] text-[#65676B] tabular-nums">
                {formatMetricCount(followersCount)} followers
              </p>
            </div>
          </button>

          {/* Verified Badge Promo Card */}
          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onRequireAuth();
                return;
              }
              onClose();
              onOpenMenu();
            }}
            className="w-full bg-white rounded-2xl border border-[#E4E6EB] shadow-[0_1px_3px_rgba(0,0,0,0.06)] px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <BadgeCheck className="w-9 h-9 text-[#1877F2] fill-[#1877F2] stroke-white shrink-0" />
            <p className="text-[14px] font-medium text-[#1C1E21] leading-snug">
              Get a verified badge and more when you try SocialX Verified for ₹0.00.
            </p>
          </button>

          {/* This Week Section */}
          <section className="space-y-3">
            <button
              type="button"
              onClick={() => setRange('7d')}
              className="inline-flex items-center gap-1 text-left cursor-pointer group"
            >
              <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
                This week
              </h2>
              <ChevronRight className="w-4.5 h-4.5 text-[#65676B] group-hover:translate-x-0.5 transition-transform" />
            </button>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={handleTapUpload}
                className="cursor-pointer active:scale-95 transition-transform"
              >
                <ProgressRing
                  current={data.thisWeek.primary.current}
                  target={data.thisWeek.primary.target}
                  label="Posts"
                  strokeColor="#1877F2"
                  trackColor="#E7F3FF"
                />
              </button>
              <button
                type="button"
                onClick={handleTapUpload}
                className="cursor-pointer active:scale-95 transition-transform"
              >
                <ProgressRing
                  current={data.thisWeek.secondary.current}
                  target={data.thisWeek.secondary.target}
                  label="Stories"
                  strokeColor="#7C3AED"
                  trackColor="#F3E8FF"
                />
              </button>
              <button
                type="button"
                onClick={handleTapUpload}
                className="cursor-pointer active:scale-95 transition-transform"
              >
                <ProgressRing
                  current={data.thisWeek.tertiary.current}
                  target={data.thisWeek.tertiary.target}
                  label="Comments"
                  strokeColor="#EC4899"
                  trackColor="#FCE7F3"
                />
              </button>
            </div>
          </section>

          {/* Analytics Section */}
          <section ref={analyticsRef} className="space-y-3 scroll-mt-28">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMonetise();
              }}
              className="inline-flex items-center gap-1 text-left cursor-pointer group"
            >
              <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
                Analytics
              </h2>
              <ChevronRight className="w-4.5 h-4.5 text-[#65676B] group-hover:translate-x-0.5 transition-transform" />
            </button>

            <div className="flex items-center gap-2">
              {RANGE_OPTIONS.map((opt) => {
                const active = range === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setRange(opt.key)}
                    className={`h-8 px-3.5 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E7F3FF] text-[#1877F2]'
                        : 'bg-transparent hover:bg-[#F0F2F5] text-[#1C1E21]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {cards.map((card, idx) => {
                const isNegative = card.deltaPct < 0;
                const viewsVal = cards[0]?.value ?? 0;
                const earningsVal =
                  card.value > 0 ? card.value : calculateEstimatedEarnings(viewsVal);
                const displayValue =
                  idx === 1
                    ? formatCurrency(earningsVal)
                    : formatMetricCount(card.value);
                const roundedDelta = Math.round(card.deltaPct);

                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#E4E6EB] bg-white px-3.5 py-3 flex flex-col gap-1.5"
                  >
                    <p className="text-[12px] font-medium text-[#65676B]">
                      {metricLabels[idx]}
                    </p>
                    <div className="flex items-baseline gap-2">
                      <p className="text-[20px] font-bold text-[#050505] leading-none tabular-nums">
                        {displayValue}
                      </p>
                      <span
                        className={`inline-flex items-center gap-0.5 text-[12px] font-semibold tabular-nums ${
                          isNegative
                            ? 'text-[#E41E3F]'
                            : roundedDelta > 0
                              ? 'text-[#16A34A]'
                              : 'text-[#65676B]'
                        }`}
                      >
                        {isNegative ? (
                          <ArrowDown className="w-3 h-3 stroke-[2.5]" />
                        ) : (
                          <ArrowUp className="w-3 h-3 stroke-[2.5]" />
                        )}
                        {roundedDelta}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Content Section (Latest post + 4 mini stat cards) */}
          <section ref={contentRef} className="space-y-2.5 scroll-mt-28">
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth();
                  return;
                }
                setUploadSheetOpen(true);
              }}
              className="inline-flex items-center gap-1 text-left cursor-pointer group"
            >
              <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
                Content
              </h2>
              <ChevronRight className="w-4.5 h-4.5 text-[#65676B] group-hover:translate-x-0.5 transition-transform" />
            </button>
            <p className="text-[13px] font-medium text-[#65676B]">Latest post</p>

            <div className="grid grid-cols-2 gap-3 items-stretch">
              {/* Left Thumbnail Card */}
              <button
                type="button"
                onClick={() => {
                  if (!currentUser) {
                    onRequireAuth();
                    return;
                  }
                  if (latestContent) {
                    onClose();
                    onNavigateTab(latestContent.kind === 'reel' ? 'reels' : 'home');
                  } else {
                    setUploadSheetOpen(true);
                  }
                }}
                className="rounded-xl border border-[#E4E6EB] overflow-hidden bg-white flex flex-col text-left cursor-pointer hover:shadow-xs transition-shadow"
              >
                <div className="relative flex-1 min-h-[210px] bg-[#1C1E21]">
                  {latestContent?.thumbnailUrl ? (
                    <img
                      src={latestContent.thumbnailUrl}
                      alt="Latest content"
                      className="w-full h-full object-cover absolute inset-0"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/75 p-4 text-center">
                      <Clapperboard className="w-7 h-7" />
                      <span className="text-[12px] font-medium">
                        {latestContent ? 'Video post' : 'Tap to upload'}
                      </span>
                    </div>
                  )}
                  <span className="absolute bottom-2 left-2 w-7 h-7 rounded-lg bg-black/55 text-white flex items-center justify-center">
                    <Clapperboard className="w-4 h-4" />
                  </span>
                </div>
                <div className="px-2.5 py-2 bg-white flex items-center gap-1.5 text-[12px] text-[#65676B]">
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {latestContent ? formatPostTimestamp(latestContent.createdMs) : 'No posts yet'}
                  </span>
                </div>
              </button>

              {/* Right 4 Stacked Stat Cards */}
              <div className="flex flex-col justify-between gap-2">
                <div className="rounded-xl bg-[#F5F6F7] px-3.5 py-2.5 flex-1 flex flex-col justify-center">
                  <p className="text-[12px] text-[#65676B]">Views</p>
                  <p className="text-[18px] font-bold text-[#050505] tabular-nums">
                    {formatMetricCount(latestContent?.views ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F6F7] px-3.5 py-2.5 flex-1 flex flex-col justify-center">
                  <p className="text-[12px] text-[#65676B]">Approximate earnings</p>
                  <p className="text-[18px] font-bold text-[#050505] tabular-nums">
                    {formatCurrency(calculateEstimatedEarnings(latestContent?.views ?? 0))}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F6F7] px-3.5 py-2.5 flex-1 flex flex-col justify-center">
                  <p className="text-[12px] text-[#65676B]">Engagement</p>
                  <p className="text-[18px] font-bold text-[#050505] tabular-nums">
                    {formatMetricCount(latestContent?.engagement ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F6F7] px-3.5 py-2.5 flex-1 flex flex-col justify-center">
                  <p className="text-[12px] text-[#65676B]">Net follows</p>
                  <p className="text-[18px] font-bold text-[#050505] tabular-nums">
                    0
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Community Section */}
          <section ref={communityRef} className="space-y-2 scroll-mt-28">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateTab('notifications');
              }}
              className="inline-flex items-center gap-1 text-left cursor-pointer group"
            >
              <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
                Community
              </h2>
              <ChevronRight className="w-4.5 h-4.5 text-[#65676B] group-hover:translate-x-0.5 transition-transform" />
            </button>
            <p className="text-[13px] font-medium text-[#65676B]">
              Respond to comments
            </p>
            <div className="rounded-xl bg-[#F5F6F7] px-4 py-3 text-[13.5px] text-[#1C1E21]">
              {latestContent && latestContent.comments > 0
                ? `${latestContent.comments} comment${latestContent.comments === 1 ? '' : 's'} on your latest post.`
                : 'No comments to respond to at the moment.'}
            </div>
          </section>

          {/* Monetise Section */}
          <section ref={monetiseRef} className="space-y-2.5 scroll-mt-28">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMonetise();
              }}
              className="inline-flex items-center gap-1 text-left cursor-pointer group"
            >
              <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
                Monetise
              </h2>
              <ChevronRight className="w-4.5 h-4.5 text-[#65676B] group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMonetise();
              }}
              className="w-full rounded-xl border border-[#E4E6EB] bg-white p-4 text-left space-y-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              <p className="text-[13px] font-medium text-[#65676B]">
                {getCurrentMonthRangeLabel()}
              </p>
              <p className="text-[26px] font-extrabold text-[#050505] leading-none tabular-nums">
                {formatCurrency(monetiseBalance)}
              </p>
              <div className="h-2 rounded-full bg-[#D8DADF] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1877F2] transition-all"
                  style={{ width: `${payoutProgressPct}%` }}
                />
              </div>
              <p className="text-[13px] text-[#65676B] tabular-nums">
                {formatCurrency(Math.max(0, PAYOUT_MINIMUM_USD - monetiseBalance))} to payout minimum
              </p>
            </button>
          </section>

          {/* Payout Tax Information Setup Section */}
          <section ref={taxRef} className="space-y-2.5 scroll-mt-28">
            <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
              Payouts &amp; Tax Setup
            </h2>

            {/* Payout Account Setup Alert Card (matches Professional Dashboard screenshot) */}
            <div className="rounded-2xl border border-[#E4E6EB] bg-white p-4 space-y-3 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
              <div className="flex items-start gap-3">
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    payoutSummary.status === 'completed'
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-[#FEF2F2] text-[#E41E3F]'
                  }`}
                >
                  {payoutSummary.status === 'completed' ? (
                    <Check className="w-5 h-5 stroke-[2.5]" />
                  ) : (
                    <Briefcase className="w-5 h-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15.5px] font-bold text-[#050505] leading-snug">
                    {payoutSummary.status === 'completed'
                      ? 'Your payout account & tax profile are complete'
                      : 'Complete setting up your payout account'}
                  </p>
                  <p className="text-[12.5px] text-[#65676B] leading-snug mt-0.5">
                    {payoutSummary.status === 'completed'
                      ? `${payoutSummary.methodLabel}${payoutSummary.maskedAccount ? ` (${payoutSummary.maskedAccount})` : ''} · Tax Complete ✓`
                      : `To get paid on SocialX, complete your payout account and tax verification. ${payoutSummary.stepsCompleted} of ${payoutSummary.totalSteps} steps complete.`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPayoutWizard(true)}
                className="w-full h-10 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[14px] font-semibold cursor-pointer transition-colors"
              >
                {payoutSummary.status === 'completed'
                  ? 'View payout account'
                  : payoutSummary.stepsCompleted > 0
                    ? 'Continue payout setup'
                    : 'Set up payout account'}
              </button>
            </div>

            {/* Direct Tax Information Setup Card */}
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
                        : 'Screens 11–15 & Forms 1–8: permission, residency, TIN, certification & signature.'}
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
                className="w-full h-10 rounded-xl bg-[#EBF3FF] hover:bg-[#DCEAFF] text-[#1877F2] text-[14px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>
                  {taxSummary.status === 'submitted'
                    ? 'View / Edit tax info'
                    : taxSummary.status === 'draft'
                      ? 'Continue tax setup'
                      : 'Start tax setup'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* Other Section (2x3 tile grid) */}
          <section className="space-y-3">
            <h2 className="text-[20px] font-bold text-[#050505] tracking-tight">
              Other
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => scrollToSection('analytics')}
                className="rounded-xl border border-[#E4E6EB] bg-white p-3.5 text-left flex flex-col gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <Target className="w-5.5 h-5.5 text-[#050505]" />
                <span className="text-[14px] font-bold text-[#050505]">
                  Intelligence
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMenu();
                }}
                className="rounded-xl border border-[#E4E6EB] bg-white p-3.5 text-left flex flex-col gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <Settings className="w-5.5 h-5.5 text-[#050505]" />
                <span className="text-[14px] font-bold text-[#050505]">
                  Settings
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMenu();
                }}
                className="rounded-xl border border-[#E4E6EB] bg-white p-3.5 text-left flex flex-col gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <HeartHandshake className="w-5.5 h-5.5 text-[#050505]" />
                <span className="text-[14px] font-bold text-[#050505]">
                  Support
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMonetise();
                }}
                className="rounded-xl border border-[#E4E6EB] bg-white p-3.5 text-left flex flex-col gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <BookOpen className="w-5.5 h-5.5 text-[#050505]" />
                <span className="text-[14px] font-bold text-[#050505]">
                  Creator education
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSearch();
                }}
                className="rounded-xl border border-[#E4E6EB] bg-white p-3.5 text-left flex flex-col gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <Search className="w-5.5 h-5.5 text-[#050505]" />
                <span className="text-[14px] font-bold text-[#050505]">
                  Creator explorer
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!currentUser) {
                    onRequireAuth();
                    return;
                  }
                  setShowOtherTools(true);
                }}
                className="rounded-xl border border-[#E4E6EB] bg-white p-3.5 text-left flex flex-col gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <Briefcase className="w-5.5 h-5.5 text-[#050505]" />
                <span className="text-[14px] font-bold text-[#050505]">
                  Other tools
                </span>
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Slide-up SocialX Creator Upload Sheet (opened via Other tools / Content >) */}
      {uploadSheetOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="SocialX Creator Upload"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl p-3 space-y-2 shadow-2xl">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setUploadSheetOpen(false)}
                aria-label="Close upload form"
                className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <CreatorUploadCard
              currentUser={currentUser}
              onRequireAuth={onRequireAuth}
              onPublished={(kind) => {
                setUploadSheetOpen(false);
                onPublishedCreatorUpload?.(kind);
              }}
            />
          </div>
        </div>
      )}

      <CreatorPayoutsCenter
        open={showOtherTools}
        initialView="other_tools"
        currentUser={currentUser}
        earningsBalance={monetiseBalance}
        onClose={() => {
          setShowOtherTools(false);
          setTaxSummary(readTaxSetupSummary(currentUser?.uid));
          setPayoutSummary(readPayoutSetupSummary(currentUser?.uid));
        }}
        onOpenSearch={() => {
          onClose();
          onOpenSearch();
        }}
        onOpenAnalytics={() => scrollToSection('analytics')}
        onOpenUpload={() => setUploadSheetOpen(true)}
      />

      <PayoutAccountSetupWizard
        open={showPayoutWizard}
        currentUser={currentUser}
        onClose={() => {
          setShowPayoutWizard(false);
          setTaxSummary(readTaxSetupSummary(currentUser?.uid));
          setPayoutSummary(readPayoutSetupSummary(currentUser?.uid));
        }}
        onCompleted={() => {
          setTaxSummary(readTaxSetupSummary(currentUser?.uid));
          setPayoutSummary(readPayoutSetupSummary(currentUser?.uid));
        }}
      />

      <TaxInformationSetupWizard
        open={showTaxWizard}
        currentUser={currentUser}
        onClose={() => {
          setShowTaxWizard(false);
          setTaxSummary(readTaxSetupSummary(currentUser?.uid));
          setPayoutSummary(readPayoutSetupSummary(currentUser?.uid));
        }}
        onSubmitted={(summary) => {
          setTaxSummary(summary);
          setPayoutSummary(readPayoutSetupSummary(currentUser?.uid));
        }}
      />
    </div>
  );
}
