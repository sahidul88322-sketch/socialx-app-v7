import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Forward,
  Loader2,
  Maximize2,
  MessageCircle,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  ThumbsUp,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type { FeedPost, PublicUser } from '../types/socialx';
import { lockBodyScroll, unlockBodyScroll } from '../lib/bodyScrollLock';
import { isPlatformOwnerEmail } from '../lib/payoutRequestsService';
import {
  formatCompactCount,
  formatRelativeTime,
  resolvePostAuthorName,
} from '../lib/validation';
import { auth } from '../lib/firebase';
import { Avatar } from './Avatar';

interface BlogVideoViewerModalProps {
  open: boolean;
  videos: FeedPost[];
  initialPostId: string | null;
  selectedPost?: FeedPost | null;
  users: PublicUser[];
  currentUser: PublicUser | null;
  likedPostIds: Set<string>;
  savedPostIds: Set<string>;
  followingIds: Set<string>;
  onClose: () => void;
  onLike: (post: FeedPost) => void;
  onOpenComments: (post: FeedPost) => void;
  onAddFeaturedComment?: (targetId: string, text: string) => void;
  onShare: (post: FeedPost) => void;
  onSave: (post: FeedPost) => void;
  onFollow: (authorUid: string) => void;
  onOpenProfile: (authorUid: string) => void;
  onDelete?: (post: FeedPost) => Promise<void> | void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function resolvePostVideoUrl(post: FeedPost): string {
  const legacy = (post as FeedPost & { videoUrl?: string }).videoUrl;
  return (post.originalMediaURL || post.mediaURL || legacy || '').trim();
}

function resolvePostThumbnailUrl(post: FeedPost): string {
  const legacy = (post as FeedPost & { thumbnailUrl?: string }).thumbnailUrl;
  return (post.thumbnailURL || legacy || '').trim();
}

export function BlogVideoViewerModal({
  open,
  videos,
  initialPostId,
  selectedPost = null,
  users,
  currentUser,
  likedPostIds,
  savedPostIds,
  followingIds,
  onClose,
  onLike,
  onOpenComments,
  onShare,
  onSave,
  onFollow,
  onOpenProfile,
  onDelete,
  onRequireAuth: _onRequireAuth,
  onNotify: _onNotify,
}: BlogVideoViewerModalProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const swipeStartYRef = useRef<number | null>(null);
  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartTimeRef = useRef<number>(0);
  const swipeMovedRef = useRef(false);
  const lastTapRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const closedByHistoryRef = useRef(false);
  const skipHistoryBackOnCloseRef = useRef(false);
  const lastOpenedPostIdRef = useRef<string | null>(null);
  const nextTimerRef = useRef<number | null>(null);

  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [chromeHidden, setChromeHidden] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [nextCountdown, setNextCountdown] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingVideo, setDeletingVideo] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [playPulse, setPlayPulse] = useState<'play' | 'pause' | null>(null);

  const userMap = useMemo(() => {
    const map = new Map<string, PublicUser>();
    users.forEach((u) => map.set(u.uid, u));
    if (currentUser) map.set(currentUser.uid, currentUser);
    return map;
  }, [users, currentUser]);

  // Lock onto the exact tapped post ID when opened (never reset on live Firestore list updates)
  useEffect(() => {
    if (!open) {
      lastOpenedPostIdRef.current = null;
      return;
    }
    const targetId = selectedPost?.id || initialPostId || null;
    if (!targetId || lastOpenedPostIdRef.current === targetId) return;
    lastOpenedPostIdRef.current = targetId;
    setActivePostId(targetId);
    setChromeHidden(false);
    setCaptionExpanded(false);
    setNextCountdown(null);
    setMenuOpen(false);
    setConfirmDeleteOpen(false);
    setDeletingVideo(false);
    setPlaybackError(false);
    setIsBuffering(true);
    setDragOffsetY(0);
    setReloadNonce(0);
  }, [open, initialPostId, selectedPost?.id]);

  // Strictly match by exact post ID — NEVER fall back to videos[0] / a random video
  const currentIndex = useMemo(() => {
    if (!open || !activePostId) return -1;
    return videos.findIndex((v) => v.id === activePostId);
  }, [open, activePostId, videos]);

