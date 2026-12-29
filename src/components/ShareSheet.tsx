import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  CircleDot,
  Globe,
  Link2,
  Lock,
  MessageCircle,
  PlusCircle,
  Share2,
  Smile,
  UserPlus,
  X,
} from 'lucide-react';
import type { FeedPost, PublicUser, Reel } from '../types/socialx';
import { LIMITS } from '../lib/validation';
import { Avatar } from './Avatar';

export interface ShareTargetItem {
  kind: 'reel' | 'post';
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  mediaURL: string;
  mediaType: 'none' | 'image' | 'video';
  isFeatured?: boolean;
  reel?: Reel;
  post?: FeedPost;
}

interface ShareSheetProps {
  open: boolean;
  target: ShareTargetItem | null;
  currentUser: PublicUser | null;
  friends: PublicUser[];
  featuredCreators: PublicUser[];
  onClose: () => void;
  onRequireAuth: () => void;
  onShareToFeed: (payload: {
    target: ShareTargetItem;
    message: string;
    visibility: 'public' | 'private';
    taggedNames: string[];
  }) => Promise<void>;
  onShareToStory: (payload: { target: ShareTargetItem; message: string }) => Promise<void>;
  onSendToFriend: (payload: {
    target: ShareTargetItem;
    friend: PublicUser;
    message: string;
  }) => Promise<void>;
  onOpenMessenger: () => void;
  onCopyLink: (target: ShareTargetItem) => Promise<void>;
  onNativeShare: (target: ShareTargetItem) => Promise<void>;
  onExternalShareCount: (target: ShareTargetItem) => void;
  onNotify: (msg: string) => void;
}

const QUICK_EMOJIS = ['❤️', '🔥', '😂', '👏', '😍', '🙌', '💯', '🎉', '✨', '👍'];

