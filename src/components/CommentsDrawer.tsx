import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PublicUser, SocialComment } from '../types/socialx';
import { addComment, deleteComment, subscribeComments } from '../lib/socialxService';
import { formatRelativeTime, LIMITS } from '../lib/validation';
import { Avatar } from './Avatar';

type CommentSortMode = 'relevant' | 'newest' | 'all';

interface LocalCommentReply {
  id: string;
  authorId: string;
  authorName: string;
  authorPhotoURL: string;
  text: string;
  createdAt: number;
}

interface CommentMetaStore {
  likes: Record<string, number>; // commentId -> user vote: 1 (like), -1 (dislike), 0 (none)
  replies: Record<string, LocalCommentReply[]>; // commentId -> nested replies
}

const COMMENT_META_STORAGE_KEY = 'socialx_comment_meta_v1';

function readCommentMeta(): CommentMetaStore {
  try {
    const raw = window.localStorage.getItem(COMMENT_META_STORAGE_KEY);
    if (!raw) return { likes: {}, replies: {} };
    const parsed = JSON.parse(raw) as Partial<CommentMetaStore>;
    return {
      likes: parsed.likes && typeof parsed.likes === 'object' ? parsed.likes : {},
      replies: parsed.replies && typeof parsed.replies === 'object' ? parsed.replies : {},
    };
  } catch {
    return { likes: {}, replies: {} };
  }
}

function getTimeMs(value: unknown): number {
  if (!value) return 0;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  return 0;
}

const SORT_LABELS: Record<CommentSortMode, string> = {
  relevant: 'Most relevant',
  newest: 'Newest',
  all: 'All comments',
};

interface CommentsDrawerProps {
  open: boolean;
  parentCollection: 'reels' | 'posts';
  targetId: string;
  targetAuthorId: string;
  targetTitle: string;
  mediaURL?: string;
  mediaType?: 'video' | 'image';
  thumbnailURL?: string;
  currentUser: PublicUser | null;
  isFeatured?: boolean;
  featuredComments?: SocialComment[];
  onAddFeaturedComment?: (targetId: string, text: string) => void;
  onDeleteFeaturedComment?: (targetId: string, commentId: string) => void;
  onOpenProfile?: (uid: string) => void;
  onRequireAuth: () => void;
  onClose: () => void;
}

