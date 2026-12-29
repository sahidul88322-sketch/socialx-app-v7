import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  ImagePlus,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import { updateUserProfile } from '../lib/socialxService';
import { uploadImageToCloudinary } from '../lib/cloudinary';
import {
  LIMITS,
  USERNAME_PATTERN,
  classifyMediaFile,
  isValidSafeUrl,
} from '../lib/validation';
import { Avatar } from './Avatar';

type SettingsView =
  | 'hub'
  | 'name'
  | 'review-name'
  | 'other-names'
  | 'username'
  | 'photo'
  | 'avatar';

interface OtherNameEntry {
  id: string;
  name: string;
  type: 'Nickname' | 'Maiden name' | 'Alternate spelling' | 'Other';
}

interface SettingsMeta {
  otherNames: OtherNameEntry[];
  lastNameChangeAt?: number;
  avatarFrame?: string;
}

const AVATAR_FRAMES = [
  { id: 'default', label: 'Classic', ring: '' },
  { id: 'blue', label: 'SocialX Blue', ring: 'ring-4 ring-[#0064E0] ring-offset-2 ring-offset-white' },
  { id: 'ocean', label: 'Ocean', ring: 'ring-4 ring-[#0EA5E9] ring-offset-2 ring-offset-white' },
  { id: 'sunset', label: 'Sunset', ring: 'ring-4 ring-[#F97316] ring-offset-2 ring-offset-white' },
  { id: 'rose', label: 'Rose', ring: 'ring-4 ring-[#E11D48] ring-offset-2 ring-offset-white' },
  { id: 'emerald', label: 'Emerald', ring: 'ring-4 ring-[#10B981] ring-offset-2 ring-offset-white' },
  { id: 'violet', label: 'Violet', ring: 'ring-4 ring-[#7C3AED] ring-offset-2 ring-offset-white' },
] as const;

const OTHER_NAME_TYPES: OtherNameEntry['type'][] = [
  'Nickname',
  'Alternate spelling',
  'Maiden name',
  'Other',
];

function getMetaKey(uid: string): string {
  return `socialx_settings_meta_${uid}`;
}

function readSettingsMeta(uid: string): SettingsMeta {
  try {
    const raw = localStorage.getItem(getMetaKey(uid));
    if (!raw) return { otherNames: [] };
    const parsed = JSON.parse(raw) as Partial<SettingsMeta>;
    return {
      otherNames: Array.isArray(parsed.otherNames) ? parsed.otherNames : [],
      lastNameChangeAt:
        typeof parsed.lastNameChangeAt === 'number' ? parsed.lastNameChangeAt : undefined,
      avatarFrame: typeof parsed.avatarFrame === 'string' ? parsed.avatarFrame : 'default',
    };
  } catch {
    return { otherNames: [] };
  }
}

