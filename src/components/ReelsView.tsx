import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Globe,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Share2,
  ThumbsUp,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { PublicUser, Reel, VideoSegment } from '../types/socialx';
import { fetchVideoSegments } from '../lib/socialxService';
import {
  computeVideoFilterCss,
  getOverlayFontClass,
  parseReelOverlays,
} from '../lib/reelEffects';
import {
  formatReelAudioLabel,
  normalizeAudioKey,
  saveReelPrefs,
  subscribeRealtimeDbReel,
  subscribeReelPrefs,
  subscribeSavedAudioKeys,
  subscribeSavedReelIds,
  toggleSavedAudio,
  toggleSavedReel,
  type RealtimeReelDetails,
  type ReelUserPrefs,
} from '../lib/reelActionsService';
import {
  formatCompactCount,
  formatRelativeTime,
  resolvePostAuthorName,
} from '../lib/validation';
import { Avatar } from './Avatar';
import { ReelActionSheet } from './ReelActionSheet';
import { ReelAudioScreen } from './ReelAudioScreen';

interface ReelsViewProps {
  reels: Reel[];
  currentUser: PublicUser | null;
  likedIds: Set<string>;
  followingIds: Set<string>;
  initialReelId?: string | null;
  onLike: (reel: Reel) => void;
  onComment: (reel: Reel) => void;
  onShare: (reel: Reel) => void;
  onFollow: (authorUid: string) => void;
  onOpenProfile: (authorUid: string) => void;
  onOpenUpload: () => void;
  onUseAudio?: (audioLabel: string, audioUrl?: string) => void;
  onBack?: () => void;
  onOpenSearch?: () => void;
  onOpenInsights?: () => void;
  onDeleteReel?: (reel: Reel) => Promise<void> | void;
  onRequireAuth?: () => void;
  onNotify?: (msg: string) => void;
}

