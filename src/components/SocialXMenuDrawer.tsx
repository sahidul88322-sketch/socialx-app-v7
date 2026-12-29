import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  BarChart3,
  Bookmark,
  Briefcase,
  Camera,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleDollarSign,
  CircleHelp,
  Compass,
  Crown,
  ExternalLink,
  Film,
  Flag,
  Glasses,
  GraduationCap,
  Grid2X2,
  Home,
  Landmark,
  Lightbulb,
  MessageCircle,
  MessageSquareWarning,
  Scissors,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { AppTab, FeedPost, PublicUser, Reel } from '../types/socialx';
import { formatCompactCount } from '../lib/validation';
import { auth } from '../lib/firebase';
import { isPlatformOwnerEmail } from '../lib/payoutRequestsService';
import { Avatar } from './Avatar';
import { SocialXLogo } from './SocialXLogo';
import { PWAInstallButton } from './PWAInstallButton';

type SubPanel = 'none' | 'dashboard' | 'pages' | 'meta-one' | 'help' | 'settings' | 'meta-ai';

interface SocialXMenuDrawerProps {
  open: boolean;
  currentUser: PublicUser | null;
  myReels: Reel[];
  myPosts: FeedPost[];
  featuredCreators: PublicUser[];
  followingIds: Set<string>;
  savedCount: number;
  unreadMessagesCount: number;
  onClose: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenProfile: (uid: string) => void;
  onOpenSaved: () => void;
  onOpenMonetise: () => void;
  onOpenDashboard?: () => void;
  onOpenPaymentAccount: () => void;
  onOpenOtherTools: () => void;
  onOpenPayouts: () => void;
  onOpenOwnerAdmin?: () => void;
  onOpenSettings: () => void;
  onOpenAccountCenter?: (screen?: 'settings-hub' | 'account-center' | 'identity-verification') => void;
  onOpenPermissions?: () => void;
  onOpenCreateStory: () => void;
  onOpenReelEditor: () => void;
  onFollow: (uid: string) => void;
  onRequireAuth: () => void;
  onSignOut: () => void;
  onNotify: (msg: string) => void;
}

