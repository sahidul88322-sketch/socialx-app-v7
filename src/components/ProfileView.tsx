import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  BarChart2,
  Briefcase,
  Cake,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Edit3,
  Eye,
  Film,
  ImagePlus,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Search,
  Settings,
  Share2,
  Star,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { FeedPost, FollowerRecord, PublicUser, Reel } from '../types/socialx';
import {
  incrementReelView,
  saveUserCoverToRealtimeDb,
  subscribeProfileFollowers,
  updateUserCoverBanner,
  updateUserProfile,
} from '../lib/socialxService';
import { uploadImageToCloudinary } from '../lib/cloudinary';
import { computeVideoFilterCss } from '../lib/reelEffects';
import {
  classifyMediaFile,
  formatCompactCount,
  formatRelativeTime,
  isValidSafeUrl,
  LIMITS,
} from '../lib/validation';
import { DEFAULT_COVER_URL } from '../data/showcase';
import { Avatar } from './Avatar';
import { FeedPostCard } from './FeedPostCard';
import { CoverBannerCropModal } from './CoverBannerCropModal';
import {
  DEFAULT_PROFILE_SETTINGS,
  formatActionButtonLabel,
  ProfileSettingsModal,
  readProfileSettings,
  writeProfileSettings,
  type ProfileSettingsState,
} from './ProfileSettingsModal';

type ProfileTab = 'all' | 'reels' | 'photos' | 'events' | 'followers' | 'following';

interface ProfileMeta {
  thought: string;
  birthday: string;
  category: string;
  location: string;
  rating: string;
  hours: string;
  email: string;
}

const DEFAULT_META: ProfileMeta = {
  thought: '',
  birthday: '',
  category: 'Digital creator',
  location: '',
  rating: '',
  hours: '',
  email: '',
};

function getMetaKey(uid: string): string {
  return `socialx_profile_meta_${uid}`;
}

function readProfileMeta(uid: string): ProfileMeta {
  try {
    const raw = localStorage.getItem(getMetaKey(uid));
    if (!raw) return DEFAULT_META;
    const parsed = JSON.parse(raw) as Partial<ProfileMeta>;
    return {
      thought: typeof parsed.thought === 'string' ? parsed.thought : '',
      birthday: typeof parsed.birthday === 'string' ? parsed.birthday : '',
      category:
        typeof parsed.category === 'string' && parsed.category.trim()
          ? parsed.category
          : 'Digital creator',
      location: typeof parsed.location === 'string' ? parsed.location : '',
      rating: typeof parsed.rating === 'string' ? parsed.rating : '',
      hours: typeof parsed.hours === 'string' ? parsed.hours : '',
      email: typeof parsed.email === 'string' ? parsed.email : '',
    };
  } catch {
    return DEFAULT_META;
  }
}

