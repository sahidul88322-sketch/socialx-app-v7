import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Flag,
  Info,
  MessageSquarePlus,
  MoreVertical,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Send,
  ShieldCheck,
  Trash2,
  Video,
} from 'lucide-react';
import type {
  CallRecord,
  CallType,
  ChatMessage,
  ChatPrefRecord,
  Conversation,
  PresenceRecord,
  PublicUser,
} from '../types/socialx';
import { formatCallDuration } from '../lib/callConfig';
import {
  blockUser,
  setConversationMuted,
  softDeleteConversation,
  subscribePeerPresence,
  unblockUser,
} from '../lib/callService';
import {
  getBrowserNotificationPermission,
  requestCallNotificationPermission,
  type BrowserNotificationState,
} from '../lib/messaging';
import {
  getOrCreateConversation,
  sendMessage,
  subscribeMessages,
} from '../lib/socialxService';
import { formatRelativeTime, LIMITS } from '../lib/validation';
import { Avatar } from './Avatar';
import { ChatInfoDrawer } from './ChatInfoDrawer';
import { ReportUserModal } from './ReportUserModal';

function getTimeMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (
    typeof val === 'object' &&
    val !== null &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

interface ChatViewProps {
  currentUser: PublicUser | null;
  users: PublicUser[];
  conversations: Conversation[];
  activeConversationId: string | null;
  callHistory: CallRecord[];
  blockedUserIds: Set<string>;
  chatPrefs: Record<string, ChatPrefRecord>;
  onSelectConversation: (convId: string | null) => void;
  onStartCall: (
    target: { uid: string; displayName: string; photoURL: string },
    conversationId: string,
    type: CallType
  ) => void;
  onOpenProfile: (uid: string) => void;
  onRequireAuth: () => void;
  onNotify?: (msg: string) => void;
}

export function ChatView({
  currentUser,
  users,
  conversations,
  activeConversationId,
  callHistory,
  blockedUserIds,
  chatPrefs,
  onSelectConversation,
  onStartCall,
  onOpenProfile,
  onRequireAuth,
  onNotify,
}: ChatViewProps) {
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'calls'>('chats');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [peerPresence, setPeerPresence] = useState<PresenceRecord | null>(null);
  const [notifPerm, setNotifPerm] = useState<BrowserNotificationState>(() =>
    getBrowserNotificationPermission()
  );
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const visibleConversations = useMemo(() => {
    return conversations.filter((conv) => {
      const pref = chatPrefs[conv.id];
      if (!pref?.deletedAt) return true;
      const lastMsgMs = getTimeMs(conv.lastMessageAt);
      return lastMsgMs > pref.deletedAt;
    });
  }, [conversations, chatPrefs]);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? null;

  const activePeer = useMemo(() => {
    if (!activeConversation || !currentUser) return null;
    const isA = activeConversation.participantA === currentUser.uid;
    const uid = isA ? activeConversation.participantB : activeConversation.participantA;
    const profile = users.find((u) => u.uid === uid);
    return {
      uid,
      name: profile?.displayName || (isA ? activeConversation.participantBName : activeConversation.participantAName),
      username: profile?.username || 'user',
      photo: profile?.photoURL || (isA ? activeConversation.participantBPhoto : activeConversation.participantAPhoto),
    };
  }, [activeConversation, currentUser, users]);

  const isPeerBlocked = Boolean(activePeer && blockedUserIds.has(activePeer.uid));
  const activePref = activeConversation ? chatPrefs[activeConversation.id] : undefined;
  const isConvMuted = Boolean(activePref?.muted);

  const filteredMessages = useMemo(() => {
    const deletedAt = activePref?.deletedAt;
    if (!deletedAt) return messages;
    return messages.filter((m) => getTimeMs(m.createdAt) > deletedAt);
  }, [messages, activePref?.deletedAt]);

  const peerCalls = useMemo(() => {
    if (!activePeer) return [];
    return callHistory.filter(
      (c) => c.callerId === activePeer.uid || c.calleeId === activePeer.uid
    );
  }, [callHistory, activePeer]);

  useEffect(() => {
    setMenuOpen(false);
    setSendError(null);
    setConfirmDeleteOpen(false);
  }, [activeConversationId]);

  useEffect(() => {
    if (!menuOpen) return;
    function close() {
      setMenuOpen(false);
    }
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuOpen]);

  useEffect(() => {
    if (!currentUser || !activeConversationId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeMessages(activeConversationId, setMessages);
    return unsub;
  }, [currentUser, activeConversationId]);

  useEffect(() => {
    if (!currentUser || !activePeer || isPeerBlocked) {
      setPeerPresence(null);
      return;
    }
    const unsub = subscribePeerPresence(activePeer.uid, setPeerPresence);
    return unsub;
  }, [currentUser, activePeer?.uid, isPeerBlocked]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [filteredMessages.length]);

  if (!currentUser) {
    return (
      <div className="max-w-lg mx-auto mt-10 bg-white rounded-3xl border border-[#E2E9F3] p-8 text-center shadow-xs">
        <h2 className="text-xl font-bold text-[#0F172A] mb-2">SocialX Messages &amp; Calls</h2>
        <p className="text-sm text-[#52627A] mb-6">
          Sign in with Google to message creators and make private audio and video calls.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-6 py-3 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-semibold cursor-pointer"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  const otherUsers = users.filter((u) => u.uid !== currentUser.uid);

  function getPeer(conv: Conversation) {
    const isA = conv.participantA === currentUser!.uid;
    return {
      uid: isA ? conv.participantB : conv.participantA,
      name: isA ? conv.participantBName : conv.participantAName,
      photo: isA ? conv.participantBPhoto : conv.participantAPhoto,
    };
  }

  async function handleStartChat(target: PublicUser) {
    if (!currentUser) return;
    const conv = await getOrCreateConversation(currentUser, target);
    setShowNewChat(false);
    setSidebarTab('chats');
    onSelectConversation(conv.id);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConversation || !currentUser || !draft.trim() || sending || isPeerBlocked) return;
    setSending(true);
    setSendError(null);
    try {
      await sendMessage(activeConversation, currentUser, draft);
      setDraft('');
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('permission') || msg.includes('insufficient')) {
        setSendError('Unable to deliver message right now.');
      } else {
        setSendError('Could not send message. Please check your connection.');
      }
    } finally {
      setSending(false);
    }
  }

  async function handleToggleBlock() {
    if (!currentUser || !activePeer) return;
    setMenuOpen(false);
    try {
      if (isPeerBlocked) {
        await unblockUser(currentUser.uid, activePeer.uid);
        onNotify?.(`Unblocked ${activePeer.name}`);
      } else {
        await blockUser(currentUser.uid, {
          uid: activePeer.uid,
          displayName: activePeer.name,
          username: activePeer.username || 'user',
          photoURL: activePeer.photo,
        });
        onNotify?.(`Blocked ${activePeer.name}`);
      }
    } catch {
      onNotify?.('Could not update block setting.');
    }
  }

  async function handleToggleMute() {
    if (!currentUser || !activeConversation) return;
    setMenuOpen(false);
    try {
      const nextMuted = !isConvMuted;
      await setConversationMuted(
        currentUser.uid,
        activeConversation.id,
        nextMuted,
        activePref?.deletedAt
      );
      onNotify?.(nextMuted ? 'Notifications muted' : 'Notifications unmuted');
    } catch {
      onNotify?.('Could not update notification preference.');
    }
  }

  async function handleConfirmDeleteConversation() {
    if (!currentUser || !activeConversation) return;
    setConfirmDeleteOpen(false);
    setMenuOpen(false);
    try {
      await softDeleteConversation(currentUser.uid, activeConversation.id, isConvMuted);
      onSelectConversation(null);
      onNotify?.('Conversation deleted from your inbox');
    } catch {
      onNotify?.('Could not delete conversation.');
    }
  }

  async function handleEnableCallAlerts() {
    const next = await requestCallNotificationPermission(currentUser?.uid);
    setNotifPerm(next);
    if (next === 'granted') {
      onNotify?.('Incoming call alerts enabled');
    } else if (next === 'denied') {
      onNotify?.('Notifications blocked in browser settings');
    }
  }

  function handleCallFromHistory(call: CallRecord, type: CallType) {
    const isOutgoing = call.callerId === currentUser!.uid;
    const peerUid = isOutgoing ? call.calleeId : call.callerId;
    if (blockedUserIds.has(peerUid)) {
      onNotify?.('Unblock this user to place a call.');
      return;
    }
    const peerName = isOutgoing ? call.calleeName : call.callerName;
    const peerPhoto = isOutgoing ? call.calleePhotoURL : call.callerPhotoURL;
    onStartCall(
      { uid: peerUid, displayName: peerName, photoURL: peerPhoto },
      call.conversationId,
      type
    );
  }

  const peerIsOnline = Boolean(!isPeerBlocked && peerPresence?.online);

  return (
    <div className="bg-white rounded-none sm:rounded-3xl border border-[#E2E9F3] overflow-hidden shadow-xs h-[calc(100dvh-128px)] lg:h-[calc(100dvh-40px)] flex">
      {/* Left Sidebar: Chats & Call History */}
      <aside
        className={`${
          activeConversation ? 'hidden md:flex' : 'flex'
        } w-full md:w-[310px] lg:w-[330px] shrink-0 flex-col border-r border-[#E2E9F3]`}
      >
        <div className="px-4 py-3 border-b border-[#E2E9F3] space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0F172A]">Messages</h2>
            <div className="flex items-center gap-1.5">
              {notifPerm === 'default' && (
                <button
                  type="button"
                  onClick={() => void handleEnableCallAlerts()}
                  title="Enable incoming call notifications"
                  aria-label="Enable incoming call notifications"
                  className="w-9 h-9 rounded-xl bg-[#F4F7FB] hover:bg-[#EAF2FE] text-[#334155] hover:text-[#1877F2] flex items-center justify-center cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewChat((v) => !v)}
                aria-label="Start new conversation"
                className="w-9 h-9 rounded-xl bg-[#EAF2FE] hover:bg-[#D6E6FD] text-[#1877F2] flex items-center justify-center cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F1F5F9]">
            <button
              type="button"
              onClick={() => setSidebarTab('chats')}
              className={`h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                sidebarTab === 'chats'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Chats
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('calls')}
              className={`h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                sidebarTab === 'calls'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Calls
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9]">
          {showNewChat && (
            <div className="p-3 bg-[#F8FAFD] space-y-1.5">
              <p className="text-xs font-semibold text-[#52627A] px-2 pb-1">Start a chat with</p>
              {otherUsers.length === 0 ? (
                <p className="text-xs text-[#64748B] px-2 py-2">
                  No other registered users yet. Share your SocialX app link to invite friends.
                </p>
              ) : (
                otherUsers.map((u) => {
                  const blocked = blockedUserIds.has(u.uid);
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => void handleStartChat(u)}
                      className="w-full flex items-center justify-between gap-2 px-2 py-2 rounded-xl hover:bg-white text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] truncate">
                            {u.displayName}
                          </p>
                          <p className="text-xs text-[#64748B] truncate">
                            {blocked ? 'Blocked' : `@${u.username}`}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {sidebarTab === 'chats' ? (
            visibleConversations.length === 0 && !showNewChat ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm text-[#52627A]">No conversations yet.</p>
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="px-4 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-semibold cursor-pointer"
                >
                  New message
                </button>
              </div>
            ) : (
              visibleConversations.map((conv) => {
                const peer = getPeer(conv);
                const selected = conv.id === activeConversationId;
                const muted = Boolean(chatPrefs[conv.id]?.muted);
                const blocked = blockedUserIds.has(peer.uid);
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      selected ? 'bg-[#EAF2FE]' : 'hover:bg-[#F8FAFD]'
                    }`}
                  >
                    <Avatar src={peer.photo} name={peer.name} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-sm font-bold text-[#0F172A] truncate">{peer.name}</p>
                          {muted && <BellOff className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />}
                        </div>
                        <span className="text-[11px] text-[#64748B] shrink-0">
                          {formatRelativeTime(conv.lastMessageAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#52627A] truncate mt-0.5">
                        {blocked ? 'Blocked user' : conv.lastMessageText || 'Say hello'}
                      </p>
                    </div>
                  </button>
                );
              })
            )
          ) : callHistory.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[#0F172A]">No calls yet</p>
              <p className="text-xs text-[#64748B]">
                Open a chat and tap the audio or video call icon to connect.
              </p>
            </div>
          ) : (
            callHistory.map((call) => {
              const outgoing = call.callerId === currentUser.uid;
              const peerUid = outgoing ? call.calleeId : call.callerId;
              const peerName = outgoing ? call.calleeName : call.callerName;
              const peerPhoto = outgoing ? call.calleePhotoURL : call.callerPhotoURL;
              const isMissed = !outgoing && (call.status === 'missed' || call.status === 'rejected');
              const blocked = blockedUserIds.has(peerUid);

              return (
                <div
                  key={call.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFD]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectConversation(call.conversationId)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <Avatar src={peerPhoto} name={peerName} size="md" />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-bold truncate ${
                          isMissed ? 'text-rose-600' : 'text-[#0F172A]'
                        }`}
                      >
                        {peerName}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-[#52627A] mt-0.5">
                        {isMissed ? (
                          <PhoneMissed className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        ) : outgoing ? (
                          <PhoneOutgoing className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                        ) : (
                          <PhoneIncoming className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        <span className="truncate">
                          {call.type === 'video' ? 'Video' : 'Audio'} ·{' '}
                          {call.status === 'missed'
                            ? 'Missed'
                            : call.status === 'rejected'
                              ? 'Declined'
                              : call.durationSec > 0
                                ? formatCallDuration(call.durationSec)
                                : outgoing
                                  ? 'Outgoing'
                                  : 'Incoming'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] mt-0.5">
                        {formatRelativeTime(call.createdAt)}
                      </p>
                    </div>
                  </button>

                  {!blocked && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCallFromHistory(call, 'audio')}
                        aria-label={`Audio call ${peerName}`}
                        className="w-8 h-8 rounded-full hover:bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center cursor-pointer"
                      >
                        <Phone className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCallFromHistory(call, 'video')}
                        aria-label={`Video call ${peerName}`}
                        className="w-8 h-8 rounded-full hover:bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center cursor-pointer"
                      >
                        <Video className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Active Thread */}
      <section
        className={`${
          activeConversation ? 'flex' : 'hidden md:flex'
        } flex-1 min-w-0 flex-col bg-[#F8FAFD]`}
      >
        {!activeConversation || !activePeer ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <h3 className="text-lg font-bold text-[#0F172A] mb-1">Select a conversation</h3>
            <p className="text-sm text-[#52627A] max-w-xs">
              Pick a chat thread to message, audio call, or video call any SocialX creator in real time.
            </p>
          </div>
        ) : (
          <>
            {/* Active Chat Header */}
            <div className="px-3 sm:px-4 py-2.5 bg-white border-b border-[#E2E9F3] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectConversation(null)}
                  aria-label="Back to conversations"
                  className="md:hidden w-9 h-9 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center text-[#334155] shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProfile(activePeer.uid)}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <Avatar src={activePeer.photo} name={activePeer.name} size="sm" />
                    {peerIsOnline && (
                      <span className="absolute -right-0.5 -bottom-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-sm font-bold text-[#0F172A] truncate">{activePeer.name}</p>
                      {isConvMuted && <BellOff className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />}
                    </div>
                    <p className="text-[11px] text-[#52627A] truncate">
                      {isPeerBlocked
                        ? 'Blocked'
                        : peerIsOnline
                          ? 'Active now'
                          : 'Direct message'}
                    </p>
                  </div>
                </button>
              </div>

              {/* Header Controls: Audio, Video, Info, Three-Dot Menu */}
              <div className="flex items-center gap-1 shrink-0 relative">
                <button
                  type="button"
                  disabled={isPeerBlocked}
                  onClick={() =>
                    onStartCall(
                      {
                        uid: activePeer.uid,
                        displayName: activePeer.name,
                        photoURL: activePeer.photo,
                      },
                      activeConversation.id,
                      'audio'
                    )
                  }
                  aria-label="Start audio call"
                  title={isPeerBlocked ? 'Unblock to call' : 'Audio call'}
                  className="w-9 h-9 rounded-full hover:bg-[#EAF2FE] disabled:opacity-40 text-[#1877F2] flex items-center justify-center cursor-pointer"
                >
                  <Phone className="w-4.5 h-4.5" />
                </button>

                <button
                  type="button"
                  disabled={isPeerBlocked}
                  onClick={() =>
                    onStartCall(
                      {
                        uid: activePeer.uid,
                        displayName: activePeer.name,
                        photoURL: activePeer.photo,
                      },
                      activeConversation.id,
                      'video'
                    )
                  }
                  aria-label="Start video call"
                  title={isPeerBlocked ? 'Unblock to call' : 'Video call'}
                  className="w-9 h-9 rounded-full hover:bg-[#EAF2FE] disabled:opacity-40 text-[#1877F2] flex items-center justify-center cursor-pointer"
                >
                  <Video className="w-4.5 h-4.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setInfoOpen(true)}
                  aria-label="Chat information"
                  title="Chat information"
                  className="w-9 h-9 rounded-full hover:bg-[#F1F5F9] text-[#334155] flex items-center justify-center cursor-pointer"
                >
                  <Info className="w-4.5 h-4.5" />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen((v) => !v);
                  }}
                  aria-label="Conversation options"
                  title="More options"
                  className="w-9 h-9 rounded-full hover:bg-[#F1F5F9] text-[#334155] flex items-center justify-center cursor-pointer"
                >
                  <MoreVertical className="w-4.5 h-4.5" />
                </button>

                {menuOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 top-11 z-40 w-56 rounded-2xl bg-white border border-[#E2E9F3] shadow-xl py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleBlock()}
                      className={`w-full px-3.5 py-2.5 text-left text-sm font-semibold flex items-center gap-2.5 cursor-pointer ${
                        isPeerBlocked
                          ? 'text-[#1877F2] hover:bg-[#EAF2FE]/60'
                          : 'text-rose-600 hover:bg-rose-50'
                      }`}
                    >
                      {isPeerBlocked ? (
                        <ShieldCheck className="w-4 h-4" />
                      ) : (
                        <Ban className="w-4 h-4" />
                      )}
                      <span>{isPeerBlocked ? 'Unblock User' : 'Block User'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setReportOpen(true);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#0F172A] hover:bg-[#F1F5F9] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Flag className="w-4 h-4 text-amber-600" />
                      <span>Report User</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleMute()}
                      className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#0F172A] hover:bg-[#F1F5F9] flex items-center gap-2.5 cursor-pointer"
                    >
                      {isConvMuted ? (
                        <Bell className="w-4 h-4 text-[#1877F2]" />
                      ) : (
                        <BellOff className="w-4 h-4 text-[#64748B]" />
                      )}
                      <span>{isConvMuted ? 'Unmute Notifications' : 'Mute Notifications'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDeleteOpen(true);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete Conversation</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Messages Thread */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {filteredMessages.length === 0 ? (
                <p className="text-center text-xs text-[#64748B] py-10">
                  Start the conversation with {activePeer.name}.
                </p>
              ) : (
                filteredMessages.map((msg) => {
                  const mine = msg.senderId === currentUser.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm break-words whitespace-pre-wrap ${
                          mine
                            ? 'bg-[#1877F2] text-white rounded-br-md'
                            : 'bg-white border border-[#E2E9F3] text-[#0F172A] rounded-bl-md'
                        }`}
                      >
                        <p>{msg.text}</p>
                        <p
                          className={`text-[10px] mt-1 ${
                            mine ? 'text-white/75 text-right' : 'text-[#64748B]'
                          }`}
                        >
                          {formatRelativeTime(msg.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Inline Delete Confirmation */}
            {confirmDeleteOpen && (
              <div className="px-4 py-3 bg-rose-50 border-t border-rose-200 flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-rose-900">
                  Delete this conversation from your inbox?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(false)}
                    className="h-8 px-3 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#334155] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmDeleteConversation()}
                    className="h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}

            {/* Blocked Banner or Composer */}
            {isPeerBlocked ? (
              <div className="px-4 py-3.5 bg-white border-t border-[#E2E9F3] flex items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[#475569]">
                  You blocked <strong className="text-[#0F172A]">{activePeer.name}</strong>. Unblock to send messages or place calls.
                </p>
                <button
                  type="button"
                  onClick={() => void handleToggleBlock()}
                  className="h-9 px-4 rounded-xl bg-[#EAF2FE] hover:bg-[#D6E6FD] text-[#1877F2] text-xs font-bold shrink-0 cursor-pointer"
                >
                  Unblock
                </button>
              </div>
            ) : (
              <div className="bg-white border-t border-[#E2E9F3]">
                {sendError && (
                  <p className="px-4 pt-2 text-xs text-rose-600 font-medium">{sendError}</p>
                )}
                <form
                  onSubmit={(e) => void handleSend(e)}
                  className="p-3 flex items-center gap-2.5"
                >
                  <input
                    type="text"
                    maxLength={LIMITS.message}
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (sendError) setSendError(null);
                    }}
                    placeholder="Type a message..."
                    className="flex-1 h-11 rounded-full bg-[#F4F7FB] px-4 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    aria-label="Send message"
                    className="w-11 h-11 rounded-full bg-[#1877F2] hover:bg-[#1463CC] disabled:opacity-45 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}

            <ChatInfoDrawer
              open={infoOpen}
              currentUserId={currentUser.uid}
              peer={activePeer}
              online={peerIsOnline}
              muted={isConvMuted}
              blocked={isPeerBlocked}
              peerCalls={peerCalls}
              onClose={() => setInfoOpen(false)}
              onViewProfile={onOpenProfile}
              onAudioCall={() =>
                onStartCall(
                  {
                    uid: activePeer.uid,
                    displayName: activePeer.name,
                    photoURL: activePeer.photo,
                  },
                  activeConversation.id,
                  'audio'
                )
              }
              onVideoCall={() =>
                onStartCall(
                  {
                    uid: activePeer.uid,
                    displayName: activePeer.name,
                    photoURL: activePeer.photo,
                  },
                  activeConversation.id,
                  'video'
                )
              }
              onToggleMute={() => void handleToggleMute()}
              onToggleBlock={() => void handleToggleBlock()}
              onOpenReport={() => setReportOpen(true)}
              onDeleteConversation={() => setConfirmDeleteOpen(true)}
            />

            <ReportUserModal
              open={reportOpen}
              reporterUid={currentUser.uid}
              reportedUser={{ uid: activePeer.uid, name: activePeer.name }}
              conversationId={activeConversation.id}
              onClose={() => setReportOpen(false)}
              onReported={() => onNotify?.('Report submitted')}
            />
          </>
        )}
      </section>
    </div>
  );
}
