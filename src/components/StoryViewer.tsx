import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Send,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { PublicUser, SocialComment, Story } from '../types/socialx';
import { formatCompactCount, formatRelativeTime, LIMITS } from '../lib/validation';
import { getOverlayFontClass, parseReelOverlays } from '../lib/reelEffects';
import {
  findStoryMusicTrack,
  parseStoryMusicConfig,
  startStoryMusicLoop,
  STORY_STICKER_BADGES,
} from '../lib/storyMusic';
import {
  addStoryComment,
  deleteStoryComment,
  emptyStoryReactionsSummary,
  setStoryReaction,
  STORY_REACTIONS,
  subscribeStoryComments,
  subscribeStoryReactions,
  type StoryReactionsSummary,
  type StoryReactionType,
} from '../lib/storyInteractionsService';
import { lockBodyScroll, unlockBodyScroll } from '../lib/bodyScrollLock';
import { StoryMusicSticker } from './StoryMusicClipEditor';
import { Avatar } from './Avatar';

interface StoryViewerProps {
  stories: Story[];
  initialIndex: number | null;
  currentUser: PublicUser | null;
  onClose: () => void;
  onDeleteStory: (story: Story) => void;
  onOpenProfile: (authorUid: string) => void;
  onRequireAuth?: () => void;
  onNotify?: (msg: string) => void;
}

const IMAGE_DURATION_MS = 5000;