export function ReelsView({
  reels,
  currentUser,
  likedIds,
  followingIds,
  initialReelId,
  onLike,
  onComment,
  onShare,
  onFollow,
  onOpenProfile,
  onOpenUpload,
  onUseAudio,
  onBack,
  onOpenSearch,
  onDeleteReel,
  onRequireAuth,
  onNotify,
}: ReelsViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const [activeIndex, setActiveIndex] = useState(0);
  const lastSyncedInitialIdRef = useRef<string | null>(null);
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [expandedCaptionMap, setExpandedCaptionMap] = useState<Record<string, boolean>>({});
  const [upNextDismissed, setUpNextDismissed] = useState(false);

  const [savedReelIds, setSavedReelIds] = useState<Set<string>>(new Set());
  const [savedAudioKeys, setSavedAudioKeys] = useState<Set<string>>(new Set());
  const [reelPrefsMap, setReelPrefsMap] = useState<Record<string, ReelUserPrefs>>({});
  const [rtdbActiveDetails, setRtdbActiveDetails] = useState<RealtimeReelDetails | null>(null);
  const [sheetReelId, setSheetReelId] = useState<string | null>(null);
  const [audioScreenReelId, setAudioScreenReelId] = useState<string | null>(null);
  const [reelSegmentsMap, setReelSegmentsMap] = useState<Record<string, VideoSegment[]>>({});
  const [reelSegIndexMap, setReelSegIndexMap] = useState<Record<string, number>>({});
  const [reelSegFallbackMap, setReelSegFallbackMap] = useState<Record<string, boolean>>({});
  const [reelErrorMap, setReelErrorMap] = useState<Record<string, boolean>>({});
  const [reelReloadMap, setReelReloadMap] = useState<Record<string, number>>({});
  const [naturalAspectMap, setNaturalAspectMap] = useState<
    Record<string, 'landscape' | 'square' | 'portrait'>
  >({});
  const [fullscreenOverlay, setFullscreenOverlay] = useState<{
    reel: Reel;
    src: string;
    startTime: number;
  } | null>(null);
  const fullscreenVideoRef = useRef<HTMLVideoElement | null>(null);

  const recordNaturalAspect = (id: string, width: number, height: number) => {
    if (!width || !height) return;
    const ratio = width / height;
    const kind: 'landscape' | 'square' | 'portrait' =
      ratio > 1.15 ? 'landscape' : ratio >= 0.85 ? 'square' : 'portrait';
    setNaturalAspectMap((prev) =>
      prev[id] === kind ? prev : { ...prev, [id]: kind }
    );
  };

  const openLandscapeFullscreen = (
    targetReel: Reel,
    src: string,
    vid: HTMLVideoElement | null
  ) => {
    const startTime = vid?.currentTime ?? 0;
    const extVid = vid as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    if (extVid && typeof extVid.requestFullscreen === 'function') {
      extVid
        .requestFullscreen()
        .then(() => {
          const orientation = screen.orientation as
            | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
            | undefined;
          if (typeof orientation?.lock === 'function') {
            void orientation.lock('landscape').catch(() => {});
          }
        })
        .catch(() => {
          if (typeof extVid.webkitEnterFullscreen === 'function') {
            try {
              extVid.webkitEnterFullscreen();
              return;
            } catch {
              // Fall back to in-app fullscreen overlay
            }
          }
          vid?.pause();
          setPausedMap((prev) => ({ ...prev, [targetReel.id]: true }));
          setFullscreenOverlay({ reel: targetReel, src, startTime });
        });
      return;
    }
    if (extVid && typeof extVid.webkitEnterFullscreen === 'function') {
      try {
        extVid.webkitEnterFullscreen();
        return;
      } catch {
        // Fall back to in-app fullscreen overlay
      }
    }
    vid?.pause();
    setPausedMap((prev) => ({ ...prev, [targetReel.id]: true }));
    setFullscreenOverlay({ reel: targetReel, src, startTime });
  };

  const closeLandscapeFullscreen = () => {
    if (fullscreenOverlay) {
      const inlineVid = videoRefs.current[fullscreenOverlay.reel.id];
      const fsTime = fullscreenVideoRef.current?.currentTime;
      if (inlineVid && typeof fsTime === 'number' && !Number.isNaN(fsTime)) {
        inlineVid.currentTime = fsTime;
      }
      if (inlineVid) {
        setPausedMap((prev) => ({ ...prev, [fullscreenOverlay.reel.id]: false }));
        void inlineVid.play().catch(() => {});
      }
    }
    setFullscreenOverlay(null);
  };

  const activeReel = reels[activeIndex] || null;
  const activeReelId = activeReel?.id || null;

  useEffect(() => {
    // Full single-video playback: never load or split into video segments
  }, [activeReel]);

  useEffect(() => {
    if (!initialReelId) {
      lastSyncedInitialIdRef.current = null;
      return;
    }
    if (reels.length === 0) return;
    const idx = reels.findIndex((r) => r.id === initialReelId);
    if (idx < 0) return;
    if (lastSyncedInitialIdRef.current === initialReelId) return;
    lastSyncedInitialIdRef.current = initialReelId;
    setActiveIndex(idx);
    setUpNextDismissed(false);
    const frame = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      container.scrollTop = idx === 0 ? 0 : idx * container.clientHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [initialReelId, reels]);

  useEffect(() => {
    const uid = currentUser?.uid ?? null;
    const unsubSaved = subscribeSavedReelIds(uid, setSavedReelIds);
    const unsubAudio = subscribeSavedAudioKeys(uid, setSavedAudioKeys);
    const unsubPrefs = subscribeReelPrefs(uid, setReelPrefsMap);
    return () => {
      unsubSaved();
      unsubAudio();
      unsubPrefs();
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!activeReelId || activeReelId.startsWith('vlog_reel_')) {
      setRtdbActiveDetails(null);
      return;
    }
    return subscribeRealtimeDbReel(activeReelId, setRtdbActiveDetails);
  }, [activeReelId]);

  useEffect(() => {
    Object.entries(videoRefs.current).forEach(([id, el]) => {
      if (!el) return;
      if (activeReel && id === activeReel.id && !pausedMap[id]) {
        void el.play().catch(() => {
          // autoplay policy fallback
        });
      } else {
        el.pause();
      }
    });
  }, [activeReel, pausedMap]);

  const pinnedCount = useMemo(
    () => Object.values(reelPrefsMap).filter((p) => Boolean(p?.pinned)).length,
    [reelPrefsMap]
  );

  function handleScroll() {
    const el = containerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < reels.length) {
      setActiveIndex(idx);
      setUpNextDismissed(false);
    }
  }

  function scrollToIndex(idx: number) {
    const el = containerRef.current;
    if (!el || idx < 0 || idx >= reels.length) return;
    el.scrollTo({ top: idx * el.clientHeight, behavior: 'smooth' });
    setActiveIndex(idx);
    setUpNextDismissed(false);
  }

  function togglePause(reelId: string) {
    setPausedMap((prev) => ({ ...prev, [reelId]: !prev[reelId] }));
  }

  async function handleToggleSaveReel(reel: Reel) {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    const currently = savedReelIds.has(reel.id);
    setSavedReelIds((prev) => {
      const next = new Set(prev);
      if (currently) next.delete(reel.id);
      else next.add(reel.id);
      return next;
    });
    const nowSaved = await toggleSavedReel(currentUser.uid, reel.id, currently);
    onNotify?.(nowSaved ? 'Saved to your reels.' : 'Removed from saved reels.');
  }

  async function handleUpdateReelPrefs(
    reel: Reel,
    patch: Partial<ReelUserPrefs>,
    toastMessage: string
  ) {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    setReelPrefsMap((prev) => ({
      ...prev,
      [reel.id]: {
        ...(prev[reel.id] || {}),
        ...patch,
      },
    }));
    await saveReelPrefs(currentUser.uid, reel.id, patch);
    onNotify?.(toastMessage);
  }

  function handleDownloadReel(reel: Reel) {
    const url = (reel.id === activeReelId && rtdbActiveDetails?.videoUrl) || reel.mediaURL;
    if (!url) {
      onNotify?.('No video link available to download.');
      return;
    }
    const link = document.createElement('a');
    link.href = url;
    link.download = `socialx-reel-${reel.id}.mp4`;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify?.('Starting reel download...');
  }

  const sheetReel = useMemo(
    () => (sheetReelId ? reels.find((r) => r.id === sheetReelId) || null : null),
    [sheetReelId, reels]
  );

  const audioScreenReel = useMemo(
    () => (audioScreenReelId ? reels.find((r) => r.id === audioScreenReelId) || null : null),
    [audioScreenReelId, reels]
  );

  async function handleToggleSaveAudio(payload: {
    key: string;
    title: string;
    creatorName: string;
    audioLabel: string;
  }) {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    const currently = savedAudioKeys.has(payload.key);
    setSavedAudioKeys((prev) => {
      const next = new Set(prev);
      if (currently) next.delete(payload.key);
      else next.add(payload.key);
      return next;
    });
    const nowSaved = await toggleSavedAudio(currentUser.uid, payload, currently);
    onNotify?.(nowSaved ? 'Audio saved to your collection.' : 'Removed from saved audio.');
  }

  if (reels.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E9F3] p-10 text-center max-w-md mx-auto mt-10">
        <h3 className="text-lg font-bold text-[#0F172A] mb-2">No Reels yet</h3>
        <p className="text-sm text-[#52627A] mb-5">
          Be the first creator to publish a short public video for everyone on SocialX.
        </p>
        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Upload Reel
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="relative flex items-center justify-center w-full h-full bg-black sm:bg-transparent lg:py-2">
        {/* Vertical 9:16 Full-Bleed Snap Stage */}
        <div
          ref={containerRef}
          onScroll={handleScroll}
          className="w-full h-full sm:max-w-[440px] mx-auto overflow-y-scroll snap-y snap-mandatory no-scrollbar rounded-none sm:rounded-3xl bg-black shadow-xl"
        >
          {reels.map((reel, idx) => {
            const isActive = idx === activeIndex;
            const rtdbDetails = isActive ? rtdbActiveDetails : null;
            const prefs = reelPrefsMap[reel.id] || {};

            const isLiked = likedIds.has(reel.id);
            const isSaved = savedReelIds.has(reel.id);
            const isFollowing = followingIds.has(reel.authorId);
            const isOwn = currentUser?.uid === reel.authorId;
            const isPaused = Boolean(pausedMap[reel.id]);
            const isVideo = reel.mediaType === 'video';

            const authorUid = rtdbDetails?.authorUid || reel.authorId;
            const authorName = resolvePostAuthorName({
              postAuthorName: rtdbDetails?.authorName || reel.authorName,
              authDisplayName: isOwn ? auth.currentUser?.displayName || currentUser?.displayName : undefined,
              authEmail: isOwn ? auth.currentUser?.email : undefined,
            });
            const authorAvatar = rtdbDetails?.authorAvatar || reel.authorPhotoURL;
            const videoSrc = rtdbDetails?.videoUrl || reel.mediaURL;
            const segList = !reelSegFallbackMap[reel.id] ? reelSegmentsMap[reel.id] : undefined;
            const hasMultiSegs = Boolean(segList && segList.length > 1);
            const activeSegIdx = hasMultiSegs ? (reelSegIndexMap[reel.id] ?? 0) % segList!.length : 0;
            const effectiveVideoSrc = hasMultiSegs ? segList![activeSegIdx].mediaURL : videoSrc;
            const isAiContent =
              typeof prefs.isAiContent === 'boolean'
                ? prefs.isAiContent
                : typeof rtdbDetails?.isAiContent === 'boolean'
                  ? rtdbDetails.isAiContent
                  : Boolean(reel.isAiContent);

            const captionText =
              (prefs.editedCaption !== undefined ? prefs.editedCaption : undefined) ??
              rtdbDetails?.caption ??
              reel.caption ??
              '';
            const isExpanded = Boolean(expandedCaptionMap[reel.id]);
            const isLongCaption = captionText.length > 72;
            const visibleCaption =
              isLongCaption && !isExpanded ? `${captionText.slice(0, 72)}...` : captionText;

            const likesCount =
              typeof rtdbDetails?.likesCount === 'number' && !isLiked
                ? rtdbDetails.likesCount
                : reel.likesCount;
            const commentsCount =
              typeof rtdbDetails?.commentsCount === 'number'
                ? rtdbDetails.commentsCount
                : reel.commentsCount;
            const sharesCount =
              typeof rtdbDetails?.sharesCount === 'number'
                ? rtdbDetails.sharesCount
                : reel.sharesCount;

            // Next reel for dismissible UP NEXT dark card
            const fallbackNext = idx + 1 < reels.length ? reels[idx + 1] : null;
            const nextReelCard =
              !upNextDismissed && isActive
                ? rtdbDetails?.nextReel
                  ? {
                      targetIndex: fallbackNext ? idx + 1 : -1,
                      authorName: rtdbDetails.nextReel.authorName || authorName,
                      authorAvatar: rtdbDetails.nextReel.authorAvatar || authorAvatar,
                      durationLabel: rtdbDetails.nextReel.durationLabel || '0:09',
                      caption: rtdbDetails.nextReel.caption || '#Shortsvideos',
                    }
                  : fallbackNext
                    ? {
                        targetIndex: idx + 1,
                        authorName: fallbackNext.authorName,
                        authorAvatar: fallbackNext.authorPhotoURL,
                        durationLabel: fallbackNext.durationLabel || '0:09',
                        caption: fallbackNext.caption || '#Shortsvideos',
                      }
                    : null
                : null;

            const filterCss = computeVideoFilterCss(
              reel.filterId,
              reel.brightness ?? 100,
              reel.contrast ?? 100,
              reel.saturation ?? 100
            );
            const overlays = parseReelOverlays(reel.overlaysJson);

            const naturalAspect = naturalAspectMap[reel.id];
            const isLandscapeVideo = naturalAspect
              ? naturalAspect === 'landscape'
              : reel.cropRatio === '16:9';
            const isSquareVideo = naturalAspect
              ? naturalAspect === 'square'
              : reel.cropRatio === '1:1';
            const shouldContain = isLandscapeVideo || isSquareVideo;

            return (
              <section
                key={reel.id}
                className={
                  isLandscapeVideo
                    ? 'relative w-full h-full snap-start snap-always overflow-hidden bg-black flex flex-col select-none'
                    : 'relative w-full h-full snap-start snap-always overflow-hidden bg-black flex items-center justify-center select-none'
                }
              >
                {/* Top Bar: Back (<) on left; Mute, Search, More (...) on right */}
                <div
                  className={
                    isLandscapeVideo
                      ? 'shrink-0 px-3 pt-3 pb-2 flex items-center justify-between text-white bg-black z-20'
                      : 'absolute top-3 left-3 right-3 flex items-center justify-between text-white z-20'
                  }
                >
                  <button
                    type="button"
                    onClick={() => onBack?.()}
                    aria-label="Back"
                    className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-xs flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="w-5.5 h-5.5" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenSearch?.()}
                      aria-label="Search reels"
                      className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-xs flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Search className="w-4.5 h-4.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheetReelId(reel.id)}
                      aria-label="More reel options"
                      className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-xs flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <MoreHorizontal className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Media Stage */}
                <div
                  className={
                    isLandscapeVideo
                      ? 'relative flex-1 min-h-0 w-full flex flex-col items-center justify-center bg-black'
                      : `w-full h-full flex flex-col items-center justify-center bg-black ${
                          shouldContain ? 'pb-28 sm:pb-24' : ''
                        }`
                  }
                >
                  {isVideo ? (
                    <div
                      className={
                        isLandscapeVideo
                          ? 'relative w-full flex items-center justify-center bg-black'
                          : 'contents'
                      }
                    >
                      <video
                        ref={(el) => {
                          videoRefs.current[reel.id] = el;
                        }}
                        key={`${effectiveVideoSrc}-r${reelReloadMap[reel.id] ?? 0}`}
                        src={effectiveVideoSrc}
                        poster={reel.thumbnailURL || undefined}
                        loop={!hasMultiSegs}
                        muted={false}
                        playsInline
                        autoPlay={isActive && !isPaused}
                        onLoadedMetadata={(e) => {
                          const v = e.currentTarget;
                          recordNaturalAspect(reel.id, v.videoWidth, v.videoHeight);
                        }}
                        onEnded={() => {
                          if (!hasMultiSegs || !segList) return;
                          const nextIdx = (activeSegIdx + 1) % segList.length;
                          setReelSegIndexMap((prev) => ({
                            ...prev,
                            [reel.id]: nextIdx,
                          }));
                        }}
                        onLoadedData={(e) => {
                          const v = e.currentTarget;
                          recordNaturalAspect(reel.id, v.videoWidth, v.videoHeight);
                          if (reelErrorMap[reel.id]) {
                            setReelErrorMap((prev) => ({ ...prev, [reel.id]: false }));
                          }
                        }}
                        onPlaying={() => {
                          if (reelErrorMap[reel.id]) {
                            setReelErrorMap((prev) => ({ ...prev, [reel.id]: false }));
                          }
                        }}
                        onError={() => {
                          if (hasMultiSegs && !reelSegFallbackMap[reel.id]) {
                            setReelSegFallbackMap((prev) => ({
                              ...prev,
                              [reel.id]: true,
                            }));
                          } else {
                            setReelErrorMap((prev) => ({ ...prev, [reel.id]: true }));
                          }
                        }}
                        onTimeUpdate={(e) => {
                          if (hasMultiSegs) return;
                          const v = e.currentTarget;
                          const start = reel.trimStart ?? 0;
                          const end = reel.trimEnd ?? 0;
                          if (
                            end > start &&
                            (v.currentTime >= end || v.currentTime < start - 0.15)
                          ) {
                            v.currentTime = start;
                          }
                        }}
                        onClick={() => togglePause(reel.id)}
                        style={{ filter: filterCss || undefined }}
                        className={
                          shouldContain
                            ? 'w-full h-auto max-h-full object-contain bg-black cursor-pointer'
                            : 'w-full h-full object-cover cursor-pointer'
                        }
                      />

                      {/* Center Play Indicator when Paused (scoped to video frame on landscape) */}
                      {isLandscapeVideo && isPaused && !reelErrorMap[reel.id] && (
                        <button
                          type="button"
                          onClick={() => togglePause(reel.id)}
                          aria-label="Resume video"
                          className="absolute inset-0 flex items-center justify-center z-10 cursor-pointer"
                        >
                          <span className="w-15 h-15 rounded-full bg-black/55 backdrop-blur-xs text-white flex items-center justify-center">
                            <Play className="w-7 h-7 fill-white ml-0.5" />
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <img
                      src={videoSrc}
                      alt={captionText || authorName}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        recordNaturalAspect(reel.id, img.naturalWidth, img.naturalHeight);
                      }}
                      style={{ filter: filterCss || undefined }}
                      className={`w-full h-full ${
                        shouldContain ? 'object-contain bg-black' : 'object-cover'
                      }`}
                    />
                  )}

                  {/* Full-screen button directly below landscape video */}
                  {isVideo && isLandscapeVideo && !reelErrorMap[reel.id] && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openLandscapeFullscreen(
                          reel,
                          effectiveVideoSrc,
                          videoRefs.current[reel.id]
                        );
                      }}
                      className="mt-2.5 shrink-0 relative z-20 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#1C1C1E]/90 hover:bg-[#2C2C2E] border border-white/25 text-white text-[12.5px] font-medium shadow-md cursor-pointer transition-colors"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Full-screen</span>
                    </button>
                  )}

                  {isVideo && reelErrorMap[reel.id] && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute inset-0 z-20 bg-black/75 flex flex-col items-center justify-center gap-2.5 px-6 text-center text-white"
                    >
                      <AlertCircle className="w-8 h-8 text-amber-400" />
                      <p className="text-sm font-medium max-w-[260px]">
                        Video could not be loaded. Check your connection and retry.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setReelErrorMap((prev) => ({ ...prev, [reel.id]: false }));
                          setReelReloadMap((prev) => ({
                            ...prev,
                            [reel.id]: (prev[reel.id] ?? 0) + 1,
                          }));
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Retry
                      </button>
                    </div>
                  )}

                  {/* Saved Text & Sticker Overlays */}
                  {overlays.length > 0 && (
                    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
                      {overlays.map((item) => {
                        const isText = item.kind === 'text';
                        const fontCls = getOverlayFontClass(item.fontFamily);
                        return (
                          <div
                            key={item.id}
                            style={{
                              left: `${item.x}%`,
                              top: `${item.y}%`,
                              transform: 'translate(-50%, -50%)',
                              fontSize: `${item.size || (isText ? 24 : 40)}px`,
                              color: isText ? item.color || '#FFFFFF' : '#FFFFFF',
                            }}
                            className="absolute whitespace-pre-wrap text-center max-w-[82%] leading-tight"
                          >
                            {isText ? (
                              <span
                                className={`${fontCls} px-2.5 py-1 rounded-lg inline-block drop-shadow-md ${
                                  item.bgStyle === 'solid'
                                    ? 'bg-black/90'
                                    : item.bgStyle === 'translucent'
                                      ? 'bg-black/45 backdrop-blur-xs'
                                      : ''
                                }`}
                              >
                                {item.content}
                              </span>
                            ) : item.content === 'NEW' ? (
                              <span className="px-3 py-1 rounded-lg bg-[#1877F2] text-white font-black text-base tracking-wider shadow-lg">
                                NEW
                              </span>
                            ) : (
                              <span className="drop-shadow-lg leading-none">{item.content}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Top & Bottom Scrims for portrait Reels */}
                {!isLandscapeVideo && (
                  <>
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
                  </>
                )}

                {/* Center Play Indicator when Paused (portrait reels) */}
                {isVideo && !isLandscapeVideo && isPaused && (
                  <button
                    type="button"
                    onClick={() => togglePause(reel.id)}
                    aria-label="Resume video"
                    className="absolute inset-0 flex items-center justify-center z-10 cursor-pointer"
                  >
                    <span className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-xs text-white flex items-center justify-center">
                      <Play className="w-8 h-8 fill-white ml-0.5" />
                    </span>
                  </button>
                )}

                {isLandscapeVideo ? (
                  /* Landscape Bottom Panel — strictly BELOW the video so nothing overlaps the 16:9 frame */
                  <div className="shrink-0 w-full px-3 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] bg-black text-white space-y-2.5 z-20">
                    <div className="flex items-end justify-between gap-3">
                      {/* Left Info: Author, Caption, View insights + ... */}
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenProfile(authorUid);
                            }}
                            className="shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                            aria-label={`Open ${authorName}'s profile`}
                          >
                            <Avatar src={authorAvatar} name={authorName} size="sm" />
                          </button>
                          <div className="text-left min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenProfile(authorUid);
                              }}
                              className="text-[14.5px] font-bold leading-tight truncate flex items-center gap-1 cursor-pointer hover:underline max-w-full"
                            >
                              <span className="truncate">{authorName}</span>
                              <BadgeCheck className="w-3.5 h-3.5 text-[#38BDF8] fill-[#38BDF8]/20 shrink-0" />
                              <Globe className="w-3.5 h-3.5 text-white/75 shrink-0 ml-0.5" />
                            </button>
                            <div className="text-[11.5px] text-white/80 truncate flex items-center gap-1 leading-tight mt-0.5">
                              {isAiContent ? (
                                <span>AI content</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAudioScreenReelId(reel.id);
                                  }}
                                  aria-label="Open original audio"
                                  className="inline-flex items-center gap-1 min-w-0 max-w-full hover:text-white hover:underline cursor-pointer"
                                >
                                  <Music2 className="w-3 h-3 shrink-0" />
                                  <span className="truncate">
                                    {prefs.audioLanguage || formatReelAudioLabel(authorName, reel.audioTrack)}
                                  </span>
                                </button>
                              )}
                              {!reel.isFeatured && Boolean(reel.createdAt) && (
                                <>
                                  <span>·</span>
                                  <span className="shrink-0">{formatRelativeTime(reel.createdAt)}</span>
                                </>
                              )}
                            </div>
                          </div>

                          {!isOwn && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onFollow(authorUid);
                              }}
                              className={`ml-1 h-7 px-3 rounded-lg text-[11.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                                isFollowing
                                  ? 'border border-white/60 bg-white/20 text-white'
                                  : 'border border-white/85 bg-transparent text-white hover:bg-[#1877F2] hover:border-[#1877F2]'
                              }`}
                            >
                              {isFollowing ? 'Following' : 'Follow'}
                            </button>
                          )}
                        </div>

                        {captionText && (
                          <p className="text-[13.5px] leading-snug text-white/95 break-words">
                            {visibleCaption}
                            {isLongCaption && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedCaptionMap((prev) => ({
                                    ...prev,
                                    [reel.id]: !prev[reel.id],
                                  }));
                                }}
                                className="ml-1 font-semibold text-white/85 hover:underline cursor-pointer"
                              >
                                {isExpanded ? 'less' : 'more'}
                              </button>
                            )}
                          </p>
                        )}

                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSheetReelId(reel.id);
                            }}
                            aria-label="More options"
                            className="w-8 h-8 rounded-full bg-white/18 hover:bg-white/28 text-white flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Right Vertical Action Stack positioned safely below the 16:9 video */}
                      <div className="shrink-0 flex flex-col items-center gap-2 text-white">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onLike(reel);
                          }}
                          aria-label={isLiked ? 'Unlike reel' : 'Like reel'}
                          className="flex flex-col items-center gap-0.5 min-w-[44px] cursor-pointer active:scale-95 transition-transform"
                        >
                          <span
                            className={`w-9.5 h-9.5 rounded-full flex items-center justify-center transition-colors ${
                              isLiked
                                ? 'bg-[#1877F2] text-white'
                                : 'bg-white/12 hover:bg-white/22 text-white'
                            }`}
                          >
                            <ThumbsUp className={`w-5 h-5 ${isLiked ? 'fill-white' : ''}`} />
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums">
                            {formatCompactCount(likesCount)}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onComment(reel);
                          }}
                          aria-label="Open comments"
                          className="flex flex-col items-center gap-0.5 min-w-[44px] cursor-pointer active:scale-95 transition-transform"
                        >
                          <span className="w-9.5 h-9.5 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center">
                            <MessageCircle className="w-5 h-5" />
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums">
                            {formatCompactCount(commentsCount)}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onShare(reel);
                          }}
                          aria-label="Share reel"
                          className="flex flex-col items-center gap-0.5 min-w-[44px] cursor-pointer active:scale-95 transition-transform"
                        >
                          <span className="w-9.5 h-9.5 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center">
                            <Share2 className="w-4.5 h-4.5" />
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums">
                            {formatCompactCount(sharesCount)}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleSaveReel(reel);
                          }}
                          aria-label={isSaved ? 'Unsave reel' : 'Save reel'}
                          className="flex flex-col items-center gap-0.5 min-w-[44px] cursor-pointer active:scale-95 transition-transform"
                        >
                          <span
                            className={`w-9.5 h-9.5 rounded-full flex items-center justify-center transition-colors ${
                              isSaved
                                ? 'bg-[#1877F2] text-white'
                                : 'bg-white/12 hover:bg-white/22 text-white'
                            }`}
                          >
                            <Bookmark className={`w-4.5 h-4.5 ${isSaved ? 'fill-white' : ''}`} />
                          </span>
                          <span className="text-[10.5px] font-semibold">
                            {isSaved ? 'Saved' : 'Save'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Dismissible "UP NEXT" Dark Card */}
                    {nextReelCard && (
                      <div className="flex items-center gap-2.5 rounded-2xl bg-[#18191A] border border-white/10 px-3 py-2 shadow-lg">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (nextReelCard.targetIndex >= 0) {
                              scrollToIndex(nextReelCard.targetIndex);
                            }
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <Avatar
                            src={nextReelCard.authorAvatar}
                            name={nextReelCard.authorName}
                            size="xs"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/75">
                              <span className="uppercase tracking-wider">UP NEXT</span>
                              <span>·</span>
                              <span className="truncate text-white">{nextReelCard.authorName}</span>
                              <span className="shrink-0 tabular-nums">{nextReelCard.durationLabel}</span>
                            </div>
                            <p className="text-[12px] text-white/90 truncate">
                              {nextReelCard.caption}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setUpNextDismissed(true);
                          }}
                          aria-label="Dismiss up next"
                          className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-white/80 cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Right Vertical Action Stack: Like, Comment, Share, Bookmark/Save (NO delete button) */}
                    <div
                      className={`absolute right-2.5 z-20 flex flex-col items-center gap-3.5 text-white transition-all ${
                        nextReelCard
                          ? 'bottom-[max(100px,calc(env(safe-area-inset-bottom)+88px))]'
                          : 'bottom-[max(20px,calc(env(safe-area-inset-bottom)+14px))]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onLike(reel);
                        }}
                        aria-label={isLiked ? 'Unlike reel' : 'Like reel'}
                        className="flex flex-col items-center gap-1 min-w-[44px] cursor-pointer active:scale-95 transition-transform"
                      >
                        <span
                          className={`w-10.5 h-10.5 rounded-full backdrop-blur-xs flex items-center justify-center transition-colors ${
                            isLiked
                              ? 'bg-[#1877F2] text-white'
                              : 'bg-black/35 hover:bg-black/55 text-white'
                          }`}
                        >
                          <ThumbsUp className={`w-5.5 h-5.5 ${isLiked ? 'fill-white' : ''}`} />
                        </span>
                        <span className="text-[11.5px] font-semibold tabular-nums drop-shadow-sm">
                          {formatCompactCount(likesCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onComment(reel);
                        }}
                        aria-label="Open comments"
                        className="flex flex-col items-center gap-1 min-w-[44px] cursor-pointer active:scale-95 transition-transform"
                      >
                        <span className="w-10.5 h-10.5 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-xs flex items-center justify-center">
                          <MessageCircle className="w-5.5 h-5.5" />
                        </span>
                        <span className="text-[11.5px] font-semibold tabular-nums drop-shadow-sm">
                          {formatCompactCount(commentsCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onShare(reel);
                        }}
                        aria-label="Share reel"
                        className="flex flex-col items-center gap-1 min-w-[44px] cursor-pointer active:scale-95 transition-transform"
                      >
                        <span className="w-10.5 h-10.5 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-xs flex items-center justify-center">
                          <Share2 className="w-5 h-5" />
                        </span>
                        <span className="text-[11.5px] font-semibold tabular-nums drop-shadow-sm">
                          {formatCompactCount(sharesCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleSaveReel(reel);
                        }}
                        aria-label={isSaved ? 'Unsave reel' : 'Save reel'}
                        className="flex flex-col items-center gap-1 min-w-[44px] cursor-pointer active:scale-95 transition-transform"
                      >
                        <span
                          className={`w-10.5 h-10.5 rounded-full backdrop-blur-xs flex items-center justify-center transition-colors ${
                            isSaved
                              ? 'bg-[#1877F2] text-white'
                              : 'bg-black/35 hover:bg-black/55 text-white'
                          }`}
                        >
                          <Bookmark className={`w-5 h-5 ${isSaved ? 'fill-white' : ''}`} />
                        </span>
                        <span className="text-[11px] font-semibold drop-shadow-sm">
                          {isSaved ? 'Saved' : 'Save'}
                        </span>
                      </button>
                    </div>

                    {/* Bottom Overlay: Author + AI content, Caption, View insights + ..., UP NEXT */}
                    <div className="absolute left-3 right-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-20 text-white space-y-2">
                      <div className="pr-14 space-y-2">
                        {/* Author Row */}
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenProfile(authorUid);
                              }}
                              className="shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                              aria-label={`Open ${authorName}'s profile`}
                            >
                              <Avatar src={authorAvatar} name={authorName} size="sm" />
                            </button>
                            <div className="text-left min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenProfile(authorUid);
                                }}
                                className="text-[14.5px] font-bold leading-tight truncate flex items-center gap-1 drop-shadow-sm cursor-pointer hover:underline max-w-full"
                              >
                                <span className="truncate">{authorName}</span>
                                <BadgeCheck className="w-3.5 h-3.5 text-[#38BDF8] fill-[#38BDF8]/20 shrink-0" />
                              </button>
                              <div className="text-[11.5px] text-white/85 truncate flex items-center gap-1 leading-tight mt-0.5">
                                {isAiContent ? (
                                  <span>AI content</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setAudioScreenReelId(reel.id);
                                    }}
                                    aria-label="Open original audio"
                                    className="inline-flex items-center gap-1 min-w-0 max-w-full hover:text-white hover:underline cursor-pointer"
                                  >
                                    <Music2 className="w-3 h-3 shrink-0" />
                                    <span className="truncate">
                                      {prefs.audioLanguage || formatReelAudioLabel(authorName, reel.audioTrack)}
                                    </span>
                                  </button>
                                )}
                                {!reel.isFeatured && Boolean(reel.createdAt) && (
                                  <>
                                    <span>·</span>
                                    <span className="shrink-0">{formatRelativeTime(reel.createdAt)}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {!isOwn && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onFollow(authorUid);
                              }}
                              className={`ml-1 h-7 px-3 rounded-lg text-[11.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                                isFollowing
                                  ? 'border border-white/60 bg-white/20 text-white'
                                  : 'border border-white/85 bg-black/25 text-white hover:bg-[#1877F2] hover:border-[#1877F2]'
                              }`}
                            >
                              {isFollowing ? 'Following' : 'Follow'}
                            </button>
                          )}
                        </div>

                        {/* Caption with "... more" expand toggle */}
                        {captionText && (
                          <p className="text-[13.5px] leading-snug text-white/95 drop-shadow-sm break-words">
                            {visibleCaption}
                            {isLongCaption && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedCaptionMap((prev) => ({
                                    ...prev,
                                    [reel.id]: !prev[reel.id],
                                  }));
                                }}
                                className="ml-1 font-semibold text-white/85 hover:underline cursor-pointer"
                              >
                                {isExpanded ? 'less' : 'more'}
                              </button>
                            )}
                          </p>
                        )}

                        {/* "..." quick trigger */}
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSheetReelId(reel.id);
                            }}
                            aria-label="More options"
                            className="w-8 h-8 rounded-full bg-white/18 hover:bg-white/28 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Dismissible "UP NEXT" Dark Card */}
                      {nextReelCard && (
                        <div className="flex items-center gap-2.5 rounded-2xl bg-[#18191A]/90 backdrop-blur-md border border-white/10 px-3 py-2 shadow-lg">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (nextReelCard.targetIndex >= 0) {
                                scrollToIndex(nextReelCard.targetIndex);
                              }
                            }}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <Avatar
                              src={nextReelCard.authorAvatar}
                              name={nextReelCard.authorName}
                              size="xs"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/75">
                                <span className="uppercase tracking-wider">UP NEXT</span>
                                <span>·</span>
                                <span className="truncate text-white">{nextReelCard.authorName}</span>
                                <span className="shrink-0 tabular-nums">{nextReelCard.durationLabel}</span>
                              </div>
                              <p className="text-[12px] text-white/90 truncate">
                                {nextReelCard.caption}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setUpNextDismissed(true);
                            }}
                            aria-label="Dismiss up next"
                            className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-white/80 cursor-pointer shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>

        {/* Desktop Prev/Next Buttons */}
        <div className="hidden lg:flex flex-col gap-2.5 ml-4 shrink-0">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => scrollToIndex(activeIndex - 1)}
            aria-label="Previous reel"
            className="w-11 h-11 rounded-full bg-white border border-[#E2E9F3] hover:bg-[#EAF2FE] hover:text-[#1877F2] disabled:opacity-40 text-[#0F172A] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <span className="text-center text-xs font-semibold text-[#52627A] tabular-nums">
            {activeIndex + 1}/{reels.length}
          </span>
          <button
            type="button"
            disabled={activeIndex >= reels.length - 1}
            onClick={() => scrollToIndex(activeIndex + 1)}
            aria-label="Next reel"
            className="w-11 h-11 rounded-full bg-white border border-[#E2E9F3] hover:bg-[#EAF2FE] hover:text-[#1877F2] disabled:opacity-40 text-[#0F172A] flex items-center justify-center shadow-sm transition-colors cursor-pointer"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* "..." Grouped Bottom Sheet Menu (Delete strictly inside sheet, owner-only) */}
      <ReelActionSheet
        open={Boolean(sheetReel)}
        reel={sheetReel}
        isOwner={Boolean(
          sheetReel &&
            !sheetReel.isFeatured &&
            auth.currentUser?.uid &&
            ((sheetReel.id === activeReelId && rtdbActiveDetails?.authorUid) ||
              sheetReel.authorId) === auth.currentUser.uid
        )}
        isSaved={Boolean(sheetReel && savedReelIds.has(sheetReel.id))}
        prefs={sheetReel ? reelPrefsMap[sheetReel.id] || {} : {}}
        pinnedCount={pinnedCount}
        onClose={() => setSheetReelId(null)}
        onToggleSave={() => {
          if (sheetReel) void handleToggleSaveReel(sheetReel);
        }}
        onUpdatePrefs={(patch, msg) => {
          if (sheetReel) void handleUpdateReelPrefs(sheetReel, patch, msg);
        }}
        onDownload={() => {
          if (sheetReel) handleDownloadReel(sheetReel);
        }}
        onConfirmDelete={async (reelToDelete) => {
          if (!onDeleteReel) return;
          const prevIdx = Math.max(0, activeIndex - 1);
          await onDeleteReel(reelToDelete);
          setSheetReelId(null);
          setActiveIndex(prevIdx);
          const container = containerRef.current;
          if (container && container.clientHeight > 0) {
            container.scrollTo({ top: prevIdx * container.clientHeight, behavior: 'smooth' });
          }
        }}
        onNotify={(msg) => onNotify?.(msg)}
      />

      {/* Original Audio Screen */}
      <ReelAudioScreen
        open={Boolean(audioScreenReel)}
        sourceReel={audioScreenReel}
        allReels={reels}
        isSaved={Boolean(
          audioScreenReel &&
            savedAudioKeys.has(
              normalizeAudioKey(
                formatReelAudioLabel(audioScreenReel.authorName, audioScreenReel.audioTrack)
              )
            )
        )}
        onClose={() => setAudioScreenReelId(null)}
        onToggleSave={(payload) => void handleToggleSaveAudio(payload)}
        onUseAudio={(audioLabel, audioUrl) => {
          setAudioScreenReelId(null);
          if (onUseAudio) {
            onUseAudio(audioLabel, audioUrl);
          } else {
            onOpenUpload();
          }
        }}
        onOpenProfile={onOpenProfile}
        onSelectReel={(reelId) => {
          const idx = reels.findIndex((r) => r.id === reelId);
          if (idx >= 0) scrollToIndex(idx);
        }}
        onNotify={(msg) => onNotify?.(msg)}
      />

      {/* In-app Full-screen fallback overlay for landscape videos */}
      {fullscreenOverlay && (
        <div
          className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen video"
        >
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between z-20">
            <button
              type="button"
              onClick={closeLandscapeFullscreen}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/60 hover:bg-black/80 text-white text-sm font-semibold border border-white/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Exit full-screen</span>
            </button>
          </div>
          <video
            ref={fullscreenVideoRef}
            src={fullscreenOverlay.src}
            poster={fullscreenOverlay.reel.thumbnailURL || undefined}
            controls
            autoPlay
            playsInline
            muted={false}
            onLoadedMetadata={(e) => {
              if (fullscreenOverlay.startTime > 0) {
                e.currentTarget.currentTime = fullscreenOverlay.startTime;
              }
            }}
            className="w-full h-full object-contain bg-black"
          />
        </div>
      )}
    </>
  );
}