  const activePost = useMemo(() => {
    if (!open) return null;
    const effectiveId = activePostId || selectedPost?.id || initialPostId || null;
    if (!effectiveId) return null;
    const liveMatch = videos.find((v) => v.id === effectiveId);
    if (liveMatch) return liveMatch;
    if (selectedPost && selectedPost.id === effectiveId) return selectedPost;
    return null;
  }, [open, activePostId, initialPostId, selectedPost, videos]);

  const nextPost =
    open && currentIndex >= 0 && currentIndex < videos.length - 1
      ? videos[currentIndex + 1]
      : null;

  const clearNextTimer = useCallback(() => {
    if (nextTimerRef.current !== null) {
      window.clearInterval(nextTimerRef.current);
      nextTimerRef.current = null;
    }
  }, []);

  const goToIndex = useCallback(
    (nextIdx: number) => {
      if (videos.length === 0) return;
      const clamped = Math.max(0, Math.min(videos.length - 1, nextIdx));
      const target = videos[clamped];
      if (!target || target.id === activePostId) return;
      clearNextTimer();
      setNextCountdown(null);
      setCaptionExpanded(false);
      setPlaybackError(false);
      setIsBuffering(true);
      setCurrentTime(0);
      setDuration(0);
      setMenuOpen(false);
      setConfirmDeleteOpen(false);
      setReloadNonce(0);
      setDragOffsetY(0);
      setActivePostId(target.id);
    },
    [videos, activePostId, clearNextTimer]
  );

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      clearNextTimer();
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, [clearNextTimer]);

  // Reset playback state when active video changes
  useEffect(() => {
    if (!open || !activePost) return;
    setPlaybackError(false);
    setCurrentTime(0);
    setDuration(activePost.durationSec || 0);
    setNextCountdown(null);
    clearNextTimer();

    const vid = videoRef.current;
    if (vid) {
      vid.currentTime = 0;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise
          .then(() => setIsPlaying(true))
          .catch(() => {
            // Autoplay fallback: retry muted so video still starts smoothly
            vid.muted = true;
            setIsMuted(true);
            vid
              .play()
              .then(() => setIsPlaying(true))
              .catch(() => setIsPlaying(false));
          });
      }
    }
  }, [open, activePost?.id, reloadNonce, clearNextTimer]);

  // Sync browser fullscreenchange event
  useEffect(() => {
    const onFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null })
          .webkitFullscreenElement;
      const active = Boolean(fsEl);
      setIsFullScreen(active);
      if (!active) {
        setChromeHidden(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Body scroll lock and Back button support (runs strictly once per viewer open)
  useEffect(() => {
    if (!open) return;
    closedByHistoryRef.current = false;
    skipHistoryBackOnCloseRef.current = false;

    lockBodyScroll();

    try {
      window.history.pushState({ socialxBlogVideoViewer: true }, '');
    } catch {
      // Ignore if iframe restricts pushState
    }

    const handlePopState = () => {
      closedByHistoryRef.current = true;
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      unlockBodyScroll();
      window.removeEventListener('popstate', handlePopState);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      if (
        !closedByHistoryRef.current &&
        !skipHistoryBackOnCloseRef.current &&
        window.history.state?.socialxBlogVideoViewer
      ) {
        window.history.back();
      }
    };
  }, [open]);

  // Keyboard shortcuts (Escape, Arrow navigation, Space play/pause)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        if (confirmDeleteOpen) {
          setConfirmDeleteOpen(false);
          return;
        }
        if (menuOpen) {
          setMenuOpen(false);
          return;
        }
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
          return;
        }
        onCloseRef.current();
      } else if (confirmDeleteOpen || menuOpen) {
        return;
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        goToIndex(currentIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        goToIndex(currentIndex - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        const vid = videoRef.current;
        if (!vid) return;
        if (vid.paused) {
          void vid.play().then(() => setIsPlaying(true)).catch(() => {});
        } else {
          vid.pause();
          setIsPlaying(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, currentIndex, goToIndex, confirmDeleteOpen, menuOpen]);

  const handleToggleFullScreen = useCallback(async () => {
    const el = rootRef.current;
    const vid = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;

    if (!el) return;

    const currentFs =
      document.fullscreenElement ||
      (document as Document & { webkitFullscreenElement?: Element | null })
        .webkitFullscreenElement;

    if (currentFs) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Fallback visual toggle
      }
      setIsFullScreen(false);
      setChromeHidden(false);
      return;
    }

    // Attempt real browser Fullscreen API, with graceful visual full-screen fallback
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        setIsFullScreen(true);
        setChromeHidden((prev) => !prev);
        return;
      }
      const wkEl = el as HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void };
      if (wkEl.webkitRequestFullscreen) {
        await wkEl.webkitRequestFullscreen();
        setIsFullScreen(true);
        setChromeHidden((prev) => !prev);
        return;
      }
      if (vid?.webkitEnterFullscreen) {
        vid.webkitEnterFullscreen();
        return;
      }
    } catch {
      // Mobile WebView / iFrame fallback: toggle immersive chrome-free full screen mode
    }

    setChromeHidden((prev) => {
      const next = !prev;
      setIsFullScreen(next);
      return next;
    });
  }, []);

  const triggerPlayPulse = useCallback((state: 'play' | 'pause') => {
    setPlayPulse(state);
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setPlayPulse(null);
      pulseTimerRef.current = null;
    }, 520);
  }, []);

  const unmuteIfFallback = useCallback(() => {
    const vid = videoRef.current;
    if (vid && vid.muted) {
      vid.muted = false;
      setIsMuted(false);
    }
  }, []);

  const handleTogglePlayPause = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      const vid = videoRef.current;
      if (!vid) return;
      unmuteIfFallback();
      if (vid.paused) {
        void vid.play().then(() => setIsPlaying(true)).catch(() => {});
        triggerPlayPulse('play');
      } else {
        vid.pause();
        setIsPlaying(false);
        triggerPlayPulse('pause');
      }
    },
    [triggerPlayPulse, unmuteIfFallback]
  );

  const handleVideoTap = useCallback(() => {
    if (swipeMovedRef.current) {
      swipeMovedRef.current = false;
      return;
    }
    unmuteIfFallback();
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      handleTogglePlayPause();
      return;
    }
    lastTapRef.current = now;
    if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      setChromeHidden((prev) => {
        const next = !prev;
        if (!document.fullscreenElement) {
          setIsFullScreen(next);
        }
        return next;
      });
    }, 240);
  }, [handleTogglePlayPause, unmuteIfFallback]);

  const handleVideoEnded = useCallback(() => {
    setIsPlaying(false);
    if (!nextPost) return;
    const nextId = nextPost.id;
    clearNextTimer();
    setNextCountdown(3);
    nextTimerRef.current = window.setInterval(() => {
      setNextCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearNextTimer();
          setIsBuffering(true);
          setActivePostId(nextId);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  }, [nextPost, clearNextTimer]);

  const handleReplay = useCallback(() => {
    clearNextTimer();
    setNextCountdown(null);
    const vid = videoRef.current;
    if (vid) {
      vid.currentTime = 0;
      void vid.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  }, [clearNextTimer]);

  const handleBack = useCallback(() => {
    clearNextTimer();
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    onClose();
  }, [clearNextTimer, onClose]);

  const handleNavigateToProfile = useCallback(
    (authorUid: string) => {
      clearNextTimer();
      skipHistoryBackOnCloseRef.current = true;
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      onClose();
      onOpenProfile(authorUid);
    },
    [clearNextTimer, onClose, onOpenProfile]
  );

  const handleConfirmDeleteVideo = useCallback(async () => {
    if (!activePost || !onDelete || deletingVideo) return;
    setDeletingVideo(true);
    const remaining = videos.filter((v) => v.id !== activePost.id);
    const fallbackNext =
      currentIndex >= 0 && currentIndex < videos.length - 1
        ? videos[currentIndex + 1]
        : currentIndex > 0
          ? videos[currentIndex - 1]
          : remaining[0] || null;
    try {
      await onDelete(activePost);
      setConfirmDeleteOpen(false);
      setMenuOpen(false);
      if (fallbackNext) {
        clearNextTimer();
        setNextCountdown(null);
        setPlaybackError(false);
        setIsBuffering(true);
        setActivePostId(fallbackNext.id);
      } else {
        onClose();
      }
    } catch {
      // Parent handler already shows a user-facing error toast
      setConfirmDeleteOpen(false);
    } finally {
      setDeletingVideo(false);
    }
  }, [activePost, onDelete, deletingVideo, videos, currentIndex, clearNextTimer, onClose]);

  if (!open || !activePost) return null;

  const authorProfile = userMap.get(activePost.authorId) || null;
  const activeVideoUrl = resolvePostVideoUrl(activePost);
  const activeThumbUrl = resolvePostThumbnailUrl(activePost);
  const displayName = resolvePostAuthorName({
    postAuthorName: activePost.authorName,
    authDisplayName: auth.currentUser?.displayName || currentUser?.displayName,
    authEmail: auth.currentUser?.email,
    fallbackProfileName: authorProfile?.displayName,
  });
  const avatarSrc = activePost.authorPhotoURL || authorProfile?.photoURL;
  const isVerified = Boolean(authorProfile?.verified);
  const isOwn = Boolean(currentUser?.uid && currentUser.uid === activePost.authorId);
  const canDeleteVideo = Boolean(
    onDelete &&
      currentUser &&
      (isOwn ||
        isPlatformOwnerEmail(
          auth.currentUser?.email,
          auth.currentUser?.emailVerified
        ))
  );
  const isLiked = likedPostIds.has(activePost.id);
  const isSaved = savedPostIds.has(activePost.id);
  const isFollowing = followingIds.has(activePost.authorId);
  const relativeTime = formatRelativeTime(activePost.createdAt);
  const captionBody = activePost.text || '';
  const isLongCaption = captionBody.length > 95;
  const shownCaption =
    isLongCaption && !captionExpanded ? `${captionBody.slice(0, 95)}...` : captionBody;
  const progressPct =
    duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Full screen video player"
      className="fixed inset-0 z-[75] bg-black text-white flex flex-col overflow-hidden select-none"
    >
      {/* Top Bar */}
      <header
        className={`absolute top-0 inset-x-0 z-30 pt-safe bg-gradient-to-b from-black/80 via-black/35 to-transparent transition-opacity duration-200 ${
          chromeHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back to Home Feed"
            className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            {videos.length > 1 && currentIndex >= 0 && (
              <span className="px-2.5 h-8 rounded-full bg-black/45 backdrop-blur-xs text-[12px] font-semibold text-white/90 inline-flex items-center tabular-nums">
                {currentIndex + 1} / {videos.length}
              </span>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleToggleFullScreen();
              }}
              aria-label={isFullScreen ? 'Exit full screen' : 'Full screen'}
              className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              {isFullScreen ? (
                <Minimize2 className="w-5 h-5" />
              ) : (
                <Maximize2 className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Center Video Canvas (Original Aspect Ratio, Black Background, Swipe Up/Down) */}
      <div
        onClick={handleVideoTap}
        onTouchStart={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest('button, input, textarea, form, aside, header')) {
            swipeStartYRef.current = null;
            return;
          }
          const t = e.touches[0];
          if (!t) return;
          swipeStartYRef.current = t.clientY;
          swipeStartXRef.current = t.clientX;
          swipeStartTimeRef.current = Date.now();
          swipeMovedRef.current = false;
        }}
        onTouchMove={(e) => {
          const startY = swipeStartYRef.current;
          const startX = swipeStartXRef.current;
          const t = e.touches[0];
          if (startY === null || startX === null || !t) return;
          const dy = t.clientY - startY;
          const dx = t.clientX - startX;
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
            swipeMovedRef.current = true;
            const atTopEdge = currentIndex <= 0 && dy > 0;
            const atBottomEdge = currentIndex >= videos.length - 1 && dy < 0;
            const damped = atTopEdge || atBottomEdge ? dy * 0.22 : Math.max(-140, Math.min(140, dy));
            setDragOffsetY(damped);
          }
        }}
        onTouchEnd={(e) => {
          const startY = swipeStartYRef.current;
          swipeStartYRef.current = null;
          swipeStartXRef.current = null;
          setDragOffsetY(0);
          if (startY === null || e.changedTouches.length === 0) return;
          const deltaY = startY - e.changedTouches[0].clientY;
          const elapsed = Math.max(1, Date.now() - swipeStartTimeRef.current);
          const velocity = Math.abs(deltaY) / elapsed;
          const isSwipe = Math.abs(deltaY) > 55 || (Math.abs(deltaY) > 35 && velocity > 0.45);
          if (isSwipe && currentIndex >= 0) {
            swipeMovedRef.current = true;
            if (deltaY > 0 && currentIndex < videos.length - 1) {
              goToIndex(currentIndex + 1);
            } else if (deltaY < 0 && currentIndex > 0) {
              goToIndex(currentIndex - 1);
            }
          }
        }}
        onTouchCancel={() => {
          swipeStartYRef.current = null;
          swipeStartXRef.current = null;
          setDragOffsetY(0);
        }}
        className="flex-1 relative w-full h-full bg-black flex items-center justify-center overflow-hidden cursor-pointer touch-none"
      >
        <div
          style={{
            transform: dragOffsetY ? `translateY(${dragOffsetY}px)` : undefined,
            transition: dragOffsetY === 0 ? 'transform 180ms ease-out' : 'none',
          }}
          className="w-full h-full flex items-center justify-center"
        >
          {activeVideoUrl ? (
            <video
              key={`${activePost.id}-${activeVideoUrl}-${reloadNonce}`}
              ref={videoRef}
              src={activeVideoUrl}
              poster={activeThumbUrl || undefined}
              autoPlay
              muted={isMuted}
              playsInline
              preload="auto"
              onLoadStart={() => {
                setIsBuffering(true);
                setPlaybackError(false);
              }}
              onWaiting={() => setIsBuffering(true)}
              onStalled={() => setIsBuffering(true)}
              onCanPlay={() => setIsBuffering(false)}
              onPlaying={() => {
                setIsBuffering(false);
                setIsPlaying(true);
              }}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => {
                if (Number.isFinite(e.currentTarget.duration)) {
                  setDuration(e.currentTarget.duration);
                }
              }}
              onEnded={handleVideoEnded}
              onError={() => {
                setIsBuffering(false);
                setPlaybackError(true);
                setIsPlaying(false);
              }}
              className="w-full h-full max-w-full max-h-full object-contain bg-black"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 px-6 text-center">
              <AlertCircle className="w-8 h-8 text-amber-400" />
              <p className="text-sm font-medium text-white/90">
                Video source URL is missing for this post.
              </p>
            </div>
          )}
        </div>

        {/* Loading / Buffering Spinner */}
        {isBuffering && activeVideoUrl && !playbackError && (
          <div
            aria-label="Loading video"
            className="pointer-events-none absolute z-20 flex items-center justify-center"
          >
            <span className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-xs border border-white/15 flex items-center justify-center">
              <Loader2 className="w-6 h-6 text-white animate-spin" />
            </span>
          </div>
        )}

        {/* Double-Tap Play/Pause Pulse Feedback */}
        {playPulse && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-20 w-16 h-16 rounded-full bg-black/55 border border-white/25 text-white flex items-center justify-center backdrop-blur-xs animate-ping"
          >
            {playPulse === 'play' ? (
              <Play className="w-7 h-7 fill-white ml-0.5" />
            ) : (
              <Pause className="w-7 h-7 fill-white" />
            )}
          </div>
        )}

        {/* Paused Indicator */}
        {!isPlaying && !isBuffering && activeVideoUrl && !playbackError && nextCountdown === null && (
          <button
            type="button"
            onClick={handleTogglePlayPause}
            aria-label="Play video"
            className="absolute z-20 w-16 h-16 rounded-full bg-black/60 hover:bg-black/75 border border-white/25 text-white flex items-center justify-center shadow-xl backdrop-blur-xs cursor-pointer"
          >
            <Play className="w-7 h-7 fill-white ml-0.5" />
          </button>
        )}

        {/* Playback Error Overlay */}
        {playbackError && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-30 bg-black/80 flex flex-col items-center justify-center gap-3 px-6 text-center"
          >
            <AlertCircle className="w-8 h-8 text-amber-400" />
            <p className="text-sm font-medium text-white/90">
              Video could not be loaded. Check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => {
                setPlaybackError(false);
                setReloadNonce((n) => n + 1);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Auto-Advance "Next Video" Prompt When Finished */}
        {nextCountdown !== null && nextPost && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-4 bottom-40 sm:bottom-36 z-30 max-w-sm mx-auto rounded-2xl bg-[#18191A]/95 border border-white/15 p-3.5 shadow-2xl backdrop-blur-md space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-white/80">
              <span className="font-bold text-white flex items-center gap-1.5">
                <SkipForward className="w-4 h-4 text-[#1877F2]" />
                Next video in {nextCountdown}s
              </span>
              <button
                type="button"
                onClick={() => {
                  clearNextTimer();
                  setNextCountdown(null);
                }}
                className="text-white/70 hover:text-white font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <p className="text-[13px] font-semibold text-white line-clamp-1">
              {nextPost.title || nextPost.text || nextPost.authorName}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => goToIndex(currentIndex + 1)}
                className="flex-1 h-9 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold cursor-pointer"
              >
                Play next
              </button>
              <button
                type="button"
                onClick={handleReplay}
                className="h-9 px-3.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Click-outside backdrop for Three-Dot Menu */}
      {menuOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30"
        />
      )}

      {/* Right-Side Action Rail (Clean Borderless Facebook Style: Like, Comment, Share, Bookmark, ...) */}
      <aside
        aria-label="Video actions"
        className={`absolute right-3 bottom-[calc(0.85rem+env(safe-area-inset-bottom,0px))] sm:bottom-5 z-30 flex flex-col items-center gap-4 transition-opacity duration-200 ${
          chromeHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {videos.length > 1 && (
          <div className="hidden sm:flex flex-col gap-1.5 mb-1">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() => goToIndex(currentIndex - 1)}
              aria-label="Previous video"
              className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 disabled:opacity-30 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              disabled={currentIndex >= videos.length - 1}
              onClick={() => goToIndex(currentIndex + 1)}
              aria-label="Next video"
              className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 disabled:opacity-30 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => onLike(activePost)}
          aria-label={isLiked ? 'Unlike video' : 'Like video'}
          className="flex flex-col items-center gap-1 cursor-pointer active:scale-90 transition-transform touch-manipulation"
        >
          <ThumbsUp
            className={`w-7 h-7 stroke-[1.9] drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] transition-colors ${
              isLiked ? 'text-[#1877F2] fill-[#1877F2]' : 'text-white'
            }`}
          />
          <span className="text-[12px] font-bold text-white leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tabular-nums">
            {formatCompactCount(activePost.likesCount)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenComments(activePost)}
          aria-label="Open comments"
          className="flex flex-col items-center gap-1 cursor-pointer active:scale-90 transition-transform touch-manipulation"
        >
          <MessageCircle className="w-7 h-7 stroke-[1.9] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]" />
          <span className="text-[12px] font-bold text-white leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tabular-nums">
            {formatCompactCount(activePost.commentsCount)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onShare(activePost)}
          aria-label="Share video"
          className="flex flex-col items-center gap-1 cursor-pointer active:scale-90 transition-transform touch-manipulation"
        >
          <Forward className="w-7 h-7 stroke-[1.9] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]" />
          <span className="text-[12px] font-bold text-white leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tabular-nums">
            {formatCompactCount(activePost.sharesCount)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSave(activePost)}
          aria-label={isSaved ? 'Unsave video' : 'Save video'}
          className="flex flex-col items-center gap-1 cursor-pointer active:scale-90 transition-transform touch-manipulation"
        >
          <Bookmark
            className={`w-7 h-7 stroke-[1.9] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] transition-colors ${
              isSaved ? 'fill-white' : ''
            }`}
          />
          <span className="text-[12px] font-bold text-white leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tabular-nums">
            {formatCompactCount(Math.max(0, activePost.savesCount ?? 0))}
          </span>
        </button>

        {/* Three-Dot Menu Directly Below Bookmark */}
        <div className="relative pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            aria-label="More options"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="w-9 h-7 flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer touch-manipulation"
          >
            <MoreHorizontal className="w-7 h-7 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              className="absolute right-13 bottom-0 min-w-[180px] rounded-xl bg-[#1F2226] border border-white/15 shadow-2xl overflow-hidden py-1 z-40"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  handleNavigateToProfile(activePost.authorId);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-[13px] font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <UserIcon className="w-4 h-4 text-white/80 shrink-0" />
                <span>View profile</span>
              </button>

              {canDeleteVideo && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    videoRef.current?.pause();
                    setIsPlaying(false);
                    setConfirmDeleteOpen(true);
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-[13px] font-semibold text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer border-t border-white/10"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>Delete Video</span>
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Bottom Overlay: Clean Profile, Follow, Caption & Flush Progress Line */}
      <footer
        className={`absolute bottom-0 inset-x-0 z-20 pb-[calc(0.95rem+env(safe-area-inset-bottom,0px))] bg-gradient-to-t from-black/90 via-black/45 to-transparent transition-opacity duration-200 ${
          chromeHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="px-3.5 pt-8 pb-0.5 max-w-2xl mx-auto">
          {/* Profile + Follow */}
          <div className="pr-14 space-y-1.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => handleNavigateToProfile(activePost.authorId)}
                className="shrink-0 cursor-pointer"
              >
                <Avatar src={avatarSrc} name={displayName} size="sm" />
              </button>

              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <button
                  type="button"
                  onClick={() => handleNavigateToProfile(activePost.authorId)}
                  className="text-[14.5px] font-bold text-white hover:underline truncate cursor-pointer"
                >
                  {displayName}
                </button>
                {isVerified && (
                  <BadgeCheck className="w-4 h-4 text-[#1877F2] fill-white shrink-0" />
                )}
                <span className="text-[11.5px] text-white/70 whitespace-nowrap">
                  · {relativeTime}
                </span>
              </div>

              {!isOwn && (
                <button
                  type="button"
                  onClick={() => onFollow(activePost.authorId)}
                  className={`ml-1 h-7 px-3 rounded-lg text-[12px] font-bold shrink-0 cursor-pointer transition-colors ${
                    isFollowing
                      ? 'bg-white/20 hover:bg-white/30 text-white'
                      : 'bg-[#1877F2] hover:bg-[#166FE5] text-white'
                  }`}
                >
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>

            {/* Caption */}
            {(activePost.title || captionBody) && (
              <div className="space-y-0.5 text-left">
                {activePost.title && (
                  <p className="text-[14px] font-bold text-white leading-snug line-clamp-1">
                    {activePost.title}
                  </p>
                )}
                {captionBody && (
                  <p className="text-[13px] text-white/90 leading-snug break-words">
                    {shownCaption}
                    {isLongCaption && (
                      <button
                        type="button"
                        onClick={() => setCaptionExpanded((v) => !v)}
                        className="ml-1.5 font-bold text-white hover:underline cursor-pointer"
                      >
                        {captionExpanded ? 'See less' : 'See more'}
                      </button>
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Flush Bottom Interactive Seek Line */}
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.1}
          value={Math.min(currentTime, duration > 0 ? duration : 1)}
          aria-label="Seek video"
          onChange={(e) => {
            const nextTime = Number(e.target.value);
            setCurrentTime(nextTime);
            if (videoRef.current && Number.isFinite(nextTime)) {
              videoRef.current.currentTime = nextTime;
            }
          }}
          style={{
            background: `linear-gradient(to right, rgba(255,255,255,0.92) ${progressPct}%, rgba(255,255,255,0.22) ${progressPct}%)`,
          }}
          className="absolute bottom-0 inset-x-0 w-full h-[2.5px] appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-0 [&::-webkit-slider-thumb]:h-0"
        />
      </footer>

      {/* Delete Video Confirmation Dialog */}
      {confirmDeleteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-5"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-video-title"
          onClick={(e) => {
            e.stopPropagation();
            if (!deletingVideo) setConfirmDeleteOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[300px] rounded-2xl bg-[#1F2226] border border-white/15 p-5 shadow-2xl space-y-4"
          >
            <div className="space-y-1.5 text-center">
              <h3
                id="confirm-delete-video-title"
                className="text-base font-bold text-white"
              >
                Delete this video?
              </h3>
              <p className="text-xs text-white/70 leading-relaxed">
                This video will be permanently removed from your profile and the Home feed.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deletingVideo}
                onClick={() => setConfirmDeleteOpen(false)}
                className="flex-1 h-10 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingVideo}
                onClick={() => void handleConfirmDeleteVideo()}
                className="flex-1 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-sm font-bold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
              >
                {deletingVideo ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Delete'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
