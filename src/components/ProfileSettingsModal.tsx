import { useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowLeft,
  BadgeCheck,
  Bell,
  Briefcase,
  Check,
  ChevronRight,
  Copy,
  Eye,
  Heart,
  Layers,
  Link2,
  Lock,
  Megaphone,
  MessageCircle,
  PlusCircle,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Sparkles,
  Tag,
  ToggleLeft,
  ToggleRight,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { FeedPost, PublicUser, Reel } from '../types/socialx';
import { formatCompactCount, formatRelativeTime } from '../lib/validation';

export interface ProfileSettingsState {
  professionalMode: boolean;
  actionButton: 'none' | 'follow' | 'message' | 'call' | 'email' | 'learn_more';
  highlightIds: string[];
  whoCanPostOnProfile: 'everyone' | 'friends' | 'only_me';
  whoCanTag: 'everyone' | 'friends' | 'only_me';
  reviewTagsBeforeProfile: boolean;
  reviewPostsBeforeProfile: boolean;
}

export const DEFAULT_PROFILE_SETTINGS: ProfileSettingsState = {
  professionalMode: true,
  actionButton: 'none',
  highlightIds: [],
  whoCanPostOnProfile: 'friends',
  whoCanTag: 'friends',
  reviewTagsBeforeProfile: true,
  reviewPostsBeforeProfile: false,
};

function getSettingsKey(uid: string): string {
  return `socialx_profile_settings_${uid}`;
}

export function readProfileSettings(uid: string): ProfileSettingsState {
  try {
    const raw = window.localStorage.getItem(getSettingsKey(uid));
    if (!raw) return DEFAULT_PROFILE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ProfileSettingsState>;
    return {
      professionalMode:
        typeof parsed.professionalMode === 'boolean'
          ? parsed.professionalMode
          : DEFAULT_PROFILE_SETTINGS.professionalMode,
      actionButton:
        parsed.actionButton === 'follow' ||
        parsed.actionButton === 'message' ||
        parsed.actionButton === 'call' ||
        parsed.actionButton === 'email' ||
        parsed.actionButton === 'learn_more'
          ? parsed.actionButton
          : 'none',
      highlightIds: Array.isArray(parsed.highlightIds)
        ? parsed.highlightIds.filter((id): id is string => typeof id === 'string')
        : [],
      whoCanPostOnProfile:
        parsed.whoCanPostOnProfile === 'everyone' ||
        parsed.whoCanPostOnProfile === 'only_me'
          ? parsed.whoCanPostOnProfile
          : 'friends',
      whoCanTag:
        parsed.whoCanTag === 'everyone' || parsed.whoCanTag === 'only_me'
          ? parsed.whoCanTag
          : 'friends',
      reviewTagsBeforeProfile:
        typeof parsed.reviewTagsBeforeProfile === 'boolean'
          ? parsed.reviewTagsBeforeProfile
          : true,
      reviewPostsBeforeProfile:
        typeof parsed.reviewPostsBeforeProfile === 'boolean'
          ? parsed.reviewPostsBeforeProfile
          : false,
    };
  } catch {
    return DEFAULT_PROFILE_SETTINGS;
  }
}

export function writeProfileSettings(uid: string, next: ProfileSettingsState): void {
  try {
    window.localStorage.setItem(getSettingsKey(uid), JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function formatActionButtonLabel(
  value: ProfileSettingsState['actionButton']
): string {
  switch (value) {
    case 'follow':
      return 'Follow';
    case 'message':
      return 'Send message';
    case 'call':
      return 'Call now';
    case 'email':
      return 'Email';
    case 'learn_more':
      return 'Learn more';
    default:
      return 'Add action button';
  }
}

type SettingsSubPanel =
  | 'main'
  | 'profile_mode'
  | 'verified'
  | 'status'
  | 'action_button'
  | 'advertise'
  | 'fan_engagement'
  | 'highlights'
  | 'activity_log'
  | 'archive'
  | 'review_tags'
  | 'tagging_settings'
  | 'privacy_centre';

interface ProfileSettingsModalProps {
  open: boolean;
  profile: PublicUser;
  settings: ProfileSettingsState;
  posts: FeedPost[];
  reels: Reel[];
  onClose: () => void;
  onUpdateSettings: (patch: Partial<ProfileSettingsState>, toastMsg?: string) => void;
  onTriggerSearch: () => void;
  onCopyProfileLink: () => void;
  onInvitePeople: () => void;
  onShareProfile: () => void;
  onEnterViewAs: () => void;
  onOpenDashboard?: () => void;
  onOpenPermissions?: () => void;
  onOpenAccountSettings?: () => void;
  onOpenPaymentAccount?: () => void;
  onSignOut?: () => void;
  onNotify?: (msg: string) => void;
}

const ACTION_OPTIONS: {
  id: ProfileSettingsState['actionButton'];
  label: string;
  hint: string;
}[] = [
  { id: 'none', label: 'Default (Edit Profile)', hint: 'Show standard creator buttons' },
  { id: 'follow', label: 'Follow', hint: 'Encourage visitors to follow your profile' },
  { id: 'message', label: 'Send message', hint: 'Let people start a direct chat quickly' },
  { id: 'call', label: 'Call now', hint: 'Display a call action on your profile' },
  { id: 'email', label: 'Email', hint: 'Show an email shortcut for business inquiries' },
  { id: 'learn_more', label: 'Learn more', hint: 'Highlight your creator page details' },
];

export function ProfileSettingsModal({
  open,
  profile,
  settings,
  posts,
  reels,
  onClose,
  onUpdateSettings,
  onTriggerSearch,
  onCopyProfileLink,
  onInvitePeople,
  onShareProfile,
  onEnterViewAs,
  onOpenDashboard,
  onOpenPermissions,
  onOpenAccountSettings,
  onOpenPaymentAccount,
  onSignOut,
  onNotify,
}: ProfileSettingsModalProps) {
  const [panel, setPanel] = useState<SettingsSubPanel>('main');

  const archivedPosts = useMemo(
    () => posts.filter((p) => p.visibility === 'private'),
    [posts]
  );

  const archivedReels = useMemo(
    () => reels.filter((r) => r.visibility === 'private'),
    [reels]
  );

  const activityItems = useMemo(() => {
    const items: { id: string; kind: 'post' | 'reel'; title: string; createdAt?: unknown }[] = [];
    posts.forEach((p) => {
      items.push({
        id: `p_${p.id}`,
        kind: 'post',
        title: p.text?.trim() || 'Shared a post',
        createdAt: p.createdAt,
      });
    });
    reels.forEach((r) => {
      items.push({
        id: `r_${r.id}`,
        kind: 'reel',
        title: r.caption?.trim() || 'Published a Reel',
        createdAt: r.createdAt,
      });
    });
    return items.slice(0, 20);
  }, [posts, reels]);

  const highlightCandidates = useMemo(() => {
    const photoPosts = posts
      .filter((p) => Boolean(p.mediaURL) && p.mediaType === 'image')
      .map((p) => ({
        id: p.id,
        label: p.text?.trim() || 'Photo',
        thumb: p.mediaURL,
        kind: 'Photo' as const,
      }));
    const reelItems = reels
      .filter((r) => Boolean(r.thumbnailURL || r.mediaURL))
      .map((r) => ({
        id: r.id,
        label: r.caption?.trim() || 'Reel',
        thumb: r.thumbnailURL || r.mediaURL,
        kind: 'Reel' as const,
      }));
    return [...photoPosts, ...reelItems];
  }, [posts, reels]);

  if (!open) return null;

  function handleClose() {
    setPanel('main');
    onClose();
  }

  function handleBack() {
    if (panel !== 'main') setPanel('main');
    else handleClose();
  }

  const panelTitle: Record<SettingsSubPanel, string> = {
    main: 'Profile settings',
    profile_mode: 'Profile mode',
    verified: 'Verified badge',
    status: 'Profile status',
    action_button: 'Add action button',
    advertise: 'Advertise',
    fan_engagement: 'Fan engagement',
    highlights: 'Add highlights',
    activity_log: 'Activity log',
    archive: 'Archive',
    review_tags: 'Review posts and tags',
    tagging_settings: 'Profile and tagging',
    privacy_centre: 'Privacy Centre',
  };

  function toggleHighlight(id: string) {
    const exists = settings.highlightIds.includes(id);
    const nextIds = exists
      ? settings.highlightIds.filter((item) => item !== id)
      : [...settings.highlightIds, id].slice(0, 8);
    onUpdateSettings(
      { highlightIds: nextIds },
      exists ? 'Removed from highlights' : 'Added to profile highlights'
    );
  }

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#F2F4F7] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={panelTitle[panel]}
    >
      {/* Top Bar */}
      <header className="shrink-0 sticky top-0 z-10 h-14 px-2 bg-white border-b border-[#E4E6EB] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            aria-label={panel === 'main' ? 'Close profile settings' : 'Back'}
            className="w-11 h-11 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[19px] font-bold text-[#050505] truncate">
            {panelTitle[panel]}
          </h1>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close"
          className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-[640px] mx-auto px-4 py-4 pb-12 space-y-4">
          {panel === 'main' && (
            <>
              {/* Group 1: Profile Settings */}
              <section className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
                <SettingsRow
                  icon={Briefcase}
                  title="Profile mode"
                  subtitle={settings.professionalMode ? 'Professional mode' : 'Personal mode'}
                  onClick={() => setPanel('profile_mode')}
                />
                <SettingsRow
                  icon={BadgeCheck}
                  iconClassName="text-[#1877F2]"
                  title="Show that your profile is verified"
                  subtitle={profile.verified ? 'Verified badge active' : 'Not yet verified'}
                  onClick={() => setPanel('verified')}
                />
                <SettingsRow
                  icon={settings.professionalMode ? ToggleRight : ToggleLeft}
                  iconClassName={settings.professionalMode ? 'text-[#1877F2]' : 'text-[#65676B]'}
                  title={
                    settings.professionalMode
                      ? 'Turn professional mode off'
                      : 'Turn professional mode on'
                  }
                  subtitle={
                    settings.professionalMode
                      ? 'Digital creator & Dashboard enabled'
                      : 'Switch back to creator tools'
                  }
                  onClick={() =>
                    onUpdateSettings(
                      { professionalMode: !settings.professionalMode },
                      settings.professionalMode
                        ? 'Professional mode turned off'
                        : 'Professional mode turned on'
                    )
                  }
                />
                <SettingsRow
                  icon={ShieldCheck}
                  iconClassName="text-emerald-600"
                  title="Profile status"
                  subtitle="Good standing · No restrictions"
                  onClick={() => setPanel('status')}
                />
                <SettingsRow
                  icon={PlusCircle}
                  title="Add action button"
                  subtitle={
                    settings.actionButton === 'none'
                      ? 'Optional CTA button'
                      : formatActionButtonLabel(settings.actionButton)
                  }
                  onClick={() => setPanel('action_button')}
                />
                <SettingsRow
                  icon={Megaphone}
                  title="Advertise"
                  subtitle="Boost reach & creator promotions"
                  onClick={() => setPanel('advertise')}
                />
                <SettingsRow
                  icon={Heart}
                  title="Fan engagement"
                  subtitle={`${formatCompactCount(Math.max(0, profile.followersCount))} followers`}
                  onClick={() => setPanel('fan_engagement')}
                />
                <SettingsRow
                  icon={Sparkles}
                  title="Add highlights"
                  subtitle={
                    settings.highlightIds.length > 0
                      ? `${settings.highlightIds.length} pinned`
                      : 'Pin favorite photos or Reels'
                  }
                  onClick={() => setPanel('highlights')}
                />
                <SettingsRow
                  icon={Activity}
                  title="Activity log"
                  subtitle="Your recent posts and Reels"
                  onClick={() => setPanel('activity_log')}
                />
                <SettingsRow
                  icon={Archive}
                  title="Archive"
                  subtitle={`${archivedPosts.length + archivedReels.length} private items`}
                  onClick={() => setPanel('archive')}
                />
                <SettingsRow
                  icon={UserCheck}
                  title="Review posts and tags"
                  onClick={() => setPanel('review_tags')}
                />
                <SettingsRow
                  icon={Search}
                  title="Search"
                  subtitle={`Search ${profile.displayName.split(' ')[0]}'s profile`}
                  onClick={() => {
                    handleClose();
                    onTriggerSearch();
                  }}
                />
              </section>

              {/* Group 2: Sharing */}
              <section className="space-y-1.5">
                <h2 className="px-2 text-[13px] font-bold text-[#65676B] uppercase tracking-wider">
                  Sharing
                </h2>
                <div className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
                  <SettingsRow
                    icon={Link2}
                    title="Copy profile link"
                    onClick={() => {
                      onCopyProfileLink();
                      handleClose();
                    }}
                  />
                  <SettingsRow
                    icon={UserPlus}
                    title="Invite people to connect"
                    onClick={() => {
                      onInvitePeople();
                      handleClose();
                    }}
                  />
                  <SettingsRow
                    icon={Share2}
                    title="Share profile"
                    onClick={() => {
                      handleClose();
                      onShareProfile();
                    }}
                  />
                </div>
              </section>

              {/* Group 3: Privacy */}
              <section className="space-y-1.5">
                <h2 className="px-2 text-[13px] font-bold text-[#65676B] uppercase tracking-wider">
                  Privacy
                </h2>
                <div className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
                  <SettingsRow
                    icon={Tag}
                    title="Profile and tagging settings"
                    onClick={() => setPanel('tagging_settings')}
                  />
                  <SettingsRow
                    icon={Lock}
                    title="Privacy Centre"
                    onClick={() => setPanel('privacy_centre')}
                  />
                  <SettingsRow
                    icon={Eye}
                    title="View as"
                    subtitle="Preview your profile as public visitors see it"
                    onClick={() => {
                      handleClose();
                      onEnterViewAs();
                    }}
                  />
                </div>
              </section>

              {/* Creator Shortcuts */}
              <section className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
                {onOpenDashboard && (
                  <SettingsRow
                    icon={Layers}
                    iconClassName="text-[#1877F2]"
                    title="Monetise & Dashboard"
                    onClick={() => {
                      handleClose();
                      onOpenDashboard();
                    }}
                  />
                )}
                {onOpenPaymentAccount && (
                  <SettingsRow
                    icon={Copy}
                    iconClassName="text-emerald-600"
                    title="Payment Account"
                    onClick={() => {
                      handleClose();
                      onOpenPaymentAccount();
                    }}
                  />
                )}
                {onOpenAccountSettings && (
                  <SettingsRow
                    icon={Shield}
                    title="Account Settings"
                    onClick={() => {
                      handleClose();
                      onOpenAccountSettings();
                    }}
                  />
                )}
                {onSignOut && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onSignOut();
                    }}
                    className="w-full px-4 py-3.5 text-left text-[15px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    Log out
                  </button>
                )}
              </section>
            </>
          )}

          {panel === 'profile_mode' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 space-y-4">
              <div className="flex items-start gap-3">
                <span className="w-11 h-11 rounded-full bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center shrink-0">
                  <Briefcase className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#050505]">
                    {settings.professionalMode ? 'Professional mode is on' : 'Personal mode is on'}
                  </h2>
                  <p className="text-sm text-[#65676B] leading-relaxed mt-1">
                    {settings.professionalMode
                      ? 'Your profile displays your Digital creator label, follower metrics, and Creator Dashboard shortcut.'
                      : 'Creator category and Dashboard shortcut are hidden. Turn professional mode on anytime to access creator tools.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings(
                    { professionalMode: !settings.professionalMode },
                    settings.professionalMode
                      ? 'Professional mode turned off'
                      : 'Professional mode turned on'
                  )
                }
                className="w-full h-11 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-sm font-semibold cursor-pointer"
              >
                {settings.professionalMode
                  ? 'Turn professional mode off'
                  : 'Turn professional mode on'}
              </button>
            </div>
          )}

          {panel === 'verified' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-full bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center shrink-0">
                  <BadgeCheck className="w-6 h-6" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#050505]">
                    {profile.verified ? 'Your profile is verified' : 'Profile verification'}
                  </h2>
                  <p className="text-sm text-[#65676B]">
                    {profile.verified
                      ? 'The blue badge appears next to your name across SocialX.'
                      : 'Verified badges are reviewed by the SocialX team for authentic creators.'}
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-[#F0F2F5] p-3.5 text-sm text-[#334155] leading-relaxed">
                Keep your profile picture, display name, and public bio complete to stay eligible for verification.
              </div>
            </div>
          )}

          {panel === 'status' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#050505]">Account has no issues</h2>
                  <p className="text-sm text-[#65676B]">
                    Your SocialX profile follows community guidelines and can be recommended.
                  </p>
                </div>
              </div>
            </div>
          )}

          {panel === 'action_button' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
              {ACTION_OPTIONS.map((opt) => {
                const active = settings.actionButton === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings(
                        { actionButton: opt.id },
                        `Action button updated: ${opt.label}`
                      )
                    }
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-[#050505]">{opt.label}</p>
                      <p className="text-xs text-[#65676B]">{opt.hint}</p>
                    </div>
                    <span
                      className={`w-5.5 h-5.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        active
                          ? 'border-[#1877F2] bg-[#1877F2] text-white'
                          : 'border-[#8A8D91]'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {panel === 'advertise' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-full bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center shrink-0">
                  <Megaphone className="w-6 h-6" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#050505]">Promote your content</h2>
                  <p className="text-sm text-[#65676B]">
                    Track reach and creator earnings directly inside your Dashboard.
                  </p>
                </div>
              </div>
              {onOpenDashboard && (
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onOpenDashboard();
                  }}
                  className="w-full h-11 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-sm font-semibold cursor-pointer"
                >
                  Open Creator Dashboard
                </button>
              )}
            </div>
          )}

          {panel === 'fan_engagement' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-[#F0F2F5] p-3">
                  <p className="text-lg font-bold text-[#050505] tabular-nums">
                    {formatCompactCount(Math.max(0, profile.followersCount))}
                  </p>
                  <p className="text-xs text-[#65676B]">Followers</p>
                </div>
                <div className="rounded-xl bg-[#F0F2F5] p-3">
                  <p className="text-lg font-bold text-[#050505] tabular-nums">
                    {posts.length}
                  </p>
                  <p className="text-xs text-[#65676B]">Posts</p>
                </div>
                <div className="rounded-xl bg-[#F0F2F5] p-3">
                  <p className="text-lg font-bold text-[#050505] tabular-nums">
                    {reels.length}
                  </p>
                  <p className="text-xs text-[#65676B]">Reels</p>
                </div>
              </div>
              <p className="text-sm text-[#65676B] leading-relaxed">
                Engage with followers by replying to comments, posting Reels regularly, and updating your Current vibe.
              </p>
            </div>
          )}

          {panel === 'highlights' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
              <p className="text-sm text-[#65676B]">
                Select up to 8 photos or Reels to feature in Highlights on your profile.
              </p>
              {highlightCandidates.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#65676B]">
                  Upload a photo or Reel first to add highlights.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {highlightCandidates.map((item) => {
                    const selected = settings.highlightIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleHighlight(item.id)}
                        className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer ${
                          selected ? 'border-[#1877F2]' : 'border-transparent'
                        }`}
                      >
                        <img
                          src={item.thumb}
                          alt={item.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span
                          className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold ${
                            selected ? 'bg-[#1877F2]' : 'bg-black/45'
                          }`}
                        >
                          {selected ? <Check className="w-3.5 h-3.5" /> : '+'}
                        </span>
                        <span className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-black/60 text-[10px] font-semibold text-white">
                          {item.kind}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {panel === 'activity_log' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
              {activityItems.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#65676B]">
                  No recent activity yet.
                </div>
              ) : (
                activityItems.map((item) => (
                  <div key={item.id} className="px-4 py-3.5 flex items-start gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center shrink-0">
                      {item.kind === 'reel' ? (
                        <Sparkles className="w-4 h-4" />
                      ) : (
                        <MessageCircle className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#050505] line-clamp-2">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#65676B] mt-0.5 capitalize">
                        {item.kind}
                        {Boolean(item.createdAt) ? ` · ${formatRelativeTime(item.createdAt)}` : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {panel === 'archive' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
              {archivedPosts.length === 0 && archivedReels.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <Archive className="w-9 h-9 text-[#9AA0A6] mx-auto" />
                  <p className="text-sm font-semibold text-[#050505]">Archive is empty</p>
                  <p className="text-xs text-[#65676B]">
                    Posts and Reels set to &quot;Only me&quot; appear here privately.
                  </p>
                </div>
              ) : (
                <>
                  {archivedPosts.map((p) => (
                    <div key={p.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#050505] truncate">
                          {p.text || 'Private post'}
                        </p>
                        <p className="text-xs text-[#65676B]">Post · Only me</p>
                      </div>
                    </div>
                  ))}
                  {archivedReels.map((r) => (
                    <div key={r.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#050505] truncate">
                          {r.caption || 'Private Reel'}
                        </p>
                        <p className="text-xs text-[#65676B]">Reel · Only me</p>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {panel === 'review_tags' && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
              <ToggleRow
                title="Review tags before they appear on your profile"
                description="Choose whether posts you're tagged in appear automatically or wait for your approval."
                enabled={settings.reviewTagsBeforeProfile}
                onToggle={() =>
                  onUpdateSettings(
                    { reviewTagsBeforeProfile: !settings.reviewTagsBeforeProfile },
                    'Tag review preference saved'
                  )
                }
              />
              <div className="border-t border-[#F0F2F5] pt-3">
                <ToggleRow
                  title="Review posts people add to your profile"
                  description="Approve posts mentioning you before they show on your timeline."
                  enabled={settings.reviewPostsBeforeProfile}
                  onToggle={() =>
                    onUpdateSettings(
                      { reviewPostsBeforeProfile: !settings.reviewPostsBeforeProfile },
                      'Post review preference saved'
                    )
                  }
                />
              </div>
            </div>
          )}

          {panel === 'tagging_settings' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
                <h2 className="text-sm font-bold text-[#050505]">
                  Who can post on your profile?
                </h2>
                <AudiencePicker
                  value={settings.whoCanPostOnProfile}
                  onChange={(val) =>
                    onUpdateSettings({ whoCanPostOnProfile: val }, 'Profile posting setting saved')
                  }
                />
              </div>

              <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
                <h2 className="text-sm font-bold text-[#050505]">Who can tag you in posts?</h2>
                <AudiencePicker
                  value={settings.whoCanTag}
                  onChange={(val) =>
                    onUpdateSettings({ whoCanTag: val }, 'Tagging setting saved')
                  }
                />
              </div>
            </div>
          )}

          {panel === 'privacy_centre' && (
            <div className="space-y-3">
              <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 space-y-2">
                <div className="flex items-center gap-2.5">
                  <Lock className="w-5 h-5 text-[#1877F2]" />
                  <h2 className="text-base font-bold text-[#050505]">SocialX Privacy Centre</h2>
                </div>
                <p className="text-sm text-[#65676B] leading-relaxed">
                  Manage who sees your posts, device permissions, and tagging preferences in one place.
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5]">
                <SettingsRow
                  icon={Tag}
                  title="Profile and tagging settings"
                  onClick={() => setPanel('tagging_settings')}
                />
                {onOpenPermissions && (
                  <SettingsRow
                    icon={Bell}
                    title="App permissions"
                    subtitle="Camera, Location, Microphone, Notifications"
                    onClick={() => {
                      handleClose();
                      onOpenPermissions();
                    }}
                  />
                )}
                <SettingsRow
                  icon={Users}
                  title="View as public"
                  onClick={() => {
                    handleClose();
                    onEnterViewAs();
                  }}
                />
                {onNotify && (
                  <SettingsRow
                    icon={Shield}
                    title="Privacy checkup"
                    subtitle="Everything looks protected"
                    onClick={() => onNotify('Privacy checkup: your settings look good')}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingsRow({
  icon: Icon,
  iconClassName = 'text-[#050505]',
  title,
  subtitle,
  onClick,
}: {
  icon: typeof Briefcase;
  iconClassName?: string;
  title: string;
  subtitle?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
    >
      <span className="w-9 h-9 rounded-full bg-[#F0F2F5] flex items-center justify-center shrink-0">
        <Icon className={`w-5 h-5 ${iconClassName}`} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-semibold text-[#050505] leading-snug">{title}</p>
        {subtitle && (
          <p className="text-[12.5px] text-[#65676B] leading-snug truncate mt-0.5">
            {subtitle}
          </p>
        )}
      </div>
      <ChevronRight className="w-4.5 h-4.5 text-[#8A8D91] shrink-0" />
    </button>
  );
}

function ToggleRow({
  title,
  description,
  enabled,
  onToggle,
}: {
  title: string;
  description: string;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-[#050505] leading-snug">{title}</p>
        <p className="text-xs text-[#65676B] leading-relaxed mt-1">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={onToggle}
        className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
          enabled ? 'bg-[#1877F2]' : 'bg-[#CED0D4]'
        }`}
      >
        <span
          className={`inline-block h-5.5 w-5.5 transform rounded-full bg-white shadow-sm transition-transform ${
            enabled ? 'translate-x-5.5' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

function AudiencePicker({
  value,
  onChange,
}: {
  value: 'everyone' | 'friends' | 'only_me';
  onChange: (next: 'everyone' | 'friends' | 'only_me') => void;
}) {
  const options: { id: 'everyone' | 'friends' | 'only_me'; label: string }[] = [
    { id: 'everyone', label: 'Everyone' },
    { id: 'friends', label: 'Friends' },
    { id: 'only_me', label: 'Only me' },
  ];
  return (
    <div className="grid grid-cols-3 gap-2">
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`h-10 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
              active
                ? 'bg-[#EAF2FE] border-[#1877F2] text-[#1877F2]'
                : 'bg-[#F7F8FA] border-[#E4E6EB] text-[#050505] hover:bg-[#F0F2F5]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
