import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  Clock,
  Film,
  Image as ImageIcon,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { FeedPost, PublicUser, Reel } from '../types/socialx';
import { fetchPublicUserById } from '../lib/socialxService';
import { formatCompactCount } from '../lib/validation';
import { Avatar } from './Avatar';

interface ExtractedProfileRef {
  uid?: string;
  username?: string;
  slug?: string;
}

const RESERVED_PATH_SLUGS = new Set([
  'home',
  'reels',
  'reel',
  'friends',
  'profile',
  'profiles',
  'share',
  'search',
  'settings',
  'watch',
  'video',
  'videos',
  'posts',
  'post',
  'people',
  'pages',
  'groups',
  'login',
  'signup',
  'profile.php',
]);

function extractProfileRef(raw: string): ExtractedProfileRef | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1) Bare profile_<uid> or embedded inside copied share text
  const profileItemMatch = trimmed.match(/profile_([A-Za-z0-9_-]{3,})/);
  if (profileItemMatch?.[1]) {
    return { uid: profileItemMatch[1] };
  }

  // 2) Bare @username
  if (trimmed.startsWith('@') && !/\s/.test(trimmed) && trimmed.length > 1) {
    return { username: trimmed.slice(1).toLowerCase() };
  }

  // 3) Full URL (or share text containing a URL)
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+|www\.[^\s]+/i);
  const looksLikeUrl =
    Boolean(urlMatch) || (/\.[a-z]{2,}\//i.test(trimmed) && !/\s/.test(trimmed));
  if (!looksLikeUrl) return null;

  const candidate = urlMatch ? urlMatch[0] : trimmed;
  const withProto = /^https?:\/\//i.test(candidate)
    ? candidate
    : `https://${candidate}`;

  try {
    const parsed = new URL(withProto);
    const itemParam = parsed.searchParams.get('item');
    if (itemParam) {
      const decoded = decodeURIComponent(itemParam).trim();
      if (decoded.startsWith('profile_')) {
        return { uid: decoded.slice('profile_'.length) };
      }
      return { uid: decoded, username: decoded.toLowerCase() };
    }
    for (const key of ['uid', 'user', 'profile', 'u', 'id']) {
      const val = parsed.searchParams.get(key);
      if (val && val.trim()) {
        const clean = decodeURIComponent(val.trim()).replace(/^profile_/, '');
        return { uid: clean, username: clean.toLowerCase() };
      }
    }
    const segments = parsed.pathname
      .split('/')
      .map((s) => decodeURIComponent(s).trim())
      .filter(Boolean);
    if (segments.length >= 2) {
      const head = segments[0].toLowerCase();
      const tail = segments[segments.length - 1]
        .replace(/^profile_/, '')
        .replace(/^@/, '');
      if (
        tail &&
        (head === 'profile' ||
          head === 'u' ||
          head === 'user' ||
          head === 'users' ||
          head === 'people' ||
          head === 'share')
      ) {
        return {
          uid: tail,
          username: tail.toLowerCase(),
          slug: tail.toLowerCase(),
        };
      }
    }
    if (segments.length === 1) {
      const seg = segments[0].replace(/^profile_/, '').replace(/^@/, '');
      if (seg && !RESERVED_PATH_SLUGS.has(seg.toLowerCase())) {
        return {
          uid: seg,
          username: seg.toLowerCase(),
          slug: seg.toLowerCase(),
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

const RECENT_SEARCHES_KEY = 'socialx_recent_searches_v1';
const MAX_RECENT_SEARCHES = 8;

type SearchResultTab = 'all' | 'people' | 'posts' | 'reels' | 'photos';

interface SearchOverlayProps {
  open: boolean;
  query: string;
  onQueryChange: (next: string) => void;
  onClose: () => void;
  users: PublicUser[];
  posts: FeedPost[];
  reels: Reel[];
  currentUserId?: string | null;
  followingIds: Set<string>;
  onFollow: (authorUid: string) => void;
  onOpenProfile: (authorUid: string) => void;
  onSelectReel: (reelId: string) => void;
  onOpenPhoto?: (post: FeedPost) => void;
  onApplyToFeed: (term: string) => void;
}

type SuggestionItem =
  | {
      kind: 'creator';
      key: string;
      user: PublicUser;
      newCount: number;
      showNewDot: boolean;
      subtitle: string;
    }
  | {
      kind: 'keyword';
      key: string;
      term: string;
    };

function loadRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function saveRecentSearches(items: string[]) {
  try {
    window.localStorage.setItem(
      RECENT_SEARCHES_KEY,
      JSON.stringify(items.slice(0, MAX_RECENT_SEARCHES))
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Crisp Facebook-style blue verified checkmark circle matching the screenshot.
 */
function VerifiedBadge() {
  return (
    <span
      aria-label="Verified"
      className="inline-flex items-center justify-center w-[15px] h-[15px] rounded-full bg-[#1877F2] text-white shrink-0 align-middle"
    >
      <svg viewBox="0 0 16 16" className="w-[10px] h-[10px]" fill="none" aria-hidden="true">
        <path
          d="M3.5 8.2L6.6 11.3L12.5 5.2"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/**
 * Clean circular gray search-suggestion badge (magnifying glass with subtle top-right spark)
 * matching the screenshot's keyword suggestion icon.
 */
function SuggestionSearchIcon() {
  return (
    <div className="w-10 h-10 rounded-full bg-[#F0F2F5] flex items-center justify-center text-[#050505] shrink-0">
      <div className="relative flex items-center justify-center">
        <Search className="w-[19px] h-[19px] stroke-[2.2]" />
        <Sparkles className="w-[8px] h-[8px] fill-[#050505] text-[#050505] absolute -top-0.5 -right-0.5" />
      </div>
    </div>
  );
}

/**
 * Renders autocomplete text like the screenshot:
 * typed prefix/match in regular weight, suggested completion in bold.
 */
function renderAutocompleteText(text: string, query: string) {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return <span className="font-semibold text-[#050505]">{text}</span>;
  }
  const lowerText = text.toLowerCase();
  const lowerQuery = cleanQuery.toLowerCase();
  const idx = lowerText.indexOf(lowerQuery);
  if (idx === -1) {
    return <span className="font-bold text-[#050505]">{text}</span>;
  }
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + cleanQuery.length);
  const after = text.slice(idx + cleanQuery.length);
  return (
    <>
      {before && <span className="font-bold text-[#050505]">{before}</span>}
      <span className="font-normal text-[#050505]">{match}</span>
      {after && <span className="font-bold text-[#050505]">{after}</span>}
    </>
  );
}

function buildCreatorSubtitle(user: PublicUser): string {
  const cat = user.category?.trim();
  const hasFollowers = typeof user.followersCount === 'number' && user.followersCount > 0;
  const followerLabel = `${formatCompactCount(user.followersCount)} ${
    user.followersCount === 1 ? 'follower' : 'followers'
  }`;

  if (cat && hasFollowers) {
    return `${cat} · ${followerLabel}`;
  }
  if (cat) {
    return cat;
  }
  if (user.reelsCount > 0 && hasFollowers) {
    return `Reel creator · ${followerLabel}`;
  }
  if (hasFollowers) {
    return `Creator · ${followerLabel}`;
  }
  return user.username ? `@${user.username}` : 'SocialX creator';
}

export function SearchOverlay({
  open,
  query,
  onQueryChange,
  onClose,
  users,
  posts,
  reels,
  currentUserId,
  followingIds,
  onFollow,
  onOpenProfile,
  onSelectReel,
  onOpenPhoto,
  onApplyToFeed,
}: SearchOverlayProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [showResults, setShowResults] = useState(false);
  const [resultTab, setResultTab] = useState<SearchResultTab>('all');
  const [resolvedLinkUser, setResolvedLinkUser] = useState<PublicUser | null>(null);
  const [linkLookupLoading, setLinkLookupLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShowResults(false);
    setResultTab('all');
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Count total published posts + reels per author for the real "X new" activity line
  const activityCountByUid = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) => {
      if (p.authorId) {
        counts.set(p.authorId, (counts.get(p.authorId) ?? 0) + 1);
      }
    });
    reels.forEach((r) => {
      if (r.authorId) {
        counts.set(r.authorId, (counts.get(r.authorId) ?? 0) + 1);
      }
    });
    return counts;
  }, [posts, reels]);

  const photoCountByUid = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) => {
      if (p.authorId && p.mediaType === 'image' && p.mediaURL) {
        counts.set(p.authorId, (counts.get(p.authorId) ?? 0) + 1);
      }
    });
    return counts;
  }, [posts]);

  const normalizedQuery = query.trim().toLowerCase();
  const profileRef = useMemo(() => extractProfileRef(query), [query]);

  // If a pasted link references a UID not yet in the loaded users list, look it up directly from Firestore
  useEffect(() => {
    const targetUid = profileRef?.uid;
    if (!open || !targetUid) {
      setResolvedLinkUser(null);
      setLinkLookupLoading(false);
      return;
    }
    const alreadyLoaded = users.some((u) => u.uid === targetUid);
    if (alreadyLoaded) {
      setResolvedLinkUser(null);
      setLinkLookupLoading(false);
      return;
    }
    let cancelled = false;
    setLinkLookupLoading(true);
    fetchPublicUserById(targetUid)
      .then((found) => {
        if (!cancelled) {
          setResolvedLinkUser(found);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedLinkUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLinkLookupLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, profileRef?.uid, users]);

  // Ranked matching creators (supports plain text, @username, UID, and pasted profile links)
  const matchedUsers = useMemo(() => {
    if (!normalizedQuery) return [];
    const pool =
      resolvedLinkUser && !users.some((u) => u.uid === resolvedLinkUser.uid)
        ? [resolvedLinkUser, ...users]
        : users;

    const scored = pool
      .map((u) => {
        const nameLower = u.displayName.toLowerCase();
        const userLower = u.username.toLowerCase();
        const catLower = (u.category || '').toLowerCase();
        const compactName = nameLower.replace(/\s+/g, '');
        let score = 0;

        if (profileRef?.uid && u.uid === profileRef.uid) score = 200;
        else if (
          profileRef?.username &&
          userLower === profileRef.username
        )
          score = 180;
        else if (
          profileRef?.slug &&
          (userLower === profileRef.slug || compactName === profileRef.slug)
        )
          score = 160;
        else if (
          profileRef?.slug &&
          profileRef.slug.length >= 3 &&
          (userLower.includes(profileRef.slug) ||
            nameLower.includes(profileRef.slug))
        )
          score = 120;
        else if (u.uid.toLowerCase() === normalizedQuery) score = 150;
        else if (nameLower === normalizedQuery || userLower === normalizedQuery)
          score = 100;
        else if (nameLower.startsWith(normalizedQuery)) score = 80;
        else if (userLower.startsWith(normalizedQuery)) score = 70;
        else if (nameLower.split(/\s+/).some((w) => w.startsWith(normalizedQuery)))
          score = 60;
        else if (nameLower.includes(normalizedQuery)) score = 45;
        else if (userLower.includes(normalizedQuery)) score = 35;
        else if (catLower.includes(normalizedQuery)) score = 20;
        else return null;

        if (u.verified) score += 4;
        if (activityCountByUid.get(u.uid)) score += 2;
        return { user: u, score };
      })
      .filter((entry): entry is { user: PublicUser; score: number } => Boolean(entry))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (b.user.followersCount || 0) - (a.user.followersCount || 0);
      });
    return scored.map((s) => s.user);
  }, [users, resolvedLinkUser, normalizedQuery, profileRef, activityCountByUid]);

  // Real matching posts and reels
  const matchedPosts = useMemo(() => {
    if (!normalizedQuery) return [];
    return posts.filter(
      (p) =>
        (p.title || '').toLowerCase().includes(normalizedQuery) ||
        p.text.toLowerCase().includes(normalizedQuery) ||
        p.authorName.toLowerCase().includes(normalizedQuery) ||
        p.authorUsername.toLowerCase().includes(normalizedQuery)
    );
  }, [posts, normalizedQuery]);

  const matchedReels = useMemo(() => {
    if (!normalizedQuery) return [];
    return reels.filter(
      (r) =>
        r.caption.toLowerCase().includes(normalizedQuery) ||
        r.authorName.toLowerCase().includes(normalizedQuery) ||
        r.authorUsername.toLowerCase().includes(normalizedQuery) ||
        (r.location || '').toLowerCase().includes(normalizedQuery)
    );
  }, [reels, normalizedQuery]);

  const matchedPhotos = useMemo(
    () => matchedPosts.filter((p) => p.mediaType === 'image' && Boolean(p.mediaURL)),
    [matchedPosts]
  );

  // Build ordered autocomplete suggestions matching the screenshot rhythm:
  // 1) Top matching creator with "X new" blue dot (if they have content)
  // 2) Up to 2 keyword suggestion rows (circular gray search icon + partial bold)
  // 3) Remaining matching creators with verified checkmark + category/followers
  const suggestions = useMemo<SuggestionItem[]>(() => {
    if (!normalizedQuery) return [];

    const items: SuggestionItem[] = [];
    const topCreator = matchedUsers[0];
    const remainingCreators = matchedUsers.slice(1, 6);

    if (topCreator) {
      const count = activityCountByUid.get(topCreator.uid) ?? 0;
      const showNewDot = count > 0;
      items.push({
        kind: 'creator',
        key: `creator-top-${topCreator.uid}`,
        user: topCreator,
        newCount: count,
        showNewDot,
        subtitle: showNewDot ? `${count} new` : buildCreatorSubtitle(topCreator),
      });
    }

    // Generate authentic keyword suggestions from matching names, post titles, and captions
    const keywordSet = new Set<string>();
    const addKeyword = (raw: string) => {
      const cleaned = raw.trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const lower = cleaned.toLowerCase();
      if (!lower.includes(normalizedQuery) || keywordSet.has(lower)) return;
      keywordSet.add(lower);
    };

    matchedUsers.slice(0, 3).forEach((u) => {
      const lowerName = u.displayName.toLowerCase();
      if (lowerName !== normalizedQuery) {
        addKeyword(lowerName);
      }
      if ((photoCountByUid.get(u.uid) ?? 0) > 0) {
        addKeyword(`${lowerName} photos`);
      }
    });

    matchedPosts.forEach((p) => {
      if (p.title && p.title.toLowerCase().includes(normalizedQuery)) {
        addKeyword(p.title.slice(0, 42));
      }
      const line = p.text.split(/\n/)[0]?.trim();
      if (line && line.length <= 40 && line.toLowerCase().includes(normalizedQuery)) {
        addKeyword(line);
      }
    });

    matchedReels.forEach((r) => {
      const line = r.caption.split(/\n/)[0]?.trim();
      if (line && line.length <= 40 && line.toLowerCase().includes(normalizedQuery)) {
        addKeyword(line);
      }
    });

    Array.from(keywordSet)
      .slice(0, 2)
      .forEach((term, i) => {
        items.push({
          kind: 'keyword',
          key: `kw-${i}-${term}`,
          term,
        });
      });

    remainingCreators.forEach((u) => {
      items.push({
        kind: 'creator',
        key: `creator-${u.uid}`,
        user: u,
        newCount: activityCountByUid.get(u.uid) ?? 0,
        showNewDot: false,
        subtitle: buildCreatorSubtitle(u),
      });
    });

    return items;
  }, [
    normalizedQuery,
    matchedUsers,
    matchedPosts,
    matchedReels,
    activityCountByUid,
    photoCountByUid,
  ]);

  const discoverCreators = useMemo(
    () =>
      users
        .filter((u) => u.uid !== currentUserId)
        .slice(0, 6),
    [users, currentUserId]
  );

  const commitRecentSearch = (rawTerm: string) => {
    const cleaned = rawTerm.trim();
    if (!cleaned) return;
    setRecentSearches((prev) => {
      const deduped = [
        cleaned,
        ...prev.filter((item) => item.toLowerCase() !== cleaned.toLowerCase()),
      ].slice(0, MAX_RECENT_SEARCHES);
      saveRecentSearches(deduped);
      return deduped;
    });
  };

  const handleSubmit = (overrideTerm?: string) => {
    const finalTerm = (overrideTerm ?? query).trim();
    if (!finalTerm) {
      inputRef.current?.focus();
      return;
    }
    if (overrideTerm !== undefined) {
      onQueryChange(finalTerm);
    }
    commitRecentSearch(finalTerm);
    setShowResults(true);
    inputRef.current?.blur();
  };

  const handleRemoveRecent = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      saveRecentSearches(next);
      return next;
    });
  };

  const handleClearRecents = () => {
    setRecentSearches([]);
    saveRecentSearches([]);
  };

  const handlePickCreator = (user: PublicUser) => {
    commitRecentSearch(user.displayName);
    onClose();
    onOpenProfile(user.uid);
  };

  if (!open) return null;

  const totalResults = matchedUsers.length + matchedPosts.length + matchedReels.length;
  const resultTabs: Array<{ id: SearchResultTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: totalResults },
    { id: 'people', label: 'People', count: matchedUsers.length },
    { id: 'posts', label: 'Posts', count: matchedPosts.length },
    { id: 'reels', label: 'Reels', count: matchedReels.length },
    { id: 'photos', label: 'Photos', count: matchedPhotos.length },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search SocialX"
      className="fixed inset-0 z-[75] bg-white flex flex-col"
    >
      {/* Clean Facebook-style Search Bar Header */}
      <header className="shrink-0 bg-white pt-safe border-b border-[#E4E6EB]/70">
        <div className="max-w-2xl mx-auto h-14 px-2.5 sm:px-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (showResults) {
                setShowResults(false);
                inputRef.current?.focus();
              } else {
                onClose();
              }
            }}
            aria-label="Back"
            className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6 stroke-[2.2]" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
            className="flex-1 min-w-0 flex items-center gap-2"
          >
            <div className="flex-1 min-w-0 h-10 rounded-full bg-[#F0F2F5] flex items-center pl-4 pr-2.5 gap-2">
              <input
                ref={inputRef}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                value={query}
                onChange={(e) => {
                  onQueryChange(e.target.value);
                  if (showResults) setShowResults(false);
                }}
                placeholder="Search SocialX"
                className="flex-1 min-w-0 bg-transparent text-[16px] text-[#050505] placeholder:text-[#65676B] outline-none"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onQueryChange('');
                    setShowResults(false);
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="w-5 h-5 rounded-full bg-[#8A8D91] hover:bg-[#65676B] text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 stroke-[2.8]" />
                </button>
              )}
            </div>

            <button
              type="submit"
              aria-label="Search"
              className="w-8 h-8 rounded-full border-[1.75px] border-[#1C1E21] hover:bg-[#F0F2F5] flex items-center justify-center text-[#1C1E21] shrink-0 cursor-pointer transition-colors"
            >
              <ArrowRight className="w-4 h-4 stroke-[2.4]" />
            </button>
          </form>
        </div>

        {/* Results Filter Tabs (only shown after submitting search) */}
        {showResults && normalizedQuery && (
          <div className="max-w-2xl mx-auto px-2 sm:px-4 flex items-center gap-1 overflow-x-auto no-scrollbar border-t border-[#F0F2F5]">
            {resultTabs.map((tab) => {
              const active = resultTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setResultTab(tab.id)}
                  className={`relative px-3.5 py-2.5 text-[14px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active ? 'text-[#1877F2]' : 'text-[#65676B] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {tab.label}
                  {tab.count > 0 && (
                    <span className="ml-1 text-[12px] font-medium opacity-75 tabular-nums">
                      {tab.count}
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-t-full bg-[#1877F2]" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto bg-white">
        <div className="max-w-2xl mx-auto w-full pb-12">
          {/* Mode 1: Empty Query -> Recent Searches + Discover Creators */}
          {!normalizedQuery && (
            <div className="py-1">
              {recentSearches.length > 0 && (
                <section>
                  <div className="px-4 pt-3 pb-1.5 flex items-center justify-between">
                    <h2 className="text-[16px] font-bold text-[#050505]">Recent</h2>
                    <button
                      type="button"
                      onClick={handleClearRecents}
                      className="text-[13px] font-semibold text-[#1877F2] hover:bg-[#F0F2F5] px-2 py-1 rounded-md cursor-pointer"
                    >
                      Clear all
                    </button>
                  </div>
                  <ul>
                    {recentSearches.map((term) => (
                      <li key={term} className="flex items-center px-4 py-1.5 hover:bg-[#F2F3F5]">
                        <button
                          type="button"
                          onClick={() => handleSubmit(term)}
                          className="flex-1 min-w-0 flex items-center gap-3.5 text-left py-1 cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-full bg-[#F0F2F5] flex items-center justify-center text-[#65676B] shrink-0">
                            <Clock className="w-5 h-5" />
                          </div>
                          <span className="text-[16px] text-[#050505] truncate">{term}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRecent(term)}
                          aria-label={`Remove ${term}`}
                          className="w-8 h-8 rounded-full hover:bg-[#E4E6EB] flex items-center justify-center text-[#65676B] shrink-0 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {discoverCreators.length > 0 && (
                <section className={recentSearches.length > 0 ? 'mt-2' : ''}>
                  <h2 className="px-4 pt-3 pb-1.5 text-[16px] font-bold text-[#050505]">
                    Suggested
                  </h2>
                  <ul>
                    {discoverCreators.map((u) => {
                      const newCount = activityCountByUid.get(u.uid) ?? 0;
                      const subtitle =
                        newCount > 0 ? `${newCount} new` : buildCreatorSubtitle(u);
                      return (
                        <li key={u.uid}>
                          <button
                            type="button"
                            onClick={() => handlePickCreator(u)}
                            className="w-full px-4 py-2 flex items-center gap-3.5 text-left hover:bg-[#F2F3F5] active:bg-[#E4E6EB] cursor-pointer"
                          >
                            <div className="rounded-full ring-1 ring-[#E4E6EB] shrink-0">
                              <Avatar
                                src={u.photoURL}
                                name={u.displayName}
                                size="sm"
                                className="!w-10 !h-10"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-[16px] leading-snug text-[#050505] font-semibold flex items-center gap-1 truncate">
                                <span className="truncate">{u.displayName}</span>
                                {u.verified && <VerifiedBadge />}
                              </p>
                              <p className="text-[13px] text-[#65676B] flex items-center gap-1.5 truncate">
                                {newCount > 0 && (
                                  <span className="w-2 h-2 rounded-full bg-[#1877F2] shrink-0" />
                                )}
                                <span className="truncate">{subtitle}</span>
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* Mode 2: Live Autocomplete Suggestions (matches screenshot layout!) */}
          {normalizedQuery && !showResults && (
            <ul className="py-1.5">
              {linkLookupLoading && matchedUsers.length === 0 && (
                <li className="px-4 py-3 text-[14px] text-[#65676B]">
                  Looking up profile link...
                </li>
              )}
              {suggestions.map((item) => {
                if (item.kind === 'keyword') {
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => handleSubmit(item.term)}
                        className="w-full px-4 py-2 flex items-center gap-3.5 text-left hover:bg-[#F2F3F5] active:bg-[#E4E6EB] cursor-pointer"
                      >
                        <SuggestionSearchIcon />
                        <span className="text-[16px] leading-snug truncate">
                          {renderAutocompleteText(item.term, query)}
                        </span>
                      </button>
                    </li>
                  );
                }

                const { user, showNewDot, subtitle } = item;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => handlePickCreator(user)}
                      className="w-full px-4 py-2 flex items-center gap-3.5 text-left hover:bg-[#F2F3F5] active:bg-[#E4E6EB] cursor-pointer"
                    >
                      <div className="rounded-full ring-1 ring-[#E4E6EB] shrink-0">
                        <Avatar
                          src={user.photoURL}
                          name={user.displayName}
                          size="sm"
                          className="!w-10 !h-10"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[16px] leading-snug flex items-center gap-1.5 truncate">
                          <span className="truncate">
                            {renderAutocompleteText(user.displayName, query)}
                          </span>
                          {user.verified && <VerifiedBadge />}
                        </p>
                        <p className="text-[13px] text-[#65676B] flex items-center gap-1.5 truncate mt-0.5">
                          {showNewDot && (
                            <span className="w-2 h-2 rounded-full bg-[#1877F2] shrink-0" />
                          )}
                          <span className="truncate">{subtitle}</span>
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}

              {/* Fallback row so the user can always search posts/reels by the exact typed phrase */}
              <li>
                <button
                  type="button"
                  onClick={() => handleSubmit(query)}
                  className="w-full px-4 py-2 flex items-center gap-3.5 text-left hover:bg-[#F2F3F5] active:bg-[#E4E6EB] cursor-pointer"
                >
                  <SuggestionSearchIcon />
                  <span className="text-[16px] leading-snug text-[#050505] truncate">
                    Search for <span className="font-bold">&ldquo;{query.trim()}&rdquo;</span>
                  </span>
                </button>
              </li>
            </ul>
          )}

          {/* Mode 3: Full Search Results */}
          {normalizedQuery && showResults && (
            <div className="divide-y divide-[#F0F2F5]">
              {totalResults === 0 && (
                <div className="px-6 py-16 text-center">
                  <div className="w-14 h-14 mx-auto rounded-full bg-[#F0F2F5] flex items-center justify-center text-[#65676B] mb-3">
                    <Search className="w-6 h-6" />
                  </div>
                  <p className="text-[16px] font-bold text-[#050505]">
                    No results found
                  </p>
                  <p className="text-[13px] text-[#65676B] mt-1">
                    Try searching for a different creator, post, or reel keyword.
                  </p>
                </div>
              )}

              {(resultTab === 'all' || resultTab === 'people') && matchedUsers.length > 0 && (
                <section className="py-2">
                  {resultTab === 'all' && (
                    <h2 className="px-4 py-1.5 text-[15px] font-bold text-[#050505]">
                      People
                    </h2>
                  )}
                  {(resultTab === 'all' ? matchedUsers.slice(0, 4) : matchedUsers).map((u) => {
                    const isSelf = currentUserId === u.uid;
                    const isFol = followingIds.has(u.uid);
                    return (
                      <div
                        key={u.uid}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#F7F8FA]"
                      >
                        <button
                          type="button"
                          onClick={() => handlePickCreator(u)}
                          className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                        >
                          <div className="rounded-full ring-1 ring-[#E4E6EB] shrink-0">
                            <Avatar
                              src={u.photoURL}
                              name={u.displayName}
                              size="sm"
                              className="!w-11 !h-11"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[15px] font-semibold text-[#050505] flex items-center gap-1 truncate">
                              <span className="truncate">{u.displayName}</span>
                              {u.verified && <VerifiedBadge />}
                            </p>
                            <p className="text-[13px] text-[#65676B] truncate">
                              {buildCreatorSubtitle(u)}
                            </p>
                          </div>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => onFollow(u.uid)}
                            className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold shrink-0 cursor-pointer ${
                              isFol
                                ? 'bg-[#E4E6EB] text-[#050505]'
                                : 'bg-[#1877F2] hover:bg-[#166FE5] text-white'
                            }`}
                          >
                            {isFol ? 'Following' : 'Follow'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}

              {(resultTab === 'all' || resultTab === 'reels') && matchedReels.length > 0 && (
                <section className="py-3 px-4">
                  {resultTab === 'all' && (
                    <h2 className="pb-2 text-[15px] font-bold text-[#050505] flex items-center gap-1.5">
                      <Film className="w-4 h-4 text-[#F3425F]" />
                      Reels
                    </h2>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(resultTab === 'all' ? matchedReels.slice(0, 6) : matchedReels).map((reel) => (
                      <button
                        key={reel.id}
                        type="button"
                        onClick={() => {
                          commitRecentSearch(query);
                          onClose();
                          onSelectReel(reel.id);
                        }}
                        className="relative aspect-[9/14] rounded-xl overflow-hidden bg-slate-900 text-left group cursor-pointer"
                      >
                        {reel.thumbnailURL ? (
                          <img
                            src={reel.thumbnailURL}
                            alt={reel.caption || reel.authorName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <video
                            src={reel.mediaURL}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <div className="absolute bottom-2 inset-x-2 text-white">
                          <p className="text-[12px] font-semibold line-clamp-2 leading-tight">
                            {reel.caption || reel.authorName}
                          </p>
                          <p className="text-[11px] text-white/80 flex items-center gap-1 mt-0.5 tabular-nums">
                            <Play className="w-3 h-3 fill-white" />
                            {formatCompactCount(reel.viewsCount ?? reel.likesCount)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {(resultTab === 'all' || resultTab === 'posts') && matchedPosts.length > 0 && (
                <section className="py-2">
                  {resultTab === 'all' && (
                    <div className="px-4 py-1.5 flex items-center justify-between">
                      <h2 className="text-[15px] font-bold text-[#050505]">Posts & Vlogs</h2>
                      <button
                        type="button"
                        onClick={() => {
                          commitRecentSearch(query);
                          onApplyToFeed(query.trim());
                          onClose();
                        }}
                        className="text-[13px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                      >
                        View in Feed
                      </button>
                    </div>
                  )}
                  {(resultTab === 'all' ? matchedPosts.slice(0, 5) : matchedPosts).map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => {
                        commitRecentSearch(query);
                        onApplyToFeed(query.trim());
                        onClose();
                      }}
                      className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <Avatar src={post.authorPhotoURL} name={post.authorName} size="sm" />
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-semibold text-[#050505] truncate">
                          {post.authorName}
                        </p>
                        {post.title && (
                          <p className="text-[14px] font-bold text-[#050505] line-clamp-1 mt-0.5">
                            {post.title}
                          </p>
                        )}
                        <p className="text-[13px] text-[#334155] line-clamp-2 mt-0.5">
                          {post.text || post.title || 'Shared a post'}
                        </p>
                      </div>
                      {post.mediaURL && (
                        <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                          {post.mediaType === 'video' ? (
                            post.thumbnailURL ? (
                              <img
                                src={post.thumbnailURL}
                                alt={post.title || 'Video'}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full bg-slate-900 flex items-center justify-center text-white">
                                <Play className="w-5 h-5 fill-white" />
                              </div>
                            )
                          ) : (
                            <img
                              src={post.mediaURL}
                              alt="Post media"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                      )}
                    </button>
                  ))}
                </section>
              )}

              {resultTab === 'photos' && (
                <section className="py-3 px-4">
                  {matchedPhotos.length === 0 ? (
                    <div className="py-10 text-center text-[#65676B]">
                      <ImageIcon className="w-7 h-7 mx-auto mb-2 opacity-60" />
                      <p className="text-[14px] font-medium">No matching photos found</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5">
                      {matchedPhotos.map((post) => (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => {
                            commitRecentSearch(query);
                            onClose();
                            if (onOpenPhoto) {
                              onOpenPhoto(post);
                            } else {
                              onApplyToFeed(query.trim());
                            }
                          }}
                          className="aspect-square rounded-lg overflow-hidden bg-slate-100 cursor-pointer"
                        >
                          <img
                            src={post.mediaURL}
                            alt={post.text || post.authorName}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