export function StoryViewer({
  stories,
  initialIndex,
  currentUser,
  onClose,
  onDeleteStory,
  onOpenProfile,
  onRequireAuth,
  onNotify,
}: StoryViewerProps) {
  const [activeIndex, setActiveIndex] = useState<number>(initialIndex ?? 0);
  const [progress, setProgress] = useState<number>(0);
  const [paused, setPaused] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);
  const [commentsOpen, setCommentsOpen] = useState<boolean>(false);
  const [commentText, setCommentText] = useState<string>('');
  const [sendingComment, setSendingComment] = useState<boolean>(false);
  const [reactionBusy, setReactionBusy] = useState<boolean>(false);
  const [floatingEmoji, setFloatingEmoji] = useState<{ emoji: string; key: number } | null>(null);

  // Live Firestore states for real stories
  const [reactionsSummary, setReactionsSummary] = useState<StoryReactionsSummary>(
    emptyStoryReactionsSummary
  );
  const [storyComments, setStoryComments] = useState<SocialComment[]>([]);

  // Local fallback states for featured demo stories (never written to Firestore)
  const [featuredReactions, setFeaturedReactions] = useState<
    Record<string, StoryReactionType | null>
  >({});
  const [featuredCommentsMap, setFeaturedCommentsMap] = useState<
    Record<string, SocialComment[]>
  >({});

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stopMusicRef = useRef<(() => void) | null>(null);
  const commentInputRef = useRef<HTMLInputElement | null>(null);
  const floatingTimerRef = useRef<number | null>(null);
  const lastOpenedIndexRef = useRef<number | null>(null);

  const isOpen = initialIndex !== null;

  // Body scroll lock while Story Viewer is open
  useEffect(() => {
    if (!isOpen) return;
    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [isOpen]);

  // Reset active story when opened with a new initialIndex
  useEffect(() => {
    if (initialIndex === null) {
      lastOpenedIndexRef.current = null;
      setMenuOpen(false);
      setConfirmDeleteOpen(false);
      setCommentsOpen(false);
      setCommentText('');
      return;
    }
    if (lastOpenedIndexRef.current === initialIndex) return;
    lastOpenedIndexRef.current = initialIndex;
    setActiveIndex(Math.min(Math.max(initialIndex, 0), Math.max(stories.length - 1, 0)));
    setProgress(0);
    setPaused(false);
    setMenuOpen(false);
    setConfirmDeleteOpen(false);
    setCommentsOpen(false);
    setCommentText('');
  }, [initialIndex, stories.length]);

  const story = isOpen ? stories[activeIndex] || null : null;
  const storyId = story?.id || null;
  const isFeaturedStory = Boolean(story?.isFeatured);

  // Clean up floating emoji timer on unmount
  useEffect(() => {
    return () => {
      if (floatingTimerRef.current !== null) {
        window.clearTimeout(floatingTimerRef.current);
      }
    };
  }, []);

  // Subscribe to live Firestore reactions & comments for the active story
  useEffect(() => {
    if (!isOpen || !storyId || isFeaturedStory) {
      setReactionsSummary(emptyStoryReactionsSummary());
      setStoryComments([]);
      return;
    }
    const unsubReactions = subscribeStoryReactions(
      storyId,
      currentUser?.uid ?? null,
      setReactionsSummary,
      () => {
        setReactionsSummary(emptyStoryReactionsSummary());
      }
    );
    const unsubComments = subscribeStoryComments(storyId, setStoryComments, () => {
      setStoryComments([]);
    });
    return () => {
      unsubReactions();
      unsubComments();
    };
  }, [isOpen, storyId, isFeaturedStory, currentUser?.uid]);

  // Effective paused state includes any open menu, confirm dialog, or comment drawer
  const effectivelyPaused = paused || menuOpen || confirmDeleteOpen || commentsOpen;

  const overlays = useMemo(
    () => parseReelOverlays(story?.overlaysJson),
    [story?.overlaysJson]
  );
  const musicConfig = useMemo(
    () => parseStoryMusicConfig(story?.musicTrack),
    [story?.musicTrack]
  );
  const musicTrack = useMemo(
    () => findStoryMusicTrack(musicConfig.trackId),
    [musicConfig.trackId]
  );
  const storyVolume =
    typeof story?.volume === 'number' ? Math.min(Math.max(story.volume, 0), 100) : 100;
  const trimStart =
    typeof story?.trimStart === 'number' && story.trimStart > 0 ? story.trimStart : 0;
  const trimEnd =
    typeof story?.trimEnd === 'number' && story.trimEnd > trimStart ? story.trimEnd : 0;
  const hasMusic = musicTrack.id !== 'none';

  // Effective reactions & comments (Firestore for live stories, local for featured demos)
  const effectiveReactions = useMemo<StoryReactionsSummary>(() => {
    if (!story) return emptyStoryReactionsSummary();
    if (!isFeaturedStory) return reactionsSummary;
    const myRx = featuredReactions[story.id] || null;
    const summary = emptyStoryReactionsSummary();
    if (myRx) {
      summary.counts[myRx] = 1;
      summary.total = 1;
      summary.myReaction = myRx;
    }
    return summary;
  }, [story, isFeaturedStory, reactionsSummary, featuredReactions]);

  const effectiveComments = useMemo<SocialComment[]>(() => {
    if (!story) return [];
    if (!isFeaturedStory) return storyComments;
    return featuredCommentsMap[story.id] || [];
  }, [story, isFeaturedStory, storyComments, featuredCommentsMap]);

  const topReactionEmojis = useMemo(() => {
    return STORY_REACTIONS.filter((opt) => effectiveReactions.counts[opt.type] > 0)
      .sort((a, b) => effectiveReactions.counts[b.type] - effectiveReactions.counts[a.type])
      .slice(0, 3)
      .map((opt) => opt.emoji);
  }, [effectiveReactions.counts]);

  function stopMusic() {
    if (stopMusicRef.current) {
      stopMusicRef.current();
      stopMusicRef.current = null;
    }
  }

  function resetTransientUi() {
    setMenuOpen(false);
    setConfirmDeleteOpen(false);
    setCommentsOpen(false);
    setCommentText('');
  }

  function goPrev() {
    stopMusic();
    resetTransientUi();
    if (activeIndex > 0) {
      setActiveIndex((prev) => prev - 1);
      setProgress(0);
      setPaused(false);
    } else {
      setProgress(0);
    }
  }

  function goNext() {
    stopMusic();
    resetTransientUi();
    if (activeIndex < stories.length - 1) {
      setActiveIndex((prev) => prev + 1);
      setProgress(0);
      setPaused(false);
    } else {
      onClose();
    }
  }

  // Image auto-advance timer
  useEffect(() => {
    if (!story || story.mediaType !== 'image' || effectivelyPaused) return;
    const stepMs = 50;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / IMAGE_DURATION_MS) * 100;
        if (next >= 100) {
          window.clearInterval(timer);
          if (activeIndex < stories.length - 1) {
            setActiveIndex((i) => i + 1);
            return 0;
          }
          onClose();
          return 100;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id, story?.mediaType, effectivelyPaused, activeIndex, stories.length]);

  // Video play/pause, volume & trim start sync
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !story || story.mediaType !== 'video') return;
    el.volume = storyVolume / 100;
    el.muted = muted || storyVolume <= 0;
    if (effectivelyPaused) {
      el.pause();
    } else {
      if (trimStart > 0 && el.currentTime < trimStart - 0.15) {
        el.currentTime = trimStart;
      }
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Autoplay policy fallback when unmuted
          el.muted = true;
          setMuted(true);
          void el.play().catch(() => {});
        });
      }
    }
  }, [effectivelyPaused, muted, story, storyVolume, trimStart]);

  // Background music playback sync when playing
  useEffect(() => {
    stopMusic();
    if (!story || !hasMusic || effectivelyPaused || muted) return;
    stopMusicRef.current = startStoryMusicLoop(
      musicTrack.id,
      Math.max(storyVolume, 35),
      {
        startSec: musicConfig.startSec,
        clipDurationSec: Math.min(15, Math.max(musicTrack.durationSec || 15, 1)),
      }
    );
    return () => stopMusic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    story?.id,
    hasMusic,
    musicTrack.id,
    musicConfig.startSec,
    effectivelyPaused,
    muted,
    storyVolume,
  ]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') setCommentsOpen(false);
        return;
      }
      if (e.key === 'Escape') {
        if (confirmDeleteOpen) {
          setConfirmDeleteOpen(false);
          return;
        }
        if (menuOpen) {
          setMenuOpen(false);
          return;
        }
        if (commentsOpen) {
          setCommentsOpen(false);
          return;
        }
        stopMusic();
        onClose();
      }
      if (e.key === 'ArrowRight' && !commentsOpen && !confirmDeleteOpen) goNext();
      if (e.key === 'ArrowLeft' && !commentsOpen && !confirmDeleteOpen) goPrev();
      if (e.key === ' ' && !commentsOpen && !confirmDeleteOpen) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeIndex, stories.length, commentsOpen, menuOpen, confirmDeleteOpen]);

  // Focus comment input when bottom drawer opens
  useEffect(() => {
    if (!commentsOpen) return;
    const t = window.setTimeout(() => {
      commentInputRef.current?.focus();
    }, 180);
    return () => window.clearTimeout(t);
  }, [commentsOpen]);

  async function handleSelectReaction(type: StoryReactionType) {
    if (!story) return;
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    if (muted) setMuted(false);

    const opt = STORY_REACTIONS.find((o) => o.type === type);
    const isRemoving = effectiveReactions.myReaction === type;

    if (!isRemoving && opt) {
      setFloatingEmoji({ emoji: opt.emoji, key: Date.now() });
      if (floatingTimerRef.current !== null) window.clearTimeout(floatingTimerRef.current);
      floatingTimerRef.current = window.setTimeout(() => setFloatingEmoji(null), 900);
    }

    if (story.isFeatured) {
      setFeaturedReactions((prev) => ({
        ...prev,
        [story.id]: isRemoving ? null : type,
      }));
      return;
    }

    if (reactionBusy) return;
    setReactionBusy(true);

    // Optimistic update so UI feels instant
    const prevSummary = reactionsSummary;
    setReactionsSummary((curr) => {
      const nextCounts = { ...curr.counts };
      let nextTotal = curr.total;
      if (curr.myReaction) {
        nextCounts[curr.myReaction] = Math.max(0, nextCounts[curr.myReaction] - 1);
        nextTotal = Math.max(0, nextTotal - 1);
      }
      if (!isRemoving) {
        nextCounts[type] = (nextCounts[type] || 0) + 1;
        nextTotal += 1;
      }
      return {
        counts: nextCounts,
        total: nextTotal,
        myReaction: isRemoving ? null : type,
      };
    });

    try {
      await setStoryReaction(story.id, currentUser.uid, isRemoving ? null : type);
    } catch {
      setReactionsSummary(prevSummary);
      onNotify?.('Could not update reaction. Please try again.');
    } finally {
      setReactionBusy(false);
    }
  }

  async function handleSubmitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!story || sendingComment) return;
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    const clean = commentText.trim();
    if (!clean) return;

    if (story.isFeatured) {
      const localCmt: SocialComment = {
        id: `local_scmt_${Date.now()}`,
        targetId: story.id,
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorUsername: currentUser.username,
        authorPhotoURL: currentUser.photoURL,
        text: clean,
        createdAt: Date.now(),
      };
      setFeaturedCommentsMap((prev) => ({
        ...prev,
        [story.id]: [...(prev[story.id] || []), localCmt],
      }));
      setCommentText('');
      onNotify?.('Comment posted');
      return;
    }

    setSendingComment(true);
    try {
      await addStoryComment(story.id, currentUser, clean);
      setCommentText('');
    } catch {
      onNotify?.('Could not post comment. Please try again.');
    } finally {
      setSendingComment(false);
    }
  }

  async function handleDeleteCommentItem(comment: SocialComment) {
    if (!story || !currentUser) return;
    if (story.isFeatured) {
      setFeaturedCommentsMap((prev) => ({
        ...prev,
        [story.id]: (prev[story.id] || []).filter((c) => c.id !== comment.id),
      }));
      return;
    }
    try {
      await deleteStoryComment(story.id, comment.id);
      onNotify?.('Comment deleted');
    } catch {
      onNotify?.('Could not delete comment');
    }
  }

  function handleConfirmDeleteStory() {
    if (!story) return;
    stopMusic();
    setConfirmDeleteOpen(false);
    setMenuOpen(false);
    onDeleteStory(story);
    onClose();
  }

  if (!isOpen || !story) return null;

  const isOwn = Boolean(currentUser?.uid && currentUser.uid === story.authorId && !story.isFeatured);
  const remainingHours =
    typeof story.expiresAt === 'number'
      ? Math.max(0, Math.ceil((story.expiresAt - Date.now()) / (60 * 60 * 1000)))
      : null;

  return (
    <div
      className="fixed inset-0 z-[75] bg-black flex items-center justify-center p-0 sm:p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Story viewer"
    >
      {/* Desktop Prev Arrow */}
      {activeIndex > 0 && (
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous story"
          className="hidden sm:flex absolute left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center transition-colors cursor-pointer z-20"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      {/* Story Card Stage */}
      <div className="relative w-full h-full sm:w-[420px] sm:h-[min(90vh,800px)] sm:rounded-2xl overflow-hidden bg-black flex flex-col justify-between shadow-2xl">
        {/* Centered Media Stage (original aspect ratio on black background) */}
        <div className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden">
          {story.mediaType === 'video' ? (
            <video
              ref={videoRef}
              key={story.id}
              src={story.mediaURL}
              autoPlay
              muted={muted || storyVolume <= 0}
              playsInline
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                v.volume = storyVolume / 100;
                if (trimStart > 0 && v.duration > trimStart) {
                  v.currentTime = trimStart;
                }
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (!v.duration || v.duration <= 0) return;
                const start = trimStart;
                const end = trimEnd > start && trimEnd <= v.duration ? trimEnd : v.duration;
                const span = Math.max(end - start, 0.25);
                if (v.currentTime >= end) {
                  goNext();
                  return;
                }
                const pct = ((v.currentTime - start) / span) * 100;
                setProgress(Math.min(Math.max(pct, 0), 100));
              }}
              onEnded={goNext}
              className="w-full h-full max-w-full max-h-full object-contain bg-black"
            />
          ) : (
            <img
              key={story.id}
              src={story.mediaURL}
              alt={story.caption || `${story.authorName}'s story`}
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full max-w-full max-h-full object-contain bg-black pointer-events-none"
            />
          )}
        </div>

        {/* Saved Text & Sticker Overlays */}
        {overlays.map((item) => (
          <div
            key={item.id}
            style={{
              left: `${item.x}%`,
              top: `${item.y}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className="absolute z-15 pointer-events-none"
          >
            {item.kind === 'sticker' ? (
              item.content.length > 2 && STORY_STICKER_BADGES.includes(item.content) ? (
                <span className="inline-block px-3.5 py-1.5 rounded-xl bg-[#1877F2] text-white font-black tracking-wider text-base shadow-lg border-2 border-white">
                  {item.content}
                </span>
              ) : (
                <span
                  className="block leading-none drop-shadow-lg"
                  style={{ fontSize: `${item.size || 44}px` }}
                >
                  {item.content}
                </span>
              )
            ) : (
              <span
                className={`inline-block px-3 py-1.5 rounded-xl max-w-[260px] text-center break-words leading-snug shadow-md ${getOverlayFontClass(
                  item.fontFamily
                )} ${
                  item.bgStyle === 'solid'
                    ? 'bg-slate-900'
                    : item.bgStyle === 'translucent'
                      ? 'bg-black/55 backdrop-blur-xs'
                      : ''
                }`}
                style={{
                  color: item.color || '#FFFFFF',
                  fontSize: `${item.size || 26}px`,
                }}
              >
                {item.content}
              </span>
            )}
          </div>
        ))}

        {/* Floating Reaction Burst Animation */}
        {floatingEmoji && (
          <div
            key={floatingEmoji.key}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 bottom-28 -translate-x-1/2 z-30 text-6xl drop-shadow-2xl animate-bounce"
          >
            {floatingEmoji.emoji}
          </div>
        )}

        {/* Top & Bottom Readability Scrims */}
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/35 to-transparent pointer-events-none z-10" />
        <div className="absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/92 via-black/55 to-transparent pointer-events-none z-10" />

        {/* Tap Zones (Left = Prev, Center = Pause/Play & unmute, Right = Next) */}
        <div className="absolute inset-y-24 inset-x-0 flex z-10">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous story"
            className="w-1/3 h-full cursor-pointer"
          />
          <button
            type="button"
            onClick={() => {
              if (muted) setMuted(false);
              setPaused((p) => !p);
            }}
            aria-label={paused ? 'Play story' : 'Pause story'}
            className="w-1/3 h-full cursor-pointer"
          />
          <button
            type="button"
            onClick={goNext}
            aria-label="Next story"
            className="w-1/3 h-full cursor-pointer"
          />
        </div>

        {/* Top Progress Bars + Clean Facebook-Style Author Header (Profile, Name, Time, Privacy, ..., Close) */}
        <header className="relative z-20 px-3 pt-safe mt-2.5 space-y-2.5">
          <div className="flex items-center gap-1">
            {stories.map((item, idx) => (
              <div
                key={item.id}
                className="flex-1 h-[3px] rounded-full bg-white/30 overflow-hidden"
              >
                <div
                  className="h-full bg-white transition-all duration-75 ease-linear"
                  style={{
                    width:
                      idx < activeIndex
                        ? '100%'
                        : idx === activeIndex
                          ? `${Math.min(progress, 100)}%`
                          : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label={`Open ${story.authorName}'s profile`}
              onClick={(e) => {
                e.stopPropagation();
                setPaused(true);
                videoRef.current?.pause();
                stopMusic();
                onClose();
                onOpenProfile(story.authorId);
              }}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer rounded-full pr-2 py-0.5 hover:bg-white/10 active:scale-[0.98] transition-all"
            >
              <div className="rounded-full ring-2 ring-[#1877F2] p-0.5 shrink-0">
                <Avatar src={story.authorPhotoURL} name={story.authorName} size="sm" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate drop-shadow-xs leading-tight">
                  {story.authorName}
                </p>
                <p className="text-[11px] text-white/80 truncate flex items-center gap-1 mt-0.5">
                  <Globe className="w-3 h-3 shrink-0" />
                  <span>
                    {story.isFeatured ? 'Featured story' : formatRelativeTime(story.createdAt)}
                  </span>
                  {remainingHours !== null && !story.isFeatured && (
                    <span className="inline-flex items-center gap-0.5 text-white/70">
                      · <Clock className="w-2.5 h-2.5" /> {remainingHours}h left
                    </span>
                  )}
                </p>
              </div>
            </button>

            <div className="relative flex items-center gap-1 shrink-0">
              {/* Three-dot Menu (Delete lives inside here with confirmation) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((o) => !o);
                }}
                aria-label="Story options"
                className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  stopMusic();
                  onClose();
                }}
                aria-label="Close story viewer"
                className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-11 z-40 w-48 rounded-2xl bg-[#1F2226] border border-white/15 shadow-2xl py-1.5 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        stopMusic();
                        onClose();
                        onOpenProfile(story.authorId);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-sm font-semibold text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                    >
                      <UserIcon className="w-4 h-4 text-white/80" />
                      View profile
                    </button>
                    {isOwn && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setConfirmDeleteOpen(true);
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-sm font-semibold text-rose-400 hover:bg-rose-500/15 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete Story
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Music Badge (read-only indicator; physical volume buttons control audio) */}
          {hasMusic && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/50 backdrop-blur-md px-3 py-1 border border-white/15 text-xs font-semibold text-white">
              <Music2 className="w-3.5 h-3.5 text-[#60A5FA]" />
              <span className="truncate max-w-[200px]">{musicTrack.title}</span>
            </div>
          )}
        </header>

        {/* Chosen Music Sticker Overlay (invisible when audio-only) */}
        {hasMusic && musicConfig.style !== 'audio-only' && (
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-15 pointer-events-none">
            <StoryMusicSticker
              track={musicTrack}
              style={musicConfig.style}
              playing={!effectivelyPaused && !muted}
            />
          </div>
        )}

        {/* Bottom Mentions, Caption, Live Reaction Summary, Comment Button & Facebook-Style Reaction Bar */}
        <footer className="relative z-20 px-3 pb-safe mb-2.5 pt-2 space-y-2">
          {Array.isArray(story.mentions) && story.mentions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {story.mentions.map((handle) => (
                <span
                  key={handle}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[#1877F2] text-xs font-bold shadow-xs"
                >
                  @{handle}
                </span>
              ))}
            </div>
          )}

          {story.caption && (
            <p className="text-sm font-medium text-white leading-snug drop-shadow-sm line-clamp-2">
              {story.caption}
            </p>
          )}

          {/* Live Reaction Summary + Comment Count Trigger */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {effectiveReactions.total > 0 ? (
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-xs border border-white/10">
                  <span className="inline-flex items-center -space-x-1 text-sm leading-none">
                    {topReactionEmojis.map((em, i) => (
                      <span key={`${em}-${i}`}>{em}</span>
                    ))}
                  </span>
                  <span className="text-[12px] font-bold text-white tabular-nums ml-0.5">
                    {formatCompactCount(effectiveReactions.total)}
                  </span>
                </div>
              ) : (
                <span className="text-[11.5px] text-white/70 font-medium">
                  React to this story
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (muted) setMuted(false);
                setCommentsOpen(true);
              }}
              aria-label="Open story comments"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 backdrop-blur-xs text-white text-[12px] font-semibold cursor-pointer transition-colors touch-manipulation"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Comment</span>
              <span className="tabular-nums text-white/90 font-bold">
                {formatCompactCount(effectiveComments.length)}
              </span>
            </button>
          </div>

          {/* Facebook-Style 6-Reaction Bar */}
          <div
            data-no-tab-swipe="true"
            className="flex items-center gap-1.5 no-scrollbar scroll-x-strip py-0.5"
          >
            {STORY_REACTIONS.map((opt) => {
              const active = effectiveReactions.myReaction === opt.type;
              const count = effectiveReactions.counts[opt.type];
              return (
                <button
                  key={opt.type}
                  type="button"
                  disabled={reactionBusy}
                  onClick={() => void handleSelectReaction(opt.type)}
                  aria-pressed={active}
                  aria-label={`${opt.label} reaction`}
                  className={`shrink-0 h-10 px-2.5 rounded-full flex items-center gap-1 border transition-transform active:scale-90 cursor-pointer touch-manipulation ${
                    active
                      ? `${opt.activeClass} border-white/60 shadow-lg scale-[1.04]`
                      : 'bg-black/55 hover:bg-black/75 border-white/15 text-white backdrop-blur-xs'
                  }`}
                >
                  <span className="text-[19px] leading-none">{opt.emoji}</span>
                  <span className="text-[11px] font-bold whitespace-nowrap">
                    {count > 0 ? formatCompactCount(count) : opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </footer>

        {/* Delete Story Confirmation Dialog */}
        {confirmDeleteOpen && (
          <div
            className="absolute inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-5"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-delete-story-title"
          >
            <div className="w-full max-w-[300px] rounded-2xl bg-[#1F2226] border border-white/15 p-5 shadow-2xl space-y-4">
              <div className="space-y-1.5 text-center">
                <h3
                  id="confirm-delete-story-title"
                  className="text-base font-bold text-white"
                >
                  Delete this story?
                </h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  This story will be permanently removed from your profile and the Home feed.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="flex-1 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteStory}
                  className="flex-1 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Smooth Bottom Comment Drawer */}
        {commentsOpen && (
          <div className="absolute inset-0 z-40 flex flex-col justify-end">
            <div
              className="flex-1 bg-black/50 backdrop-blur-[1px]"
              onClick={() => setCommentsOpen(false)}
            />
            <section
              aria-label="Story comments"
              className="w-full max-h-[68%] bg-[#18191A] border-t border-white/15 rounded-t-3xl flex flex-col shadow-2xl pb-safe"
            >
              <div className="pt-2.5 pb-2 px-4 border-b border-white/10 flex flex-col items-center gap-2">
                <span className="w-10 h-1 rounded-full bg-white/25" />
                <div className="w-full flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white tabular-nums">
                    Comments ({effectiveComments.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCommentsOpen(false)}
                    aria-label="Close comments"
                    className="w-8 h-8 rounded-full hover:bg-white/10 text-white/80 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4.5 h-4.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
                {effectiveComments.length === 0 ? (
                  <p className="text-center text-xs text-white/60 py-8">
                    No comments yet. Be the first to comment!
                  </p>
                ) : (
                  effectiveComments.map((cmt) => {
                    const canDeleteComment = Boolean(
                      currentUser &&
                        (currentUser.uid === cmt.authorId || currentUser.uid === story.authorId)
                    );
                    return (
                      <div key={cmt.id} className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCommentsOpen(false);
                            stopMusic();
                            onClose();
                            onOpenProfile(cmt.authorId);
                          }}
                          className="shrink-0 cursor-pointer"
                        >
                          <Avatar
                            src={cmt.authorPhotoURL}
                            name={cmt.authorName}
                            size="xs"
                          />
                        </button>
                        <div className="min-w-0 flex-1 bg-white/10 rounded-2xl px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[12.5px] font-bold text-white truncate">
                              {cmt.authorName}
                              {cmt.authorUsername && (
                                <span className="ml-1.5 text-[11px] font-normal text-white/55">
                                  @{cmt.authorUsername}
                                </span>
                              )}
                            </p>
                            <span className="text-[10.5px] text-white/55 whitespace-nowrap shrink-0">
                              {formatRelativeTime(cmt.createdAt)}
                            </span>
                          </div>
                          <p className="text-[13px] text-white/90 break-words leading-snug mt-0.5">
                            {cmt.text}
                          </p>
                        </div>
                        {canDeleteComment && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCommentItem(cmt)}
                            aria-label="Delete comment"
                            className="p-1.5 text-white/45 hover:text-rose-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={(e) => void handleSubmitComment(e)}
                className="px-3 py-2.5 border-t border-white/10 flex items-center gap-2 bg-[#18191A]"
              >
                <Avatar
                  src={currentUser?.photoURL}
                  name={currentUser?.displayName || 'You'}
                  size="xs"
                />
                <input
                  ref={commentInputRef}
                  type="text"
                  value={commentText}
                  maxLength={LIMITS.comment}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 h-9 rounded-full bg-white/12 focus:bg-white/18 border border-white/15 px-3.5 text-[13px] text-white placeholder:text-white/55 focus:outline-none focus:border-white/40"
                />
                <button
                  type="submit"
                  disabled={sendingComment || !commentText.trim()}
                  aria-label="Send comment"
                  className="w-9 h-9 rounded-full bg-[#1877F2] hover:bg-[#166FE5] disabled:bg-white/15 disabled:text-white/40 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </section>
          </div>
        )}
      </div>

      {/* Desktop Next Arrow */}
      {activeIndex < stories.length - 1 && (
        <button
          type="button"
          onClick={goNext}
          aria-label="Next story"
          className="hidden sm:flex absolute right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center transition-colors cursor-pointer z-20"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}
    </div>
  );
}
