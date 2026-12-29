import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Calendar,
  ChevronRight,
  CircleDollarSign,
  Contact,
  Download,
  ExternalLink,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  Megaphone,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import {
  ID_TYPE_LABELS,
  type SecurityStatusRecord,
  type TwoFactorMethod,
} from '../types/security';
import { maskEmail } from '../lib/securityService';
import { Avatar } from './Avatar';
import { SocialXLogo } from './SocialXLogo';
import { SecurityAnd2FAFlow, type TwoFactorStep } from './SecurityAnd2FAFlow';
import { IdentityVerificationFlow } from './IdentityVerificationFlow';

export type AccountCenterScreen =
  | 'settings-hub'
  | 'account-center'
  | 'info-permissions'
  | 'security-2fa'
  | 'identity-verification'
  | 'sub-detail';

type InfoDetailKey =
  | 'ad-preferences'
  | 'subscriptions'
  | 'privacy-checkup'
  | 'family-centre'
  | 'cross-profile'
  | 'manage-account'
  | 'dob'
  | 'export-info'
  | 'search-history'
  | 'off-platform-activity'
  | 'upload-contacts';

interface AccountCenterModalProps {
  open: boolean;
  initialScreen?: AccountCenterScreen;
  currentUser: PublicUser | null;
  userEmail: string;
  securityStatus: SecurityStatusRecord;
  onClose: () => void;
  onRequireAuth: () => void;
  onSaveSecurityPatch: (
    patch: Partial<Omit<SecurityStatusRecord, 'uid' | 'updatedAt'>>,
    options?: { markSubmitted?: boolean }
  ) => Promise<void>;
  onOpenAccountSettings: () => void;
  onOpenPermissions: () => void;
  onOpenPaymentAccount: () => void;
  onOpenMonetise: () => void;
  onOpenMediaGallery?: () => void;
  onNotify: (msg: string) => void;
}

const INFO_DETAILS: Record<
  InfoDetailKey,
  {
    title: string;
    subtitle: string;
    bullets: string[];
    actionLabel?: string;
    note: string;
  }
> = {
  'ad-preferences': {
    title: 'Ad preferences',
    subtitle: 'Manage how ads and creator promotions appear on SocialX.',
    bullets: [
      'Topics you interact with help personalize promoted reels and creator pages.',
      'You can hide individual promoted posts from the post menu at any time.',
      'Verified accounts are required before running paid ad campaigns.',
    ],
    actionLabel: 'Save ad preferences',
    note: 'Personalized ad controls apply across your current session.',
  },
  subscriptions: {
    title: 'Subscriptions',
    subtitle: 'View creator memberships and active SocialX plans.',
    bullets: [
      'No active paid subscriptions right now.',
      'Creator tools and payouts can be configured from Monetise and Payouts.',
    ],
    note: 'When you subscribe to a creator, billing controls appear here.',
  },
  'privacy-checkup': {
    title: 'Privacy Checkup',
    subtitle: 'A guided review of your most important privacy settings.',
    bullets: [
      'Post & Reel visibility defaults respect Public, Friends, and Only me.',
      'Two-factor authentication protects your login from unrecognized devices.',
      'App permissions control camera, microphone, photos, and location access.',
    ],
    actionLabel: 'Open App permissions',
    note: 'Reviewing these settings regularly keeps your profile secure.',
  },
  'family-centre': {
    title: 'Family Centre',
    subtitle: 'Supervision resources and safety guidance for families.',
    bullets: [
      'Daily break reminders and quiet hours help manage screen time.',
      'Account security alerts notify you about unusual login attempts.',
      'Control who can message or comment on your shared content.',
    ],
    note: 'Teen supervision invites are coming soon to SocialX.',
  },
  'cross-profile': {
    title: 'Cross-profile experiences',
    subtitle: 'Manage how your SocialX profile connects with creator tools.',
    bullets: [
      'Share public reels, stories, and creator highlights from one identity.',
      'Keep private account settings isolated from your public profile page.',
    ],
    note: 'Connected experiences respect your selected audience settings.',
  },
  'manage-account': {
    title: 'Manage account',
    subtitle: 'Profile status, deactivation, and ownership controls.',
    bullets: [
      'Your account is active and synced with Google Sign-In.',
      'Update your display name, bio, avatar, or cover photo in Account settings.',
      'Security and identity verification statuses are visible only to you.',
    ],
    actionLabel: 'Open Account settings',
    note: 'Account deletion requests require re-authentication and confirmation.',
  },
  dob: {
    title: 'Date of birth',
    subtitle: 'Used for age-appropriate features and identity matching.',
    bullets: [
      'Your full birth date is kept private and not shown to followers.',
      'Identity verification checks name, photo, and date of birth locally.',
    ],
    actionLabel: 'Open Account settings',
    note: 'Update personal details from Account settings if needed.',
  },
  'export-info': {
    title: 'Export / Access information',
    subtitle: 'Review or export a summary of your SocialX activity.',
    bullets: [
      'Posts, reels, saved items, and follower counts are synced in Firebase.',
      'Security metadata only stores non-sensitive flags (2FA status, country, ID type, last 4).',
    ],
    actionLabel: 'Request data summary',
    note: 'Your request is prepared privately for your signed-in email.',
  },
  'search-history': {
    title: 'Search history',
    subtitle: 'Manage searches made inside SocialX.',
    bullets: [
      'Recent searches help you quickly revisit creators and reels.',
      'Clearing search history only removes local suggestions on this device.',
    ],
    actionLabel: 'Clear local search history',
    note: 'Search history is never shared with other users.',
  },
  'off-platform-activity': {
    title: 'Activity from other businesses',
    subtitle: 'Control how external websites or apps interact with your profile.',
    bullets: [
      'SocialX does not sell your personal email or private verification status.',
      'Future connected business integrations can be disconnected here.',
    ],
    actionLabel: 'Disconnect future activity',
    note: 'No external business activity records are currently linked.',
  },
  'upload-contacts': {
    title: 'Upload contacts',
    subtitle: 'Optional friend discovery from device contacts.',
    bullets: [
      'Contact syncing is off by default for your privacy.',
      'You can toggle Contacts permission any time in App permissions.',
    ],
    actionLabel: 'Manage Contacts permission',
    note: 'SocialX only accesses contacts if you explicitly grant permission.',
  },
};

