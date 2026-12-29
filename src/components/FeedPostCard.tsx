import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  BadgeCheck,
  Bookmark,
  ExternalLink,
  Globe,
  Heart,
  ImageOff,
  Lock,
  Maximize2,
  MessageCircle,
  MoreHorizontal,
  Play,
  Share2,
  ThumbsUp,
  Trash2,
  UserCheck,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { FeedPost, PublicUser } from '../types/socialx';
import {
  formatCompactCount,
  formatDuration,
  formatRelativeTime,
  getExternalVideoEmbed,
  resolvePostAuthorName,
} from '../lib/validation';
import { Avatar } from './Avatar';
import { SegmentedVideoPlayer } from './SegmentedVideoPlayer';

interface FeedPostCardProps {
  post: FeedPost;
  currentUser: PublicUser | null;
  authorProfile?: PublicUser | null;
  hasStory?: boolean;
  isOnline?: boolean;
  isLiked: boolean;
  isSaved: boolean;
  isFollowing: boolean;
  showDismissButton?: boolean;
  onLike: (post: FeedPost) => void;
  onComment: (post: FeedPost) => void;
  onShare: (post: FeedPost) => void;
  onSave: (post: FeedPost) => void;
  onFollow: (authorUid: string) => void;
  onOpenProfile: (authorUid: string) => void;
  onOpenPhoto?: (post: FeedPost) => void;
  onOpenVideoAsReel?: (post: FeedPost) => void;
  onToggleVisibility?: (post: FeedPost) => void;
  onDelete?: (post: FeedPost) => void;
  onDismiss?: (post: FeedPost) => void;
}