export function CommentsDrawer({
  open,
  parentCollection,
  targetId,
  targetAuthorId,
  targetTitle,
  mediaURL,
  mediaType = 'image',
  thumbnailURL,
  currentUser,
  isFeatured = false,
  featuredComments = [],
  onAddFeaturedComment,
  onDeleteFeaturedComment,
  onOpenProfile,
  onRequireAuth,
  onClose,
}: CommentsDrawerProps) {
  const [comments, setComments] = useState<SocialComment[]>([]);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sortMode, setSortMode] = useState<CommentSortMode>('relevant');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [muted, setMuted] = useState(true);

  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());
  const [meta, setMeta] = useState<CommentMetaStore>(readCommentMeta);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(COMMENT_META_STORAGE_KEY, JSON.stringify(meta));
    } catch {
      // ignore quota errors
    }
  }, [meta]);

  useEffect(() => {
    setError(null);
    setReplyTo(null);
    setSortMenuOpen(false);
    if (!open || !targetId) {
      setComments([]);
      return;
    }
    if (isFeatured) {
      setComments([]);
      return;
    }
    const unsub = subscribeComments(
      parentCollection,
      targetId,
      setComments,
      () => setError('Could not load comments right now. Please try again.')
    );
    return unsub;
  }, [open, parentCollection, targetId, isFeatured]);

  const displayedComments = useMemo(() => {
    const base = isFeatured ? [...featuredComments] : [...comments];
    if (sortMode === 'newest') {
      return base.sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
    }
    if (sortMode === 'relevant') {
      return base.sort((a, b) => {
        const scoreA = (meta.likes[a.id] === 1 ? 10 : 0) + (meta.replies[a.id]?.length || 0) * 3;
        const scoreB = (meta.likes[b.id] === 1 ? 10 : 0) + (meta.replies[b.id]?.length || 0) * 3;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return getTimeMs(b.createdAt) - getTimeMs(a.createdAt);
      });
    }
    return base.sort((a, b) => getTimeMs(a.createdAt) - getTimeMs(b.createdAt));
  }, [isFeatured, featuredComments, comments, sortMode, meta.likes, meta.replies]);

  if (!open) return null;

  const isReelPreview = parentCollection === 'reels' && Boolean(mediaURL);

  function toggleVote(commentId: string, vote: 1 | -1) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setMeta((prev) => ({
      ...prev,
      likes: {
        ...prev.likes,
        [commentId]: prev.likes[commentId] === vote ? 0 : vote,
      },
    }));
  }

  function toggleExpandReplies(commentId: string) {
    setExpandedReplies((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) next.delete(commentId);
      else next.add(commentId);
      return next;
    });
  }

  function handleStartReply(comment: SocialComment) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setReplyTo({ id: comment.id, name: comment.authorName });
    setExpandedReplies((prev) => {
      const next = new Set(prev);
      next.add(comment.id);
      return next;
    });
    window.setTimeout(() => inputRef.current?.focus(), 40);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || submitting) return;

    if (replyTo) {
      const newReply: LocalCommentReply = {
        id: `reply_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorPhotoURL: currentUser.photoURL,
        text: trimmed,
        createdAt: Date.now(),
      };
      setMeta((prev) => ({
        ...prev,
        replies: {
          ...prev.replies,
          [replyTo.id]: [...(prev.replies[replyTo.id] || []), newReply],
        },
      }));
      setExpandedReplies((prev) => new Set(prev).add(replyTo.id));
      setReplyTo(null);
      setText('');
      return;
    }

    if (isFeatured) {
      onAddFeaturedComment?.(targetId, trimmed);
      setText('');
      return;
    }

    setSubmitting(true);
    try {
      await addComment(parentCollection, targetId, targetAuthorId, currentUser, trimmed);
      setText('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not post comment. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(commentId: string) {
    setError(null);
    if (isFeatured) {
      onDeleteFeaturedComment?.(targetId, commentId);
      return;
    }
    try {
      await deleteComment(parentCollection, targetId, commentId);
    } catch {
      setError('Could not delete comment. Please try again.');
    }
  }

  function handleDeleteReply(parentCommentId: string, replyId: string) {
    setMeta((prev) => ({
      ...prev,
      replies: {
        ...prev.replies,
        [parentCommentId]: (prev.replies[parentCommentId] || []).filter((r) => r.id !== replyId),
      },
    }));
  }

  const inputPlaceholder = !currentUser
    ? 'Sign in to comment...'
    : replyTo
      ? `Reply to ${replyTo.name}...`
      : `Comment as ${currentUser.displayName}`;

  return (
    <div
      className={`fixed inset-0 z-[80] flex flex-col sm:items-center sm:justify-center ${
        isReelPreview ? 'bg-black sm:bg-black/80' : 'justify-end bg-slate-950/50 backdrop-blur-xs'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Comments"
      onClick={onClose}
    >
      {/* Split-View Reel Preview Header (matches Facebook Reels Comment screen) */}
      {isReelPreview && (
        <div
          className="relative w-full h-[35dvh] min-h-[190px] sm:hidden bg-black flex items-center justify-center shrink-0 overflow-hidden"
          onClick={onClose}
        >
          <div className="h-[88%] aspect-[9/16] max-w-[60vw] rounded-2xl overflow-hidden bg-slate-900 shadow-2xl">
            {mediaType === 'video' ? (
              <video
                src={mediaURL}
                poster={thumbnailURL || undefined}
                autoPlay
                loop
                muted={muted}
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                src={mediaURL}
                alt={targetTitle || 'Reel preview'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMuted((m) => !m);
            }}
            aria-label={muted ? 'Unmute video' : 'Mute video'}
            className="absolute right-3.5 bottom-3.5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      )}

      {/* White Bottom Sheet */}
      <div
        className={`w-full sm:max-w-lg bg-white flex flex-col overflow-hidden shadow-2xl ${
          isReelPreview
            ? 'flex-1 sm:flex-none sm:h-[78vh] rounded-t-[26px] sm:rounded-3xl'
            : 'max-h-[82vh] rounded-t-[26px] sm:rounded-3xl border border-[#E2E9F3]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Drag Handle */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close comments"
          className="w-full flex justify-center pt-2.5 pb-1 shrink-0 cursor-pointer"
        >
          <span className="w-10 h-1 bg-[#CED0D4] rounded-full" />
        </button>

        {/* Header: Most relevant dropdown + optional Post title / Desktop close */}
        <div className="relative flex items-center justify-between px-4 py-2 shrink-0 border-b border-[#F0F2F5]">
          <div className="relative">
            <button
              type="button"
              onClick={() => setSortMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1 py-1 text-[16px] font-bold text-[#050505] hover:opacity-80 cursor-pointer"
            >
              <span>{SORT_LABELS[sortMode]}</span>
              <ChevronDown
                className={`w-4 h-4 stroke-[2.5] transition-transform ${
                  sortMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {sortMenuOpen && (
              <div className="absolute left-0 top-full mt-1 w-48 rounded-2xl bg-white border border-[#E4E6EB] shadow-xl py-1.5 z-30">
                {(['relevant', 'newest', 'all'] as CommentSortMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setSortMode(mode);
                      setSortMenuOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                      sortMode === mode
                        ? 'bg-[#EAF2FE] text-[#1877F2]'
                        : 'text-[#050505] hover:bg-[#F0F2F5]'
                    }`}
                  >
                    {SORT_LABELS[mode]}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Comments List (Facebook clean flat style) */}
        <div
          className="flex-1 overflow-y-auto px-4 py-3 space-y-4 min-h-0"
          onClick={() => sortMenuOpen && setSortMenuOpen(false)}
        >
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {displayedComments.length === 0 ? (
            <div className="text-center py-12 space-y-1.5">
              <p className="text-[15px] font-semibold text-[#050505]">No comments yet</p>
              <p className="text-xs text-[#65676B]">Be the first to share your thoughts.</p>
            </div>
          ) : (
            displayedComments.map((comment) => {
              const vote = meta.likes[comment.id] || 0;
              const likeCount = vote === 1 ? 1 : 0;
              const commentReplies = meta.replies[comment.id] || [];
              const repliesOpen = expandedReplies.has(comment.id);
              const canDelete =
                currentUser &&
                (currentUser.uid === comment.authorId || currentUser.uid === targetAuthorId);

              return (
                <div key={comment.id} className="space-y-2">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(comment.authorId)}
                      className="shrink-0 mt-0.5 cursor-pointer"
                      aria-label={`View ${comment.authorName}'s profile`}
                    >
                      <Avatar src={comment.authorPhotoURL} name={comment.authorName} size="sm" />
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-[13px] leading-snug">
                        <button
                          type="button"
                          onClick={() => onOpenProfile?.(comment.authorId)}
                          className="font-bold text-[#050505] hover:underline truncate cursor-pointer"
                        >
                          {comment.authorName}
                        </button>
                        <span aria-hidden="true" className="text-[#65676B]">
                          ·
                        </span>
                        <span className="text-[#65676B] shrink-0">
                          {formatRelativeTime(comment.createdAt)}
                        </span>
                      </div>

                      <p className="text-[15px] leading-[1.35] text-[#050505] mt-0.5 break-words whitespace-pre-wrap">
                        {comment.text}
                      </p>

                      {/* Action Row: Reply · 👍 count ... 👍 👎 🗑 */}
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() => handleStartReply(comment)}
                            className="text-[13px] font-semibold text-[#65676B] hover:text-[#050505] cursor-pointer"
                          >
                            Reply
                          </button>

                          {likeCount > 0 && (
                            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#65676B]">
                              <span className="w-[18px] h-[18px] rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                                <ThumbsUp className="w-2.5 h-2.5 fill-white" />
                              </span>
                              <span className="tabular-nums">{likeCount}</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3.5 text-[#65676B]">
                          <button
                            type="button"
                            onClick={() => toggleVote(comment.id, 1)}
                            aria-label="Like comment"
                            className={`p-1 rounded-full transition-colors cursor-pointer ${
                              vote === 1 ? 'text-[#1877F2]' : 'hover:bg-[#F0F2F5] hover:text-[#050505]'
                            }`}
                          >
                            <ThumbsUp className={`w-4 h-4 ${vote === 1 ? 'fill-[#1877F2]' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleVote(comment.id, -1)}
                            aria-label="Dislike comment"
                            className={`p-1 rounded-full transition-colors cursor-pointer ${
                              vote === -1 ? 'text-[#050505]' : 'hover:bg-[#F0F2F5] hover:text-[#050505]'
                            }`}
                          >
                            <ThumbsDown
                              className={`w-4 h-4 ${vote === -1 ? 'fill-[#050505]' : ''}`}
                            />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(comment.id)}
                              aria-label="Delete comment"
                              className="p-1 rounded-full hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* View N replies toggle */}
                      {commentReplies.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleExpandReplies(comment.id)}
                          className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#65676B] hover:text-[#050505] cursor-pointer"
                        >
                          {repliesOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                          <span>
                            {repliesOpen
                              ? 'Hide replies'
                              : `View ${commentReplies.length} ${
                                  commentReplies.length === 1 ? 'reply' : 'replies'
                                }`}
                          </span>
                        </button>
                      )}

                      {/* Expanded Reply Thread */}
                      {repliesOpen && commentReplies.length > 0 && (
                        <div className="mt-2.5 space-y-2.5 pl-1 border-l-2 border-[#E4E6EB]">
                          {commentReplies.map((reply) => {
                            const canDeleteReply = currentUser?.uid === reply.authorId;
                            return (
                              <div key={reply.id} className="pl-2.5 flex items-start gap-2">
                                <Avatar
                                  src={reply.authorPhotoURL}
                                  name={reply.authorName}
                                  size="xs"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <span className="font-bold text-[#050505] truncate">
                                      {reply.authorName}
                                    </span>
                                    <span className="text-[#65676B]">·</span>
                                    <span className="text-[#65676B] shrink-0">
                                      {formatRelativeTime(reply.createdAt)}
                                    </span>
                                  </div>
                                  <p className="text-[14px] text-[#050505] leading-snug break-words whitespace-pre-wrap">
                                    {reply.text}
                                  </p>
                                </div>
                                {canDeleteReply && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteReply(comment.id, reply.id)}
                                    aria-label="Delete reply"
                                    className="p-1 text-[#94A3B8] hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Bottom Input Bar matching screenshot ("Comment as <Name>") */}
        <div className="border-t border-[#E4E6EB] bg-white px-3.5 pt-2.5 pb-3 pb-safe shrink-0">
          {replyTo && (
            <div className="flex items-center justify-between text-xs text-[#65676B] bg-[#F0F2F5] rounded-lg px-3 py-1.5 mb-2">
              <span>
                Replying to <strong className="text-[#050505]">{replyTo.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                className="text-[#65676B] hover:text-[#050505] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={text}
              maxLength={LIMITS.comment}
              disabled={submitting}
              onChange={(e) => setText(e.target.value)}
              placeholder={inputPlaceholder}
              className="flex-1 h-11 rounded-full bg-[#F0F2F5] px-4 text-[15px] text-[#050505] placeholder:text-[#65676B] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
            />
            {(text.trim() || !currentUser) && (
              <button
                type="submit"
                disabled={submitting}
                aria-label="Send comment"
                className="h-10 w-10 rounded-full bg-[#1877F2] hover:bg-[#1463CC] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
