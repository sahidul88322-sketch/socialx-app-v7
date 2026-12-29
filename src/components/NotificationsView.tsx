import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Heart,
  Menu,
  MessageCircle,
  MoreHorizontal,
  PhoneMissed,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { PublicUser, SocialNotification } from '../types/socialx';
import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '../lib/socialxService';
import { formatRelativeTime } from '../lib/validation';
import { Avatar } from './Avatar';

type NotifFilter = 'all' | 'comments' | 'mentions';

const MUTED_TYPES_KEY = 'socialx_muted_notif_types_v1';
const NEW_WINDOW_MS = 24 * 60 * 60 * 1000;

function readMutedTypes(): Set<SocialNotification['type']> {
  try {
    const raw = window.localStorage.getItem(MUTED_TYPES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const valid = new Set<SocialNotification['type']>([
      'like',
      'comment',
      'follow',
      'share',
      'message',
      'call',
    ]);
    return new Set(parsed.filter((t): t is SocialNotification['type'] => valid.has(t)));
  } catch {
    return new Set();
  }
}

function writeMutedTypes(types: Set<SocialNotification['type']>): void {
  try {
    window.localStorage.setItem(MUTED_TYPES_KEY, JSON.stringify(Array.from(types)));
  } catch {
    // ignore storage errors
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

function isMentionNotification(
  n: SocialNotification,
  currentUser: PublicUser | null
): boolean {
  const preview = (n.targetPreview || '').toLowerCase();
  if (!preview.includes('@')) return false;
  if (!currentUser) return true;
  const uname = (currentUser.username || '').toLowerCase();
  const firstWord = (currentUser.displayName || '').toLowerCase().split(/\s+/)[0] || '';
  return (
    (uname && preview.includes(`@${uname}`)) ||
    (firstWord && preview.includes(`@${firstWord}`)) ||
    preview.includes('@mention') ||
    /@[\w.\u0980-\u09FF]+/.test(preview)
  );
}

function getTypeLabel(type: SocialNotification['type']): string {
  switch (type) {
    case 'like':
      return 'like alerts';
    case 'comment':
      return 'comment alerts';
    case 'follow':
      return 'follow alerts';
    case 'share':
      return 'share alerts';
    case 'message':
      return 'message alerts';
    case 'call':
      return 'call alerts';
  }
}

function getActionText(n: SocialNotification, isMention: boolean): string {
  if (isMention) return 'mentioned you in a comment:';
  switch (n.type) {
    case 'like':
      return n.targetId.startsWith('reel_') ? 'liked your reel' : 'liked your post';
    case 'comment':
      return 'commented on your post:';
    case 'follow':
      return 'started following you';
    case 'share':
      return n.targetId.startsWith('reel_') ? 'shared your reel' : 'shared your post';
    case 'message':
      return 'sent you a message:';
    case 'call':
      return n.targetPreview || 'missed call';
  }
}

function TypeBadge({
  type,
  isMention,
}: {
  type: SocialNotification['type'];
  isMention: boolean;
}) {
  if (isMention) {
    return (
      <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#7C3AED] text-white border-2 border-white flex items-center justify-center shadow-xs">
        <AtSign className="w-3.5 h-3.5" />
      </span>
    );
  }
  switch (type) {
    case 'like':
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#F33E58] text-white border-2 border-white flex items-center justify-center shadow-xs">
          <Heart className="w-3 h-3 fill-white" />
        </span>
      );
    case 'comment':
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#31A24C] text-white border-2 border-white flex items-center justify-center shadow-xs">
          <MessageCircle className="w-3 h-3 fill-white" />
        </span>
      );
    case 'message':
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#0084FF] text-white border-2 border-white flex items-center justify-center shadow-xs">
          <MessageCircle className="w-3 h-3 fill-white" />
        </span>
      );
    case 'follow':
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#1877F2] text-white border-2 border-white flex items-center justify-center shadow-xs">
          <UserPlus className="w-3 h-3" />
        </span>
      );
    case 'share':
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#4F46E5] text-white border-2 border-white flex items-center justify-center shadow-xs">
          <Share2 className="w-3 h-3" />
        </span>
      );
    case 'call':
      return (
        <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-rose-600 text-white border-2 border-white flex items-center justify-center shadow-xs">
          <PhoneMissed className="w-3 h-3" />
        </span>
      );
  }
}