export function FeedPostCard({
  post,
  currentUser,
  authorProfile,
  hasStory = false,
  isOnline = false,
  isLiked,
  isSaved,
  isFollowing,
  showDismissButton = true,
  onLike,
  onComment,
  onShare,
  onSave,
  onFollow,
  onOpenProfile,
  onOpenPhoto,
  onOpenVideoAsReel,
  onToggleVisibility,
  onDelete,
  onDismiss,
}: FeedPostCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [expandedCaption, setExpandedCaption] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const touchDraggingRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  const handleVideoPressStart = (clientX: number, clientY: number) => {
    clearLongPress();
    longPressTriggeredRef.current = false;
    touchDraggingRef.current = false;
    longPressOriginRef.current = { x: clientX, y: clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      if (touchDraggingRef.current) return;
      longPressTriggeredRef.current = true;
      setQuickSheetOpen(true);
    }, 500);
  };

  const handleVideoPressMove = (clientX: number, clientY: number) => {
    const origin = longPressOriginRef.current;
    if (!origin) return;
    if (Math.hypot(clientX - origin.x, clientY - origin.y) > 8) {
      touchDraggingRef.current = true;
      clearLongPress();
    }
  };

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setImgFailed(false);
  }, [post.mediaURL]);

  useEffect(() => {
    if (!menuOpen) return;
    function close() {
      setMenuOpen(false);
    }
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuOpen]);

  const isOwn = currentUser?.uid === post.authorId;
  const isVlog = post.postType === 'vlog';
  const vlogDuration = formatDuration(post.durationSec);
  const hasMedia = Boolean(post.mediaURL && (post.mediaType === 'image' || post.mediaType === 'video'));
  const videoEmbed =
    post.mediaURL && post.mediaType === 'video'
      ? getExternalVideoEmbed(post.mediaURL)
      : null;

  // Strict fallback chain: post.authorName -> auth.displayName -> email prefix -> "Sahidul Islam"
  const displayName = resolvePostAuthorName({
    postAuthorName: post.authorName,
    authDisplayName: auth.currentUser?.displayName || currentUser?.displayName,
    authEmail: auth.currentUser?.email,
    fallbackProfileName: authorProfile?.displayName,
  });

  const avatarSrc = authorProfile?.photoURL || post.authorPhotoURL;
  const isVerified = Boolean(authorProfile?.verified);
  const relativeTime =
    post.isFeatured && !post.createdAt
      ? 'Suggested'
      : formatRelativeTime(post.createdAt);
  const isLongCaption = post.text.length > 180;
  const visibleCaption =
    isLongCaption && !expandedCaption ? `${post.text.slice(0, 180)}...` : post.text;

  return (
    <article className="bg-white border-y sm:border border-[#E2E9F3] sm:rounded-2xl shadow-xs">
      {/* Top: Media Container (Image, Video, or Vlog Thumbnail / Embed) */}
      {post.mediaURL && post.mediaType === 'video' && (
        videoEmbed?.kind === 'iframe' ? (
          <div className="bg-slate-950 w-full aspect-video relative overflow-hidden sm:rounded-t-2xl">
            <iframe
              src={videoEmbed.src}
              title={post.title || `Vlog by ${displayName}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
              className="w-full h-full border-0"
            />
            {isVlog && (
              <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-bold">
                <Video className="w-3 h-3" />
                Vlog
              </span>
            )}
          </div>
        ) : videoEmbed?.kind === 'link' ? (
          <a
            href={videoEmbed.src}
            target="_blank"
            rel="noopener noreferrer"
            className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#DCE5F2] bg-[#F4F8FE] px-4 py-3 text-[#0A66FF] hover:bg-[#EAF2FE] transition-colors"
          >
            <span className="min-w-0">
              <span className="block text-sm font-bold truncate">
                Watch on {videoEmbed.provider}
              </span>
              <span className="block text-xs text-[#65676B] truncate">
                {videoEmbed.src}
              </span>
            </span>
            <ExternalLink className="w-4.5 h-4.5 shrink-0" />
          </a>
        ) : (
          <div
            className={`bg-slate-950 w-full flex items-center justify-center overflow-hidden relative sm:rounded-t-2xl ${
              isVlog ? 'aspect-video' : 'max-h-[540px] aspect-video'
            }`}
          >
            <SegmentedVideoPlayer
              parentCollection="posts"
              videoId={post.videoId || post.id}
              originalMediaURL={post.originalMediaURL || post.mediaURL}
              posterURL={post.thumbnailURL || undefined}
              segmentCount={post.segmentCount}
              knownDurationSec={post.durationSec}
              isVlog={isVlog}
              controlsVisible={!onOpenVideoAsReel}
              className={`w-full h-full ${isVlog ? 'object-contain' : 'max-h-[540px] object-contain'}`}
            />
            {onOpenVideoAsReel && (
              <button
                type="button"
                onClick={() => {
                  if (longPressTriggeredRef.current) {
                    longPressTriggeredRef.current = false;
                    return;
                  }
                  if (touchDraggingRef.current) {
                    touchDraggingRef.current = false;
                    return;
                  }
                  onOpenVideoAsReel(post);
                }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  if (t) handleVideoPressStart(t.clientX, t.clientY);
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0];
                  if (t) handleVideoPressMove(t.clientX, t.clientY);
                }}
                onTouchEnd={clearLongPress}
                onTouchCancel={() => {
                  touchDraggingRef.current = true;
                  clearLongPress();
                }}
                onMouseDown={(e) => handleVideoPressStart(e.clientX, e.clientY)}
                onMouseMove={(e) => handleVideoPressMove(e.clientX, e.clientY)}
                onMouseUp={clearLongPress}
                onMouseLeave={clearLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  clearLongPress();
                  if (!touchDraggingRef.current) {
                    setQuickSheetOpen(true);
                  }
                }}
                aria-label={`Watch ${post.title || displayName}'s video in Reels`}
                className="group absolute inset-0 z-10 flex items-center justify-center bg-black/10 hover:bg-black/20 transition-colors cursor-pointer select-none touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1877F2]"
              >
                <span className="w-14 h-14 rounded-full bg-black/55 group-hover:bg-black/70 backdrop-blur-xs text-white flex items-center justify-center shadow-lg border border-white/25 transition-transform group-hover:scale-105">
                  <Play className="w-6 h-6 fill-white ml-0.5" />
                </span>
              </button>
            )}
            {isVlog && (
              <span className="pointer-events-none absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-bold">
                <Video className="w-3 h-3" />
                Vlog
              </span>
            )}
            {isVlog && vlogDuration && !post.segmentCount && (
              <span className="pointer-events-none absolute bottom-3 right-3 z-20 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] font-bold tabular-nums">
                {vlogDuration}
              </span>
            )}
          </div>
        )
      )}

      {post.mediaURL && post.mediaType === 'image' && (
        imgFailed ? (
          <div className="w-full h-56 bg-[#F0F2F5] sm:rounded-t-2xl flex flex-col items-center justify-center gap-2 text-[#65676B] px-4 text-center">
            <ImageOff className="w-7 h-7 text-[#94A3B8]" />
            <p className="text-xs font-medium">Photo could not be loaded</p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onOpenPhoto?.(post)}
            aria-label={`Open photo by ${displayName} full screen`}
            className="group relative block w-full bg-[#F0F2F5] max-h-[560px] overflow-hidden sm:rounded-t-2xl cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1877F2]"
          >
            <img
              src={post.mediaURL}
              alt={post.text || `Photo by ${displayName}`}
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => setImgFailed(true)}
              className="w-full max-h-[560px] object-cover pointer-events-none select-none transition-transform duration-300 group-hover:scale-[1.01]"
            />
          </button>
        )
      )}

      {/* Facebook-Style Footer / Author Block Directly Below Media */}
      <div className={`px-3.5 ${hasMedia ? 'pt-2.5' : 'pt-3'} pb-2 space-y-1.5`}>
        {/* Row 1: Small avatar + Author Name (bold, 1-line ellipsis) + optional verified badge + subtle timestamp */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpenProfile(post.authorId)}
              aria-label={`View ${displayName}'s profile`}
              className="shrink-0 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2]"
            >
              <Avatar
                src={avatarSrc}
                name={displayName}
                size="sm"
                storyRing={hasStory}
                online={isOnline}
              />
            </button>

            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onOpenProfile(post.authorId)}
                className="text-[14.5px] font-bold text-[#050505] hover:underline truncate cursor-pointer text-left leading-tight"
              >
                {displayName}
              </button>

              {isVerified && (
                <BadgeCheck
                  className="w-4 h-4 text-[#1877F2] fill-[#1877F2]/15 shrink-0"
                  aria-label="Verified"
                />
              )}

              <span aria-hidden="true" className="text-[#8A8D91] text-xs shrink-0">
                ·
              </span>

              <span className="text-[12px] text-[#65676B] whitespace-nowrap shrink-0 tabular-nums">
                {relativeTime}
              </span>

              {post.visibility === 'private' ? (
                <Lock
                  className="w-3 h-3 text-[#65676B] shrink-0"
                  aria-label="Only me"
                />
              ) : (
                <Globe
                  className="w-3 h-3 text-[#8A8D91] shrink-0"
                  aria-label="Public"
                />
              )}

              {!isOwn && (
                <button
                  type="button"
                  onClick={() => onFollow(post.authorId)}
                  className={`ml-0.5 text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isFollowing
                      ? 'text-[#65676B] hover:text-[#050505]'
                      : 'text-[#1877F2] hover:underline'
                  }`}
                >
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
          </div>

          {/* Right: [...] more options & optional [X] dismiss */}
          <div className="flex items-center gap-0.5 shrink-0 relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((prev) => !prev);
              }}
              aria-label="More options"
              className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] transition-colors cursor-pointer"
            >
              <MoreHorizontal className="w-4.5 h-4.5" />
            </button>

            {showDismissButton && onDismiss && (
              <button
                type="button"
                onClick={() => onDismiss(post)}
                aria-label="Hide post"
                className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] transition-colors cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            )}

            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-9 z-30 w-52 bg-white rounded-xl border border-[#E2E9F3] shadow-lg py-1.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    onOpenProfile(post.authorId);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#050505] hover:bg-[#F4F7FB] flex items-center gap-2.5 cursor-pointer"
                >
                  <Avatar src={avatarSrc} name={displayName} size="xs" />
                  <span className="truncate">View profile</span>
                </button>

                {post.mediaURL && post.mediaType === 'image' && onOpenPhoto && !imgFailed && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenPhoto(post);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#050505] hover:bg-[#F4F7FB] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4 text-[#52627A]" />
                    <span>View full photo</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onSave(post);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#050505] hover:bg-[#F4F7FB] flex items-center gap-2.5 cursor-pointer"
                >
                  <Bookmark
                    className={`w-4 h-4 ${
                      isSaved ? 'fill-[#1877F2] text-[#1877F2]' : 'text-[#52627A]'
                    }`}
                  />
                  <span>{isSaved ? 'Unsave post' : 'Save post'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onShare(post);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#050505] hover:bg-[#F4F7FB] flex items-center gap-2.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#52627A]" />
                  <span>Share / Copy link</span>
                </button>

                {!isOwn && (
                  <button
                    type="button"
                    onClick={() => {
                      onFollow(post.authorId);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#050505] hover:bg-[#F4F7FB] flex items-center gap-2.5 cursor-pointer"
                  >
                    {isFollowing ? (
                      <UserCheck className="w-4 h-4 text-[#52627A]" />
                    ) : (
                      <UserPlus className="w-4 h-4 text-[#1877F2]" />
                    )}
                    <span>{isFollowing ? 'Unfollow creator' : 'Follow creator'}</span>
                  </button>
                )}

                {isOwn && !post.isFeatured && onToggleVisibility && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleVisibility(post);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#050505] hover:bg-[#F4F7FB] flex items-center gap-2.5 cursor-pointer"
                  >
                    {post.visibility === 'private' ? (
                      <Globe className="w-4 h-4 text-[#1877F2]" />
                    ) : (
                      <Lock className="w-4 h-4 text-[#52627A]" />
                    )}
                    <span>{post.visibility === 'private' ? 'Make Public' : 'Make Only Me'}</span>
                  </button>
                )}

                {isOwn && !post.isFeatured && onDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(post);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete post</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Post Caption / Text Below Author Name (Collapsible if Long) */}
        {((isVlog && post.title) || post.text) && (
          <div className="space-y-1 pl-0.5">
            {isVlog && post.title && (
              <h3 className="text-[15.5px] font-bold text-[#050505] leading-snug">
                {post.title}
                {post.aspectRatio && (
                  <span className="ml-2 text-[11px] font-semibold text-[#65676B]">
                    {post.aspectRatio}
                  </span>
                )}
              </h3>
            )}
            {post.text && (
              <p className="text-[14.5px] leading-relaxed text-[#050505] whitespace-pre-wrap break-words">
                {visibleCaption}
                {isLongCaption && (
                  <button
                    type="button"
                    onClick={() => setExpandedCaption((v) => !v)}
                    className="ml-1.5 font-semibold text-[#65676B] hover:underline cursor-pointer"
                  >
                    {expandedCaption ? 'See less' : 'See more'}
                  </button>
                )}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Row 3: Compact Action Bar (Like, Comment, Share) */}
      <div className="px-2 sm:px-3 py-1 border-t border-[#EBEDF0] flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
          <button
            type="button"
            onClick={() => onLike(post)}
            aria-label={isLiked ? 'Unlike post' : 'Like post'}
            className={`min-h-[40px] px-2.5 sm:px-3 rounded-lg text-[13px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
              isLiked
                ? 'text-[#1877F2] bg-[#EAF2FE]/70'
                : 'text-[#65676B] hover:bg-[#F0F2F5]'
            }`}
          >
            <ThumbsUp className={`w-[17px] h-[17px] ${isLiked ? 'fill-[#1877F2]' : ''}`} />
            <span>{formatCompactCount(post.likesCount)}</span>
          </button>

          <button
            type="button"
            onClick={() => onComment(post)}
            aria-label="Comments"
            className="min-h-[40px] px-2.5 sm:px-3 rounded-lg text-[13px] font-semibold text-[#65676B] hover:bg-[#F0F2F5] flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums whitespace-nowrap"
          >
            <MessageCircle className="w-[17px] h-[17px]" />
            <span>{formatCompactCount(post.commentsCount)}</span>
          </button>

          <button
            type="button"
            onClick={() => onShare(post)}
            aria-label="Share post"
            className="min-h-[40px] px-2.5 sm:px-3 rounded-lg text-[13px] font-semibold text-[#65676B] hover:bg-[#F0F2F5] flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums whitespace-nowrap"
          >
            <Share2 className="w-[17px] h-[17px]" />
            <span>{formatCompactCount(post.sharesCount)}</span>
          </button>

          <button
            type="button"
            onClick={() => onSave(post)}
            aria-label={isSaved ? 'Unsave post' : 'Save post'}
            className={`min-h-[40px] min-w-[38px] px-2 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              isSaved
                ? 'text-[#1877F2] bg-[#EAF2FE]/70'
                : 'text-[#65676B] hover:bg-[#F0F2F5]'
            }`}
          >
            <Bookmark className={`w-[17px] h-[17px] ${isSaved ? 'fill-[#1877F2]' : ''}`} />
          </button>
        </div>

        {/* Far-right reaction badges summary */}
        <button
          type="button"
          onClick={() => onLike(post)}
          aria-label="Post reactions"
          className="flex items-center -space-x-1 pr-1.5 py-1.5 cursor-pointer shrink-0"
        >
          <span className="w-4.5 h-4.5 rounded-full bg-[#1877F2] text-white ring-2 ring-white inline-flex items-center justify-center">
            <ThumbsUp className="w-2.5 h-2.5 fill-white" />
          </span>
          {(post.likesCount > 0 || isLiked) && (
            <span className="w-4.5 h-4.5 rounded-full bg-[#F33E58] text-white ring-2 ring-white inline-flex items-center justify-center">
              <Heart className="w-2.5 h-2.5 fill-white" />
            </span>
          )}
        </button>
      </div>

      {/* Long-Press Quick Video Action Sheet */}
      {quickSheetOpen && (
        <div
          className="fixed inset-0 z-[85] bg-black/55 backdrop-blur-[1px] flex items-end justify-center"
          onClick={() => setQuickSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Video quick actions"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] bg-[#F0F2F5] rounded-t-3xl p-3 pb-6 space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between px-2 pt-1 pb-1">
              <p className="text-[14px] font-bold text-[#050505] truncate pr-2">
                {post.title || 'Video actions'}
              </p>
              <button
                type="button"
                onClick={() => setQuickSheetOpen(false)}
                aria-label="Close actions"
                className="w-8 h-8 rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white rounded-2xl overflow-hidden divide-y divide-[#F0F2F5] shadow-xs">
              {onOpenVideoAsReel && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickSheetOpen(false);
                    onOpenVideoAsReel(post);
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <Play className="w-5 h-5 text-[#1877F2] shrink-0" />
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#050505]">
                      Open in dark player
                    </p>
                    <p className="text-[12px] text-[#65676B]">
                      Watch with insights, save, and UP NEXT
                    </p>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onSave(post);
                  setQuickSheetOpen(false);
                }}
                className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
              >
                <Bookmark
                  className={`w-5 h-5 shrink-0 ${
                    isSaved ? 'fill-[#1877F2] text-[#1877F2]' : 'text-[#050505]'
                  }`}
                />
                <div>
                  <p className="text-[14.5px] font-semibold text-[#050505]">
                    {isSaved ? 'Remove from saved list' : 'Save to list'}
                  </p>
                  <p className="text-[12px] text-[#65676B]">
                    Keep this video handy in your saved list
                  </p>
                </div>
              </button>

              {isOwn && !post.isFeatured && onToggleVisibility && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleVisibility(post);
                    setQuickSheetOpen(false);
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <Archive className="w-5 h-5 text-[#050505] shrink-0" />
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#050505]">
                      {post.visibility === 'private' ? 'Restore to feed' : 'Archive video'}
                    </p>
                    <p className="text-[12px] text-[#65676B]">
                      {post.visibility === 'private'
                        ? 'Make this video public again'
                        : 'Move video out of the public feed (Only me)'}
                    </p>
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