function writeSettingsMeta(uid: string, meta: SettingsMeta): void {
  try {
    localStorage.setItem(getMetaKey(uid), JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

function splitDisplayName(displayName: string): {
  first: string;
  middle: string;
  surname: string;
} {
  const parts = (displayName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', middle: '', surname: '' };
  if (parts.length === 1) return { first: parts[0], middle: '', surname: '' };
  if (parts.length === 2) return { first: parts[0], middle: '', surname: parts[1] };
  return {
    first: parts[0],
    middle: parts.slice(1, -1).join(' '),
    surname: parts[parts.length - 1],
  };
}

function combineName(first: string, middle: string, surname: string): string {
  return [first.trim(), middle.trim(), surname.trim()].filter(Boolean).join(' ').slice(0, LIMITS.displayName);
}

interface AccountSettingsModalProps {
  open: boolean;
  currentUser: PublicUser | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onProfileUpdated: (next: PublicUser) => void;
  onNotify: (msg: string) => void;
  onOpenPermissions?: () => void;
}

export function AccountSettingsModal({
  open,
  currentUser,
  onClose,
  onRequireAuth,
  onProfileUpdated,
  onNotify,
  onOpenPermissions,
}: AccountSettingsModalProps) {
  const [view, setView] = useState<SettingsView>('hub');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Name editor state
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [surname, setSurname] = useState('');
  const [focusedNameField, setFocusedNameField] = useState<'first' | 'middle' | 'surname' | null>(null);
  const [showLearnMore, setShowLearnMore] = useState(false);
  const [selectedNameOption, setSelectedNameOption] = useState('');

  // Local metadata (other names, last name change date, avatar frame)
  const [meta, setMeta] = useState<SettingsMeta>({ otherNames: [], avatarFrame: 'default' });
  const [newOtherName, setNewOtherName] = useState('');
  const [newOtherType, setNewOtherType] = useState<OtherNameEntry['type']>('Nickname');

  // Username state
  const [usernameInput, setUsernameInput] = useState('');

  // Photo & Avatar state
  const [photoInput, setPhotoInput] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoProgress, setPhotoProgress] = useState(0);
  const [avatarFrameDraft, setAvatarFrameDraft] = useState('default');
  const photoFileRef = useRef<HTMLInputElement | null>(null);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || !currentUser) return;
    setView('hub');
    setError(null);
    setShowLearnMore(false);
    const parts = splitDisplayName(currentUser.displayName);
    setFirstName(parts.first);
    setMiddleName(parts.middle);
    setSurname(parts.surname);
    setUsernameInput(currentUser.username || '');
    setPhotoInput(currentUser.photoURL || '');
    setPhotoUploading(false);
    setPhotoProgress(0);
    const loadedMeta = readSettingsMeta(currentUser.uid);
    setMeta(loadedMeta);
    setAvatarFrameDraft(loadedMeta.avatarFrame || 'default');
  }, [open, currentUser]);

  const initialParts = useMemo(
    () => splitDisplayName(currentUser?.displayName || ''),
    [currentUser?.displayName]
  );

  const combinedDraftName = useMemo(
    () => combineName(firstName, middleName, surname),
    [firstName, middleName, surname]
  );

  const nameChanged = useMemo(() => {
    if (!currentUser) return false;
    const changed =
      firstName.trim() !== initialParts.first ||
      middleName.trim() !== initialParts.middle ||
      surname.trim() !== initialParts.surname;
    return changed && firstName.trim().length > 0;
  }, [currentUser, firstName, middleName, surname, initialParts]);

  const nameFormatOptions = useMemo(() => {
    const f = firstName.trim();
    const m = middleName.trim();
    const s = surname.trim();
    const list: string[] = [];
    if (f && m && s) {
      list.push(combineName(f, m, s));
      list.push(combineName(s, '', `${f} ${m}`));
      list.push(combineName(f, '', s));
    } else if (f && s) {
      list.push(combineName(f, '', s));
      list.push(combineName(s, '', f));
    } else if (combinedDraftName) {
      list.push(combinedDraftName);
    }
    return Array.from(new Set(list));
  }, [firstName, middleName, surname, combinedDraftName]);

  const normalizedUsername = usernameInput.trim().toLowerCase();
  const isUsernameValid =
    normalizedUsername.length >= LIMITS.usernameMin &&
    normalizedUsername.length <= LIMITS.usernameMax &&
    USERNAME_PATTERN.test(normalizedUsername);
  const usernameChanged = Boolean(
    currentUser &&
      isUsernameValid &&
      normalizedUsername !== (currentUser.username || '').toLowerCase()
  );

  const isPhotoUrlValid = isValidSafeUrl(photoInput, true);
  const photoChanged = Boolean(
    currentUser &&
      isPhotoUrlValid &&
      photoInput.trim() !== (currentUser.photoURL || '').trim()
  );

  const currentFrameObj =
    AVATAR_FRAMES.find((f) => f.id === (meta.avatarFrame || 'default')) || AVATAR_FRAMES[0];
  const draftFrameObj =
    AVATAR_FRAMES.find((f) => f.id === avatarFrameDraft) || AVATAR_FRAMES[0];

  if (!open) return null;

  function handleBack() {
    setError(null);
    if (view === 'hub') {
      onClose();
    } else if (view === 'review-name' || view === 'other-names') {
      setView('name');
    } else {
      setView('hub');
    }
  }

  function handleOpenReviewName() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!firstName.trim()) {
      setError('Please enter your first name.');
      return;
    }
    setError(null);
    setSelectedNameOption(nameFormatOptions[0] || combinedDraftName);
    setView('review-name');
  }

  async function persistProfileUpdate(
    patch: Partial<Pick<PublicUser, 'displayName' | 'username' | 'photoURL'>>,
    successMessage: string,
    extraMeta?: Partial<SettingsMeta>
  ) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const nextDisplayName = (patch.displayName ?? currentUser.displayName).trim().slice(0, LIMITS.displayName);
      const nextUsername = (patch.username ?? currentUser.username).trim().toLowerCase();
      const nextPhotoURL = (patch.photoURL ?? currentUser.photoURL).trim();

      await updateUserProfile(currentUser.uid, {
        displayName: nextDisplayName,
        username: nextUsername,
        bio: currentUser.bio || '',
        photoURL: nextPhotoURL,
        coverURL: currentUser.coverURL || '',
      });

      const nextUser: PublicUser = {
        ...currentUser,
        displayName: nextDisplayName,
        username: nextUsername,
        photoURL: nextPhotoURL,
      };
      onProfileUpdated(nextUser);

      if (extraMeta) {
        const updatedMeta: SettingsMeta = { ...meta, ...extraMeta };
        setMeta(updatedMeta);
        writeSettingsMeta(currentUser.uid, updatedMeta);
      }

      onNotify(successMessage);
      setView('hub');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not save your changes. Please try again.';
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveName() {
    const finalName = (selectedNameOption || combinedDraftName).trim();
    if (!finalName) {
      setError('Name cannot be empty.');
      return;
    }
    await persistProfileUpdate(
      { displayName: finalName },
      'Name updated successfully',
      { lastNameChangeAt: Date.now() }
    );
  }

  function handleAddOtherName() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const clean = newOtherName.trim().slice(0, 40);
    if (!clean) {
      setError('Enter a nickname or alternate name first.');
      return;
    }
    setError(null);
    const entry: OtherNameEntry = {
      id: `on_${Date.now()}`,
      name: clean,
      type: newOtherType,
    };
    const nextMeta: SettingsMeta = {
      ...meta,
      otherNames: [...meta.otherNames, entry],
    };
    setMeta(nextMeta);
    writeSettingsMeta(currentUser.uid, nextMeta);
    setNewOtherName('');
    onNotify('Other name added');
  }

  function handleRemoveOtherName(id: string) {
    if (!currentUser) return;
    const nextMeta: SettingsMeta = {
      ...meta,
      otherNames: meta.otherNames.filter((item) => item.id !== id),
    };
    setMeta(nextMeta);
    writeSettingsMeta(currentUser.uid, nextMeta);
    onNotify('Other name removed');
  }

  async function handleSaveUsername() {
    if (!isUsernameValid) {
      setError('Username must be 3–30 characters using only letters, numbers, dots, or underscores.');
      return;
    }
    await persistProfileUpdate({ username: normalizedUsername }, 'Username updated successfully');
  }

  async function handleUploadImage(file: File) {
    const kind = classifyMediaFile(file);
    if (kind !== 'image') {
      setError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Please select an image smaller than 10 MB.');
      return;
    }
    setError(null);
    setPhotoUploading(true);
    setPhotoProgress(5);
    try {
      const result = await uploadImageToCloudinary(file, (pct) => {
        setPhotoProgress(pct);
      });
      setPhotoInput(result.secure_url);
      onNotify('Image uploaded — tap Save to update your profile');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to upload image. Please try again.'
      );
    } finally {
      setPhotoUploading(false);
    }
  }

  async function handleSavePhoto() {
    if (!isPhotoUrlValid) {
      setError('Please use a valid https:// image link or upload from gallery.');
      return;
    }
    await persistProfileUpdate({ photoURL: photoInput.trim() }, 'Profile picture updated');
  }

  function handleSaveAvatarFrame() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const nextMeta: SettingsMeta = { ...meta, avatarFrame: avatarFrameDraft };
    setMeta(nextMeta);
    writeSettingsMeta(currentUser.uid, nextMeta);
    if (photoInput.trim() !== (currentUser.photoURL || '').trim() && isPhotoUrlValid) {
      void persistProfileUpdate({ photoURL: photoInput.trim() }, 'Avatar updated', {
        avatarFrame: avatarFrameDraft,
      });
      return;
    }
    onNotify('Avatar style saved');
    setView('hub');
  }

  const lastNameChangeLabel = meta.lastNameChangeAt
    ? new Date(meta.lastNameChangeAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/35 sm:flex sm:items-center sm:justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Profile settings"
    >
      <div className="relative h-full w-full sm:h-auto sm:max-h-[90vh] sm:max-w-[460px] bg-white sm:rounded-[28px] rounded-t-[24px] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="px-4 pt-4 pb-2 flex items-center shrink-0">
          <button
            type="button"
            onClick={handleBack}
            disabled={saving || photoUploading}
            aria-label="Back"
            className="w-10 h-10 -ml-2 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] transition-colors cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-6 h-6 stroke-[2]" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 pb-6">
          {!currentUser ? (
            <div className="py-12 text-center space-y-4">
              <div className="w-20 h-20 mx-auto rounded-full bg-[#EAF2FE] text-[#0064E0] flex items-center justify-center font-bold text-2xl">
                SX
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-[#050505]">Sign in to edit settings</h2>
                <p className="text-sm text-[#65676B]">
                  Manage your SocialX name, username, profile picture, and avatar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireAuth();
                }}
                className="w-full h-12 rounded-full bg-[#0064E0] hover:bg-[#0055C4] text-white text-[15px] font-semibold cursor-pointer"
              >
                Sign in with Google
              </button>
            </div>
          ) : view === 'hub' ? (
            /* SCREENSHOT 1: Profile Settings Hub */
            <div className="pt-2 space-y-6">
              <div className="flex flex-col items-center text-center gap-2">
                <div className="relative">
                  <Avatar
                    key={currentUser.photoURL || 'hub-avatar'}
                    src={currentUser.photoURL}
                    name={currentUser.displayName}
                    size="xl"
                    className={currentFrameObj.ring}
                  />
                </div>
                <div className="pt-1">
                  <h2 className="text-[20px] font-semibold text-[#050505] leading-snug">
                    {currentUser.displayName}
                  </h2>
                  <p className="text-[15px] text-[#65676B]">SocialX</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#D8DCE3] divide-y divide-[#E4E6EB] overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    const p = splitDisplayName(currentUser.displayName);
                    setFirstName(p.first);
                    setMiddleName(p.middle);
                    setSurname(p.surname);
                    setError(null);
                    setShowLearnMore(false);
                    setView('name');
                  }}
                  className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                >
                  <span className="text-[16px] font-medium text-[#050505]">Name</span>
                  <ChevronRight className="w-5 h-5 text-[#65676B]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setUsernameInput(currentUser.username || '');
                    setError(null);
                    setView('username');
                  }}
                  className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                >
                  <span className="text-[16px] font-medium text-[#050505]">Username</span>
                  <ChevronRight className="w-5 h-5 text-[#65676B]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPhotoInput(currentUser.photoURL || '');
                    setError(null);
                    setView('photo');
                  }}
                  className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                >
                  <span className="text-[16px] font-medium text-[#050505]">Profile picture</span>
                  <ChevronRight className="w-5 h-5 text-[#65676B]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPhotoInput(currentUser.photoURL || '');
                    setAvatarFrameDraft(meta.avatarFrame || 'default');
                    setError(null);
                    setView('avatar');
                  }}
                  className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                >
                  <span className="text-[16px] font-medium text-[#050505]">Avatar</span>
                  <ChevronRight className="w-5 h-5 text-[#65676B]" />
                </button>

                {onOpenPermissions && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPermissions();
                    }}
                    className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-[16px] font-medium text-[#050505]">
                      <ShieldCheck className="w-5 h-5 text-[#1877F2]" />
                      App permissions
                    </span>
                    <ChevronRight className="w-5 h-5 text-[#65676B]" />
                  </button>
                )}
              </div>
            </div>
          ) : view === 'name' ? (
            /* SCREENSHOTS 2 & 3: Name Editor */
            <div className="space-y-5">
              <h1 className="text-[26px] font-bold text-[#050505] tracking-tight pt-1">Name</h1>

              <div className="bg-white rounded-2xl border border-[#D8DCE3] divide-y divide-[#E4E6EB] overflow-hidden">
                {/* First name */}
                <div className="relative px-4 py-3 min-h-[64px] flex flex-col justify-center">
                  <label
                    htmlFor="sx-first-name"
                    className={`transition-all ${
                      firstName || focusedNameField === 'first'
                        ? 'text-[13px] text-[#65676B] leading-tight'
                        : 'sr-only'
                    }`}
                  >
                    First name
                  </label>
                  <input
                    id="sx-first-name"
                    type="text"
                    value={firstName}
                    maxLength={LIMITS.displayName}
                    placeholder="First name"
                    onFocus={() => setFocusedNameField('first')}
                    onBlur={() => setFocusedNameField((prev) => (prev === 'first' ? null : prev))}
                    onChange={(e) => {
                      setFirstName(e.target.value);
                      setError(null);
                    }}
                    className="w-full bg-transparent pr-8 text-[16px] text-[#050505] placeholder:text-[#65676B] focus:outline-none"
                  />
                  {firstName && (focusedNameField === 'first' || firstName !== initialParts.first) && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setFirstName('')}
                      aria-label="Clear first name"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#3B4048] cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>

                {/* Middle name */}
                <div className="relative px-4 py-3 min-h-[64px] flex flex-col justify-center">
                  <label
                    htmlFor="sx-middle-name"
                    className={`transition-all ${
                      middleName || focusedNameField === 'middle'
                        ? 'text-[13px] text-[#65676B] leading-tight'
                        : 'sr-only'
                    }`}
                  >
                    Middle name
                  </label>
                  <input
                    id="sx-middle-name"
                    type="text"
                    value={middleName}
                    maxLength={LIMITS.displayName}
                    placeholder="Middle name"
                    onFocus={() => setFocusedNameField('middle')}
                    onBlur={() => setFocusedNameField((prev) => (prev === 'middle' ? null : prev))}
                    onChange={(e) => {
                      setMiddleName(e.target.value);
                      setError(null);
                    }}
                    className="w-full bg-transparent pr-8 text-[16px] text-[#050505] placeholder:text-[#65676B] focus:outline-none"
                  />
                  {middleName && (focusedNameField === 'middle' || middleName !== initialParts.middle) && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setMiddleName('')}
                      aria-label="Clear middle name"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#3B4048] cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>

                {/* Surname */}
                <div className="relative px-4 py-3 min-h-[64px] flex flex-col justify-center">
                  <label
                    htmlFor="sx-surname"
                    className={`transition-all ${
                      surname || focusedNameField === 'surname'
                        ? 'text-[13px] text-[#65676B] leading-tight'
                        : 'sr-only'
                    }`}
                  >
                    Surname
                  </label>
                  <input
                    id="sx-surname"
                    type="text"
                    value={surname}
                    maxLength={LIMITS.displayName}
                    placeholder="Surname"
                    onFocus={() => setFocusedNameField('surname')}
                    onBlur={() => setFocusedNameField((prev) => (prev === 'surname' ? null : prev))}
                    onChange={(e) => {
                      setSurname(e.target.value);
                      setError(null);
                    }}
                    className="w-full bg-transparent pr-8 text-[16px] text-[#050505] placeholder:text-[#65676B] focus:outline-none"
                  />
                  {surname && (focusedNameField === 'surname' || surname !== initialParts.surname) && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setSurname('')}
                      aria-label="Clear surname"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#3B4048] cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-[14.5px] leading-[1.45] text-[#4E555F]">
                If you change your name, you can&apos;t change it again for 60 days. Don&apos;t add
                any unusual capitalisation, punctuation, characters or random words.{' '}
                <button
                  type="button"
                  onClick={() => setShowLearnMore((s) => !s)}
                  className="text-[#0064E0] font-semibold hover:underline cursor-pointer"
                >
                  Learn more
                </button>
              </p>

              {showLearnMore && (
                <div className="rounded-2xl bg-[#F0F4FA] border border-[#D4E2F6] p-3.5 text-[13px] text-[#334155] space-y-1.5">
                  <p className="font-semibold text-[#050505]">SocialX Name Guidelines</p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Use the name you go by in everyday life.</li>
                    <li>Avoid symbols, numbers, repeated letters, or titles.</li>
                    <li>
                      You can always add a nickname or alternate name under{' '}
                      <span className="font-medium">Other names</span>.
                    </li>
                  </ul>
                  {lastNameChangeLabel && (
                    <p className="pt-1 text-[12px] text-[#65676B]">
                      Last updated on {lastNameChangeLabel}.
                    </p>
                  )}
                </div>
              )}

              {error && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}

              {/* Other names section */}
              <div className="pt-2 space-y-2.5">
                <h2 className="text-[19px] font-bold text-[#050505]">Other names</h2>
                <p className="text-[14.5px] leading-[1.45] text-[#4E555F]">
                  Other names are always public and help people find you on SocialX.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setView('other-names');
                  }}
                  className="w-full px-4 py-4 rounded-2xl border border-[#D8DCE3] bg-white hover:bg-[#F7F8FA] flex items-center justify-between text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="text-[16px] font-medium text-[#050505] block">
                      Manage other names
                    </span>
                    {meta.otherNames.length > 0 && (
                      <span className="text-xs text-[#65676B] block truncate mt-0.5">
                        {meta.otherNames.map((n) => n.name).join(', ')}
                      </span>
                    )}
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
                </button>
              </div>
            </div>
          ) : view === 'review-name' ? (
            /* Confirm / Preview New Name */
            <div className="space-y-5">
              <div className="space-y-1.5 pt-1">
                <h1 className="text-[24px] font-bold text-[#050505] tracking-tight">
                  Preview your new name
                </h1>
                <p className="text-[14.5px] text-[#4E555F]">
                  Choose how your name will appear on your SocialX profile.
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#D8DCE3] divide-y divide-[#E4E6EB] overflow-hidden">
                {nameFormatOptions.map((option) => {
                  const selected = selectedNameOption === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setSelectedNameOption(option)}
                      className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <span className="text-[16px] font-medium text-[#050505]">{option}</span>
                      <span
                        className={`w-5.5 h-5.5 rounded-full border-2 flex items-center justify-center ${
                          selected
                            ? 'border-[#0064E0] bg-[#0064E0] text-white'
                            : 'border-[#8D949E]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-[#F0F4FA] border border-[#D4E2F6] p-3.5 text-[13.5px] text-[#334155] leading-relaxed">
                <span className="font-semibold text-[#050505]">Please note:</span> You won&apos;t
                be able to change your name again within 60 days on standard SocialX accounts.
              </div>

              {error && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}
            </div>
          ) : view === 'other-names' ? (
            /* Manage Other Names */
            <div className="space-y-5">
              <div className="space-y-1.5 pt-1">
                <h1 className="text-[24px] font-bold text-[#050505] tracking-tight">Other names</h1>
                <p className="text-[14.5px] text-[#4E555F]">
                  Add a nickname, maiden name, or alternate spelling to help friends find you.
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#D8DCE3] divide-y divide-[#E4E6EB] overflow-hidden">
                <div className="px-4 py-3">
                  <label htmlFor="sx-other-type" className="text-[12px] text-[#65676B] block mb-1">
                    Name type
                  </label>
                  <select
                    id="sx-other-type"
                    value={newOtherType}
                    onChange={(e) => setNewOtherType(e.target.value as OtherNameEntry['type'])}
                    className="w-full bg-transparent text-[15px] font-medium text-[#050505] focus:outline-none cursor-pointer"
                  >
                    {OTHER_NAME_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="px-4 py-3">
                  <label htmlFor="sx-other-name" className="text-[12px] text-[#65676B] block mb-1">
                    Name
                  </label>
                  <input
                    id="sx-other-name"
                    type="text"
                    value={newOtherName}
                    maxLength={40}
                    placeholder="What is your other name?"
                    onChange={(e) => {
                      setNewOtherName(e.target.value);
                      setError(null);
                    }}
                    className="w-full bg-transparent text-[16px] text-[#050505] placeholder:text-[#65676B] focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={handleAddOtherName}
                className="w-full h-11 rounded-full bg-[#EAF2FE] hover:bg-[#DCE9FD] text-[#0064E0] text-[15px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4.5 h-4.5" />
                Add other name
              </button>

              {meta.otherNames.length > 0 && (
                <div className="space-y-2 pt-1">
                  <h3 className="text-sm font-semibold text-[#65676B] px-1">Saved other names</h3>
                  <div className="rounded-2xl border border-[#D8DCE3] divide-y divide-[#E4E6EB] overflow-hidden">
                    {meta.otherNames.map((entry) => (
                      <div
                        key={entry.id}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-[15px] font-medium text-[#050505]">{entry.name}</p>
                          <p className="text-xs text-[#65676B]">{entry.type}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveOtherName(entry.id)}
                          aria-label={`Remove ${entry.name}`}
                          className="w-9 h-9 rounded-full hover:bg-red-50 text-[#65676B] hover:text-red-600 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : view === 'username' ? (
            /* Username View */
            <div className="space-y-5">
              <div className="space-y-1.5 pt-1">
                <h1 className="text-[26px] font-bold text-[#050505] tracking-tight">Username</h1>
                <p className="text-[14.5px] text-[#4E555F]">
                  Changing your username updates your SocialX profile handle across posts and reels.
                </p>
              </div>

              <div className="relative bg-white rounded-2xl border border-[#D8DCE3] px-4 py-3 min-h-[64px] flex flex-col justify-center">
                <label htmlFor="sx-username-input" className="text-[13px] text-[#65676B]">
                  Username
                </label>
                <div className="flex items-center gap-1 pr-8">
                  <span className="text-[16px] text-[#65676B]">@</span>
                  <input
                    id="sx-username-input"
                    type="text"
                    value={usernameInput}
                    maxLength={LIMITS.usernameMax}
                    placeholder="your.username"
                    onChange={(e) => {
                      setUsernameInput(e.target.value.toLowerCase().replace(/\s+/g, ''));
                      setError(null);
                    }}
                    className="w-full bg-transparent text-[16px] text-[#050505] placeholder:text-[#65676B] focus:outline-none"
                  />
                </div>
                {usernameInput && (
                  <button
                    type="button"
                    onClick={() => setUsernameInput('')}
                    aria-label="Clear username"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#3B4048] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>

              <p className="text-[13.5px] text-[#65676B]">
                Use 3–30 characters: lowercase letters, numbers, dots (.), or underscores (_).
              </p>

              {!isUsernameValid && usernameInput.length > 0 && (
                <p className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-sm text-amber-800">
                  Please use 3–30 letters, numbers, dots, or underscores only.
                </p>
              )}

              {error && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}
            </div>
          ) : view === 'photo' ? (
            /* Profile Picture View */
            <div className="space-y-5">
              <div className="space-y-1.5 pt-1">
                <h1 className="text-[26px] font-bold text-[#050505] tracking-tight">
                  Profile picture
                </h1>
                <p className="text-[14.5px] text-[#4E555F]">
                  Upload a photo from your device or paste a secure image link.
                </p>
              </div>

              <div className="flex flex-col items-center gap-3 py-2">
                <div className="relative">
                  <Avatar
                    key={photoInput || 'empty-photo'}
                    src={isPhotoUrlValid ? photoInput : ''}
                    name={currentUser.displayName}
                    size="xl"
                    className={currentFrameObj.ring}
                  />
                  <button
                    type="button"
                    onClick={() => photoFileRef.current?.click()}
                    disabled={photoUploading}
                    aria-label="Choose profile photo"
                    className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF] border-2 border-white flex items-center justify-center text-[#050505] cursor-pointer disabled:opacity-50"
                  >
                    {photoUploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <input
                  ref={photoFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadImage(file);
                    e.target.value = '';
                  }}
                />

                {photoUploading && (
                  <div className="w-full max-w-[240px] space-y-1">
                    <div className="h-2 w-full rounded-full bg-[#E4E6EB] overflow-hidden">
                      <div
                        className="h-full bg-[#0064E0] transition-all"
                        style={{ width: `${photoProgress}%` }}
                      />
                    </div>
                    <p className="text-xs text-center text-[#65676B] tabular-nums">
                      Uploading photo... {photoProgress}%
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => photoFileRef.current?.click()}
                  disabled={photoUploading}
                  className="w-full h-12 rounded-2xl border border-[#D8DCE3] bg-white hover:bg-[#F7F8FA] px-4 flex items-center justify-center gap-2 text-[15px] font-semibold text-[#050505] cursor-pointer disabled:opacity-60"
                >
                  <ImagePlus className="w-5 h-5 text-[#0064E0]" />
                  Upload from gallery
                </button>

                <div className="rounded-2xl border border-[#D8DCE3] px-4 py-3">
                  <label htmlFor="sx-photo-url" className="text-[12.5px] text-[#65676B] block mb-1">
                    Or paste image URL
                  </label>
                  <input
                    id="sx-photo-url"
                    type="url"
                    value={photoInput}
                    placeholder="https://..."
                    onChange={(e) => {
                      setPhotoInput(e.target.value);
                      setError(null);
                    }}
                    className="w-full bg-transparent text-[14.5px] text-[#050505] placeholder:text-[#65676B] focus:outline-none"
                  />
                </div>

                {photoInput && (
                  <button
                    type="button"
                    onClick={() => setPhotoInput('')}
                    className="w-full h-10 rounded-xl bg-[#F0F2F5] hover:bg-red-50 hover:text-red-600 text-[14px] font-medium text-[#050505] cursor-pointer"
                  >
                    Remove photo
                  </button>
                )}
              </div>

              {error && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}
            </div>
          ) : (
            /* Avatar View */
            <div className="space-y-5">
              <div className="space-y-1.5 pt-1">
                <h1 className="text-[26px] font-bold text-[#050505] tracking-tight">Avatar</h1>
                <p className="text-[14.5px] text-[#4E555F]">
                  Personalize your SocialX avatar frame or upload a custom avatar image.
                </p>
              </div>

              <div className="flex flex-col items-center py-3">
                <Avatar
                  key={photoInput || 'avatar-preview'}
                  src={isPhotoUrlValid ? photoInput : ''}
                  name={currentUser.displayName}
                  size="xl"
                  className={draftFrameObj.ring}
                />
                <p className="mt-3 text-sm font-semibold text-[#050505]">
                  {draftFrameObj.label}
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2.5">
                {AVATAR_FRAMES.map((frame) => {
                  const active = avatarFrameDraft === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => setAvatarFrameDraft(frame.id)}
                      className={`p-2 rounded-2xl border flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'border-[#0064E0] bg-[#EAF2FE]/60'
                          : 'border-[#E4E6EB] hover:bg-[#F7F8FA]'
                      }`}
                    >
                      <Avatar
                        key={`${frame.id}-${photoInput}`}
                        src={isPhotoUrlValid ? photoInput : ''}
                        name={currentUser.displayName}
                        size="sm"
                        className={frame.ring}
                      />
                      <span className="text-[11px] font-medium text-[#050505] truncate w-full text-center">
                        {frame.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <input
                ref={avatarFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadImage(file);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => avatarFileRef.current?.click()}
                disabled={photoUploading}
                className="w-full h-11 rounded-2xl border border-[#D8DCE3] bg-white hover:bg-[#F7F8FA] flex items-center justify-center gap-2 text-[14.5px] font-semibold text-[#050505] cursor-pointer disabled:opacity-60"
              >
                {photoUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#0064E0]" />
                    Uploading {photoProgress}%
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-4.5 h-4.5 text-[#0064E0]" />
                    Upload custom avatar image
                  </>
                )}
              </button>

              {error && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar matching Screenshots 2 & 3 */}
        {currentUser && view === 'name' && (
          <div className="shrink-0 bg-white border-t border-[#E4E6EB] px-5 pt-3.5 pb-5">
            <button
              type="button"
              disabled={!nameChanged || saving}
              onClick={handleOpenReviewName}
              className={`w-full h-12 rounded-full text-[16px] font-semibold transition-colors ${
                nameChanged && !saving
                  ? 'bg-[#0064E0] hover:bg-[#0055C4] text-white cursor-pointer'
                  : 'bg-[#9DC4F6] text-white cursor-not-allowed'
              }`}
            >
              Review change
            </button>
          </div>
        )}

        {currentUser && view === 'review-name' && (
          <div className="shrink-0 bg-white border-t border-[#E4E6EB] px-5 pt-3.5 pb-5">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveName()}
              className="w-full h-12 rounded-full bg-[#0064E0] hover:bg-[#0055C4] text-white text-[16px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4.5 h-4.5 animate-spin" />}
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        )}

        {currentUser && view === 'username' && (
          <div className="shrink-0 bg-white border-t border-[#E4E6EB] px-5 pt-3.5 pb-5">
            <button
              type="button"
              disabled={!usernameChanged || saving}
              onClick={() => void handleSaveUsername()}
              className={`w-full h-12 rounded-full text-[16px] font-semibold flex items-center justify-center gap-2 transition-colors ${
                usernameChanged && !saving
                  ? 'bg-[#0064E0] hover:bg-[#0055C4] text-white cursor-pointer'
                  : 'bg-[#9DC4F6] text-white cursor-not-allowed'
              }`}
            >
              {saving && <Loader2 className="w-4.5 h-4.5 animate-spin" />}
              {saving ? 'Saving...' : 'Done'}
            </button>
          </div>
        )}

        {currentUser && view === 'photo' && (
          <div className="shrink-0 bg-white border-t border-[#E4E6EB] px-5 pt-3.5 pb-5">
            <button
              type="button"
              disabled={!photoChanged || saving || photoUploading}
              onClick={() => void handleSavePhoto()}
              className={`w-full h-12 rounded-full text-[16px] font-semibold flex items-center justify-center gap-2 transition-colors ${
                photoChanged && !saving && !photoUploading
                  ? 'bg-[#0064E0] hover:bg-[#0055C4] text-white cursor-pointer'
                  : 'bg-[#9DC4F6] text-white cursor-not-allowed'
              }`}
            >
              {saving && <Loader2 className="w-4.5 h-4.5 animate-spin" />}
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        )}

        {currentUser && view === 'avatar' && (
          <div className="shrink-0 bg-white border-t border-[#E4E6EB] px-5 pt-3.5 pb-5">
            <button
              type="button"
              disabled={saving || photoUploading}
              onClick={handleSaveAvatarFrame}
              className="w-full h-12 rounded-full bg-[#0064E0] hover:bg-[#0055C4] text-white text-[16px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4.5 h-4.5 animate-spin" />}
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