interface NotificationsViewProps {
  currentUser: PublicUser | null;
  notifications: SocialNotification[];
  onOpenMenu?: () => void;
  onRefresh?: () => Promise<void>;
  onRequireAuth: () => void;
  onSelectNotification: (n: SocialNotification, opts?: { isMention?: boolean }) => void;
  onNotify?: (msg: string) => void;
}

export function NotificationsView({
  currentUser,
  notifications,
  onOpenMenu,
  onRefresh,
  onRequireAuth,
  onSelectNotification,
  onNotify,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<NotifFilter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [mutedTypes, setMutedTypes] = useState<Set<SocialNotification['type']>>(readMutedTypes);
  const [refreshing, setRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);

  const pullStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    function close() {
      setOpenMenuId(null);
    }
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuId]);

  const visibleNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((n) => {
      if (mutedTypes.has(n.type)) return false;
      const mention = isMentionNotification(n, currentUser);
      if (filter === 'comments' && n.type !== 'comment') return false;
      if (filter === 'mentions' && !mention) return false;
      if (q) {
        return (
          n.actorName.toLowerCase().includes(q) ||
          (n.targetPreview || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [notifications, mutedTypes, filter, searchQuery, currentUser]);

  const { newItems, earlierItems } = useMemo(() => {
    const now = Date.now();
    const recent: SocialNotification[] = [];
    const older: SocialNotification[] = [];
    visibleNotifications.forEach((n) => {
      const createdMs = getTimeMs(n.createdAt);
      const isRecent = createdMs === 0 || now - createdMs < NEW_WINDOW_MS;
      if (!n.read || isRecent) recent.push(n);
      else older.push(n);
    });
    return { newItems: recent, earlierItems: older };
  }, [visibleNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read && !mutedTypes.has(n.type)).length,
    [notifications, mutedTypes]
  );

  const commentsCount = useMemo(
    () =>
      notifications.filter((n) => n.type === 'comment' && !mutedTypes.has(n.type)).length,
    [notifications, mutedTypes]
  );

  const mentionsCount = useMemo(
    () =>
      notifications.filter(
        (n) => !mutedTypes.has(n.type) && isMentionNotification(n, currentUser)
      ).length,
    [notifications, mutedTypes, currentUser]
  );

  function toggleMuteType(type: SocialNotification['type']) {
    setMutedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
        onNotify?.(`Turned on ${getTypeLabel(type)}`);
      } else {
        next.add(type);
        onNotify?.(`Muted ${getTypeLabel(type)}`);
      }
      writeMutedTypes(next);
      return next;
    });
    setOpenMenuId(null);
  }

  async function triggerRefresh() {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
      onNotify?.('Notifications refreshed');
    } catch {
      onNotify?.('Could not refresh notifications');
    } finally {
      setRefreshing(false);
    }
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (window.scrollY <= 4 && e.touches.length === 1) {
      pullStartYRef.current = e.touches[0].clientY;
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (pullStartYRef.current === null || refreshing) return;
    const dy = e.touches[0].clientY - pullStartYRef.current;
    if (dy > 0 && window.scrollY <= 4) {
      setPullDistance(Math.min(72, dy * 0.45));
    }
  }

  function handleTouchEnd() {
    if (pullStartYRef.current !== null && pullDistance >= 52) {
      void triggerRefresh();
    }
    pullStartYRef.current = null;
    setPullDistance(0);
  }

  function renderRow(n: SocialNotification) {
    const isMention = isMentionNotification(n, currentUser);
    const isMenuOpen = openMenuId === n.id;
    const showQuote =
      Boolean(n.targetPreview) &&
      (n.type === 'comment' || n.type === 'message' || n.type === 'share' || isMention);

    return (
      <div
        key={n.id}
        className={`relative px-4 py-3 flex items-start gap-3 transition-colors ${
          n.read
            ? 'bg-white hover:bg-[#F5F7FA]'
            : 'bg-[#EAF2FE]/70 hover:bg-[#E1ECFE]'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            if (!n.read) void markNotificationRead(n.id);
            onSelectNotification(n, { isMention });
          }}
          className="flex-1 flex items-start gap-3 text-left min-w-0 cursor-pointer"
        >
          {/* Left: Circular Avatar + Overlapping Type Badge */}
          <div className="relative shrink-0">
            <Avatar src={n.actorPhotoURL} name={n.actorName} size="lg" />
            <TypeBadge type={n.type} isMention={isMention} />
          </div>

          {/* Middle: Concise message (English/Bangla safe) + timestamp */}
          <div className="flex-1 min-w-0 pt-0.5">
            <p className="text-[14.5px] leading-snug text-[#050505] break-words">
              <strong className="font-bold">{n.actorName}</strong>{' '}
              <span className="text-[#1C1E21]">{getActionText(n, isMention)}</span>
              {showQuote && (
                <span className="text-[#334155]"> &ldquo;{n.targetPreview}&rdquo;</span>
              )}
            </p>
            <div className="mt-1 flex items-center gap-1.5 text-xs">
              <span
                className={
                  n.read ? 'text-[#65676B]' : 'text-[#1877F2] font-semibold'
                }
              >
                {formatRelativeTime(n.createdAt)}
              </span>
              {!n.read && (
                <>
                  <span aria-hidden="true" className="text-[#65676B]">
                    ·
                  </span>
                  <span className="text-[#1877F2] font-semibold">Unread</span>
                </>
              )}
            </div>
          </div>
        </button>

        {/* Right: [...] More Options Menu */}
        <div className="relative shrink-0 pt-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenuId((prev) => (prev === n.id ? null : n.id));
            }}
            aria-label="Notification options"
            className="w-9 h-9 rounded-full hover:bg-black/5 flex items-center justify-center text-[#65676B] cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {isMenuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-10 z-30 w-56 rounded-xl bg-white border border-[#E2E9F3] shadow-xl py-1.5"
            >
              {!n.read && (
                <button
                  type="button"
                  onClick={() => {
                    void markNotificationRead(n.id);
                    setOpenMenuId(null);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] flex items-center gap-2.5 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#1877F2]" />
                  <span>Mark as read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleMuteType(n.type)}
                className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] flex items-center gap-2.5 cursor-pointer"
              >
                <BellOff className="w-4 h-4 text-[#65676B]" />
                <span>Turn off {getTypeLabel(n.type)}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void deleteNotification(n.id);
                  setOpenMenuId(null);
                  onNotify?.('Notification removed');
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete notification</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="max-w-lg mx-auto mt-10 bg-white rounded-3xl border border-[#E2E9F3] p-8 text-center shadow-xs">
        <div className="w-12 h-12 rounded-full bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center mx-auto mb-3">
          <Bell className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-[#0F172A] mb-2">Notifications</h2>
        <p className="text-sm text-[#52627A] mb-6">
          Sign in with Google to receive live alerts for likes, comments, follows, mentions, and messages.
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

  return (
    <div
      className="max-w-2xl mx-auto w-full pb-24 lg:pb-8 space-y-3"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Pull-to-refresh indicator */}
      {(pullDistance > 0 || refreshing) && (
        <div
          className="flex items-center justify-center gap-2 text-xs font-semibold text-[#1877F2] transition-all overflow-hidden"
          style={{ height: refreshing ? 36 : Math.max(0, pullDistance * 0.65) }}
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : pullDistance >= 52 ? 'Release to refresh' : 'Pull to refresh'}</span>
        </div>
      )}

      <div className="bg-white sm:rounded-2xl border-y sm:border border-[#E2E9F3] overflow-hidden shadow-xs">
        {/* Top Bar: Menu (=), "Notifications" title, Search & Refresh */}
        <div className="px-3.5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                aria-label="Open menu"
                className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0 lg:hidden"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-extrabold text-[#050505] leading-tight truncate">
                Notifications
              </h1>
              <p className="text-xs text-[#65676B] tabular-nums">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead(notifications)}
                title="Mark all as read"
                className="h-9 px-3 rounded-full bg-[#EAF2FE] hover:bg-[#D6E6FD] text-[#1877F2] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" />
                <span className="hidden sm:inline">Mark all read</span>
              </button>
            )}
            {onRefresh && (
              <button
                type="button"
                onClick={() => void triggerRefresh()}
                aria-label="Refresh notifications"
                className="w-9 h-9 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505] flex items-center justify-center cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search notifications"
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                searchOpen
                  ? 'bg-[#EAF2FE] text-[#1877F2]'
                  : 'bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505]'
              }`}
            >
              <Search className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Inline Search */}
        {searchOpen && (
          <div className="px-4 pb-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                autoFocus
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notifications..."
                className="w-full h-10 rounded-full bg-[#F0F2F5] pl-10 pr-9 text-sm text-[#050505] placeholder:text-[#65676B] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#65676B] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Filter Chips: [All] [Comments] [Mentions] */}
        <div className="px-4 pb-3 flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-[#EBEDF0]">
          {(
            [
              { id: 'all', label: 'All', count: 0 },
              { id: 'comments', label: 'Comments', count: commentsCount },
              { id: 'mentions', label: 'Mentions', count: mentionsCount },
            ] as const
          ).map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`h-9 px-4 rounded-full text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                  active
                    ? 'bg-[#EAF2FE] text-[#1877F2]'
                    : 'bg-[#F0F2F5] text-[#050505] hover:bg-[#E4E6EB]'
                }`}
              >
                {chip.label}
                {chip.count > 0 ? ` (${chip.count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Muted Alert Banner */}
        {mutedTypes.size > 0 && (
          <div className="px-4 py-2 bg-[#F8FAFC] border-b border-[#EBEDF0] flex items-center justify-between gap-2 text-xs text-[#52627A]">
            <span className="truncate">
              Muted: {Array.from(mutedTypes).map(getTypeLabel).join(', ')}
            </span>
            <button
              type="button"
              onClick={() => {
                const empty = new Set<SocialNotification['type']>();
                setMutedTypes(empty);
                writeMutedTypes(empty);
                onNotify?.('All notification types enabled');
              }}
              className="font-semibold text-[#1877F2] hover:underline shrink-0 cursor-pointer"
            >
              Turn all on
            </button>
          </div>
        )}

        {/* Empty State vs Grouped Sections */}
        {visibleNotifications.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2.5">
            <div className="w-12 h-12 rounded-full bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center mx-auto">
              <Bell className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-[#050505]">
              Notifications / All caught up
            </h2>
            <p className="text-sm text-[#65676B] max-w-sm mx-auto">
              No activity yet. Likes, comments, follows, and messages will appear here live.
            </p>
            {(filter !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setSearchQuery('');
                }}
                className="mt-2 h-9 px-4 rounded-xl bg-[#EAF2FE] text-[#1877F2] text-xs font-semibold cursor-pointer"
              >
                Show all notifications
              </button>
            )}
          </div>
        ) : (
          <div>
            {newItems.length > 0 && (
              <section aria-label="New notifications">
                <div className="px-4 pt-3.5 pb-1.5 flex items-center justify-between">
                  <h2 className="text-[16px] font-bold text-[#050505]">New</h2>
                  {newItems.some((n) => !n.read) && (
                    <span className="text-xs font-semibold text-[#1877F2] tabular-nums">
                      {newItems.filter((n) => !n.read).length} unread
                    </span>
                  )}
                </div>
                <div className="divide-y divide-[#F0F2F5]">{newItems.map(renderRow)}</div>
              </section>
            )}

            {earlierItems.length > 0 && (
              <section aria-label="Earlier notifications">
                <div className="px-4 pt-4 pb-1.5">
                  <h2 className="text-[16px] font-bold text-[#050505]">Earlier</h2>
                </div>
                <div className="divide-y divide-[#F0F2F5]">
                  {earlierItems.map(renderRow)}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
