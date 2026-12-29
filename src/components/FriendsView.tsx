import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  ChevronRight,
  Compass,
  MessageCircle,
  MoreHorizontal,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import { formatCompactCount } from '../lib/validation';
import { Avatar } from './Avatar';

type FriendsSubView = 'main' | 'explore' | 'following';
type ExploreChip = 'mutual' | 'following';

interface FriendsViewProps {
  users: PublicUser[];
  currentUser: PublicUser | null;
  followingIds: Set<string>;
  activeStoryAuthorIds?: Set<string>;
  onFollow: (targetUid: string) => void;
  onMessage: (user: PublicUser) => void;
  onOpenProfile: (uid: string) => void;
  onRequireAuth: () => void;
}

function readStoredCategory(uid: string): string | null {
  try {
    const raw = window.localStorage.getItem(`socialx_profile_meta_${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { category?: unknown };
    return typeof parsed.category === 'string' && parsed.category.trim()
      ? parsed.category.trim()
      : null;
  } catch {
    return null;
  }
}

function resolveUserCategory(user: PublicUser): string {
  if (user.category && user.category.trim()) return user.category.trim();
  const stored = readStoredCategory(user.uid);
  if (stored) return stored;
  return 'Digital creator';
}

function matchesQuery(user: PublicUser, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const category = resolveUserCategory(user).toLowerCase();
  return (
    user.displayName.toLowerCase().includes(q) ||
    user.username.toLowerCase().includes(q) ||
    category.includes(q) ||
    (user.bio || '').toLowerCase().includes(q)
  );
}

export function FriendsView({
  users,
  currentUser,
  followingIds,
  activeStoryAuthorIds,
  onFollow,
  onMessage,
  onOpenProfile,
  onRequireAuth,
}: FriendsViewProps) {
  const [view, setView] = useState<FriendsSubView>('main');
  const [exploreChip, setExploreChip] = useState<ExploreChip>('mutual');
  const [segment, setSegment] = useState<'discover' | 'following'>('discover');
  const [query, setQuery] = useState('');
  const [openMenuUid, setOpenMenuUid] = useState<string | null>(null);
  const [confirmUnfollowUser, setConfirmUnfollowUser] = useState<PublicUser | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!openMenuUid) return;
    function close() {
      setOpenMenuUid(null);
    }
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuUid]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    };
  }, []);

  const allOtherUsers = useMemo(
    () => users.filter((u) => u.uid !== currentUser?.uid),
    [users, currentUser?.uid]
  );

  const filteredUsers = useMemo(
    () => allOtherUsers.filter((u) => matchesQuery(u, query)),
    [allOtherUsers, query]
  );

  const allFollowingUsers = useMemo(
    () => allOtherUsers.filter((u) => followingIds.has(u.uid)),
    [allOtherUsers, followingIds]
  );

  const filteredFollowing = useMemo(
    () => filteredUsers.filter((u) => followingIds.has(u.uid)),
    [filteredUsers, followingIds]
  );

  const filteredSuggestions = useMemo(
    () => filteredUsers.filter((u) => !followingIds.has(u.uid)),
    [filteredUsers, followingIds]
  );

  const totalFollowingCount = useMemo(() => {
    // Include live followingIds even if a profile is outside the current page limit
    return Math.max(followingIds.size, allFollowingUsers.length);
  }, [followingIds.size, allFollowingUsers.length]);

  function getMutualLabel(target: PublicUser): string | null {
    const others = allOtherUsers.filter((u) => u.uid !== target.uid);
    const followedOthers = others.filter((u) => followingIds.has(u.uid));
    const sample = followedOthers[0];
    if (sample && followedOthers.length > 1) {
      return `Followed by ${sample.displayName} and ${followedOthers.length - 1} other${followedOthers.length - 1 === 1 ? '' : 's'}`;
    }
    if (sample) {
      return `Followed by ${sample.displayName}`;
    }
    if (target.followersCount > 0) {
      return `${formatCompactCount(target.followersCount)} follower${target.followersCount === 1 ? '' : 's'}`;
    }
    return null;
  }

  function startLongPress(user: PublicUser) {
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      setConfirmUnfollowUser(user);
    }, 550);
  }

  function cancelLongPress() {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }

  function openExplore() {
    setExploreChip('mutual');
    setView('explore');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openFollowingView() {
    setView('following');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function backToMain() {
    setView('main');
    setOpenMenuUid(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  const unfollowModal = confirmUnfollowUser && (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Unfollow ${confirmUnfollowUser.displayName}`}
    >
      <div className="w-full max-w-xs bg-white rounded-2xl border border-[#E2E9F3] shadow-2xl p-5 space-y-4 text-center">
        <div className="flex justify-center">
          <Avatar
            src={confirmUnfollowUser.photoURL}
            name={confirmUnfollowUser.displayName}
            size="lg"
          />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-[#050505]">
            Unfollow {confirmUnfollowUser.displayName}?
          </h3>
          <p className="text-xs text-[#65676B]">
            Their posts and Reels will no longer appear in your Following list.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setConfirmUnfollowUser(null)}
            className="h-10 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-sm font-semibold text-[#050505] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onFollow(confirmUnfollowUser.uid);
              setConfirmUnfollowUser(null);
            }}
            className="h-10 rounded-xl bg-red-600 hover:bg-red-700 text-sm font-semibold text-white cursor-pointer"
          >
            Unfollow
          </button>
        </div>
      </div>
    </div>
  );

  // --- Screen 2: Explore People (Suggestions) ---
  if (view === 'explore') {
    const exploreList =
      exploreChip === 'following' ? filteredFollowing : filteredSuggestions;

    return (
      <div className="max-w-2xl mx-auto w-full pb-24 lg:pb-8 space-y-3">
        <div className="bg-white rounded-2xl border border-[#E2E9F3] shadow-xs overflow-hidden">
          {/* Header: [<] Back + "Explore people" */}
          <div className="px-3 py-2.5 border-b border-[#EBEDF0] flex items-center gap-2">
            <button
              type="button"
              onClick={backToMain}
              aria-label="Back to Friends"
              className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold text-[#050505] truncate">Explore people</h1>
          </div>

          {/* Search & Filter Chips */}
          <div className="p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search people by name or @username"
                className="w-full h-10 rounded-full bg-[#F0F2F5] pl-10 pr-9 text-sm text-[#050505] placeholder:text-[#65676B] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#65676B] hover:text-[#050505] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setExploreChip('mutual')}
                className={`h-9 px-3.5 rounded-full text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  exploreChip === 'mutual'
                    ? 'bg-[#EAF2FE] text-[#1877F2]'
                    : 'bg-[#F0F2F5] text-[#050505] hover:bg-[#E4E6EB]'
                }`}
              >
                Your followers also follow
              </button>
              <button
                type="button"
                onClick={() => {
                  setExploreChip('following');
                  openFollowingView();
                }}
                className={`h-9 px-3.5 rounded-full text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                  exploreChip === 'following'
                    ? 'bg-[#EAF2FE] text-[#1877F2]'
                    : 'bg-[#F0F2F5] text-[#050505] hover:bg-[#E4E6EB]'
                }`}
              >
                Following ({allFollowingUsers.length})
              </button>
            </div>
          </div>

          {/* Section Heading: "More suggestions" */}
          <div className="px-4 pt-1 pb-2">
            <h2 className="text-[16px] font-bold text-[#050505]">More suggestions</h2>
          </div>

          {exploreList.length === 0 ? (
            <div className="px-4 pb-8 pt-4 text-center space-y-2">
              <p className="text-sm font-semibold text-[#050505]">
                No more suggestions right now
              </p>
              <p className="text-xs text-[#65676B]">
                {query
                  ? 'Try searching a different English or Bangla name or @username.'
                  : 'You are following all available creators on SocialX.'}
              </p>
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="mt-2 h-9 px-4 rounded-xl bg-[#EAF2FE] text-[#1877F2] text-xs font-semibold cursor-pointer"
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#F0F2F5]">
              {exploreList.map((user) => {
                const isFol = followingIds.has(user.uid);
                const category = resolveUserCategory(user);
                const mutualText = getMutualLabel(user);
                return (
                  <div
                    key={user.uid}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(user.uid)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Avatar
                        src={user.photoURL}
                        name={user.displayName}
                        size="lg"
                        storyRing={Boolean(activeStoryAuthorIds?.has(user.uid))}
                        online={!user.uid.startsWith('socialx-featured-')}
                      />
                      <div className="min-w-0">
                        <p className="text-[15px] font-bold text-[#050505] flex items-center gap-1 min-w-0">
                          <span className="truncate">{user.displayName}</span>
                          {user.verified && (
                            <BadgeCheck
                              className="w-4 h-4 text-[#1877F2] fill-[#1877F2]/15 shrink-0"
                              aria-label="Verified"
                            />
                          )}
                        </p>
                        <p className="text-[13px] text-[#65676B] truncate">{category}</p>
                        {mutualText && (
                          <p className="text-xs text-[#65676B] truncate tabular-nums mt-0.5">
                            {mutualText}
                            {user.followersCount > 0 && mutualText.startsWith('Followed by')
                              ? ` · ${formatCompactCount(user.followersCount)} followers`
                              : ''}
                          </p>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onFollow(user.uid)}
                      className={`h-9 px-4 rounded-lg text-[13.5px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isFol
                          ? 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                          : 'bg-[#1877F2] text-white hover:bg-[#1463CC]'
                      }`}
                    >
                      {isFol ? (
                        <>
                          <UserCheck className="w-4 h-4" />
                          <span>Following</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4" />
                          <span>Follow</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {unfollowModal}
      </div>
    );
  }

  // --- Screen 3: Following List ---
  if (view === 'following') {
    return (
      <div className="max-w-2xl mx-auto w-full pb-24 lg:pb-8 space-y-3">
        <div className="bg-white rounded-2xl border border-[#E2E9F3] shadow-xs overflow-hidden">
          {/* Header: [<] Back + "Following" */}
          <div className="px-3 py-2.5 border-b border-[#EBEDF0] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={backToMain}
                aria-label="Back to Friends"
                className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-[#050505] truncate">Following</h1>
                <p className="text-xs text-[#65676B] tabular-nums leading-none">
                  {filteredFollowing.length} {filteredFollowing.length === 1 ? 'account' : 'accounts'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openExplore}
              className="h-9 px-3 rounded-lg bg-[#EAF2FE] hover:bg-[#D6E6FD] text-[#1877F2] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              Explore
            </button>
          </div>

          <div className="p-3.5 border-b border-[#F0F2F5]">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search following by name or @username"
                className="w-full h-10 rounded-full bg-[#F0F2F5] pl-10 pr-9 text-sm text-[#050505] placeholder:text-[#65676B] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#65676B] hover:text-[#050505] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {filteredFollowing.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-2.5">
              <p className="text-sm font-semibold text-[#050505]">
                {query ? 'No matching accounts' : 'You are not following anyone yet'}
              </p>
              <p className="text-xs text-[#65676B] max-w-xs mx-auto">
                {query
                  ? 'Try a different English or Bangla name.'
                  : 'Explore people on SocialX to start building your Following list.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  openExplore();
                }}
                className="mt-1 h-9 px-4 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-xs font-semibold cursor-pointer"
              >
                Explore people
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F0F2F5]">
              {filteredFollowing.map((user) => {
                const isMenuOpen = openMenuUid === user.uid;
                return (
                  <div
                    key={user.uid}
                    onTouchStart={() => startLongPress(user)}
                    onTouchEnd={cancelLongPress}
                    onTouchMove={cancelLongPress}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setConfirmUnfollowUser(user);
                    }}
                    className="px-4 py-3 flex items-center justify-between gap-3 relative"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(user.uid)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Avatar
                        src={user.photoURL}
                        name={user.displayName}
                        size="md"
                        storyRing={Boolean(activeStoryAuthorIds?.has(user.uid))}
                        online={!user.uid.startsWith('socialx-featured-')}
                      />
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#050505] flex items-center gap-1 min-w-0">
                          <span className="truncate">{user.displayName}</span>
                          {user.verified && (
                            <BadgeCheck
                              className="w-4 h-4 text-[#1877F2] fill-[#1877F2]/15 shrink-0"
                              aria-label="Verified"
                            />
                          )}
                        </p>
                        <p className="text-xs text-[#65676B] truncate">
                          @{user.username}
                          <span aria-hidden="true" className="mx-1">
                            ·
                          </span>
                          {resolveUserCategory(user)}
                        </p>
                      </div>
                    </button>

                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuUid((prev) => (prev === user.uid ? null : user.uid));
                        }}
                        aria-label={`Options for ${user.displayName}`}
                        className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] cursor-pointer"
                      >
                        <MoreHorizontal className="w-5 h-5" />
                      </button>

                      {isMenuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-10 z-30 w-44 rounded-xl bg-white border border-[#E2E9F3] shadow-xl py-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuUid(null);
                              onOpenProfile(user.uid);
                            }}
                            className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] cursor-pointer"
                          >
                            View profile
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuUid(null);
                              onMessage(user);
                            }}
                            className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] cursor-pointer"
                          >
                            Message
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuUid(null);
                              setConfirmUnfollowUser(user);
                            }}
                            className="w-full px-3.5 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                          >
                            <UserMinus className="w-4 h-4" />
                            Unfollow
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {unfollowModal}
      </div>
    );
  }

  // --- Screen 1: Friends Tab (Main View) ---
  const displayedList = segment === 'following' ? filteredFollowing : filteredSuggestions;

  return (
    <div className="max-w-2xl mx-auto w-full space-y-3.5 pb-24 lg:pb-8">
      {/* Summary Card */}
      <div className="bg-white rounded-2xl border border-[#E2E9F3] p-4 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold text-[#0F172A]">Friends</h1>
            <p className="text-xs text-[#52627A] tabular-nums mt-0.5">
              {totalFollowingCount} following · {allOtherUsers.length} creators on SocialX
            </p>
          </div>
          <button
            type="button"
            onClick={openExplore}
            aria-label="Explore people"
            title="Explore people"
            className="w-11 h-11 rounded-full bg-[#EAF2FE] hover:bg-[#D6E6FD] text-[#1877F2] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Users className="w-5 h-5" />
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people by name or @username"
            className="w-full h-11 rounded-full bg-[#F0F2F5] pl-10 pr-9 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#65676B] hover:text-[#050505] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Segmented sub-tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F0F2F5] rounded-xl">
          <button
            type="button"
            onClick={() => setSegment('discover')}
            className={`h-9 rounded-lg text-sm font-semibold transition-colors cursor-pointer tabular-nums ${
              segment === 'discover'
                ? 'bg-white text-[#1877F2] shadow-xs'
                : 'text-[#52627A] hover:text-[#0F172A]'
            }`}
          >
            Suggestions ({filteredSuggestions.length})
          </button>
          <button
            type="button"
            onClick={() => setSegment('following')}
            className={`h-9 rounded-lg text-sm font-semibold transition-colors cursor-pointer tabular-nums ${
              segment === 'following'
                ? 'bg-white text-[#1877F2] shadow-xs'
                : 'text-[#52627A] hover:text-[#0F172A]'
            }`}
          >
            Following ({filteredFollowing.length})
          </button>
        </div>

        {/* Quick navigation strip to Explore people / Following list */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={openExplore}
            className="text-xs font-semibold text-[#1877F2] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Explore people</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={openFollowingView}
            className="text-xs font-semibold text-[#52627A] hover:text-[#050505] hover:underline flex items-center gap-1 cursor-pointer tabular-nums"
          >
            <span>See all following ({allFollowingUsers.length})</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!currentUser && (
        <div className="bg-white rounded-2xl border border-[#E2E9F3] p-5 text-center shadow-xs space-y-2.5">
          <p className="text-sm font-bold text-[#0F172A]">Connect with people on SocialX</p>
          <p className="text-xs text-[#52627A] max-w-sm mx-auto">
            Sign in with Google to follow creators, build your friends list, and message in real time.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="h-10 px-5 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-semibold cursor-pointer"
          >
            Continue with Google
          </button>
        </div>
      )}

      {displayedList.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2E9F3] p-8 text-center shadow-xs space-y-2.5">
          <p className="text-sm font-semibold text-[#0F172A]">
            {segment === 'following'
              ? 'You are not following anyone yet'
              : 'No more suggestions right now'}
          </p>
          <p className="text-xs text-[#64748B]">
            {segment === 'following'
              ? 'Check Suggestions or Explore people to discover and follow creators.'
              : 'Invite friends to sign in or browse Explore people to see all creators.'}
          </p>
          <div className="pt-1 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={openExplore}
              className="h-9 px-4 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              Explore people
            </button>
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="h-9 px-4 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505] text-xs font-semibold cursor-pointer"
              >
                Clear search
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {displayedList.map((user) => {
            const isFollowing = followingIds.has(user.uid);
            const category = resolveUserCategory(user);
            return (
              <div
                key={user.uid}
                className="bg-white rounded-2xl border border-[#E2E9F3] p-4 shadow-xs flex flex-col justify-between gap-3.5"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(user.uid)}
                  className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
                >
                  <Avatar
                    src={user.photoURL}
                    name={user.displayName}
                    size="lg"
                    storyRing={Boolean(activeStoryAuthorIds?.has(user.uid))}
                    online={!user.uid.startsWith('socialx-featured-')}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] flex items-center gap-1 min-w-0">
                      <span className="truncate">{user.displayName}</span>
                      {user.verified && (
                        <BadgeCheck
                          className="w-4 h-4 text-[#1877F2] fill-[#1877F2]/15 shrink-0"
                          aria-label="Verified"
                        />
                      )}
                    </p>
                    <p className="text-xs text-[#52627A] truncate">{category}</p>
                    <p className="text-xs text-[#64748B] tabular-nums mt-0.5 truncate">
                      @{user.username} · {formatCompactCount(Math.max(0, user.followersCount))} followers
                    </p>
                  </div>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isFollowing) setConfirmUnfollowUser(user);
                      else onFollow(user.uid);
                    }}
                    className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      isFollowing
                        ? 'bg-[#F0F2F5] text-[#0F172A] hover:bg-[#E4E6EB]'
                        : 'bg-[#1877F2] text-white hover:bg-[#1463CC]'
                    }`}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Follow</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onMessage(user)}
                    className="h-9 rounded-lg bg-[#EAF2FE] hover:bg-[#D6E6FD] text-[#1877F2] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Message</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {unfollowModal}
    </div>
  );
}