function writeProfileMeta(uid: string, meta: ProfileMeta): void {
  try {
    localStorage.setItem(getMetaKey(uid), JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

interface ProfileViewProps {
  profile: PublicUser | null;
  loading?: boolean;
  currentUser: PublicUser | null;
  allUsers: PublicUser[];
  followingIds: Set<string>;
  likedPostIds: Set<string>;
  savedPostIds: Set<string>;
  activeStoryAuthorIds?: Set<string>;
  reels: Reel[];
  posts: FeedPost[];
  isFollowing: boolean;
  onBack?: () => void;
  onShareProfile?: (profile: PublicUser) => void;
  onFollow: (targetUid: string) => void;
  onMessage: (target: PublicUser) => void;
  onSelectReel: (reelId: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenUpload: (mode: 'reel' | 'post' | 'story') => void;
  onLikePost: (post: FeedPost) => void;
  onCommentPost: (post: FeedPost) => void;
  onSharePost: (post: FeedPost) => void;
  onSavePost: (post: FeedPost) => void;
  onTogglePostVisibility?: (post: FeedPost) => void;
  onDeletePost?: (post: FeedPost) => void;
  onOpenPhoto?: (post: FeedPost) => void;
  onOpenDashboard?: () => void;
  onOpenPaymentAccount?: () => void;
  onOpenSettings?: () => void;
  onOpenPermissions?: () => void;
  onOpenMenu?: () => void;
  onProfileUpdated: (next: PublicUser) => void;
  onRequireAuth: () => void;
  onSignOut: () => void;
  onNotify?: (msg: string) => void;
}

export function ProfileView({
  profile,
  loading = false,
  currentUser,
  allUsers,
  followingIds,
  likedPostIds,
  savedPostIds,
  activeStoryAuthorIds,
  reels,
  posts,
  isFollowing,
  onBack,
  onShareProfile,
  onFollow,
  onMessage,
  onSelectReel,
  onOpenProfile,
  onOpenUpload,
  onLikePost,
  onCommentPost,
  onSharePost,
  onSavePost,
  onTogglePostVisibility,
  onDeletePost,
  onOpenPhoto,
  onOpenDashboard,
  onOpenPaymentAccount,
  onOpenSettings,
  onOpenPermissions,
  onProfileUpdated,
  onRequireAuth,
  onSignOut,
  onNotify,
}: ProfileViewProps) {
  const [tab, setTab] = useState<ProfileTab>('all');
  const [moreTabOpen, setMoreTabOpen] = useState(false);
  const [followersList, setFollowersList] = useState<FollowerRecord[]>([]);
  const [showUnfollowMenu, setShowUnfollowMenu] = useState(false);
  const [localViews, setLocalViews] = useState<Record<string, number>>({});

  function getReelViews(reel: Reel): number {
    return Math.max(reel.viewsCount ?? 0, localViews[reel.id] ?? 0);
  }

  function handleOpenReelWithView(reel: Reel) {
    const nextCount = getReelViews(reel) + 1;
    setLocalViews((prev) => ({ ...prev, [reel.id]: nextCount }));
    void incrementReelView(reel);
    onSelectReel(reel.id);
  }
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [profileSettingsOpen, setProfileSettingsOpen] = useState(false);
  const [viewAsPublic, setViewAsPublic] = useState(false);
  const [profileSettings, setProfileSettings] = useState<ProfileSettingsState>(
    DEFAULT_PROFILE_SETTINGS
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileSearch, setProfileSearch] = useState('');
  const [coverFailed, setCoverFailed] = useState(false);

  const [meta, setMeta] = useState<ProfileMeta>(DEFAULT_META);
  const [thoughtOpen, setThoughtOpen] = useState(false);
  const [thoughtDraft, setThoughtDraft] = useState('');
  const [atGlanceOpen, setAtGlanceOpen] = useState(false);
  const [birthdayDraft, setBirthdayDraft] = useState('');
  const [categoryDraft, setCategoryDraft] = useState('Digital creator');
  const [locationDraft, setLocationDraft] = useState('');
  const [ratingDraft, setRatingDraft] = useState('');
  const [hoursDraft, setHoursDraft] = useState('');
  const [emailDraft, setEmailDraft] = useState('');

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [coverURL, setCoverURL] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'avatar' | 'cover' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [coverActionsOpen, setCoverActionsOpen] = useState(false);
  const [coverViewerOpen, setCoverViewerOpen] = useState(false);
  const [coverLightboxZoomed, setCoverLightboxZoomed] = useState(false);
  const [coverCropFile, setCoverCropFile] = useState<File | null>(null);
  const [coverUploadProgress, setCoverUploadProgress] = useState(0);
  const [coverCropError, setCoverCropError] = useState<string | null>(null);
  const [coverRemoving, setCoverRemoving] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setShowUnfollowMenu(false);
    setMoreMenuOpen(false);
    setMoreTabOpen(false);
    setProfileSettingsOpen(false);
    setViewAsPublic(false);
    setCoverActionsOpen(false);
    setCoverViewerOpen(false);
    setCoverLightboxZoomed(false);
    setCoverCropFile(null);
    setCoverCropError(null);
    setSearchOpen(false);
    setProfileSearch('');
    setTab('all');
    setCoverFailed(false);
    if (profile?.uid) {
      setMeta(readProfileMeta(profile.uid));
      setProfileSettings(readProfileSettings(profile.uid));
    } else {
      setMeta(DEFAULT_META);
      setProfileSettings(DEFAULT_PROFILE_SETTINGS);
    }
    if (!profile?.uid || profile.uid.startsWith('socialx-featured-')) {
      setFollowersList([]);
      return;
    }
    const unsub = subscribeProfileFollowers(profile.uid, setFollowersList);
    return unsub;
  }, [profile?.uid]);

  useEffect(() => {
    setCoverFailed(false);
  }, [profile?.coverURL]);

  useEffect(() => {
    if (!moreTabOpen && !moreMenuOpen) return;
    function closeDropdowns() {
      setMoreTabOpen(false);
      setMoreMenuOpen(false);
    }
    window.addEventListener('click', closeDropdowns);
    return () => window.removeEventListener('click', closeDropdowns);
  }, [moreTabOpen, moreMenuOpen]);

  useEffect(() => {
    if (!coverActionsOpen && !coverViewerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (coverViewerOpen) {
          setCoverViewerOpen(false);
          setCoverLightboxZoomed(false);
        } else if (coverActionsOpen) {
          setCoverActionsOpen(false);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [coverActionsOpen, coverViewerOpen]);

  const userReels = useMemo(() => {
    if (!profile) return [];
    const base = reels.filter((r) => r.authorId === profile.uid);
    const q = profileSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((r) => (r.caption || '').toLowerCase().includes(q));
  }, [profile, reels, profileSearch]);

  const userPosts = useMemo(() => {
    if (!profile) return [];
    const base = posts.filter((p) => p.authorId === profile.uid);
    const q = profileSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) => (p.text || '').toLowerCase().includes(q));
  }, [profile, posts, profileSearch]);

  const userPhotos = useMemo(
    () => userPosts.filter((p) => Boolean(p.mediaURL) && p.mediaType === 'image'),
    [userPosts]
  );

  const friendSuggestions = useMemo(() => {
    if (!profile) return [];
    return allUsers.filter((u) => u.uid !== profile.uid).slice(0, 8);
  }, [allUsers, profile]);

  if (!profile && loading) {
    return (
      <div className="max-w-2xl mx-auto w-full pb-24 lg:pb-10 space-y-3 animate-pulse">
        <div className="bg-white rounded-b-3xl sm:rounded-3xl border border-[#E4E6EB] overflow-hidden shadow-xs">
          <div className="h-48 sm:h-56 w-full bg-[#E4E6EB]" />
          <div className="relative -mt-6 bg-white rounded-t-[26px] px-4 pb-6 flex flex-col items-center">
            <div className="-mt-20 w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-[#E4E6EB] ring-4 ring-white" />
            <div className="mt-4 h-6 w-44 rounded-lg bg-[#E4E6EB]" />
            <div className="mt-2 h-4 w-28 rounded-md bg-[#F0F2F5]" />
            <div className="mt-3 h-4 w-56 rounded-md bg-[#F0F2F5]" />
            <div className="mt-5 h-11 w-full rounded-xl bg-[#E4E6EB]" />
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-lg mx-auto mt-10 bg-white rounded-3xl border border-[#E2E9F3] overflow-hidden shadow-xs text-center">
        <div className="h-32 w-full overflow-hidden">
          <img
            src={DEFAULT_COVER_URL}
            alt="SocialX profile preview"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="p-7">
          <h2 className="text-xl font-bold text-[#0F172A] mb-2">Your SocialX Profile</h2>
          <p className="text-sm text-[#52627A] mb-6">
            Log in to customize your profile photo, cover banner, bio, and manage all your uploaded Reels and posts.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-6 py-3 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-semibold cursor-pointer"
          >
            Log in
          </button>
        </div>
      </div>
    );
  }

  const isOwnAccount = currentUser?.uid === profile.uid;
  const isOwn = isOwnAccount && !viewAsPublic;

  function handleUpdateProfileSettings(
    patch: Partial<ProfileSettingsState>,
    toastMsg?: string
  ) {
    if (!profile) return;
    setProfileSettings((prev) => {
      const next: ProfileSettingsState = { ...prev, ...patch };
      writeProfileSettings(profile.uid, next);
      return next;
    });
    if (toastMsg) onNotify?.(toastMsg);
  }

  function handleCopyProfileLink() {
    if (!profile) return;
    const url = `${window.location.origin}/?item=${encodeURIComponent(`profile_${profile.uid}`)}`;
    const finish = (ok: boolean) =>
      onNotify?.(ok ? 'Profile link copied!' : `Link ready: ${url.slice(0, 44)}...`);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => finish(true))
        .catch(() => finish(false));
    } else {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        finish(ok);
      } catch {
        finish(false);
      }
    }
  }

  function handleInvitePeople() {
    if (!profile) return;
    const url = `${window.location.origin}/?item=${encodeURIComponent(`profile_${profile.uid}`)}`;
    const text = `Connect with ${profile.displayName} on SocialX: ${url}`;
    if (navigator.share) {
      void navigator
        .share({ title: `Connect on SocialX`, text, url })
        .catch(() => handleCopyProfileLink());
      return;
    }
    handleCopyProfileLink();
  }

  function openEdit() {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
    setPhotoURL(profile.photoURL);
    setCoverURL(profile.coverURL || DEFAULT_COVER_URL);
    setError(null);
    setMoreMenuOpen(false);
    setEditing(true);
  }

  function openThoughtEditor() {
    if (!isOwn) return;
    setThoughtDraft(meta.thought);
    setThoughtOpen(true);
  }

  function saveThought(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const nextMeta = { ...meta, thought: thoughtDraft.trim().slice(0, 60) };
    setMeta(nextMeta);
    writeProfileMeta(profile.uid, nextMeta);
    setThoughtOpen(false);
  }

  function openAtGlanceEditor() {
    if (!isOwn) return;
    setBirthdayDraft(meta.birthday);
    setCategoryDraft(meta.category || 'Digital creator');
    setLocationDraft(meta.location);
    setRatingDraft(meta.rating);
    setHoursDraft(meta.hours);
    setEmailDraft(meta.email);
    setAtGlanceOpen(true);
  }

  function saveAtGlance(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const nextMeta: ProfileMeta = {
      ...meta,
      birthday: birthdayDraft.trim().slice(0, 40),
      category: categoryDraft.trim().slice(0, 40) || 'Digital creator',
      location: locationDraft.trim().slice(0, 60),
      rating: ratingDraft.trim().slice(0, 50),
      hours: hoursDraft.trim().slice(0, 50),
      email: emailDraft.trim().slice(0, 80),
    };
    setMeta(nextMeta);
    writeProfileMeta(profile.uid, nextMeta);
    setAtGlanceOpen(false);
  }

  async function handleDirectPhotoUpload(field: 'avatar' | 'cover', file: File) {
    if (!currentUser || !profile) return;
    if (classifyMediaFile(file) !== 'image') {
      setError('Please choose a valid image file (JPG, PNG, WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Image must be 10 MB or smaller.');
      return;
    }
    setUploadingField(field);
    setError(null);
    try {
      const result = await uploadImageToCloudinary(file);
      const url = result.secure_url;
      const next = {
        displayName: editing ? displayName : profile.displayName,
        username: editing ? username : profile.username,
        bio: editing ? bio : profile.bio,
        photoURL: field === 'avatar' ? url : editing ? photoURL : profile.photoURL,
        coverURL: field === 'cover' ? url : editing ? coverURL : profile.coverURL,
      };
      if (editing) {
        if (field === 'avatar') setPhotoURL(url);
        else setCoverURL(url);
      } else {
        await updateUserProfile(currentUser.uid, next);
        onProfileUpdated({ ...profile, ...next });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not upload image. Please try again.'
      );
    } finally {
      setUploadingField(null);
    }
  }

  const activeCoverSrc =
    (profile.coverURL && !coverFailed ? profile.coverURL : DEFAULT_COVER_URL) || '';
  const hasCustomCover = Boolean(
    profile.coverURL && profile.coverURL.trim() && profile.coverURL !== DEFAULT_COVER_URL
  );

  function handleSelectCoverFile(file: File) {
    if (!currentUser || !profile || !isOwn) return;
    const allowedMime = ['image/jpeg', 'image/png', 'image/webp'];
    const allowedExt = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!allowedMime.includes(file.type.toLowerCase()) && !allowedExt) {
      const msg = 'Please select a JPG, PNG, or WebP image for your cover banner.';
      setError(msg);
      onNotify?.(msg);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      const msg = 'Cover banner image must be 10 MB or smaller.';
      setError(msg);
      onNotify?.(msg);
      return;
    }
    setError(null);
    setCoverActionsOpen(false);
    setCoverCropError(null);
    setCoverUploadProgress(0);
    setCoverCropFile(file);
  }

  async function handleSaveCroppedCover(croppedFile: File) {
    if (!currentUser || !profile || !isOwn) return;
    setUploadingField('cover');
    setCoverCropError(null);
    setCoverUploadProgress(0);
    setError(null);
    try {
      const result = await uploadImageToCloudinary(croppedFile, (pct) => {
        setCoverUploadProgress(pct);
      });
      const url = result.secure_url;
      await updateUserCoverBanner(currentUser.uid, url);
      setCoverURL(url);
      setCoverFailed(false);
      onProfileUpdated({ ...profile, coverURL: url });
      setCoverCropFile(null);
      setCoverUploadProgress(0);
      onNotify?.('Cover banner updated');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not upload cover banner. Your previous banner was kept.';
      setCoverCropError(msg);
      setError(msg);
      onNotify?.('Cover upload failed — previous banner kept');
    } finally {
      setUploadingField(null);
    }
  }

  async function handleRemoveCoverBanner() {
    if (!currentUser || !profile || !isOwn) return;
    setCoverRemoving(true);
    setError(null);
    try {
      await updateUserCoverBanner(currentUser.uid, DEFAULT_COVER_URL);
      setCoverURL(DEFAULT_COVER_URL);
      setCoverFailed(false);
      onProfileUpdated({ ...profile, coverURL: DEFAULT_COVER_URL });
      setCoverActionsOpen(false);
      onNotify?.('Cover banner reset to default');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not remove cover banner. Please try again.';
      setError(msg);
      onNotify?.(msg);
    } finally {
      setCoverRemoving(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser || !profile) return;
    if (photoURL.trim() && !isValidSafeUrl(photoURL)) {
      setError('Profile photo URL must start with https:// or http://');
      return;
    }
    if (coverURL.trim() && !isValidSafeUrl(coverURL)) {
      setError('Cover photo URL must start with https:// or http://');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const nextCover = coverURL.trim() || DEFAULT_COVER_URL;
      const updates = {
        displayName: displayName.trim() || profile.displayName,
        username: username.trim() || profile.username,
        bio: bio.trim(),
        photoURL: photoURL.trim(),
        coverURL: nextCover,
      };
      await updateUserProfile(currentUser.uid, updates);
      if (nextCover !== (profile.coverURL || '')) {
        await saveUserCoverToRealtimeDb(currentUser.uid, nextCover);
      }
      onProfileUpdated({ ...profile, ...updates });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto w-full pb-24 lg:pb-10 space-y-3">
      {/* Hidden quick upload inputs (Cloudinary) */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleDirectPhotoUpload('avatar', f);
          e.target.value = '';
        }}
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleSelectCoverFile(f);
          e.target.value = '';
        }}
      />

      {/* Profile Header Card matching Screenshot 1 */}
      <div className="bg-white rounded-b-3xl sm:rounded-3xl border border-[#E4E6EB] overflow-hidden shadow-xs">
        {/* Cover Photo */}
        <div className="relative h-48 sm:h-56 w-full bg-gradient-to-br from-[#1877F2] via-[#2563EB] to-[#0F172A] overflow-hidden">
          {profile.coverURL && !coverFailed ? (
            <img
              src={profile.coverURL}
              alt={`${profile.displayName} cover`}
              referrerPolicy="no-referrer"
              onError={() => setCoverFailed(true)}
              onClick={() => {
                if (activeCoverSrc) setCoverViewerOpen(true);
              }}
              className="w-full h-full object-cover cursor-pointer"
            />
          ) : !coverFailed && DEFAULT_COVER_URL ? (
            <img
              src={DEFAULT_COVER_URL}
              alt={`${profile.displayName} cover`}
              referrerPolicy="no-referrer"
              onError={() => setCoverFailed(true)}
              onClick={() => {
                if (activeCoverSrc) setCoverViewerOpen(true);
              }}
              className="w-full h-full object-cover cursor-pointer"
            />
          ) : null}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/25" />

          {/* Top overlay controls: [<] Back | Search, [...], Share */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onBack?.()}
              aria-label="Back"
              className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/50 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search profile"
                className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/50 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer"
              >
                <Search className="w-4.5 h-4.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isOwnAccount) {
                    setProfileSettingsOpen(true);
                  } else {
                    setMoreMenuOpen((v) => !v);
                  }
                }}
                aria-label="Profile settings menu"
                className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/50 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onShareProfile?.(profile)}
                aria-label="Share profile"
                className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/50 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer"
              >
                <Share2 className="w-4.5 h-4.5" />
              </button>

              {moreMenuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-12 w-48 rounded-2xl bg-white border border-[#E4E6EB] shadow-xl p-1.5 z-30"
                >
                  {isOwn ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          onOpenDashboard?.();
                        }}
                        className="w-full h-9 px-3 rounded-xl text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] flex items-center gap-2 cursor-pointer"
                      >
                        <BarChart2 className="w-4 h-4 text-[#1877F2]" />
                        Monetise
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          onOpenPaymentAccount?.();
                        }}
                        className="w-full h-9 px-3 rounded-xl text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] flex items-center gap-2 cursor-pointer"
                      >
                        <Wallet className="w-4 h-4 text-emerald-600" />
                        Payment Account
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          onOpenSettings?.();
                        }}
                        className="w-full h-9 px-3 rounded-xl text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] flex items-center gap-2 cursor-pointer"
                      >
                        <Settings className="w-4 h-4 text-[#65676B]" />
                        Settings
                      </button>
                      <button
                        type="button"
                        onClick={openEdit}
                        className="w-full h-9 px-3 rounded-xl text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] flex items-center gap-2 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4 text-[#65676B]" />
                        Edit profile
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          onSignOut();
                        }}
                        className="w-full h-9 px-3 rounded-xl text-left text-sm font-medium text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        Log out
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onMessage(profile);
                      }}
                      className="w-full h-9 px-3 rounded-xl text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] flex items-center gap-2 cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 text-[#1877F2]" />
                      Send message
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Cover Camera Button (Own Profile Only) */}
          {isOwn && (
            <button
              type="button"
              disabled={uploadingField === 'cover' || coverRemoving}
              onClick={() => setCoverActionsOpen(true)}
              aria-label="Edit cover banner"
              className="absolute bottom-8 right-3.5 w-9 h-9 rounded-full bg-white/95 hover:bg-white border border-black/10 text-[#050505] flex items-center justify-center shadow-md cursor-pointer disabled:opacity-70 transition-colors"
            >
              {uploadingField === 'cover' || coverRemoving ? (
                <Loader2 className="w-4.5 h-4.5 animate-spin text-[#0866FF]" />
              ) : (
                <Camera className="w-4.5 h-4.5" />
              )}
            </button>
          )}
        </div>

        {/* Rounded white profile surface overlapping cover */}
        <div className="relative -mt-6 bg-white rounded-t-[26px] px-4 pb-4">
          {/* Centered Avatar + "Drop a thought..." bubble */}
          <div className="flex flex-col items-center -mt-20">
            <div className="relative">
              {isOwn && (
                <button
                  type="button"
                  onClick={openThoughtEditor}
                  className="absolute -top-6 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap max-w-[180px] truncate px-3.5 py-2 rounded-2xl bg-white hover:bg-[#F7F8FA] text-[#65676B] text-[13.5px] font-medium shadow-md border border-[#E4E6EB] cursor-pointer"
                >
                  {meta.thought || 'Current vibe...'}
                </button>
              )}
              {!isOwn && meta.thought && (
                <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap max-w-[180px] truncate px-3.5 py-2 rounded-2xl bg-white text-[#050505] text-[13px] font-medium shadow-md border border-[#E4E6EB]">
                  {meta.thought}
                </div>
              )}

              <div className="rounded-full p-1 bg-white shadow-sm">
                <Avatar
                  key={profile.photoURL || 'prof-avatar'}
                  src={profile.photoURL}
                  name={profile.displayName}
                  size="xl"
                  storyRing={Boolean(activeStoryAuthorIds?.has(profile.uid))}
                  online={isOwn || !profile.uid.startsWith('socialx-featured-')}
                  className="w-32 h-32 sm:w-36 sm:h-36 text-3xl"
                />
              </div>

              {isOwn && (
                <button
                  type="button"
                  disabled={uploadingField === 'avatar'}
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Change profile picture"
                  className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF] border-2 border-white text-[#050505] flex items-center justify-center shadow-xs cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-4.5 h-4.5" />
                </button>
              )}
            </div>

            {/* Name + Badge + Dropdown */}
            <div className="mt-2.5 flex items-center justify-center gap-1.5 relative w-full">
              <h1 className="text-[24px] font-bold text-[#050505] leading-tight text-center">
                {profile.displayName}
              </h1>
              {profile.verified ? (
                <BadgeCheck
                  className="w-5 h-5 text-[#1877F2] fill-[#1877F2]/15 shrink-0"
                  aria-label="Verified"
                />
              ) : (
                <BadgeCheck className="w-5 h-5 text-[#9AA0A6] fill-[#E4E6EB] shrink-0" />
              )}
              {isOwn && (
                <button
                  type="button"
                  onClick={() => onOpenSettings?.()}
                  aria-label="Account settings"
                  className="absolute right-0 w-9 h-9 rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF] flex items-center justify-center text-[#050505] cursor-pointer"
                >
                  <ChevronDown className="w-4.5 h-4.5" />
                </button>
              )}
            </div>

            {/* Category subtitle (shown when Professional mode is enabled) */}
            {profileSettings.professionalMode && (
              <p className="text-[14.5px] text-[#65676B] mt-0.5">
                {profile.category || meta.category || 'Digital creator'}
              </p>
            )}

            {/* Bio (if set) */}
            {profile.bio && (
              <p className="text-[13.5px] text-[#1E293B] mt-1.5 text-center max-w-md whitespace-pre-wrap">
                {profile.bio}
              </p>
            )}

            {/* Followers · Following · Posts */}
            <div className="mt-2 flex items-center justify-center gap-1.5 text-[14.5px] tabular-nums flex-wrap">
              <button
                type="button"
                onClick={() => setTab('followers')}
                className="hover:underline cursor-pointer"
              >
                <strong className="font-bold text-[#050505]">
                  {formatCompactCount(Math.max(0, profile.followersCount))}
                </strong>{' '}
                <span className="font-medium text-[#65676B]">followers</span>
              </button>
              <span className="text-[#65676B]">•</span>
              <button
                type="button"
                onClick={() => setTab('following')}
                className="hover:underline cursor-pointer"
              >
                <strong className="font-bold text-[#050505]">
                  {formatCompactCount(Math.max(0, profile.followingCount))}
                </strong>{' '}
                <span className="font-medium text-[#65676B]">following</span>
              </button>
              <span className="text-[#65676B]">•</span>
              <button
                type="button"
                onClick={() => setTab('all')}
                className="hover:underline cursor-pointer"
              >
                <strong className="font-bold text-[#050505]">
                  {formatCompactCount(Math.max(0, Math.max(profile.postsCount || 0, userPosts.length)))}
                </strong>{' '}
                <span className="font-medium text-[#65676B]">posts</span>
              </button>
            </div>

            {/* Overlapping Friend Avatars Row */}
            {friendSuggestions.length > 0 && (
              <button
                type="button"
                onClick={() => setTab('followers')}
                className="mt-3 flex items-center gap-2 text-[14px] text-[#050505] hover:opacity-80 cursor-pointer"
              >
                <div className="flex -space-x-2">
                  {friendSuggestions.slice(0, 2).map((u) => (
                    <Avatar
                      key={u.uid}
                      src={u.photoURL}
                      name={u.displayName}
                      size="xs"
                      className="ring-2 ring-white"
                    />
                  ))}
                  <span className="w-7 h-7 rounded-full bg-[#050505] text-white ring-2 ring-white flex items-center justify-center text-xs font-bold">
                    ···
                  </span>
                </div>
                <span>Friends with things in common</span>
              </button>
            )}
          </div>

          {/* Search bar if toggled */}
          {searchOpen && (
            <div className="mt-3 flex items-center gap-2 rounded-full bg-[#F0F2F5] px-3.5 h-10">
              <Search className="w-4 h-4 text-[#65676B]" />
              <input
                type="text"
                value={profileSearch}
                onChange={(e) => setProfileSearch(e.target.value)}
                placeholder={`Search ${profile.displayName.split(' ')[0]}'s posts & reels...`}
                className="flex-1 bg-transparent text-sm text-[#050505] placeholder:text-[#65676B] focus:outline-none"
              />
              {profileSearch && (
                <button
                  type="button"
                  onClick={() => setProfileSearch('')}
                  className="text-[#65676B] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {error && !editing && (
            <div className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {viewAsPublic && isOwnAccount && (
            <div className="mt-3 rounded-xl bg-[#EAF2FE] border border-[#CBE2FF] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B4A99]">
                <Eye className="w-4 h-4 shrink-0" />
                <span>Viewing profile as public</span>
              </div>
              <button
                type="button"
                onClick={() => setViewAsPublic(false)}
                className="px-2.5 py-1 rounded-lg bg-[#1877F2] text-white text-xs font-semibold cursor-pointer"
              >
                Exit
              </button>
            </div>
          )}

          {/* Primary Full-Width CTA + Secondary Row */}
          <div className="mt-4 space-y-2">
            {isOwn ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenUpload('story')}
                    className="h-11 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-[14.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4.5 h-4.5" />
                    Add to story
                  </button>
                  <button
                    type="button"
                    onClick={openEdit}
                    className="h-11 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-[14.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                    Edit Profile
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (isFollowing) setShowUnfollowMenu((v) => !v);
                      else onFollow(profile.uid);
                    }}
                    className={`w-full h-11 rounded-xl text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      isFollowing
                        ? 'bg-[#E4E6EB] text-[#050505] hover:bg-[#D8DADF]'
                        : 'bg-[#0866FF] text-white hover:bg-[#0657D8]'
                    }`}
                  >
                    {isFollowing ? <UserCheck className="w-4.5 h-4.5" /> : <UserPlus className="w-4.5 h-4.5" />}
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                  {showUnfollowMenu && isFollowing && (
                    <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-white border border-[#E4E6EB] shadow-lg p-1.5 z-20">
                      <button
                        type="button"
                        onClick={() => {
                          setShowUnfollowMenu(false);
                          onFollow(profile.uid);
                        }}
                        className="w-full h-9 px-3 rounded-lg text-left text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                      >
                        <UserMinus className="w-4 h-4" />
                        Unfollow
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowUnfollowMenu(false)}
                        className="w-full h-9 px-3 rounded-lg text-left text-xs font-medium text-[#65676B] hover:bg-[#F0F2F5] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onMessage(profile)}
                  className="w-full h-10 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-[14px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  Message
                </button>
              </>
            )}
          </div>

          {/* Pill Tabs: All | Reels | Photos | More ▾ */}
          <div className="mt-4 flex items-center gap-1.5 overflow-visible flex-wrap pb-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'reels', label: 'Reels' },
                { id: 'photos', label: 'Photos' },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMoreTabOpen(false);
                  }}
                  className={`px-4 h-9 rounded-full text-[15px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EAF2FE] text-[#1877F2]'
                      : 'text-[#65676B] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMoreTabOpen((v) => !v);
                }}
                className={`px-3.5 h-9 rounded-full text-[15px] font-semibold whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  tab === 'events' || tab === 'followers' || tab === 'following'
                    ? 'bg-[#EAF2FE] text-[#1877F2]'
                    : 'text-[#65676B] hover:bg-[#F0F2F5]'
                }`}
              >
                <span>
                  {tab === 'events'
                    ? 'Events'
                    : tab === 'followers'
                      ? 'Followers'
                      : tab === 'following'
                        ? 'Following'
                        : 'More'}
                </span>
                <ChevronDown className="w-4 h-4" />
              </button>

              {moreTabOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute left-0 top-10 w-44 rounded-xl bg-white border border-[#E4E6EB] shadow-xl py-1.5 z-30"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setTab('followers');
                      setMoreTabOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] cursor-pointer"
                  >
                    Followers
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('following');
                      setMoreTabOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] cursor-pointer"
                  >
                    Following
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('events');
                      setMoreTabOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#F0F2F5] cursor-pointer"
                  >
                    Events
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tab Content */}
      {tab === 'all' && (
        <div className="space-y-3">
          {/* At a glance Card (show only fields that exist) */}
          {(() => {
            const hasAnyInfo = Boolean(
              meta.rating ||
                meta.hours ||
                meta.location ||
                meta.email ||
                meta.birthday ||
                meta.category
            );
            if (!hasAnyInfo && !isOwn) return null;
            return (
              <section className="bg-white sm:rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-bold text-[#050505]">At a glance</h2>
                  {isOwn && (
                    <button
                      type="button"
                      onClick={openAtGlanceEditor}
                      className="text-[15px] font-medium text-[#1877F2] hover:underline cursor-pointer"
                    >
                      See all
                    </button>
                  )}
                </div>

                <div className="space-y-2.5 text-[15px] text-[#050505]">
                  {meta.rating && (
                    <div className="flex items-center gap-3">
                      <Star className="w-5 h-5 text-[#65676B] shrink-0" />
                      <span>{meta.rating}</span>
                    </div>
                  )}

                  {meta.hours && (
                    <div className="flex items-center gap-3">
                      <Clock className="w-5 h-5 text-[#65676B] shrink-0" />
                      <span>{meta.hours}</span>
                    </div>
                  )}

                  {meta.location && (
                    <div className="flex items-center gap-3">
                      <MapPin className="w-5 h-5 text-[#65676B] shrink-0" />
                      <span>{meta.location}</span>
                    </div>
                  )}

                  {meta.email && (
                    <div className="flex items-center gap-3">
                      <Mail className="w-5 h-5 text-[#65676B] shrink-0" />
                      <a
                        href={`mailto:${meta.email}`}
                        className="text-[#1877F2] hover:underline break-all"
                      >
                        {meta.email}
                      </a>
                    </div>
                  )}

                  {meta.birthday && (
                    <div className="flex items-center gap-3">
                      <Cake className="w-5 h-5 text-[#65676B] shrink-0" />
                      <span>
                        Born <strong className="font-semibold">{meta.birthday}</strong>
                      </span>
                    </div>
                  )}

                  {!meta.rating &&
                    !meta.hours &&
                    !meta.location &&
                    !meta.email &&
                    !meta.birthday &&
                    meta.category && (
                      <div className="flex items-center gap-3">
                        <Briefcase className="w-5 h-5 text-[#65676B] shrink-0" />
                        <span>{meta.category} on SocialX</span>
                      </div>
                    )}

                  {isOwn && (
                    <button
                      type="button"
                      onClick={openAtGlanceEditor}
                      className="text-sm font-medium text-[#1877F2] hover:underline cursor-pointer"
                    >
                      + Edit details (rating, hours, location, email)
                    </button>
                  )}
                </div>
              </section>
            );
          })()}

          {/* Pinned Highlights Strip (managed via Profile Settings -> Add highlights) */}
          {(() => {
            if (profileSettings.highlightIds.length === 0) return null;
            const pinned = profileSettings.highlightIds
              .map((id) => {
                const photo = userPhotos.find((p) => p.id === id);
                if (photo) {
                  return {
                    id: photo.id,
                    label: photo.text?.trim() || 'Highlight',
                    thumb: photo.mediaURL,
                    onClick: () => onOpenPhoto?.(photo),
                  };
                }
                const reel = userReels.find((r) => r.id === id);
                if (reel) {
                  return {
                    id: reel.id,
                    label: reel.caption?.trim() || 'Reel',
                    thumb: reel.thumbnailURL || reel.mediaURL,
                    onClick: () => onSelectReel(reel.id),
                  };
                }
                return null;
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x));
            if (pinned.length === 0) return null;
            return (
              <section className="bg-white sm:rounded-2xl border border-[#E4E6EB] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-bold text-[#050505]">Highlights</h2>
                  {isOwn && (
                    <button
                      type="button"
                      onClick={() => setProfileSettingsOpen(true)}
                      className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                </div>
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
                  {pinned.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={h.onClick}
                      className="w-24 shrink-0 text-left space-y-1 cursor-pointer group"
                    >
                      <div className="aspect-[3/4] rounded-xl overflow-hidden bg-[#F0F2F5] border border-[#E4E6EB]">
                        <img
                          src={h.thumb}
                          alt={h.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                      <p className="text-[11px] font-medium text-[#050505] truncate">{h.label}</p>
                    </button>
                  ))}
                </div>
              </section>
            );
          })()}

          {/* Friends Preview Section */}
          {friendSuggestions.length > 0 && (
            <section className="bg-white sm:rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-bold text-[#050505]">Friends</h2>
                <button
                  type="button"
                  onClick={() => setTab('followers')}
                  className="text-[15px] font-medium text-[#1877F2] hover:underline cursor-pointer"
                >
                  See all
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {friendSuggestions.slice(0, 4).map((friend) => (
                  <button
                    key={friend.uid}
                    type="button"
                    onClick={() => onOpenProfile(friend.uid)}
                    className="flex flex-col items-center gap-1 text-center cursor-pointer group"
                  >
                    <Avatar
                      src={friend.photoURL}
                      name={friend.displayName}
                      size="lg"
                      className="ring-2 ring-[#E4E6EB] group-hover:ring-[#1877F2] transition-colors"
                    />
                    <span className="text-xs font-semibold text-[#050505] line-clamp-1 w-full">
                      {friend.displayName.split(' ')[0]}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Recent Reels & Posts combined in All */}
          {userReels.length > 0 && (
            <section className="bg-white sm:rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#050505] flex items-center gap-2">
                  <Film className="w-4.5 h-4.5 text-[#1877F2]" />
                  Reels
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('reels')}
                  className="text-sm font-medium text-[#1877F2] hover:underline cursor-pointer"
                >
                  See all
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {userReels.slice(0, 6).map((reel) => (
                  <button
                    key={reel.id}
                    type="button"
                    onClick={() => handleOpenReelWithView(reel)}
                    className="relative aspect-[3/4] rounded-[14px] overflow-hidden bg-[#111] cursor-pointer text-left"
                  >
                    {reel.thumbnailURL ? (
                      <img
                        src={reel.thumbnailURL}
                        alt={reel.caption || reel.authorName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : reel.mediaType === 'video' ? (
                      <video
                        src={reel.mediaURL}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={reel.mediaURL}
                        alt={reel.caption}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/55 text-white flex items-center justify-center">
                      <Play className="w-3 h-3 fill-white ml-0.5" />
                    </span>
                    <div className="absolute inset-x-0 bottom-0 pt-5 px-2.5 pb-2.5 bg-gradient-to-t from-black/72 to-transparent text-white text-[13px] font-semibold flex items-center gap-1.5 tabular-nums">
                      <Play className="w-3 h-3 fill-white shrink-0" />
                      <span>{formatCompactCount(getReelViews(reel))} views</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {userPosts.length > 0 ? (
            <div className="space-y-3">
              <div className="px-1 sm:px-0 flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#050505]">All posts</h2>
                <span className="text-xs text-[#65676B] tabular-nums">
                  {userPosts.length} {userPosts.length === 1 ? 'post' : 'posts'}
                </span>
              </div>
              {userPosts.map((post) => (
                <FeedPostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  authorProfile={profile}
                  hasStory={Boolean(activeStoryAuthorIds?.has(profile.uid))}
                  isOnline={isOwn || !profile.uid.startsWith('socialx-featured-')}
                  isLiked={likedPostIds.has(post.id)}
                  isSaved={savedPostIds.has(post.id)}
                  isFollowing={isFollowing}
                  showDismissButton={false}
                  onLike={onLikePost}
                  onComment={onCommentPost}
                  onShare={onSharePost}
                  onSave={onSavePost}
                  onFollow={onFollow}
                  onOpenProfile={onOpenProfile}
                  onOpenPhoto={onOpenPhoto}
                  onOpenVideoAsReel={(p) => onSelectReel(`vlog_reel_${p.id}`)}
                  onToggleVisibility={onTogglePostVisibility}
                  onDelete={onDeletePost}
                />
              ))}
            </div>
          ) : (
            userReels.length === 0 && (
              <div className="bg-white sm:rounded-2xl border border-[#E4E6EB] p-8 text-center">
                <p className="text-sm text-[#65676B] mb-4">
                  {isOwn ? 'Share your first Reel or post to get started.' : 'No posts or Reels yet.'}
                </p>
                {isOwn && (
                  <button
                    type="button"
                    onClick={() => onOpenUpload('reel')}
                    className="px-5 py-2.5 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-sm font-semibold cursor-pointer"
                  >
                    Create a Reel
                  </button>
                )}
              </div>
            )
          )}
        </div>
      )}

      {tab === 'reels' &&
        (userReels.length === 0 ? (
          <div className="bg-white sm:rounded-2xl border border-[#E4E6EB] p-8 text-center">
            <p className="text-sm text-[#65676B] mb-4">
              {isOwn ? 'You have not uploaded any Reels yet.' : 'No Reels uploaded yet.'}
            </p>
            {isOwn && (
              <button
                type="button"
                onClick={() => onOpenUpload('reel')}
                className="px-5 py-2.5 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-sm font-semibold cursor-pointer"
              >
                Upload your first Reel
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 px-1 sm:px-0">
            {userReels.map((reel) => {
              const filterCss = computeVideoFilterCss(
                reel.filterId,
                reel.brightness ?? 100,
                reel.contrast ?? 100,
                reel.saturation ?? 100
              );
              return (
                <button
                  key={reel.id}
                  type="button"
                  onClick={() => handleOpenReelWithView(reel)}
                  className="group relative aspect-[3/4] rounded-[14px] overflow-hidden bg-[#111] text-left cursor-pointer"
                >
                  {reel.thumbnailURL ? (
                    <img
                      src={reel.thumbnailURL}
                      alt={reel.caption || reel.authorName}
                      referrerPolicy="no-referrer"
                      style={{ filter: filterCss || undefined }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : reel.mediaType === 'video' ? (
                    <video
                      src={reel.mediaURL}
                      muted
                      playsInline
                      preload="metadata"
                      style={{ filter: filterCss || undefined }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={reel.mediaURL}
                      alt={reel.caption}
                      referrerPolicy="no-referrer"
                      style={{ filter: filterCss || undefined }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                  {reel.visibility !== 'public' && (
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/55 text-white text-[10px] font-semibold inline-flex items-center gap-1">
                      {reel.visibility === 'private' ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Users className="w-3 h-3" />
                      )}
                      {reel.visibility === 'private' ? 'Only me' : 'Friends'}
                    </span>
                  )}
                  <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/55 text-white flex items-center justify-center">
                    <Play className="w-3 h-3 fill-white ml-0.5" />
                  </span>
                  <div className="absolute inset-x-0 bottom-0 pt-5 px-2.5 pb-2.5 bg-gradient-to-t from-black/72 to-transparent text-white text-[13px] font-semibold flex items-center gap-1.5 tabular-nums">
                    <Play className="w-3 h-3 fill-white shrink-0" />
                    <span>{formatCompactCount(getReelViews(reel))} views</span>
                  </div>
                </button>
              );
            })}
          </div>
        ))}

      {tab === 'photos' &&
        (userPhotos.length === 0 ? (
          <div className="bg-white sm:rounded-2xl border border-[#E4E6EB] p-8 text-center">
            <p className="text-sm text-[#65676B] mb-4">No photos uploaded yet.</p>
            {isOwn && (
              <button
                type="button"
                onClick={() => onOpenUpload('post')}
                className="px-5 py-2.5 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-sm font-semibold cursor-pointer"
              >
                Upload a photo
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5 px-1 sm:px-0">
            {userPhotos.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenPhoto?.(p)}
                aria-label={`Open photo: ${p.text || 'Photo'}`}
                className="aspect-square rounded-xl overflow-hidden bg-[#F0F2F5] cursor-pointer group"
              >
                <img
                  src={p.mediaURL}
                  alt={p.text || 'Photo'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </button>
            ))}
          </div>
        ))}

      {tab === 'events' && (
        <div className="bg-white sm:rounded-2xl border border-[#E4E6EB] p-10 text-center space-y-2">
          <Calendar className="w-10 h-10 text-[#9AA0A6] mx-auto" />
          <h3 className="text-base font-bold text-[#050505]">No upcoming events</h3>
          <p className="text-sm text-[#65676B]">
            Creator live sessions and events shared by {profile.displayName.split(' ')[0]} will appear here.
          </p>
        </div>
      )}

      {(tab === 'followers' || tab === 'following') && (
        <div className="bg-white sm:rounded-2xl border border-[#E4E6EB] overflow-hidden shadow-xs">
          <div className="p-3 border-b border-[#E4E6EB] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F0F2F5] rounded-xl">
              <button
                type="button"
                onClick={() => setTab('followers')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                  tab === 'followers'
                    ? 'bg-white text-[#1877F2] shadow-xs'
                    : 'text-[#65676B] hover:text-[#050505]'
                }`}
              >
                Followers ({formatCompactCount(Math.max(0, profile.followersCount))})
              </button>
              <button
                type="button"
                onClick={() => setTab('following')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                  tab === 'following'
                    ? 'bg-white text-[#1877F2] shadow-xs'
                    : 'text-[#65676B] hover:text-[#050505]'
                }`}
              >
                Following ({formatCompactCount(Math.max(0, profile.followingCount))})
              </button>
            </div>
            <span className="text-xs text-[#65676B] pr-1">Latest first</span>
          </div>

          {tab === 'followers' ? (
            followersList.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#65676B]">
                {profile.followersCount > 0
                  ? 'New followers will appear here as they follow this creator.'
                  : 'No followers yet.'}
              </div>
            ) : (
              <div className="divide-y divide-[#F0F2F5]">
                {followersList.map((f) => {
                  const isMe = currentUser?.uid === f.followerId;
                  const iFollowBack = followingIds.has(f.followerId);
                  return (
                    <div
                      key={f.followerId}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(f.followerId)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <Avatar src={f.followerPhotoURL} name={f.followerName} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#050505] truncate">
                            {f.followerName}
                          </p>
                          <p className="text-xs text-[#65676B] truncate">
                            @{f.followerUsername}
                            <span aria-hidden="true" className="mx-1">
                              ·
                            </span>
                            {formatRelativeTime(f.createdAt)}
                          </p>
                        </div>
                      </button>
                      {!isMe && (
                        <button
                          type="button"
                          onClick={() => onFollow(f.followerId)}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                            iFollowBack
                              ? 'bg-[#F0F2F5] text-[#050505] hover:bg-red-50 hover:text-red-600'
                              : 'bg-[#0866FF] text-white hover:bg-[#0657D8]'
                          }`}
                        >
                          {iFollowBack ? 'Following' : 'Follow'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : !isOwn ? (
            <div className="p-8 text-center text-sm text-[#65676B]">
              {profile.displayName} is following{' '}
              <strong className="text-[#050505] tabular-nums">
                {formatCompactCount(Math.max(0, profile.followingCount))}
              </strong>{' '}
              {profile.followingCount === 1 ? 'creator' : 'creators'}.
            </div>
          ) : (
            (() => {
              const myFollowingUsers = allUsers.filter((u) => followingIds.has(u.uid));
              if (myFollowingUsers.length === 0) {
                return (
                  <div className="p-8 text-center text-sm text-[#65676B]">
                    You are not following anyone yet. Tap Follow on any Reel to connect with creators.
                  </div>
                );
              }
              return (
                <div className="divide-y divide-[#F0F2F5]">
                  {myFollowingUsers.map((u) => (
                    <div
                      key={u.uid}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(u.uid)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <Avatar src={u.photoURL} name={u.displayName} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#050505] truncate">
                            {u.displayName}
                          </p>
                          <p className="text-xs text-[#65676B] truncate">
                            @{u.username}
                            <span aria-hidden="true" className="mx-1">
                              ·
                            </span>
                            {formatCompactCount(Math.max(0, u.followersCount))} followers
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onFollow(u.uid)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 bg-[#F0F2F5] text-[#050505] hover:bg-red-50 hover:text-red-600 cursor-pointer transition-colors"
                      >
                        Unfollow
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* Thought Note Modal */}
      {thoughtOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={saveThought}
            className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl border border-[#E4E6EB] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#050505]">Current vibe</h3>
              <button
                type="button"
                onClick={() => setThoughtOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
            <input
              type="text"
              maxLength={60}
              value={thoughtDraft}
              onChange={(e) => setThoughtDraft(e.target.value)}
              placeholder="What's your current vibe?"
              autoFocus
              className="w-full h-11 rounded-2xl bg-[#F0F2F5] px-4 text-sm text-[#050505] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
            />
            <div className="flex gap-2">
              {meta.thought && (
                <button
                  type="button"
                  onClick={() => {
                    const nextMeta = { ...meta, thought: '' };
                    setMeta(nextMeta);
                    writeProfileMeta(profile.uid, nextMeta);
                    setThoughtOpen(false);
                  }}
                  className="h-10 px-4 rounded-xl bg-[#F0F2F5] text-sm font-semibold text-[#050505] cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                className="flex-1 h-10 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-sm font-semibold cursor-pointer"
              >
                Share vibe
              </button>
            </div>
          </form>
        </div>
      )}

      {/* At a Glance Editor Modal */}
      {atGlanceOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={saveAtGlance}
            className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl border border-[#E4E6EB] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#050505]">At a glance</h3>
              <button
                type="button"
                onClick={() => setAtGlanceOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-0.5">
              <div>
                <label className="block text-xs font-semibold text-[#65676B] mb-1">
                  Creator category
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={categoryDraft}
                  onChange={(e) => setCategoryDraft(e.target.value)}
                  placeholder="Digital creator"
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#65676B] mb-1">
                  Rating / recommendations
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={ratingDraft}
                  onChange={(e) => setRatingDraft(e.target.value)}
                  placeholder="e.g. 96% recommend (24 reviews)"
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#65676B] mb-1">
                  Hours / status
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={hoursDraft}
                  onChange={(e) => setHoursDraft(e.target.value)}
                  placeholder="e.g. Open now · 9 AM – 8 PM"
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#65676B] mb-1">
                  Location
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={locationDraft}
                  onChange={(e) => setLocationDraft(e.target.value)}
                  placeholder="e.g. Dhaka, Bangladesh"
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#65676B] mb-1">
                  Contact email (optional)
                </label>
                <input
                  type="email"
                  maxLength={80}
                  value={emailDraft}
                  onChange={(e) => setEmailDraft(e.target.value)}
                  placeholder="e.g. hello@creator.com"
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#65676B] mb-1">
                  Birthday
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={birthdayDraft}
                  onChange={(e) => setBirthdayDraft(e.target.value)}
                  placeholder="e.g. 2 February 2000"
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-sm font-semibold cursor-pointer"
            >
              Save details
            </button>
          </form>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl border border-[#E4E6EB]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E6EB]">
              <h3 className="text-base font-bold text-[#050505]">Edit profile</h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveProfile(e)} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Display name
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.displayName}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Username</label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.usernameMax}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Bio</label>
                <textarea
                  rows={3}
                  maxLength={LIMITS.bio}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-xl bg-[#F0F2F5] px-3.5 py-2.5 text-sm text-[#050505] resize-none focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Profile picture URL (or tap camera on profile)
                </label>
                <input
                  type="url"
                  maxLength={LIMITS.profileUrl}
                  value={photoURL}
                  onChange={(e) => setPhotoURL(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[#334155]">
                    Cover banner
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingField === 'cover' || coverRemoving}
                      onClick={() => coverInputRef.current?.click()}
                      className="text-xs font-semibold text-[#0866FF] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload photo
                    </button>
                    {hasCustomCover && (
                      <button
                        type="button"
                        disabled={uploadingField === 'cover' || coverRemoving}
                        onClick={() => void handleRemoveCoverBanner()}
                        className="text-xs font-semibold text-red-600 hover:underline cursor-pointer disabled:opacity-60"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div className="relative h-28 w-full rounded-2xl overflow-hidden bg-gradient-to-br from-[#1877F2] via-[#2563EB] to-[#0F172A] border border-[#E4E6EB] mb-2">
                  {(coverURL || DEFAULT_COVER_URL) && (
                    <img
                      src={coverURL || DEFAULT_COVER_URL}
                      alt="Cover banner preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    disabled={uploadingField === 'cover' || coverRemoving}
                    onClick={() => coverInputRef.current?.click()}
                    aria-label="Change cover banner"
                    className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white/95 hover:bg-white text-[#050505] flex items-center justify-center shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {uploadingField === 'cover' || coverRemoving ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#0866FF]" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <input
                  type="url"
                  maxLength={LIMITS.profileUrl}
                  value={coverURL}
                  onChange={(e) => setCoverURL(e.target.value)}
                  placeholder="https://... (optional direct URL)"
                  className="w-full h-10 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save profile'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Cover Banner Options Bottom Sheet */}
      {coverActionsOpen && isOwn && (
        <div
          className="fixed inset-0 z-[70] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCoverActionsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Cover banner options"
            className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-4 pb-6 sm:pb-4 space-y-2 shadow-2xl"
          >
            <div className="w-10 h-1 rounded-full bg-[#D8DADF] mx-auto mb-2 sm:hidden" />
            <div className="flex items-center justify-between px-1 pb-1">
              <h3 className="text-[16px] font-bold text-[#050505]">Cover banner</h3>
              <button
                type="button"
                onClick={() => setCoverActionsOpen(false)}
                aria-label="Close options"
                className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setCoverActionsOpen(false);
                coverInputRef.current?.click();
              }}
              className="w-full h-12 px-3.5 rounded-2xl hover:bg-[#F0F2F5] flex items-center gap-3.5 text-left text-[15px] font-semibold text-[#050505] cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#E7F3FF] text-[#0866FF] flex items-center justify-center shrink-0">
                <ImagePlus className="w-5 h-5" />
              </span>
              Upload photo
            </button>

            <button
              type="button"
              onClick={() => {
                setCoverActionsOpen(false);
                setCoverViewerOpen(true);
              }}
              className="w-full h-12 px-3.5 rounded-2xl hover:bg-[#F0F2F5] flex items-center gap-3.5 text-left text-[15px] font-semibold text-[#050505] cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#F0F2F5] text-[#050505] flex items-center justify-center shrink-0">
                <Eye className="w-5 h-5" />
              </span>
              View cover photo
            </button>

            {hasCustomCover && (
              <button
                type="button"
                disabled={coverRemoving}
                onClick={() => void handleRemoveCoverBanner()}
                className="w-full h-12 px-3.5 rounded-2xl hover:bg-red-50 disabled:opacity-60 flex items-center gap-3.5 text-left text-[15px] font-semibold text-red-600 cursor-pointer"
              >
                <span className="w-9 h-9 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  {coverRemoving ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Trash2 className="w-5 h-5" />
                  )}
                </span>
                Remove banner
              </button>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Cover Photo Lightbox */}
      {coverViewerOpen && activeCoverSrc && (
        <div
          className="fixed inset-0 z-[80] bg-black flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Cover photo viewer"
        >
          <div className="h-14 px-3 flex items-center justify-between text-white shrink-0">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold truncate">{profile.displayName}</p>
              <p className="text-[12px] text-white/70">Cover photo</p>
            </div>
            <div className="flex items-center gap-1.5">
              {isOwn && (
                <button
                  type="button"
                  onClick={() => {
                    setCoverViewerOpen(false);
                    coverInputRef.current?.click();
                  }}
                  className="h-9 px-3 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Edit
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCoverViewerOpen(false);
                  setCoverLightboxZoomed(false);
                }}
                aria-label="Close cover photo"
                className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          <div
            onClick={() => setCoverLightboxZoomed((z) => !z)}
            className="flex-1 flex items-center justify-center overflow-auto p-3 cursor-zoom-in"
          >
            <img
              src={activeCoverSrc}
              alt={`${profile.displayName} cover banner`}
              referrerPolicy="no-referrer"
              className={`max-w-full max-h-full object-contain transition-transform duration-200 select-none ${
                coverLightboxZoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
              }`}
            />
          </div>
        </div>
      )}

      {/* Cover Banner Crop-Fit & Preview Modal */}
      <CoverBannerCropModal
        open={Boolean(coverCropFile)}
        file={coverCropFile}
        uploading={uploadingField === 'cover'}
        uploadProgress={coverUploadProgress}
        error={coverCropError}
        onCancel={() => {
          if (uploadingField === 'cover') return;
          setCoverCropFile(null);
          setCoverCropError(null);
          setCoverUploadProgress(0);
        }}
        onSave={(croppedFile) => void handleSaveCroppedCover(croppedFile)}
      />

      {/* Facebook-style Profile Settings Screen (Profile settings, Sharing, Privacy) */}
      {isOwnAccount && (
        <ProfileSettingsModal
          open={profileSettingsOpen}
          profile={profile}
          settings={profileSettings}
          posts={posts.filter((p) => p.authorId === profile.uid)}
          reels={reels.filter((r) => r.authorId === profile.uid)}
          onClose={() => setProfileSettingsOpen(false)}
          onUpdateSettings={handleUpdateProfileSettings}
          onTriggerSearch={() => setSearchOpen(true)}
          onCopyProfileLink={handleCopyProfileLink}
          onInvitePeople={handleInvitePeople}
          onShareProfile={() => onShareProfile?.(profile)}
          onEnterViewAs={() => setViewAsPublic(true)}
          onOpenDashboard={onOpenDashboard}
          onOpenPermissions={onOpenPermissions}
          onOpenAccountSettings={onOpenSettings}
          onOpenPaymentAccount={onOpenPaymentAccount}
          onSignOut={onSignOut}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
