import { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Film,
  Image as ImageIcon,
  Play,
  Plus,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react';
import type { FeedPost, PublicUser, Reel, Story } from '../types/socialx';
import { DEFAULT_COVER_URL } from '../data/showcase';
import { deriveCloudinaryVideoPosterUrl } from '../lib/cloudinary';
import { formatCompactCount } from '../lib/validation';
import { Avatar } from './Avatar';
import { FeedPostCard } from './FeedPostCard';
import type { ActiveVlogUpload, UploadMode } from './UploadModal';
import { StoryUploadRing, type StoryUploadProgress } from './StoryUploadRing';

function StoryCardMedia({ story }: { story: Story }) {
  const posterUrl =
    story.mediaType === 'video' ? deriveCloudinaryVideoPosterUrl(story.mediaURL) : '';
  const [posterFailed, setPosterFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

  if (story.mediaType === 'video') {
    const showPoster = Boolean(posterUrl) && !posterFailed;
    const fallbackImg = story.authorPhotoURL || DEFAULT_COVER_URL;

    return (
      <>
        {showPoster ? (
          <img
            src={posterUrl}
            alt={`${story.authorName}'s video story`}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setPosterFailed(true)}
            className="w-full h-full object-cover pointer-events-none select-none group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <>
            <img
              src={fallbackImg}
              alt={`${story.authorName}'s story`}
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-cover pointer-events-none select-none scale-105 blur-[2px] brightness-75"
            />
            <video
              src={story.mediaURL}
              muted
              playsInline
              preload="metadata"
              onLoadedData={() => setVideoReady(true)}
              className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-200 ${
                videoReady ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </>
        )}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 w-6 h-6 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-[2px]"
        >
          <Play className="w-3 h-3 fill-white ml-0.5" />
        </span>
      </>
    );
  }

  return (
    <img
      src={story.mediaURL}
      alt={`${story.authorName}'s story`}
      referrerPolicy="no-referrer"
      draggable={false}
      className="w-full h-full object-cover pointer-events-none select-none group-hover:scale-105 transition-transform duration-300"
    />
  );
}

const HIDE_BIG_VLOG_CARD_KEY = 'socialx_hide_big_vlog_upload_card';

type FeedCategoryFilter = 'all' | 'videos' | 'bollywood' | 'vlogs';

const BOLLYWOOD_KEYWORDS = [
  'bollywood',
  'বলিউড',
  'hindi',
  'हिंदी',
  'movie',
  'song',
  'গান',
  'cinema',
  'srk',
  'salman',
  'shahrukh',
  'music',
  'status',
];

function matchesBollywood(text: string): boolean {
  const lower = text.toLowerCase();
  return BOLLYWOOD_KEYWORDS.some((kw) => lower.includes(kw));
}

const FEED_FILTER_CHIPS: Array<{ key: FeedCategoryFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'videos', label: 'Videos' },
  { key: 'bollywood', label: 'Bollywood' },
  { key: 'vlogs', label: 'Vlogs' },
];

interface HomeFeedViewProps {
  reels: Reel[];
  posts: FeedPost[];
  stories: Story[];
  users?: PublicUser[];
  currentUser: PublicUser | null;
  likedPostIds: Set<string>;
  savedPostIds: Set<string>;
  followingIds: Set<string>;
  activeStoryAuthorIds?: Set<string>;
  showSavedOnly: boolean;
  activeVlogUpload?: ActiveVlogUpload | null;
  storyUploadState?: StoryUploadProgress | null;
  onCancelVlogUpload?: () => void;
  onDismissVlogUpload?: () => void;
  onRetryVlogUpload?: () => void;
  onSaveMediaUrlFallback?: (url: string) => Promise<void>;
  onClearSavedFilter: () => void;
  onSelectReel: (reelId: string) => void;
  onOpenStory: (index: number) => void;
  onOpenUpload: (mode: UploadMode) => void;
  onLikePost: (post: FeedPost) => void;
  onCommentPost: (post: FeedPost) => void;
  onSharePost: (post: FeedPost) => void;
  onSavePost: (post: FeedPost) => void;
  onTogglePostVisibility: (post: FeedPost) => void;
  onDeletePost: (post: FeedPost) => void;
  onDismissPost?: (post: FeedPost) => void;
  onOpenPhoto?: (post: FeedPost) => void;
  onOpenVideoAsReel?: (post: FeedPost) => void;
  onFollow: (authorUid: string) => void;
  onOpenProfile: (authorUid: string) => void;
}

export function HomeFeedView({
  reels,
  posts,
  stories,
  users = [],
  currentUser,
  likedPostIds,
  savedPostIds,
  followingIds,
  activeStoryAuthorIds,
  showSavedOnly,
  activeVlogUpload = null,
  storyUploadState = null,
  onCancelVlogUpload,
  onDismissVlogUpload,
  onRetryVlogUpload,
  onSaveMediaUrlFallback,
  onClearSavedFilter,
  onSelectReel,
  onOpenStory,
  onOpenUpload,
  onLikePost,
  onCommentPost,
  onSharePost,
  onSavePost,
  onTogglePostVisibility,
  onDeletePost,
  onDismissPost,
  onOpenPhoto,
  onOpenVideoAsReel,
  onFollow,
  onOpenProfile,
}: HomeFeedViewProps) {
  const userMap = useMemo(() => {
    const map = new Map<string, PublicUser>();
    users.forEach((u) => map.set(u.uid, u));
    if (currentUser) map.set(currentUser.uid, currentUser);
    return map;
  }, [users, currentUser]);

  const storyAuthorSet = useMemo(() => {
    if (activeStoryAuthorIds) return activeStoryAuthorIds;
    const set = new Set<string>();
    stories.forEach((s) => {
      if (s.authorId) set.add(s.authorId);
    });
    return set;
  }, [activeStoryAuthorIds, stories]);

  const [hideBigUploadCard, setHideBigUploadCard] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(HIDE_BIG_VLOG_CARD_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [showUploadCardSettings, setShowUploadCardSettings] = useState(false);
  const [draftHideBigCard, setDraftHideBigCard] = useState(hideBigUploadCard);
  const [showFallbackUrlForm, setShowFallbackUrlForm] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState('');
  const [fallbackUrlError, setFallbackUrlError] = useState<string | null>(null);
  const [savingFallbackUrl, setSavingFallbackUrl] = useState(false);
  const [feedFilter, setFeedFilter] = useState<FeedCategoryFilter>('all');

  const filteredPosts = useMemo(() => {
    if (showSavedOnly || feedFilter === 'all') return posts;
    if (feedFilter === 'videos') {
      return posts.filter((p) => p.mediaType === 'video');
    }
    if (feedFilter === 'vlogs') {
      return posts.filter((p) => p.postType === 'vlog');
    }
    return posts.filter((p) =>
      matchesBollywood(`${p.title || ''} ${p.text || ''} ${p.authorName || ''}`)
    );
  }, [posts, feedFilter, showSavedOnly]);

  const filteredReels = useMemo(() => {
    if (feedFilter === 'bollywood') {
      return reels.filter((r) =>
        matchesBollywood(`${r.caption || ''} ${r.audioTrack || ''} ${r.authorName || ''}`)
      );
    }
    return reels;
  }, [reels, feedFilter]);

  const applyBigCardPreference = (hide: boolean) => {
    setHideBigUploadCard(hide);
    setDraftHideBigCard(hide);
    try {
      window.localStorage.setItem(HIDE_BIG_VLOG_CARD_KEY, String(hide));
    } catch {
      // Ignore storage errors (e.g., private browsing)
    }
  };

  const handleSubmitFallbackUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveMediaUrlFallback) return;
    const trimmed = fallbackUrl.trim();
    if (!/^https?:\/\/.+/i.test(trimmed)) {
      setFallbackUrlError('সঠিক ভিডিও লিংক দিন।');
      return;
    }
    setFallbackUrlError(null);
    setSavingFallbackUrl(true);
    try {
      await onSaveMediaUrlFallback(trimmed);
      setFallbackUrl('');
      setShowFallbackUrlForm(false);
    } catch (err) {
      setFallbackUrlError(
        err instanceof Error && err.message ? err.message : 'সঠিক ভিডিও লিংক দিন।'
      );
    } finally {
      setSavingFallbackUrl(false);
    }
  };

  const uploadPct = Math.max(0, Math.min(100, Math.round(activeVlogUpload?.progress ?? 0)));
  const isReelUpload = activeVlogUpload?.kind === 'reel';
  const isUploadInProgress =
    activeVlogUpload?.status === 'uploading' || activeVlogUpload?.status === 'posting';
  const isUploadCompleted =
    activeVlogUpload?.status === 'posted' || activeVlogUpload?.status === 'done';
  const isUploadInterrupted = activeVlogUpload?.status === 'interrupted';
  const ringCircumference = 2 * Math.PI * 11;
  const ringOffset = ringCircumference * (1 - uploadPct / 100);
  const showBigUploadCard = Boolean(
    activeVlogUpload && !isUploadCompleted && !isUploadInterrupted && !hideBigUploadCard,
  );
  const showFallbackPanel = Boolean(
    activeVlogUpload &&
      !isReelUpload &&
      activeVlogUpload.status === 'failed' &&
      showFallbackUrlForm &&
      onSaveMediaUrlFallback,
  );

  const uploadHeading = !activeVlogUpload
    ? ''
    : isUploadCompleted
      ? 'Posted'
      : activeVlogUpload.status === 'posting'
        ? 'Posting...'
        : isUploadInterrupted
          ? isReelUpload
            ? 'Reel upload interrupted'
            : 'Vlog upload interrupted'
          : activeVlogUpload.status === 'failed'
            ? isReelUpload
              ? 'Reel upload failed'
              : 'Upload failed'
            : isReelUpload
              ? 'Uploading reel...'
              : 'Uploading vlog...';

  const uploadSubtitle = !activeVlogUpload
    ? ''
    : isUploadInProgress
      ? activeVlogUpload.stageText || 'Keep SocialX open.'
      : isUploadCompleted
        ? isReelUpload
          ? 'Published to Reels'
          : 'Published to Home feed'
        : isUploadInterrupted
          ? 'পেজ রিলোড হয়েছে — পুনরায় আপলোড করুন'
          : activeVlogUpload.status === 'failed'
            ? activeVlogUpload.errorMessage || 'Network error. Please retry or use Media URL.'
            : activeVlogUpload.title;

  return (
    <div className="max-w-2xl mx-auto w-full space-y-2.5 sm:space-y-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
      {/* Facebook-Style Persistent Reel / Vlog Upload Card */}
      {activeVlogUpload && (
        <section
          aria-label={isReelUpload ? 'Reel upload status' : 'Vlog upload status'}
          className="bg-white border-y sm:border border-[#E2E8F0] sm:rounded-2xl overflow-hidden shadow-xs"
        >
          {/* Top Progress Strip with Thumbnail + 0-100% Progress Bar */}
          <div
            className={`px-3 py-2 bg-white ${
              showBigUploadCard || showUploadCardSettings || showFallbackPanel
                ? 'border-b border-[#E2E8F0]'
                : ''
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-12 rounded-md overflow-hidden bg-[#111] shrink-0">
                {activeVlogUpload.thumbnailDataUrl ? (
                  <img
                    src={activeVlogUpload.thumbnailDataUrl}
                    alt={activeVlogUpload.title}
                    className="w-full h-full object-cover"
                  />
                ) : activeVlogUpload.previewUrl ? (
                  <video
                    src={activeVlogUpload.previewUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/70">
                    {isReelUpload ? <Film className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p
                  className={`text-[14px] font-semibold truncate ${
                    activeVlogUpload.status === 'failed' ? 'text-[#B91C1C]' : 'text-[#0F172A]'
                  }`}
                >
                  {uploadHeading}
                </p>
                <p
                  className={`text-[12px] leading-snug ${
                    activeVlogUpload.status === 'failed'
                      ? 'text-[#475569] line-clamp-2'
                      : 'text-[#64748B] truncate'
                  }`}
                >
                  {uploadSubtitle}
                </p>
                {/* 0–100% Linear Progress Bar inside the persistent top card */}
                {(isUploadInProgress || isUploadCompleted) && (
                  <div className="mt-1.5 w-full h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        isUploadCompleted ? 'bg-emerald-500' : 'bg-[#2563EB]'
                      }`}
                      style={{ width: `${isUploadCompleted ? 100 : uploadPct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Right Controls */}
              {isUploadInProgress ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="relative w-8 h-8 grid place-items-center">
                    <svg className="w-8 h-8 -rotate-90" viewBox="0 0 28 28">
                      <circle
                        cx="14"
                        cy="14"
                        r="11"
                        fill="none"
                        stroke="#E2E8F0"
                        strokeWidth="3"
                      />
                      <circle
                        cx="14"
                        cy="14"
                        r="11"
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <span className="absolute text-[9px] font-bold text-[#0F172A] tabular-nums">
                      {uploadPct}%
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftHideBigCard(hideBigUploadCard);
                      setShowUploadCardSettings((prev) => !prev);
                    }}
                    aria-label="বড় কার্ড বন্ধ রাখার সেটিংস"
                    aria-expanded={showUploadCardSettings}
                    className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                      showUploadCardSettings
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : 'hover:bg-slate-100 text-[#64748B]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>
                  {onCancelVlogUpload && (
                    <button
                      type="button"
                      onClick={onCancelVlogUpload}
                      aria-label="Cancel upload"
                      className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748B] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : isUploadCompleted ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 h-7 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    Posted
                  </span>
                  {onDismissVlogUpload && (
                    <button
                      type="button"
                      onClick={onDismissVlogUpload}
                      aria-label="Hide upload banner"
                      className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748B] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : isUploadInterrupted ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onDismissVlogUpload?.();
                      onOpenUpload(isReelUpload ? 'reel' : 'vlog');
                    }}
                    className="px-2.5 h-7 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-bold cursor-pointer"
                  >
                    আবার চেষ্টা
                  </button>
                  {onDismissVlogUpload && (
                    <button
                      type="button"
                      onClick={onDismissVlogUpload}
                      aria-label="Dismiss upload"
                      className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748B] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 shrink-0">
                  {onRetryVlogUpload && (
                    <button
                      type="button"
                      onClick={() => onRetryVlogUpload()}
                      className="px-2.5 h-7 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-bold cursor-pointer"
                    >
                      আবার চেষ্টা
                    </button>
                  )}
                  {!isReelUpload ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (onSaveMediaUrlFallback) {
                          setFallbackUrlError(null);
                          setShowUploadCardSettings(false);
                          setShowFallbackUrlForm((prev) => !prev);
                        } else {
                          onDismissVlogUpload?.();
                          onOpenUpload('vlog');
                        }
                      }}
                      className="px-2.5 h-7 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-bold cursor-pointer"
                    >
                      Media URL
                    </button>
                  ) : !onRetryVlogUpload ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDismissVlogUpload?.();
                        onOpenUpload('reel');
                      }}
                      className="px-2.5 h-7 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-bold cursor-pointer"
                    >
                      আবার চেষ্টা
                    </button>
                  ) : null}
                  <button
                    type="button"
                  onClick={() => {
                    setDraftHideBigCard(hideBigUploadCard);
                    setShowFallbackUrlForm(false);
                    setShowUploadCardSettings((prev) => !prev);
                  }}
                  aria-label="বড় কার্ড বন্ধ রাখার সেটিংস"
                  aria-expanded={showUploadCardSettings}
                  className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                    showUploadCardSettings
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : 'hover:bg-slate-100 text-[#64748B]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
                {onDismissVlogUpload && (
                  <button
                    type="button"
                    onClick={onDismissVlogUpload}
                    aria-label="Dismiss upload"
                    className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748B] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              )}
            </div>
          </div>

          {/* Inline Media URL Fallback Form */}
          {showFallbackPanel && (
            <form
              onSubmit={(e) => void handleSubmitFallbackUrl(e)}
              className="px-3 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-bold text-[#0F172A]">
                  Media URL দিয়ে সেভ করুন
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onDismissVlogUpload?.();
                    onOpenUpload('vlog');
                  }}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  বড় ফর্ম খুলুন
                </button>
              </div>
              <input
                type="url"
                value={fallbackUrl}
                onChange={(e) => {
                  setFallbackUrl(e.target.value);
                  if (fallbackUrlError) setFallbackUrlError(null);
                }}
                placeholder="https://... (ভিডিও লিংক দিন)"
                disabled={savingFallbackUrl}
                className="w-full h-9 rounded-lg border border-[#CBD5E1] focus:border-[#2563EB] bg-white px-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] outline-none"
              />
              {fallbackUrlError && (
                <p className="text-[12px] font-medium text-[#DC2626]">
                  {fallbackUrlError}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingFallbackUrl}
                  className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[12px] font-semibold cursor-pointer"
                >
                  {savingFallbackUrl ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
                </button>
                <button
                  type="button"
                  disabled={savingFallbackUrl}
                  onClick={() => {
                    setShowFallbackUrlForm(false);
                    setFallbackUrlError(null);
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-[#64748B] hover:bg-slate-200/70 text-[12px] font-medium cursor-pointer"
                >
                  বাতিল
                </button>
              </div>
            </form>
          )}

          {/* Expandable Big Preview Card Settings */}
          {showUploadCardSettings && !isUploadCompleted && !isUploadInterrupted && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyBigCardPreference(draftHideBigCard);
                setShowUploadCardSettings(false);
              }}
              className="px-3 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2"
            >
              <p className="text-[13px] font-bold text-[#0F172A]">
                বড় কার্ড বন্ধ রাখার সেটিংস
              </p>
              <label className="flex items-center gap-2 text-[13px] text-[#334155] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draftHideBigCard}
                  onChange={(e) => setDraftHideBigCard(e.target.checked)}
                  className="w-4 h-4 accent-[#2563EB] rounded cursor-pointer"
                />
                <span>শুধু ওপরের Uploading vlog... স্ট্রিপ রাখুন</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-semibold cursor-pointer"
                >
                  {draftHideBigCard ? 'বড় কার্ড বন্ধ করুন' : 'বড় কার্ড চালু করুন'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowUploadCardSettings(false)}
                  className="px-2.5 py-1.5 rounded-lg text-[#64748B] hover:bg-slate-200/70 text-[12px] font-medium cursor-pointer"
                >
                  বাতিল
                </button>
              </div>
            </form>
          )}

          {/* Live Feed Preview Card (hidden by default so only the compact top strip shows) */}
          {showBigUploadCard && (
            <div className="relative m-2.5 rounded-xl overflow-hidden bg-[#0F172A] text-white">
              {activeVlogUpload.thumbnailDataUrl && !activeVlogUpload.previewUrl ? (
                <img
                  src={activeVlogUpload.thumbnailDataUrl}
                  alt={activeVlogUpload.title}
                  className="w-full max-h-[320px] object-cover block"
                />
              ) : activeVlogUpload.previewUrl ? (
                <video
                  src={activeVlogUpload.previewUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full max-h-[320px] object-cover block"
                />
              ) : null}
              <div className="min-h-[160px] absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-2.5 p-4">
                <div className="w-[80%] h-1 bg-white/35 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      activeVlogUpload.status === 'failed'
                        ? 'bg-red-400'
                        : 'bg-white'
                    }`}
                    style={{ width: `${uploadPct}%` }}
                  />
                </div>
                <div className="bg-black/72 px-4 py-2 rounded-[10px] text-[14px] font-semibold tabular-nums">
                  {activeVlogUpload.status === 'failed'
                    ? 'Upload failed'
                    : activeVlogUpload.status === 'posting'
                      ? 'Posting...'
                      : `Posting... ${uploadPct}%`}
                </div>
              </div>
              {!activeVlogUpload.previewUrl && !activeVlogUpload.thumbnailDataUrl && (
                <div className="h-[180px]" />
              )}
            </div>
          )}
        </section>
      )}

      {/* Saved Posts Filter Banner */}
      {showSavedOnly && (
        <div className="bg-[#EAF2FE] border-y sm:border border-[#BFDBFE] sm:rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bookmark className="w-4 h-4 text-[#1877F2] fill-[#1877F2] shrink-0" />
            <p className="text-sm font-bold text-[#0F172A] truncate tabular-nums">
              Saved posts ({posts.length})
            </p>
          </div>
          <button
            type="button"
            onClick={onClearSavedFilter}
            className="h-8 px-3 rounded-lg bg-white hover:bg-[#F8FAFD] text-xs font-semibold text-[#1877F2] flex items-center gap-1 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Show all
          </button>
        </div>
      )}

      {/* Facebook-Style Create Post Section */}
      {!showSavedOnly && (
        <section
          aria-label="Create post"
          className="bg-white sm:border border-[#E2E9F3] sm:rounded-2xl px-3.5 py-3.5 shadow-none sm:shadow-xs"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                currentUser ? onOpenProfile(currentUser.uid) : onOpenUpload('post')
              }
              className="shrink-0 cursor-pointer"
            >
              <StoryUploadRing state={storyUploadState} sizePx={44} strokeWidth={3}>
                <Avatar
                  src={currentUser?.photoURL}
                  name={currentUser?.displayName || 'SocialX'}
                  size="md"
                  online={Boolean(currentUser) && !storyUploadState}
                />
              </StoryUploadRing>
            </button>
            <button
              type="button"
              onClick={() => onOpenUpload('post')}
              className="flex-1 h-11 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] px-5 text-left text-[15.5px] font-normal text-[#65676B] transition-colors cursor-pointer truncate"
            >
              What&apos;s on your mind?
            </button>
            <button
              type="button"
              onClick={() => onOpenUpload('post')}
              aria-label="Upload photo or video"
              className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#16A34A] transition-colors cursor-pointer shrink-0"
            >
              <ImageIcon className="w-[26px] h-[26px] stroke-[1.9]" />
            </button>
          </div>
        </section>
      )}

      {/* Facebook-Style Horizontal Stories Strip */}
      {!showSavedOnly && (
        <section
          aria-label="Stories"
          className="bg-white sm:border border-[#E2E9F3] sm:rounded-2xl py-3.5 px-3 sm:px-4 shadow-none sm:shadow-xs"
        >
          <div
            data-no-tab-swipe="true"
            className="flex gap-2.5 no-scrollbar scroll-x-strip"
          >
            {/* Create Story Card */}
            <button
              type="button"
              onClick={() => onOpenUpload('story')}
              className="group relative w-[116px] sm:w-[120px] h-[204px] sm:h-[208px] rounded-2xl overflow-hidden shrink-0 bg-white border border-[#DDE2E8] flex flex-col cursor-pointer select-none touch-manipulation"
            >
              <div className="relative h-[69%] w-full overflow-hidden bg-[#EAF2FE]">
                <img
                  src={currentUser?.photoURL || DEFAULT_COVER_URL}
                  alt="Create story"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-full h-full object-cover pointer-events-none select-none group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="relative flex-1 bg-white flex items-end justify-center pb-3 px-1.5">
                {storyUploadState ? (
                  <span
                    className={`absolute -top-5 left-1/2 -translate-x-1/2 w-10 h-10 rounded-full border-[3.5px] border-white flex items-center justify-center shadow-xs ${
                      storyUploadState.status === 'done'
                        ? 'bg-emerald-500 text-white'
                        : storyUploadState.status === 'failed'
                          ? 'bg-red-500 text-white'
                          : 'bg-[#1877F2] text-white'
                    }`}
                  >
                    {storyUploadState.status === 'done' ? (
                      <Check className="w-5 h-5 stroke-[2.8]" />
                    ) : storyUploadState.status === 'failed' ? (
                      <X className="w-5 h-5 stroke-[2.8]" />
                    ) : (
                      <span className="relative w-full h-full flex items-center justify-center">
                        <span className="absolute inset-0.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                        <span className="text-[9px] font-bold tabular-nums leading-none">
                          {Math.max(5, Math.min(99, Math.round(storyUploadState.progress)))}%
                        </span>
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="absolute -top-5 left-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-[#1877F2] text-white border-[3.5px] border-white flex items-center justify-center shadow-xs">
                    <Plus className="w-5.5 h-5.5 stroke-[2.6]" />
                  </span>
                )}
                <span className="text-[13px] font-bold text-[#050505] leading-tight text-center">
                  {storyUploadState?.status === 'uploading'
                    ? 'Sharing...'
                    : storyUploadState?.status === 'done'
                      ? 'Shared!'
                      : 'Create story'}
                </span>
              </div>
            </button>

            {/* Other Users' Stories */}
            {stories.map((story, idx) => (
              <button
                key={story.id}
                type="button"
                onClick={() => onOpenStory(idx)}
                className="group relative w-[116px] sm:w-[120px] h-[204px] sm:h-[208px] rounded-2xl overflow-hidden shrink-0 bg-slate-900 text-left cursor-pointer select-none touch-manipulation"
              >
                <StoryCardMedia story={story} />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-black/15 pointer-events-none" />

                {/* Top-left ringed avatar */}
                <div className="absolute top-2.5 left-2.5 flex items-center justify-center w-10 h-10 aspect-square rounded-full ring-[2.5px] ring-[#1877F2] bg-white p-[2px] shadow-xs">
                  <Avatar
                    src={story.authorPhotoURL}
                    name={story.authorName}
                    size="sm"
                  />
                </div>

                {/* Bottom name */}
                <div className="absolute bottom-3 left-2.5 right-7">
                  <p className="text-[13px] font-bold text-white leading-tight line-clamp-2 drop-shadow-xs">
                    {story.authorName}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Feed Category Filter Bar hidden from Home Screen */}
      {false && !showSavedOnly && (
        <nav
          aria-label="Feed category filters"
          className="bg-white sm:border border-[#E2E9F3] sm:rounded-2xl px-3 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar shadow-none sm:shadow-xs"
        >
          {FEED_FILTER_CHIPS.map((chip) => {
            const active = feedFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFeedFilter(chip.key)}
                className={`h-8 px-3.5 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? chip.key === 'bollywood'
                      ? 'bg-[#E11D48] text-white'
                      : 'bg-[#1877F2] text-white'
                    : 'bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </nav>
      )}

      {/* News Feed Stream */}
      <section aria-label="News feed" className="space-y-2.5 sm:space-y-4">
        {filteredPosts.length === 0 ? (
          <div className="bg-white border-y sm:border border-[#E2E9F3] sm:rounded-2xl p-8 text-center shadow-xs space-y-3">
            <div>
              <p className="text-sm font-bold text-[#0F172A]">
                {showSavedOnly
                  ? 'No saved posts yet'
                  : feedFilter === 'bollywood'
                    ? 'No Bollywood clips yet'
                    : feedFilter === 'videos'
                      ? 'No videos found'
                      : feedFilter === 'vlogs'
                        ? 'No vlogs found'
                        : 'No posts match your search'}
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                {showSavedOnly
                  ? 'Tap Save on any post in the feed to bookmark it here.'
                  : feedFilter === 'bollywood'
                    ? 'Upload a Bollywood or Hindi song/clip tagged #Bollywood or #Hindi to feature it here.'
                    : 'Try switching filters or create a new post.'}
              </p>
            </div>
            {!showSavedOnly && feedFilter !== 'all' && (
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenUpload(feedFilter === 'vlogs' ? 'vlog' : 'reel')}
                  className="h-9 px-4 rounded-lg bg-[#1877F2] hover:bg-[#1463CC] text-white text-xs font-bold cursor-pointer"
                >
                  Upload Video
                </button>
                <button
                  type="button"
                  onClick={() => setFeedFilter('all')}
                  className="h-9 px-4 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505] text-xs font-semibold cursor-pointer"
                >
                  Show All
                </button>
              </div>
            )}
          </div>
        ) : (
          filteredPosts.map((post, postIdx) => (
            <div key={post.id} className="space-y-2.5 sm:space-y-4">
              <FeedPostCard
                post={post}
                currentUser={currentUser}
                authorProfile={userMap.get(post.authorId) || null}
                hasStory={storyAuthorSet.has(post.authorId)}
                isOnline={
                  currentUser?.uid === post.authorId ||
                  (!post.isFeatured && userMap.has(post.authorId))
                }
                isLiked={likedPostIds.has(post.id)}
                isSaved={savedPostIds.has(post.id)}
                isFollowing={followingIds.has(post.authorId)}
                showDismissButton={Boolean(onDismissPost)}
                onLike={onLikePost}
                onComment={onCommentPost}
                onShare={onSharePost}
                onSave={onSavePost}
                onFollow={onFollow}
                onOpenProfile={onOpenProfile}
                onOpenPhoto={onOpenPhoto}
                onOpenVideoAsReel={onOpenVideoAsReel}
                onToggleVisibility={onTogglePostVisibility}
                onDelete={onDeletePost}
                onDismiss={onDismissPost}
              />

              {/* Inline Reels Shelf after first post */}
              {!showSavedOnly && postIdx === 0 && filteredReels.length > 0 && (
                <section
                  aria-label="Reels shelf"
                  className="bg-white border-y sm:border border-[#E2E9F3] sm:rounded-2xl p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-[15px] font-bold text-[#0F172A] flex items-center gap-2">
                      <Film className="w-4.5 h-4.5 text-[#1877F2]" />
                      {feedFilter === 'bollywood' ? 'Bollywood Reels' : 'Reels'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => onSelectReel(filteredReels[0].id)}
                      className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer"
                    >
                      See all
                    </button>
                  </div>
                  <div
                    data-no-tab-swipe="true"
                    className="flex gap-2.5 no-scrollbar pb-1 scroll-x-strip"
                  >
                    {filteredReels.slice(0, 8).map((reel) => (
                      <button
                        key={reel.id}
                        type="button"
                        onClick={() => onSelectReel(reel.id)}
                        className="group relative w-[124px] h-[206px] rounded-xl overflow-hidden shrink-0 bg-slate-900 text-left cursor-pointer select-none touch-manipulation"
                      >
                        {reel.mediaType === 'video' ? (
                          <video
                            src={reel.mediaURL}
                            poster={reel.thumbnailURL || undefined}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover pointer-events-none group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <img
                            src={reel.mediaURL}
                            alt={reel.caption || reel.authorName}
                            referrerPolicy="no-referrer"
                            draggable={false}
                            className="w-full h-full object-cover pointer-events-none select-none group-hover:scale-105 transition-transform duration-300"
                          />
                        )}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                        <span className="pointer-events-none absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/40 backdrop-blur-xs text-white flex items-center justify-center">
                          <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                        </span>
                        <div className="absolute bottom-2.5 left-2.5 right-2.5 text-white">
                          <p className="text-xs font-semibold leading-tight truncate">
                            {reel.authorName}
                          </p>
                          <p className="text-[11px] text-white/80 tabular-nums mt-0.5">
                            {formatCompactCount(reel.likesCount)} likes
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