export function AccountCenterModal({
  open,
  initialScreen = 'settings-hub',
  currentUser,
  userEmail,
  securityStatus,
  onClose,
  onRequireAuth,
  onSaveSecurityPatch,
  onOpenAccountSettings,
  onOpenPermissions,
  onOpenPaymentAccount,
  onOpenMonetise,
  onOpenMediaGallery,
  onNotify,
}: AccountCenterModalProps) {
  const [screen, setScreen] = useState<AccountCenterScreen>(initialScreen);
  const [twoFactorInitialStep, setTwoFactorInitialStep] =
    useState<TwoFactorStep>('reauth');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDetail, setActiveDetail] = useState<InfoDetailKey | null>(null);
  const [previousScreen, setPreviousScreen] =
    useState<AccountCenterScreen>('settings-hub');

  useEffect(() => {
    if (open) {
      setScreen(initialScreen);
      setSearchQuery('');
      setSearchOpen(false);
    }
  }, [open, initialScreen]);

  const maskedEmail = useMemo(
    () => maskEmail(userEmail || 'user@socialx.app'),
    [userEmail]
  );

  const isVerified = securityStatus.verificationStatus === 'confirmed';

  if (!open) return null;

  function openDetail(key: InfoDetailKey, from: AccountCenterScreen) {
    setPreviousScreen(from);
    setActiveDetail(key);
    setScreen('sub-detail');
  }

  function ensureSignedIn(action: () => void) {
    if (!currentUser) {
      onClose();
      onRequireAuth();
      return;
    }
    action();
  }

  async function handle2FACompleted(method: TwoFactorMethod, maskedTarget: string) {
    await onSaveSecurityPatch({
      twoFactorEnabled: true,
      twoFactorMethod: method,
      twoFactorTargetMasked: maskedTarget,
    });
    onNotify('Two-factor authentication turned on');
  }

  async function handle2FADisable() {
    await onSaveSecurityPatch({
      twoFactorEnabled: false,
      twoFactorMethod: 'none',
      twoFactorTargetMasked: '',
    });
    onNotify('Two-factor authentication turned off');
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const settingsHubItems = [
    {
      id: 'personal-details',
      group: 'account',
      label: 'Personal details',
      subtitle: 'Profile info, contact & date of birth',
      icon: <User className="w-5 h-5 text-[#050505]" />,
      onClick: () => ensureSignedIn(() => {
        onClose();
        onOpenAccountSettings();
      }),
    },
    {
      id: 'password-security',
      group: 'account',
      label: 'Password and security',
      subtitle: securityStatus.twoFactorEnabled
        ? '2FA enabled · Account protected'
        : 'Set up two-factor authentication',
      icon: <Shield className="w-5 h-5 text-[#050505]" />,
      badge: securityStatus.twoFactorEnabled ? '2FA On' : 'Action needed',
      badgeTone: securityStatus.twoFactorEnabled ? 'green' : 'blue',
      onClick: () =>
        ensureSignedIn(() => {
          setTwoFactorInitialStep('reauth');
          setScreen('security-2fa');
        }),
    },
    {
      id: 'ad-preferences',
      group: 'account',
      label: 'Ad preferences',
      subtitle: 'Manage topics and promoted posts',
      icon: <Megaphone className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('ad-preferences', 'settings-hub'),
    },
    {
      id: 'verification',
      group: 'account',
      label: 'Verification',
      subtitle: isVerified
        ? `Confirmed${securityStatus.country ? ` · ${securityStatus.country}` : ''}`
        : securityStatus.verificationStatus === 'in_progress'
          ? 'Identity confirmation in progress'
          : 'Confirm your identity with photo ID',
      icon: <BadgeCheck className="w-5 h-5 text-[#0A66FF]" />,
      badge: isVerified ? 'Confirmed' : undefined,
      badgeTone: 'green',
      onClick: () => ensureSignedIn(() => setScreen('identity-verification')),
    },
    {
      id: 'subscriptions',
      group: 'subscriptions',
      label: 'Subscriptions',
      subtitle: 'Manage creator plans and memberships',
      icon: <CircleDollarSign className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('subscriptions', 'settings-hub'),
    },
    {
      id: 'privacy-checkup',
      group: 'tools',
      label: 'Privacy Checkup',
      subtitle: 'Review who can see your posts & security status',
      icon: <ShieldCheck className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('privacy-checkup', 'settings-hub'),
    },
    {
      id: 'family-centre',
      group: 'tools',
      label: 'Family Centre',
      subtitle: 'Safety tools and supervision guides',
      icon: <Users className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('family-centre', 'settings-hub'),
    },
    {
      id: 'app-permissions',
      group: 'tools',
      label: 'App permissions',
      subtitle: 'Camera, microphone, photos, location & unused app settings',
      icon: <Lock className="w-5 h-5 text-[#050505]" />,
      onClick: () => {
        onClose();
        onOpenPermissions();
      },
    },
  ];

  const filteredHubItems = normalizedQuery
    ? settingsHubItems.filter(
        (item) =>
          item.label.toLowerCase().includes(normalizedQuery) ||
          item.subtitle.toLowerCase().includes(normalizedQuery)
      )
    : settingsHubItems;

  const accountCenterItems = [
    {
      id: 'login-security',
      label: 'Login and security',
      subtitle: securityStatus.twoFactorEnabled
        ? 'Two-factor authentication is on'
        : 'Protect your account with 2FA',
      pill: securityStatus.twoFactorEnabled ? '2FA On' : 'Set up 2FA',
      pillTone: securityStatus.twoFactorEnabled ? 'green' : 'blue',
      icon: <Shield className="w-5 h-5 text-[#050505]" />,
      onClick: () =>
        ensureSignedIn(() => {
          setTwoFactorInitialStep('reauth');
          setScreen('security-2fa');
        }),
    },
    {
      id: 'cross-profile',
      label: 'Cross-profile experiences',
      subtitle: 'Share and manage connected profile features',
      icon: <Layers className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('cross-profile', 'account-center'),
    },
    {
      id: 'your-info',
      label: 'Your information and permissions',
      subtitle: 'DOB, data export, search history & identity confirmation',
      icon: <Activity className="w-5 h-5 text-[#050505]" />,
      onClick: () => setScreen('info-permissions'),
    },
    {
      id: 'ad-prefs',
      label: 'Ad preferences',
      subtitle: 'Manage ad topics and transparency',
      icon: <Megaphone className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('ad-preferences', 'account-center'),
    },
    {
      id: 'pay-wallet',
      label: 'Pay / Wallet',
      subtitle: 'Bank transfer details & payout account',
      icon: <Wallet className="w-5 h-5 text-[#050505]" />,
      onClick: () => {
        onClose();
        onOpenPaymentAccount();
      },
    },
    {
      id: 'subs',
      label: 'Subscriptions',
      subtitle: 'Creator tools & monetisation programmes',
      icon: <CircleDollarSign className="w-5 h-5 text-[#050505]" />,
      onClick: () => {
        onClose();
        onOpenMonetise();
      },
    },
    {
      id: 'media-gallery',
      label: 'Media gallery',
      subtitle: 'Access your uploaded posts, reels & photos',
      icon: <ImageIcon className="w-5 h-5 text-[#050505]" />,
      onClick: () => {
        if (onOpenMediaGallery) {
          onClose();
          onOpenMediaGallery();
        } else {
          onNotify('Open your Profile tab to browse uploaded photos and reels');
        }
      },
    },
    {
      id: 'manage-account',
      label: 'Manage account',
      subtitle: 'Profile settings and ownership controls',
      icon: <Settings className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('manage-account', 'account-center'),
    },
  ];

  const infoPermissionItems = [
    {
      id: 'dob',
      label: 'Date of birth',
      subtitle: 'Manage private birth date info',
      icon: <Calendar className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('dob', 'info-permissions'),
    },
    {
      id: 'export-info',
      label: 'Export / Access information',
      subtitle: 'View and download a summary of your data',
      icon: <Download className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('export-info', 'info-permissions'),
    },
    {
      id: 'search-history',
      label: 'Search history',
      subtitle: 'Review or clear recent searches',
      icon: <History className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('search-history', 'info-permissions'),
    },
    {
      id: 'other-businesses',
      label: 'Activity from other businesses',
      subtitle: 'Manage connected off-platform activity',
      icon: <ExternalLink className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('off-platform-activity', 'info-permissions'),
    },
    {
      id: 'upload-contacts',
      label: 'Upload contacts',
      subtitle: 'Control optional contact discovery',
      icon: <Contact className="w-5 h-5 text-[#050505]" />,
      onClick: () => openDetail('upload-contacts', 'info-permissions'),
    },
    {
      id: 'identity-confirmation',
      label: 'Identity confirmation',
      subtitle: isVerified
        ? `Confirmed${securityStatus.idType ? ` · ${ID_TYPE_LABELS[securityStatus.idType]}` : ''}`
        : securityStatus.verificationStatus === 'in_progress'
          ? 'In progress — tap to finish'
          : 'Confirm your identity with photo ID',
      icon: <BadgeCheck className="w-5 h-5 text-[#0A66FF]" />,
      badge: isVerified ? 'Confirmed' : undefined,
      onClick: () => ensureSignedIn(() => setScreen('identity-verification')),
    },
  ];

  const accountGroup = filteredHubItems.filter((i) => i.group === 'account');
  const subsGroup = filteredHubItems.filter((i) => i.group === 'subscriptions');
  const toolsGroup = filteredHubItems.filter((i) => i.group === 'tools');

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Account Center"
    >
      <div className="w-full h-full sm:h-[90vh] sm:max-w-[540px] sm:rounded-3xl bg-[#F0F2F5] overflow-hidden shadow-2xl flex flex-col">
        {screen === 'security-2fa' && (
          <SecurityAnd2FAFlow
            userEmail={userEmail}
            userName={currentUser?.displayName || 'SocialX User'}
            securityStatus={securityStatus}
            initialStep={twoFactorInitialStep}
            onBack={() => setScreen('account-center')}
            onCompleted={handle2FACompleted}
            onDisable={handle2FADisable}
            onNotify={onNotify}
          />
        )}

        {screen === 'identity-verification' && (
          <IdentityVerificationFlow
            securityStatus={securityStatus}
            onBack={() => setScreen('settings-hub')}
            onOpen2FA={() => {
              setTwoFactorInitialStep('reauth');
              setScreen('security-2fa');
            }}
            onSavePatch={onSaveSecurityPatch}
            onNotify={onNotify}
          />
        )}

        {screen === 'settings-hub' && (
          <div className="flex flex-col h-full">
            {/* Header */}
            <div className="shrink-0 bg-white border-b border-[#E4E6EB] px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Back"
                  className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="text-[17px] font-bold text-[#050505] truncate">
                  Settings &amp; privacy
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen((prev) => !prev)}
                aria-label="Search settings"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
              >
                <Search className="w-5 h-5" />
              </button>
            </div>

            {/* Live Search Settings Bar */}
            <div className="shrink-0 bg-white px-4 pb-3 pt-1.5 border-b border-[#E4E6EB]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#65676B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus={searchOpen}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search settings"
                  className="w-full h-10 rounded-full bg-[#F0F2F5] pl-10 pr-9 text-[14px] text-[#050505] placeholder:text-[#65676B] outline-none focus:ring-2 focus:ring-[#0A66FF]/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-[#E4E6EB] flex items-center justify-center text-[#65676B] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Hub Body */}
            <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5">
              {/* Account Card */}
              {accountGroup.length > 0 && (
                <div className="bg-white rounded-2xl shadow-xs border border-[#E4E6EB] overflow-hidden">
                  <div className="px-4 pt-3.5 pb-2 flex items-center justify-between border-b border-[#F0F2F5]">
                    <div className="flex items-center gap-2">
                      <SocialXLogo size="sm" />
                      <div>
                        <p className="text-[14.5px] font-bold text-[#050505] leading-tight">
                          Account
                        </p>
                        <p className="text-[11.5px] text-[#65676B]">
                          Manage connected experiences &amp; security
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="divide-y divide-[#F0F2F5]">
                    {accountGroup.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onClick}
                        className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
                      >
                        <span className="w-9 h-9 rounded-xl bg-[#F0F2F5] flex items-center justify-center shrink-0">
                          {item.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] font-semibold text-[#050505] truncate">
                            {item.label}
                          </span>
                          <span className="block text-[12px] text-[#65676B] truncate">
                            {item.subtitle}
                          </span>
                        </span>
                        {item.badge && (
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                              item.badgeTone === 'green'
                                ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                                : 'bg-[#EAF2FE] text-[#0A66FF] border border-[#CFE0FC]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setScreen('account-center')}
                    className="w-full px-4 py-3 border-t border-[#F0F2F5] text-left text-[13.5px] font-semibold text-[#0A66FF] hover:bg-[#F0F7FF] cursor-pointer"
                  >
                    See more in Account settings
                  </button>
                </div>
              )}

              {/* Subscriptions */}
              {subsGroup.length > 0 && (
                <div className="bg-white rounded-2xl shadow-xs border border-[#E4E6EB] overflow-hidden">
                  <p className="px-4 pt-3 pb-1.5 text-[12.5px] font-bold text-[#65676B] uppercase tracking-wider">
                    Subscriptions
                  </p>
                  {subsGroup.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-xl bg-[#F0F2F5] flex items-center justify-center shrink-0">
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14.5px] font-semibold text-[#050505]">
                          {item.label}
                        </span>
                        <span className="block text-[12px] text-[#65676B]">
                          {item.subtitle}
                        </span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                    </button>
                  ))}
                </div>
              )}

              {/* Tools & Resources */}
              {toolsGroup.length > 0 && (
                <div className="bg-white rounded-2xl shadow-xs border border-[#E4E6EB] overflow-hidden">
                  <p className="px-4 pt-3 pb-1.5 text-[12.5px] font-bold text-[#65676B] uppercase tracking-wider">
                    Tools &amp; resources
                  </p>
                  <div className="divide-y divide-[#F0F2F5]">
                    {toolsGroup.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onClick}
                        className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
                      >
                        <span className="w-9 h-9 rounded-xl bg-[#F0F2F5] flex items-center justify-center shrink-0">
                          {item.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] font-semibold text-[#050505]">
                            {item.label}
                          </span>
                          <span className="block text-[12px] text-[#65676B]">
                            {item.subtitle}
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {filteredHubItems.length === 0 && (
                <div className="bg-white rounded-2xl p-8 text-center border border-[#E4E6EB] space-y-1.5">
                  <p className="text-[14.5px] font-bold text-[#050505]">
                    No settings found
                  </p>
                  <p className="text-[12.5px] text-[#65676B]">
                    Try searching for password, verification, ads, or permissions.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {screen === 'account-center' && (
          <div className="flex flex-col h-full bg-[#F4F6F9]">
            {/* Header */}
            <div className="shrink-0 bg-white border-b border-[#E4E6EB] px-4 py-3 flex items-center justify-between">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <SocialXLogo size="sm" />
              <button
                type="button"
                onClick={() => setScreen('settings-hub')}
                className="text-[13px] font-semibold text-[#0A66FF] hover:underline cursor-pointer"
              >
                Settings
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              <div className="space-y-1 px-1">
                <h2 className="text-[22px] font-bold text-[#050505] tracking-tight">
                  Account
                </h2>
                <p className="text-[13.5px] text-[#65676B] leading-relaxed">
                  Manage your connected experiences, login security, identity
                  verification, and payout settings across SocialX.
                </p>
              </div>

              {/* Active account / profile card */}
              <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 flex items-center gap-3.5 shadow-xs">
                <div className="flex -space-x-2.5 shrink-0">
                  <Avatar
                    src={currentUser?.photoURL}
                    name={currentUser?.displayName || 'SocialX'}
                    size="md"
                  />
                  <span className="w-9 h-9 rounded-full bg-[#0A66FF] text-white border-2 border-white flex items-center justify-center text-[12px] font-bold">
                    SX
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[14.5px] font-bold text-[#050505] truncate">
                      {currentUser?.displayName || 'Guest Profile'}
                    </p>
                    {isVerified && (
                      <BadgeCheck className="w-4 h-4 text-[#0A66FF] shrink-0" />
                    )}
                  </div>
                  <p className="text-[12.5px] text-[#65676B] truncate">
                    {currentUser ? maskedEmail : 'Sign in to sync your account'}
                  </p>
                  <p className="text-[11.5px] font-medium text-[#65676B] mt-0.5">
                    {currentUser ? '1 profile · SocialX ID' : '0 connected profiles'}
                  </p>
                </div>
              </div>

              {/* Menu List */}
              <div className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5] shadow-xs">
                {accountCenterItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#F0F2F5] flex items-center justify-center shrink-0">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold text-[#050505] truncate">
                        {item.label}
                      </span>
                      <span className="block text-[12px] text-[#65676B] truncate">
                        {item.subtitle}
                      </span>
                    </span>
                    {item.pill && (
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                          item.pillTone === 'green'
                            ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                            : 'bg-[#0A66FF] text-white'
                        }`}
                      >
                        {item.pill}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {screen === 'info-permissions' && (
          <div className="flex flex-col h-full bg-[#F4F6F9]">
            <div className="shrink-0 bg-white border-b border-[#E4E6EB] px-3 py-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScreen('account-center')}
                aria-label="Back"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-[16px] font-bold text-[#050505]">
                Your information and permissions
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              <p className="text-[13.5px] text-[#65676B] leading-relaxed px-1">
                Review your personal data, activity history, contact controls, and
                identity confirmation status.
              </p>

              <div className="bg-white rounded-2xl border border-[#E4E6EB] overflow-hidden divide-y divide-[#F0F2F5] shadow-xs">
                {infoPermissionItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#F0F2F5] flex items-center justify-center shrink-0">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold text-[#050505] truncate">
                        {item.label}
                      </span>
                      <span className="block text-[12px] text-[#65676B] truncate">
                        {item.subtitle}
                      </span>
                    </span>
                    {item.badge && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-[#15803D] border border-emerald-200 shrink-0">
                        {item.badge}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {screen === 'sub-detail' && activeDetail && (
          <div className="flex flex-col h-full bg-white">
            <div className="shrink-0 bg-white border-b border-[#E4E6EB] px-3 py-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScreen(previousScreen)}
                aria-label="Back"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-[16px] font-bold text-[#050505] truncate">
                {INFO_DETAILS[activeDetail].title}
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              <div className="space-y-1.5">
                <h3 className="text-[20px] font-bold text-[#050505]">
                  {INFO_DETAILS[activeDetail].title}
                </h3>
                <p className="text-[14px] text-[#65676B] leading-relaxed">
                  {INFO_DETAILS[activeDetail].subtitle}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E6EB] bg-[#F8FAFC] p-4 space-y-2.5">
                {INFO_DETAILS[activeDetail].bullets.map((bullet) => (
                  <p key={bullet} className="text-[13.5px] text-[#1E293B] leading-relaxed">
                    • {bullet}
                  </p>
                ))}
              </div>

              <p className="text-[12.5px] text-[#65676B]">
                {INFO_DETAILS[activeDetail].note}
              </p>

              {INFO_DETAILS[activeDetail].actionLabel && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      activeDetail === 'privacy-checkup' ||
                      activeDetail === 'upload-contacts'
                    ) {
                      onClose();
                      onOpenPermissions();
                    } else if (
                      activeDetail === 'manage-account' ||
                      activeDetail === 'dob'
                    ) {
                      onClose();
                      onOpenAccountSettings();
                    } else if (activeDetail === 'search-history') {
                      onNotify('Local search history cleared');
                    } else if (activeDetail === 'export-info') {
                      onNotify('Data summary prepared for your account');
                    } else {
                      onNotify(`${INFO_DETAILS[activeDetail].title} updated`);
                    }
                  }}
                  className="w-full h-11 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] text-white text-[14.5px] font-semibold cursor-pointer"
                >
                  {INFO_DETAILS[activeDetail].actionLabel}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