export function SocialXMenuDrawer({
  open,
  currentUser,
  myReels,
  myPosts,
  featuredCreators,
  followingIds,
  savedCount,
  unreadMessagesCount,
  onClose,
  onNavigateTab,
  onOpenProfile,
  onOpenSaved,
  onOpenMonetise,
  onOpenDashboard,
  onOpenPaymentAccount,
  onOpenOtherTools,
  onOpenPayouts,
  onOpenOwnerAdmin,
  onOpenSettings,
  onOpenAccountCenter,
  onOpenPermissions,
  onOpenCreateStory,
  onOpenReelEditor,
  onFollow,
  onRequireAuth,
  onSignOut,
  onNotify,
}: SocialXMenuDrawerProps) {
  const [showMoreShortcuts, setShowMoreShortcuts] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [upgradesOpen, setUpgradesOpen] = useState(true);
  const [alsoFromMetaOpen, setAlsoFromMetaOpen] = useState(true);
  const [subPanel, setSubPanel] = useState<SubPanel>('none');

  const creatorStats = useMemo(() => {
    const likes =
      myReels.reduce((sum, r) => sum + (r.likesCount || 0), 0) +
      myPosts.reduce((sum, p) => sum + (p.likesCount || 0), 0);
    const comments =
      myReels.reduce((sum, r) => sum + (r.commentsCount || 0), 0) +
      myPosts.reduce((sum, p) => sum + (p.commentsCount || 0), 0);
    const shares =
      myReels.reduce((sum, r) => sum + (r.sharesCount || 0), 0) +
      myPosts.reduce((sum, p) => sum + (p.sharesCount || 0), 0);
    return {
      followers: currentUser?.followersCount ?? 0,
      following: currentUser?.followingCount ?? 0,
      reels: myReels.length || currentUser?.reelsCount || 0,
      posts: myPosts.length || currentUser?.postsCount || 0,
      likes,
      comments,
      shares,
    };
  }, [currentUser, myReels, myPosts]);

  if (!open) return null;

  function closeDrawer() {
    setSubPanel('none');
    onClose();
  }

  return (
    <div
      className="lg:hidden fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="SocialX Menu"
    >
      <div
        onClick={closeDrawer}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
      />

      <div className="relative z-10 w-[86%] max-w-[360px] h-dvh max-h-dvh bg-[#F0F2F5] flex flex-col shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="bg-white pt-safe border-b border-[#E4E6EB] shrink-0">
          <div className="px-4 py-3 flex items-center justify-between">
          {subPanel !== 'none' ? (
            <button
              type="button"
              onClick={() => setSubPanel('none')}
              className="inline-flex items-center gap-2 text-[#050505] font-bold text-[15px] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>
                {subPanel === 'dashboard'
                  ? 'Creator Dashboard'
                  : subPanel === 'pages'
                    ? 'Pages'
                    : subPanel === 'meta-one'
                      ? 'Meta One'
                      : subPanel === 'help'
                        ? 'Help & Support'
                        : subPanel === 'settings'
                          ? 'Settings & Privacy'
                          : 'Meta AI'}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <SocialXLogo size="sm" />
              <span className="text-[13px] font-semibold text-[#65676B]">Menu</span>
            </div>
          )}

          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close menu"
            className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          className={`flex-1 overflow-y-auto px-3 py-3 space-y-3 ${
            subPanel === 'none' ? 'pb-3' : 'pb-safe'
          }`}
        >
          {subPanel === 'dashboard' && (
            <div className="space-y-3">
              <div className="bg-white rounded-2xl p-4 shadow-xs border border-[#E4E6EB]/70 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#050505]">Creator Overview</h3>
                    <p className="text-xs text-[#65676B]">
                      {currentUser ? `@${currentUser.username}` : 'Sign in to track your stats'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#F0F2F5] p-3">
                    <p className="text-[11px] font-semibold text-[#65676B]">Followers</p>
                    <p className="text-lg font-extrabold text-[#050505] tabular-nums">
                      {formatCompactCount(creatorStats.followers)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F0F2F5] p-3">
                    <p className="text-[11px] font-semibold text-[#65676B]">Following</p>
                    <p className="text-lg font-extrabold text-[#050505] tabular-nums">
                      {formatCompactCount(creatorStats.following)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F0F2F5] p-3">
                    <p className="text-[11px] font-semibold text-[#65676B]">Reels</p>
                    <p className="text-lg font-extrabold text-[#1877F2] tabular-nums">
                      {creatorStats.reels}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F0F2F5] p-3">
                    <p className="text-[11px] font-semibold text-[#65676B]">Posts</p>
                    <p className="text-lg font-extrabold text-[#050505] tabular-nums">
                      {creatorStats.posts}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#F0F2F5] text-center">
                  <div>
                    <p className="text-sm font-bold text-[#050505] tabular-nums">
                      {formatCompactCount(creatorStats.likes)}
                    </p>
                    <p className="text-[11px] text-[#65676B]">Likes</p>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#050505] tabular-nums">
                      {formatCompactCount(creatorStats.comments)}
                    </p>
                    <p className="text-[11px] text-[#65676B]">Comments</p>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#050505] tabular-nums">
                      {formatCompactCount(creatorStats.shares)}
                    </p>
                    <p className="text-[11px] text-[#65676B]">Shares</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-[#E4E6EB] divide-y divide-[#F0F2F5]">
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    onOpenMonetise();
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <CircleDollarSign className="w-5 h-5 text-[#050505] stroke-[1.75]" />
                    <span className="text-[14.5px] font-semibold text-[#050505]">Monetise</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#65676B]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    onOpenPaymentAccount();
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Wallet className="w-5 h-5 text-[#050505] stroke-[1.75]" />
                    <span>
                      <span className="text-[14.5px] font-semibold text-[#050505] block leading-tight">
                        Payment Account
                      </span>
                      <span className="text-[11.5px] text-[#65676B] block">
                        Bank transfer details &amp; withdrawals
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#65676B]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    onOpenPayouts();
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Landmark className="w-5 h-5 text-[#050505] stroke-[1.75]" />
                    <span>
                      <span className="text-[14.5px] font-semibold text-[#050505] block leading-tight">
                        Payouts
                      </span>
                      <span className="text-[11.5px] text-[#65676B] block">
                        Overview, transactions &amp; tax info
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#65676B]" />
                </button>
              </div>

              {/* Other 2-column tile grid matching Creator Dashboard reference */}
              <section className="space-y-2 pt-1">
                <h3 className="text-[15px] font-bold text-[#050505] px-1">Other</h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onNotify('Creator intelligence reflects your real likes, comments & shares')}
                    className="bg-white rounded-2xl p-3.5 shadow-xs border border-[#E4E6EB]/80 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2.5"
                  >
                    <Lightbulb className="w-5.5 h-5.5 text-[#050505] stroke-[1.8]" />
                    <p className="text-[13.5px] font-semibold text-[#050505]">Intelligence</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeDrawer();
                      onOpenSettings();
                    }}
                    className="bg-white rounded-2xl p-3.5 shadow-xs border border-[#E4E6EB]/80 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2.5"
                  >
                    <Settings className="w-5.5 h-5.5 text-[#050505] stroke-[1.8]" />
                    <p className="text-[13.5px] font-semibold text-[#050505]">Settings</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPanel('help')}
                    className="bg-white rounded-2xl p-3.5 shadow-xs border border-[#E4E6EB]/80 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2.5"
                  >
                    <CircleHelp className="w-5.5 h-5.5 text-[#050505] stroke-[1.8]" />
                    <p className="text-[13.5px] font-semibold text-[#050505]">Support</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNotify('Publish original Reels regularly to grow reach on SocialX')}
                    className="bg-white rounded-2xl p-3.5 shadow-xs border border-[#E4E6EB]/80 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2.5"
                  >
                    <GraduationCap className="w-5.5 h-5.5 text-[#050505] stroke-[1.8]" />
                    <p className="text-[13.5px] font-semibold text-[#050505]">Creator education</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeDrawer();
                      onNavigateTab('reels');
                    }}
                    className="bg-white rounded-2xl p-3.5 shadow-xs border border-[#E4E6EB]/80 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2.5"
                  >
                    <Compass className="w-5.5 h-5.5 text-[#050505] stroke-[1.8]" />
                    <p className="text-[13.5px] font-semibold text-[#050505]">Creator explorer</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeDrawer();
                      onOpenOtherTools();
                    }}
                    className="bg-white rounded-2xl p-3.5 shadow-xs border border-[#E4E6EB]/80 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2.5"
                  >
                    <Briefcase className="w-5.5 h-5.5 text-[#050505] stroke-[1.8]" />
                    <p className="text-[13.5px] font-semibold text-[#050505]">Other tools</p>
                  </button>
                </div>
              </section>

              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  onOpenReelEditor();
                }}
                className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-semibold cursor-pointer"
              >
                Create new Reel
              </button>
            </div>
          )}

          {subPanel === 'pages' && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#65676B] px-1">
                Creator pages you can follow on SocialX
              </p>
              {featuredCreators.map((page) => {
                const isFollowed = followingIds.has(page.uid);
                return (
                  <div
                    key={page.uid}
                    className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 flex items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        closeDrawer();
                        onOpenProfile(page.uid);
                      }}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <Avatar src={page.photoURL} name={page.displayName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#050505] truncate">
                          {page.displayName}
                        </p>
                        <p className="text-xs text-[#65676B] truncate">
                          {formatCompactCount(page.followersCount + (isFollowed ? 1 : 0))} followers
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onFollow(page.uid)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                        isFollowed
                          ? 'bg-[#E4E6EB] text-[#050505]'
                          : 'bg-[#1877F2] text-white'
                      }`}
                    >
                      {isFollowed ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {subPanel === 'meta-one' && (
            <div className="bg-white rounded-2xl p-4 shadow-xs border border-[#E4E6EB]/70 space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1877F2] to-[#7C3AED] text-white flex items-center justify-center">
                  <Crown className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#050505]">Meta One</h3>
                  <p className="text-xs text-[#65676B]">Creator tools & upgrades</p>
                </div>
              </div>
              <p className="text-xs text-[#65676B] leading-relaxed">
                Explore creator analytics, verified profile highlights, and priority publishing options as SocialX grows.
              </p>
              <button
                type="button"
                onClick={() => onNotify('Meta One plans coming soon on SocialX')}
                className="w-full h-10 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-xs font-semibold cursor-pointer"
              >
                Learn more
              </button>
            </div>
          )}

          {subPanel === 'meta-ai' && (
            <div className="bg-white rounded-2xl p-4 shadow-xs border border-[#E4E6EB]/70 space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#0064E0] via-[#6E44FF] to-[#FF3B8D] text-white flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#050505]">Meta AI</h3>
                  <p className="text-xs text-[#65676B]">External companion app</p>
                </div>
              </div>
              <p className="text-xs text-[#65676B] leading-relaxed">
                Open Meta AI externally to explore ideas and creative inspiration.
              </p>
              <a
                href="https://www.meta.ai"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                Open Meta AI
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {subPanel === 'help' && (
            <div className="bg-white rounded-2xl p-4 shadow-xs border border-[#E4E6EB]/70 space-y-3">
              <h3 className="text-sm font-bold text-[#050505]">Help Center</h3>
              <p className="text-xs text-[#65676B] leading-relaxed">
                Sign in with Google to upload Reels, share Stories, follow creators, save posts, and message friends in real time across devices.
              </p>
              <button
                type="button"
                onClick={() => onNotify('Thanks — feedback noted!')}
                className="w-full h-10 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-xs font-semibold cursor-pointer"
              >
                Report a problem
              </button>
            </div>
          )}

          {subPanel === 'settings' && (
            <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-[#E4E6EB]/70 divide-y divide-[#F0F2F5]">
              <button
                type="button"
                onClick={() => {
                  if (!currentUser) {
                    closeDrawer();
                    onRequireAuth();
                    return;
                  }
                  closeDrawer();
                  onOpenSettings();
                }}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#050505]">Profile & visibility</p>
                  <p className="text-xs text-[#65676B]">Name, username, photo and avatar</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#65676B]" />
              </button>
              <button
                type="button"
                onClick={() => onNotify('Posts & Reels respect Public, Friends, and Only me settings')}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#050505]">Privacy checkup</p>
                  <p className="text-xs text-[#65676B]">Control who sees your content</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#65676B]" />
              </button>
              {onOpenPermissions && (
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    onOpenPermissions();
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#050505]">App permissions</p>
                    <p className="text-xs text-[#65676B]">
                      Camera, mic, photos, location &amp; unused app settings
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#65676B]" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  onNavigateTab('notifications');
                }}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#050505]">Notifications</p>
                  <p className="text-xs text-[#65676B]">View likes, comments & follows</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#65676B]" />
              </button>
            </div>
          )}

          {subPanel === 'none' && (
            <>
              {/* Profile Picture & Name Card */}
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    onOpenProfile(currentUser.uid);
                  }}
                  className="w-full bg-white rounded-2xl p-3 flex items-center gap-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                >
                  <Avatar src={currentUser.photoURL} name={currentUser.displayName} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold text-[#050505] truncate">
                      {currentUser.displayName}
                    </p>
                    <p className="text-xs text-[#65676B] truncate">View your profile</p>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    onRequireAuth();
                  }}
                  className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-semibold shadow-xs cursor-pointer"
                >
                  Sign in with Google
                </button>
              )}

              {/* Your shortcuts (Facebook-style 2-column grid + See more) */}
              <section className="space-y-2">
                <h3 className="text-[14px] font-bold text-[#050505] px-1">Your shortcuts</h3>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      closeDrawer();
                      onNavigateTab('friends');
                    }}
                    className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2"
                  >
                    <Users className="w-6 h-6 text-[#1877F2]" />
                    <p className="text-[13.5px] font-semibold text-[#050505]">Friends</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenDashboard) {
                        closeDrawer();
                        onOpenDashboard();
                      } else {
                        setSubPanel('dashboard');
                      }
                    }}
                    className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2"
                  >
                    <BarChart3 className="w-6 h-6 text-[#0EA5E9]" />
                    <p className="text-[13.5px] font-semibold text-[#050505]">
                      Creator Dashboard
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPanel('pages')}
                    className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2"
                  >
                    <Flag className="w-6 h-6 text-[#F97316]" />
                    <p className="text-[13.5px] font-semibold text-[#050505]">Pages</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubPanel('meta-ai')}
                    className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2"
                  >
                    <span className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#0064E0] via-[#6E44FF] to-[#FF3B8D] inline-flex items-center justify-center text-white">
                      <Sparkles className="w-3.5 h-3.5" />
                    </span>
                    <p className="text-[13.5px] font-semibold text-[#050505]">Meta AI</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeDrawer();
                      onOpenSaved();
                    }}
                    className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2 col-span-2 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-3">
                      <Bookmark className="w-6 h-6 text-[#9333EA]" />
                      <span className="text-[13.5px] font-semibold text-[#050505]">Saved</span>
                    </span>
                    <span className="text-xs font-bold text-[#65676B] tabular-nums">
                      {savedCount}
                    </span>
                  </button>

                  {showMoreShortcuts && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          closeDrawer();
                          onNavigateTab('home');
                        }}
                        className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2"
                      >
                        <Home className="w-6 h-6 text-[#1877F2]" />
                        <p className="text-[13.5px] font-semibold text-[#050505]">Home Feed</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          closeDrawer();
                          onNavigateTab('reels');
                        }}
                        className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2"
                      >
                        <Film className="w-6 h-6 text-[#F3425F]" />
                        <p className="text-[13.5px] font-semibold text-[#050505]">Reels</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          closeDrawer();
                          onNavigateTab('chat');
                        }}
                        className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2"
                      >
                        <MessageCircle className="w-6 h-6 text-[#1877F2]" />
                        <p className="text-[13.5px] font-semibold text-[#050505]">Messages</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          closeDrawer();
                          onOpenCreateStory();
                        }}
                        className="bg-white rounded-xl p-3 shadow-xs border border-[#E4E6EB]/70 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer space-y-2"
                      >
                        <Sparkles className="w-6 h-6 text-[#1877F2]" />
                        <p className="text-[13.5px] font-semibold text-[#050505]">Create Story</p>
                      </button>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowMoreShortcuts((s) => !s)}
                  className="w-full h-10 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-[13.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {showMoreShortcuts ? 'See less' : 'See more'}
                  {showMoreShortcuts ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              </section>

              {/* Profile Creator Menu: Monetise & Payment Account */}
              <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-[#E4E6EB]/70 divide-y divide-[#F0F2F5]">
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    onOpenMonetise();
                  }}
                  className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-[14.5px] font-bold text-[#050505]">
                    <CircleDollarSign className="w-6 h-6 text-[#1877F2]" />
                    Monetise
                  </span>
                  <ChevronRight className="w-5 h-5 text-[#65676B]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    onOpenPaymentAccount();
                  }}
                  className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-[14.5px] font-bold text-[#050505]">
                    <Wallet className="w-6 h-6 text-emerald-600" />
                    Payment Account
                  </span>
                  <ChevronRight className="w-5 h-5 text-[#65676B]" />
                </button>
                {onOpenOwnerAdmin &&
                  isPlatformOwnerEmail(
                    auth.currentUser?.email,
                    auth.currentUser?.emailVerified
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDrawer();
                        onOpenOwnerAdmin();
                      }}
                      className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-[#EFF6FF] cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-[14.5px] font-bold text-[#0A58CA]">
                        <ShieldCheck className="w-6 h-6 text-[#0A58CA]" />
                        Owner Admin
                      </span>
                      <ChevronRight className="w-5 h-5 text-[#0A58CA]" />
                    </button>
                  )}
              </div>

              <PWAInstallButton />

              {/* Accordion: Help and support */}
              <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-[#E4E6EB]/70">
                <button
                  type="button"
                  onClick={() => setHelpOpen((o) => !o)}
                  className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-[14.5px] font-bold text-[#050505]">
                    <CircleHelp className="w-6 h-6 text-[#65676B]" />
                    Help and support
                  </span>
                  {helpOpen ? (
                    <ChevronUp className="w-5 h-5 text-[#65676B]" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-[#65676B]" />
                  )}
                </button>
                {helpOpen && (
                  <div className="px-2 pb-2 space-y-1 border-t border-[#F0F2F5] pt-1.5">
                    <button
                      type="button"
                      onClick={() => setSubPanel('help')}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center gap-3 text-sm font-semibold text-[#050505] cursor-pointer"
                    >
                      <CircleHelp className="w-4.5 h-4.5 text-[#65676B]" />
                      Help Center
                    </button>
                    <button
                      type="button"
                      onClick={() => onNotify('Report noted — thank you for helping improve SocialX')}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center gap-3 text-sm font-semibold text-[#050505] cursor-pointer"
                    >
                      <MessageSquareWarning className="w-4.5 h-4.5 text-[#65676B]" />
                      Report a problem
                    </button>
                  </div>
                )}
              </div>

              {/* Accordion: Settings and privacy */}
              <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-[#E4E6EB]/70">
                <button
                  type="button"
                  onClick={() => setSettingsOpen((o) => !o)}
                  className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-[14.5px] font-bold text-[#050505]">
                    <Settings className="w-6 h-6 text-[#65676B]" />
                    Settings and privacy
                  </span>
                  {settingsOpen ? (
                    <ChevronUp className="w-5 h-5 text-[#65676B]" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-[#65676B]" />
                  )}
                </button>
                {settingsOpen && (
                  <div className="px-2 pb-2 space-y-1 border-t border-[#F0F2F5] pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        closeDrawer();
                        if (onOpenAccountCenter) {
                          onOpenAccountCenter('settings-hub');
                        } else {
                          onOpenSettings();
                        }
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center gap-3 text-sm font-semibold text-[#050505] cursor-pointer"
                    >
                      <Settings className="w-4.5 h-4.5 text-[#65676B]" />
                      Settings &amp; privacy
                    </button>
                    {onOpenAccountCenter && (
                      <button
                        type="button"
                        onClick={() => {
                          closeDrawer();
                          onOpenAccountCenter('account-center');
                        }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center gap-3 text-sm font-semibold text-[#050505] cursor-pointer"
                      >
                        <ShieldCheck className="w-4.5 h-4.5 text-[#0A66FF]" />
                        Account Center &amp; 2FA
                      </button>
                    )}
                    {onOpenAccountCenter && (
                      <button
                        type="button"
                        onClick={() => {
                          closeDrawer();
                          onOpenAccountCenter('identity-verification');
                        }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center gap-3 text-sm font-semibold text-[#050505] cursor-pointer"
                      >
                        <ShieldCheck className="w-4.5 h-4.5 text-emerald-600" />
                        Identity confirmation
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        closeDrawer();
                        onOpenSettings();
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center gap-3 text-sm font-semibold text-[#050505] cursor-pointer"
                    >
                      <Settings className="w-4.5 h-4.5 text-[#65676B]" />
                      Profile settings
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubPanel('settings')}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center gap-3 text-sm font-semibold text-[#050505] cursor-pointer"
                    >
                      <ShieldCheck className="w-4.5 h-4.5 text-[#65676B]" />
                      Privacy Center
                    </button>
                    {onOpenPermissions && (
                      <button
                        type="button"
                        onClick={() => {
                          closeDrawer();
                          onOpenPermissions();
                        }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center gap-3 text-sm font-semibold text-[#050505] cursor-pointer"
                      >
                        <ShieldCheck className="w-4.5 h-4.5 text-[#1877F2]" />
                        App permissions
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Accordion: Upgrades -> Meta One */}
              <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-[#E4E6EB]/70">
                <button
                  type="button"
                  onClick={() => setUpgradesOpen((o) => !o)}
                  className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-[14.5px] font-bold text-[#050505]">
                    <Crown className="w-6 h-6 text-[#7C3AED]" />
                    Upgrades
                  </span>
                  {upgradesOpen ? (
                    <ChevronUp className="w-5 h-5 text-[#65676B]" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-[#65676B]" />
                  )}
                </button>
                {upgradesOpen && (
                  <div className="px-2 pb-2 border-t border-[#F0F2F5] pt-1.5">
                    <button
                      type="button"
                      onClick={() => setSubPanel('meta-one')}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center justify-between text-sm font-semibold text-[#050505] cursor-pointer"
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#1877F2] to-[#7C3AED] text-white flex items-center justify-center">
                          <Crown className="w-4 h-4" />
                        </span>
                        Meta One
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#65676B]" />
                    </button>
                  </div>
                )}
              </div>

              {/* Accordion: Also from Meta */}
              <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-[#E4E6EB]/70">
                <button
                  type="button"
                  onClick={() => setAlsoFromMetaOpen((o) => !o)}
                  className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-[14.5px] font-bold text-[#050505]">
                    <Grid2X2 className="w-6 h-6 text-[#65676B]" />
                    Also from Meta
                  </span>
                  {alsoFromMetaOpen ? (
                    <ChevronUp className="w-5 h-5 text-[#65676B]" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-[#65676B]" />
                  )}
                </button>
                {alsoFromMetaOpen && (
                  <div className="px-2 pb-2 space-y-0.5 border-t border-[#F0F2F5] pt-1.5">
                    <a
                      href="https://www.meta.com/ai-glasses/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center justify-between text-sm font-semibold text-[#050505]"
                    >
                      <span className="flex items-center gap-3">
                        <Glasses className="w-5 h-5 text-[#050505]" />
                        Ray-Ban Meta
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8]" />
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        closeDrawer();
                        onOpenReelEditor();
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center gap-3 text-sm font-semibold text-[#050505] cursor-pointer"
                    >
                      <Scissors className="w-5 h-5 text-[#0EA5E9]" />
                      Edits
                    </button>

                    <a
                      href="https://www.threads.net"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center justify-between text-sm font-semibold text-[#050505]"
                    >
                      <span className="flex items-center gap-3">
                        <AtSign className="w-5 h-5 text-[#050505]" />
                        Threads
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8]" />
                    </a>

                    <a
                      href="https://www.instagram.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center justify-between text-sm font-semibold text-[#050505]"
                    >
                      <span className="flex items-center gap-3">
                        <Camera className="w-5 h-5 text-[#E1306C]" />
                        Instagram
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8]" />
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        closeDrawer();
                        onNavigateTab('chat');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center justify-between text-sm font-semibold text-[#050505] cursor-pointer"
                    >
                      <span className="flex items-center gap-3">
                        <MessageCircle className="w-5 h-5 text-[#1877F2] fill-[#1877F2]" />
                        Messenger
                      </span>
                      {unreadMessagesCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#E41E3F] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                          {unreadMessagesCount}
                        </span>
                      )}
                    </button>

                    <a
                      href="https://www.whatsapp.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F0F2F5] flex items-center justify-between text-sm font-semibold text-[#050505]"
                    >
                      <span className="flex items-center gap-3">
                        <MessageCircle className="w-5 h-5 text-[#25D366]" />
                        WhatsApp
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8]" />
                    </a>
                  </div>
                )}
              </div>

              {/* Log Out Button directly beneath WhatsApp */}
              <div className="pt-1 pb-4">
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    onSignOut();
                  }}
                  className="w-full h-11 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] active:bg-[#CFD2D7] text-[#050505] text-[15px] font-semibold flex items-center justify-center transition-colors cursor-pointer"
                >
                  Log Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