export function ShareSheet({
  open,
  target,
  currentUser,
  friends,
  featuredCreators,
  onClose,
  onRequireAuth,
  onShareToFeed,
  onShareToStory,
  onSendToFriend,
  onOpenMessenger,
  onCopyLink,
  onNativeShare,
  onExternalShareCount,
  onNotify,
}: ShareSheetProps) {
  const [destination, setDestination] = useState<'feed' | 'story'>('feed');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [destMenuOpen, setDestMenuOpen] = useState(false);
  const [visMenuOpen, setVisMenuOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [taggedNames, setTaggedNames] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [sendingUid, setSendingUid] = useState<string | null>(null);
  const [sentUids, setSentUids] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const quickContacts = useMemo(() => {
    const realOthers = friends.filter((u) => u.uid !== currentUser?.uid);
    const merged = [...realOthers];
    featuredCreators.forEach((fc) => {
      if (!merged.some((u) => u.uid === fc.uid)) merged.push(fc);
    });
    return merged.slice(0, 12);
  }, [friends, featuredCreators, currentUser?.uid]);

  if (!open || !target) return null;

  const shareUrl = `${window.location.origin}/?item=${encodeURIComponent(target.id)}`;
  const shareText = `${message.trim() ? `${message.trim()}\n` : ''}${target.authorName}: ${
    target.text || (target.kind === 'reel' ? 'Watch this Reel on SocialX' : 'View this post on SocialX')
  }\n${shareUrl}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const canShareToStory = Boolean(target.mediaURL);

  function resetAndClose() {
    setMessage('');
    setDestination('feed');
    setVisibility('public');
    setDestMenuOpen(false);
    setVisMenuOpen(false);
    setEmojiOpen(false);
    setTagOpen(false);
    setTaggedNames([]);
    setError(null);
    setSentUids(new Set());
    onClose();
  }

  function toggleTag(name: string) {
    setTaggedNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev.slice(0, 5), name]
    );
  }

  async function handleShareNow() {
    if (submitting || !target) return;
    const activeTarget = target;
    setError(null);
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    try {
      if (destination === 'story') {
        if (!canShareToStory) {
          setError('Stories need a photo or video. Switch destination to Feed to share text.');
          return;
        }
        await onShareToStory({ target: activeTarget, message });
      } else {
        await onShareToFeed({
          target: activeTarget,
          message,
          visibility,
          taggedNames,
        });
      }
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share right now.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStoryCircle() {
    if (!target) return;
    const activeTarget = target;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!canShareToStory) {
      setError('Stories need a photo or video. Use Share now to post to your Feed.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onShareToStory({ target: activeTarget, message });
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share to Story.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickSend(friend: PublicUser) {
    if (sendingUid || !target) return;
    const activeTarget = target;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSendingUid(friend.uid);
    try {
      await onSendToFriend({ target: activeTarget, friend, message });
      setSentUids((prev) => new Set(prev).add(friend.uid));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSendingUid(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Share"
      onClick={resetAndClose}
    >
      <div
        className="w-full sm:max-w-[460px] max-h-[90dvh] bg-[#F0F2F5] rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => {
          e.stopPropagation();
          if (destMenuOpen) setDestMenuOpen(false);
          if (visMenuOpen) setVisMenuOpen(false);
        }}
      >
        {/* Drag Handle */}
        <button
          type="button"
          onClick={resetAndClose}
          aria-label="Close share sheet"
          className="w-full flex justify-center pt-2.5 pb-1 shrink-0 cursor-pointer"
        >
          <span className="w-10 h-1 bg-[#B0B3B8] rounded-full" />
        </button>

        {/* Scrollable Sheet Content */}
        <div className="overflow-y-auto px-4 pb-5 pb-safe space-y-4">
          {/* Info Note matching screenshot */}
          <p className="text-[12.5px] leading-snug text-[#65676B] px-1">
            Links you share connect directly back to this {target.kind === 'reel' ? 'Reel' : 'post'} on SocialX.
          </p>

          {/* White Share Composer Card */}
          <div className="bg-white rounded-2xl p-4 shadow-xs border border-[#E4E6EB]/70 space-y-3">
            <div className="flex items-start gap-3">
              <Avatar
                src={currentUser?.photoURL || ''}
                name={currentUser?.displayName || 'SocialX'}
                size="md"
              />
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-bold text-[#050505] truncate">
                  {currentUser?.displayName || 'Sign in to share'}
                </p>

                {/* Feed & Public dropdown chips */}
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setVisMenuOpen(false);
                        setDestMenuOpen((o) => !o);
                      }}
                      className="h-7 px-2.5 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{destination === 'feed' ? 'Feed' : 'Your story'}</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {destMenuOpen && (
                      <div
                        className="absolute left-0 top-full mt-1 w-40 rounded-xl bg-white border border-[#E4E6EB] shadow-xl py-1 z-30"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setDestination('feed');
                            setDestMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs font-semibold cursor-pointer ${
                            destination === 'feed'
                              ? 'bg-[#EAF2FE] text-[#1877F2]'
                              : 'text-[#050505] hover:bg-[#F0F2F5]'
                          }`}
                        >
                          Feed
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDestination('story');
                            setDestMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs font-semibold cursor-pointer ${
                            destination === 'story'
                              ? 'bg-[#EAF2FE] text-[#1877F2]'
                              : 'text-[#050505] hover:bg-[#F0F2F5]'
                          }`}
                        >
                          Your story
                        </button>
                      </div>
                    )}
                  </div>

                  {destination === 'feed' && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDestMenuOpen(false);
                          setVisMenuOpen((o) => !o);
                        }}
                        className="h-7 px-2.5 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {visibility === 'public' ? (
                          <Globe className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        <span>{visibility === 'public' ? 'Public' : 'Only me'}</span>
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      {visMenuOpen && (
                        <div
                          className="absolute left-0 top-full mt-1 w-40 rounded-xl bg-white border border-[#E4E6EB] shadow-xl py-1 z-30"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setVisibility('public');
                              setVisMenuOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                              visibility === 'public'
                                ? 'bg-[#EAF2FE] text-[#1877F2]'
                                : 'text-[#050505] hover:bg-[#F0F2F5]'
                            }`}
                          >
                            <Globe className="w-3.5 h-3.5" />
                            Public
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setVisibility('private');
                              setVisMenuOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                              visibility === 'private'
                                ? 'bg-[#EAF2FE] text-[#1877F2]'
                                : 'text-[#050505] hover:bg-[#F0F2F5]'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            Only me
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Say something... textarea */}
            <textarea
              rows={2}
              value={message}
              maxLength={LIMITS.postText - 120}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Say something..."
              className="w-full text-[15px] text-[#050505] placeholder:text-[#65676B] bg-transparent resize-none focus:outline-none leading-snug"
            />

            {taggedNames.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {taggedNames.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleTag(name)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF2FE] text-[#1877F2] text-xs font-semibold cursor-pointer"
                  >
                    @{name}
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}

            {/* Quick Emoji Picker */}
            {emojiOpen && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#F0F2F5]">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setMessage((m) => `${m}${emoji}`)}
                    className="w-8 h-8 rounded-lg hover:bg-[#F0F2F5] text-lg flex items-center justify-center cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {/* Quick Tag People Picker */}
            {tagOpen && (
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#F0F2F5]">
                {quickContacts.slice(0, 6).map((person) => {
                  const active = taggedNames.includes(person.displayName);
                  return (
                    <button
                      key={person.uid}
                      type="button"
                      onClick={() => toggleTag(person.displayName)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1877F2] border-[#1877F2] text-white'
                          : 'bg-[#F0F2F5] border-transparent text-[#050505] hover:bg-[#E4E6EB]'
                      }`}
                    >
                      {person.displayName}
                    </button>
                  );
                })}
              </div>
            )}

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Bottom Row: Emoji + Tag + Blue Share now button */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setTagOpen(false);
                    setEmojiOpen((o) => !o);
                  }}
                  aria-label="Add emoji"
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    emojiOpen
                      ? 'bg-[#EAF2FE] text-[#1877F2]'
                      : 'text-[#65676B] hover:bg-[#F0F2F5]'
                  }`}
                >
                  <Smile className="w-5.5 h-5.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmojiOpen(false);
                    setTagOpen((o) => !o);
                  }}
                  aria-label="Tag people"
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    tagOpen
                      ? 'bg-[#EAF2FE] text-[#1877F2]'
                      : 'text-[#65676B] hover:bg-[#F0F2F5]'
                  }`}
                >
                  <UserPlus className="w-5.5 h-5.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleShareNow()}
                className="h-10 px-5 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] disabled:opacity-60 text-white text-[14.5px] font-semibold transition-colors cursor-pointer"
              >
                {submitting ? 'Sharing...' : 'Share now'}
              </button>
            </div>
          </div>

          {/* Horizontal Friends Quick-Send Row */}
          {quickContacts.length > 0 && (
            <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1 px-0.5">
              {quickContacts.map((friend) => {
                const isSent = sentUids.has(friend.uid);
                const isBusy = sendingUid === friend.uid;
                return (
                  <button
                    key={friend.uid}
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleQuickSend(friend)}
                    className="flex flex-col items-center gap-1.5 w-[72px] shrink-0 cursor-pointer group"
                  >
                    <div className="relative">
                      <Avatar
                        src={friend.photoURL}
                        name={friend.displayName}
                        size="lg"
                        ring={isSent}
                      />
                      {isSent && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#1877F2] text-white border-2 border-[#F0F2F5] flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span className="text-[12px] leading-tight text-[#050505] font-medium text-center line-clamp-2 group-hover:text-[#1877F2]">
                      {isSent ? 'Sent' : friend.displayName}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Horizontal Share Action Circles matching screenshot */}
          <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pt-1 pb-1 px-0.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleStoryCircle()}
              className="flex flex-col items-center gap-1.5 w-[72px] shrink-0 cursor-pointer"
            >
              <span className="w-14 h-14 rounded-full bg-white shadow-xs border border-[#E4E6EB] flex items-center justify-center text-[#050505] hover:bg-[#EAF2FE] transition-colors">
                <PlusCircle className="w-6.5 h-6.5 stroke-[2]" />
              </span>
              <span className="text-[12px] leading-tight text-[#050505] font-medium text-center">
                Your story
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onExternalShareCount(target);
                resetAndClose();
                onOpenMessenger();
              }}
              className="flex flex-col items-center gap-1.5 w-[72px] shrink-0 cursor-pointer"
            >
              <span className="w-14 h-14 rounded-full bg-white shadow-xs border border-[#E4E6EB] flex items-center justify-center text-[#1877F2] hover:bg-[#EAF2FE] transition-colors">
                <MessageCircle className="w-6.5 h-6.5 fill-[#1877F2] text-[#1877F2]" />
              </span>
              <span className="text-[12px] leading-tight text-[#050505] font-medium text-center">
                Messenger
              </span>
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void onCopyLink(target);
                onExternalShareCount(target);
              }}
              className="flex flex-col items-center gap-1.5 w-[72px] shrink-0 cursor-pointer"
            >
              <span className="w-14 h-14 rounded-full bg-[#25D366] shadow-xs flex items-center justify-center text-white hover:opacity-90 transition-opacity">
                <MessageCircle className="w-6.5 h-6.5 stroke-[2.2]" />
              </span>
              <span className="text-[12px] leading-tight text-[#050505] font-medium text-center">
                WhatsApp
              </span>
            </a>

            <button
              type="button"
              onClick={() => {
                void onCopyLink(target);
                onExternalShareCount(target);
                onNotify('Copied for WhatsApp Status');
              }}
              className="flex flex-col items-center gap-1.5 w-[72px] shrink-0 cursor-pointer"
            >
              <span className="w-14 h-14 rounded-full bg-[#25D366] shadow-xs flex items-center justify-center text-white hover:opacity-90 transition-opacity">
                <CircleDot className="w-6.5 h-6.5 stroke-[2.2]" />
              </span>
              <span className="text-[12px] leading-tight text-[#050505] font-medium text-center">
                WhatsApp Status
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                void onCopyLink(target);
                onExternalShareCount(target);
              }}
              className="flex flex-col items-center gap-1.5 w-[72px] shrink-0 cursor-pointer"
            >
              <span className="w-14 h-14 rounded-full bg-white shadow-xs border border-[#E4E6EB] flex items-center justify-center text-[#050505] hover:bg-[#EAF2FE] transition-colors">
                <Link2 className="w-6 h-6 stroke-[2.2]" />
              </span>
              <span className="text-[12px] leading-tight text-[#050505] font-medium text-center">
                Copy link
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                void onNativeShare(target);
                onExternalShareCount(target);
              }}
              className="flex flex-col items-center gap-1.5 w-[72px] shrink-0 cursor-pointer"
            >
              <span className="w-14 h-14 rounded-full bg-white shadow-xs border border-[#E4E6EB] flex items-center justify-center text-[#050505] hover:bg-[#EAF2FE] transition-colors">
                <Share2 className="w-6 h-6 stroke-[2]" />
              </span>
              <span className="text-[12px] leading-tight text-[#050505] font-medium text-center">
                More
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
