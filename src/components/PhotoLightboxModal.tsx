import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Globe,
  Heart,
  ImageOff,
  Lock,
  MessageCircle,
  MoreVertical,
  Share2,
  ThumbsUp,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { FeedPost, PublicUser } from '../types/socialx';
import { formatCompactCount, formatFullDateTime } from '../lib/validation';
import { lockBodyScroll, unlockBodyScroll } from '../lib/bodyScrollLock';
import { Avatar } from './Avatar';

interface PhotoLightboxModalProps {
  post: FeedPost | null;
  authorProfile?: PublicUser | null;
  isLiked: boolean;
  isSaved: boolean;
  onClose: () => void;
  onLike: (post: FeedPost) => void;
  onComment: (post: FeedPost) => void;
  onShare: (post: FeedPost) => void;
  onSave: (post: FeedPost) => void;
  onOpenProfile: (authorUid: string) => void;
  onDelete?: (post: FeedPost) => Promise<void> | void;
}

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export function PhotoLightboxModal({
  post,
  authorProfile,
  isLiked,
  isSaved,
  onClose,
  onLike,
  onComment,
  onShare,
  onSave,
  onOpenProfile,
  onDelete,
}: PhotoLightboxModalProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [swipeY, setSwipeY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);

  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);
  const panStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(
    null
  );
  const swipeStartYRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);
  const closedByHistoryRef = useRef<boolean>(false);

  // Reset zoom/state whenever a different photo opens
  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setSwipeY(0);
    setIsDragging(false);
    setMenuOpen(false);
    setDeleteConfirmOpen(false);
    setDeleting(false);
    setImgFailed(false);
    setCaptionExpanded(false);
  }, [post?.id]);

  // Body scroll lock, Escape key, and Android hardware Back button support
  useEffect(() => {
    if (!post) return;
    closedByHistoryRef.current = false;

    lockBodyScroll();

    const stateKey = { socialxLightbox: post.id };
    try {
      window.history.pushState(stateKey, '');
    } catch {
      // Ignore if restricted iframe blocks pushState
    }

    function handlePopState() {
      closedByHistoryRef.current = true;
      onClose();
    }

    window.addEventListener('popstate', handlePopState);

    return () => {
      unlockBodyScroll();
      window.removeEventListener('popstate', handlePopState);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);

  useEffect(() => {
    if (!post) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (deleteConfirmOpen) {
          if (!deleting) setDeleteConfirmOpen(false);
          return;
        }
        handleRequestClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id, deleteConfirmOpen, deleting]);

  function handleRequestClose() {
    if (
      !closedByHistoryRef.current &&
      window.history.state &&
      typeof window.history.state === 'object' &&
      'socialxLightbox' in window.history.state
    ) {
      window.history.back();
      return;
    }
    onClose();
  }

  // Dismiss menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    function closeMenu() {
      setMenuOpen(false);
    }
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, [menuOpen]);

  if (!post || !post.mediaURL) return null;

  const displayName = authorProfile?.displayName || post.authorName || 'SocialX Creator';
  const avatarSrc = authorProfile?.photoURL || post.authorPhotoURL;
  const fullTimestamp = formatFullDateTime(post.createdAt);
  const isLongCaption = post.text.length > 140;
  const captionText =
    isLongCaption && !captionExpanded ? `${post.text.slice(0, 140)}...` : post.text;

  function toggleDoubleTapZoom(clientX: number, clientY: number) {
    if (scale > 1.05) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    } else {
      const centerX = window.innerWidth / 2;
      const centerY = window.innerHeight / 2;
      const nextScale = 2.5;
      setScale(nextScale);
      setOffset({
        x: Math.max(-180, Math.min(180, (centerX - clientX) * 0.65)),
        y: Math.max(-220, Math.min(220, (centerY - clientY) * 0.65)),
      });
    }
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartScaleRef.current = scale;
      swipeStartYRef.current = null;
      panStartRef.current = null;
      setIsDragging(true);
      return;
    }
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        toggleDoubleTapZoom(touch.clientX, touch.clientY);
        lastTapRef.current = 0;
        return;
      }
      lastTapRef.current = now;

      if (scale > 1.05) {
        panStartRef.current = {
          x: touch.clientX,
          y: touch.clientY,
          originX: offset.x,
          originY: offset.y,
        };
        swipeStartYRef.current = null;
        setIsDragging(true);
      } else {
        swipeStartYRef.current = touch.clientY;
        panStartRef.current = null;
        setIsDragging(true);
      }
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const ratio = dist / pinchStartDistRef.current;
      const nextScale = Math.max(1, Math.min(4, pinchStartScaleRef.current * ratio));
      setScale(nextScale);
      if (nextScale <= 1.02) {
        setOffset({ x: 0, y: 0 });
      }
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (panStartRef.current && scale > 1.05) {
        const dx = touch.clientX - panStartRef.current.x;
        const dy = touch.clientY - panStartRef.current.y;
        const maxPan = 220 * (scale - 1);
        setOffset({
          x: Math.max(-maxPan, Math.min(maxPan, panStartRef.current.originX + dx)),
          y: Math.max(-maxPan, Math.min(maxPan, panStartRef.current.originY + dy)),
        });
      } else if (swipeStartYRef.current !== null && scale <= 1.05) {
        const dy = touch.clientY - swipeStartYRef.current;
        if (dy > 0) {
          setSwipeY(dy);
        }
      }
    }
  }

  function handleTouchEnd() {
    setIsDragging(false);
    pinchStartDistRef.current = null;
    panStartRef.current = null;

    if (swipeStartYRef.current !== null) {
      if (swipeY > 110) {
        setSwipeY(0);
        handleRequestClose();
      } else {
        setSwipeY(0);
      }
      swipeStartYRef.current = null;
    }

    if (scale < 1.05) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    }
  }

  const backdropOpacity = Math.max(0.25, 1 - swipeY / 420);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo by ${displayName}`}
      className="fixed inset-0 z-[70] flex flex-col justify-between select-none"
      style={{ backgroundColor: `rgba(0, 0, 0, ${backdropOpacity})` }}
    >
      {/* Top Overlay Bar: [X] Close + [⋮] Vertical Menu */}
      <div className="relative z-20 flex items-center justify-between px-3 pt-3 pb-6 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
        <button
          type="button"
          onClick={handleRequestClose}
          aria-label="Close photo viewer"
          className="w-11 h-11 rounded-full bg-black/40 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-6 h-6" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            aria-label="Photo options"
            className="w-11 h-11 rounded-full bg-black/40 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-12 w-52 rounded-xl bg-[#1F2429] border border-white/15 shadow-2xl py-1.5 text-white"
            >
              <button
                type="button"
                onClick={() => {
                  onSave(post);
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm font-medium hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <Bookmark
                  className={`w-4 h-4 ${isSaved ? 'fill-[#1877F2] text-[#1877F2]' : 'text-white/80'}`}
                />
                <span>{isSaved ? 'Unsave post' : 'Save photo'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onShare(post);
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm font-medium hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-white/80" />
                <span>Share / Copy link</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onClose();
                  onOpenProfile(post.authorId);
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm font-medium hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <UserIcon className="w-4 h-4 text-white/80" />
                <span>View profile</span>
              </button>
              <a
                href={post.mediaURL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
                className="w-full px-3.5 py-2.5 text-left text-sm font-medium hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 text-white/80" />
                <span>Open original</span>
              </a>
              <div className="my-1 border-t border-white/15" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setDeleteConfirmOpen(true);
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#FF5A6E] hover:bg-red-500/15 flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-[#FF5A6E]" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Centered Full-Width Zoomable Image Stage */}
      <div
        className="absolute inset-0 flex items-center justify-center overflow-hidden touch-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onDoubleClick={(e) => toggleDoubleTapZoom(e.clientX, e.clientY)}
      >
        {imgFailed ? (
          <div className="flex flex-col items-center gap-2 text-white/75 px-6 text-center">
            <ImageOff className="w-10 h-10 text-white/50" />
            <p className="text-sm font-medium">This photo could not be loaded.</p>
          </div>
        ) : (
          <img
            src={post.mediaURL}
            alt={post.text || `Photo by ${displayName}`}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            className={`w-full max-h-full object-contain will-change-transform ${
              isDragging ? '' : 'transition-transform duration-200 ease-out'
            }`}
            style={{
              transform: `translate3d(${offset.x}px, ${offset.y + swipeY}px, 0) scale(${scale})`,
            }}
          />
        )}
      </div>

      {/* Bottom Overlay Bar + Engagement Bar */}
      <div className="relative z-20 pt-12 pb-3 px-4 bg-gradient-to-t from-black/90 via-black/65 to-transparent text-white space-y-3">
        {/* Mini Avatar + Name + Full Timestamp + Audience */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile(post.authorId);
            }}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
          >
            <Avatar src={avatarSrc} name={displayName} size="sm" />
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-white group-hover:underline truncate">
                {displayName}
              </p>
              <p className="text-xs text-white/75 flex items-center gap-1.5">
                <span>{fullTimestamp}</span>
                <span aria-hidden="true">·</span>
                {post.visibility === 'private' ? (
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    Only me
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1" title="Public">
                    <Globe className="w-3.5 h-3.5" aria-label="Public" />
                  </span>
                )}
              </p>
            </div>
          </button>

          {post.text && (
            <p className="text-[14px] leading-snug text-white/95 whitespace-pre-wrap break-words">
              {captionText}
              {isLongCaption && (
                <button
                  type="button"
                  onClick={() => setCaptionExpanded((v) => !v)}
                  className="ml-1.5 font-semibold text-white/80 hover:underline cursor-pointer"
                >
                  {captionExpanded ? 'See less' : 'See more'}
                </button>
              )}
            </p>
          )}
        </div>

        {/* Bottom Engagement Bar */}
        <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-1">
          <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
            <button
              type="button"
              onClick={() => onLike(post)}
              aria-label={isLiked ? 'Unlike photo' : 'Like photo'}
              className={`min-h-[44px] px-2.5 sm:px-3 rounded-lg text-[13px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                isLiked ? 'text-[#4B9BFF] bg-white/10' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <ThumbsUp className={`w-[19px] h-[19px] ${isLiked ? 'fill-[#4B9BFF]' : ''}`} />
              <span>{formatCompactCount(post.likesCount)}</span>
            </button>

            <button
              type="button"
              onClick={() => onComment(post)}
              aria-label="Comment on photo"
              className="min-h-[44px] px-2.5 sm:px-3 rounded-lg text-[13px] font-semibold text-white/90 hover:bg-white/10 flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums whitespace-nowrap"
            >
              <MessageCircle className="w-[19px] h-[19px]" />
              <span>{formatCompactCount(post.commentsCount)}</span>
            </button>

            <button
              type="button"
              onClick={() => onShare(post)}
              aria-label="Share photo"
              className="min-h-[44px] px-2.5 sm:px-3 rounded-lg text-[13px] font-semibold text-white/90 hover:bg-white/10 flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums whitespace-nowrap"
            >
              <Share2 className="w-[19px] h-[19px]" />
              <span>{formatCompactCount(post.sharesCount)}</span>
            </button>

            <button
              type="button"
              onClick={() => onSave(post)}
              aria-label={isSaved ? 'Unsave photo' : 'Save photo'}
              className={`min-h-[44px] min-w-[44px] px-2 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                isSaved ? 'text-[#4B9BFF] bg-white/10' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <Bookmark className={`w-[19px] h-[19px] ${isSaved ? 'fill-[#4B9BFF]' : ''}`} />
            </button>
          </div>

          {/* Stacked reaction badges on far right */}
          <button
            type="button"
            onClick={() => onLike(post)}
            aria-label="Photo reactions"
            className="flex items-center -space-x-1 pr-1 cursor-pointer shrink-0"
          >
            <span className="w-5 h-5 rounded-full bg-[#1877F2] text-white ring-2 ring-black inline-flex items-center justify-center">
              <ThumbsUp className="w-2.5 h-2.5 fill-white" />
            </span>
            {(post.likesCount > 0 || isLiked) && (
              <span className="w-5 h-5 rounded-full bg-[#F33E58] text-white ring-2 ring-black inline-flex items-center justify-center">
                <Heart className="w-2.5 h-2.5 fill-white" />
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Delete Confirmation Modal ("Delete post?" -> Cancel / Delete) */}
      {deleteConfirmOpen && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (!deleting) setDeleteConfirmOpen(false);
          }}
          className="fixed inset-0 z-[90] bg-black/70 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-photo-post-title"
          aria-describedby="delete-photo-post-desc"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-2xl bg-[#1F2429] border border-white/15 p-5 shadow-2xl space-y-4 text-white"
          >
            <div className="space-y-1.5">
              <h2
                id="delete-photo-post-title"
                className="text-[18px] font-bold text-white"
              >
                Delete post?
              </h2>
              <p
                id="delete-photo-post-desc"
                className="text-[13.5px] text-white/75 leading-snug"
              >
                This will try to remove this post from the feed.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteConfirmOpen(false)}
                className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-50 text-[13.5px] font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  if (deleting) return;
                  setDeleting(true);
                  try {
                    await onDelete?.(post);
                  } finally {
                    setDeleting(false);
                    setDeleteConfirmOpen(false);
                    setMenuOpen(false);
                    onClose();
                  }
                }}
                className="h-9 px-4 rounded-xl bg-[#E41E3F] hover:bg-[#C91A37] disabled:opacity-60 text-[13.5px] font-semibold text-white cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
