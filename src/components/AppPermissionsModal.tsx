import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Bluetooth,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Info,
  MapPin,
  Mic,
  MoreVertical,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { SocialXLogo } from './SocialXLogo';

export type PermissionId =
  | 'calendar'
  | 'camera'
  | 'contacts'
  | 'location'
  | 'microphone'
  | 'nearby_devices'
  | 'notifications'
  | 'phone'
  | 'photos_videos';

export type PermissionMode =
  | 'allow'
  | 'while_using'
  | 'limited'
  | 'ask_every_time'
  | 'denied';

interface PermissionMeta {
  id: PermissionId;
  label: string;
  purpose: string;
  detailDescription: string;
  runtimeCapable: boolean;
  optionalBadge?: boolean;
  defaultMode: PermissionMode;
  options: { value: PermissionMode; label: string; hint?: string }[];
  browserApiHint?: string;
}

interface StoredPermissionEntry {
  mode: PermissionMode;
  lastAccessedAt?: number;
}

type StoredPermissionsMap = Record<PermissionId, StoredPermissionEntry>;

const STORAGE_KEY_PERMISSIONS = 'socialx_app_permissions_v1';
const STORAGE_KEY_UNUSED = 'socialx_unused_app_settings_v1';

const PERMISSION_LIST: PermissionMeta[] = [
  {
    id: 'calendar',
    label: 'Calendar',
    purpose: 'Event reminders & scheduled live sessions',
    detailDescription:
      'Optional access to save reminders for upcoming creator events, premieres, and scheduled live broadcasts.',
    runtimeCapable: false,
    optionalBadge: true,
    defaultMode: 'allow',
    options: [
      { value: 'allow', label: 'Allow' },
      { value: 'ask_every_time', label: 'Ask every time' },
      { value: 'denied', label: "Don't allow" },
    ],
  },
  {
    id: 'camera',
    label: 'Camera',
    purpose: 'Photo, story, and reel capture',
    detailDescription:
      'Used only when you open the camera to capture a photo, story, or reel inside SocialX.',
    runtimeCapable: true,
    defaultMode: 'while_using',
    options: [
      { value: 'while_using', label: 'Allow only while using the app' },
      { value: 'ask_every_time', label: 'Ask every time' },
      { value: 'denied', label: "Don't allow" },
    ],
    browserApiHint: 'Requested on demand via MediaDevices Camera API.',
  },
  {
    id: 'contacts',
    label: 'Contacts',
    purpose: 'Optional friend discovery',
    detailDescription:
      'Helps you find friends who are already on SocialX. SocialX never shares your address book publicly.',
    runtimeCapable: false,
    optionalBadge: true,
    defaultMode: 'allow',
    options: [
      { value: 'allow', label: 'Allow' },
      { value: 'ask_every_time', label: 'Ask every time' },
      { value: 'denied', label: "Don't allow" },
    ],
  },
  {
    id: 'location',
    label: 'Location',
    purpose: 'Post location tags',
    detailDescription:
      'Adds optional location tags to your posts, stories, and reels only when you tap Location.',
    runtimeCapable: true,
    defaultMode: 'while_using',
    options: [
      { value: 'while_using', label: 'Allow only while using the app' },
      { value: 'ask_every_time', label: 'Ask every time' },
      { value: 'denied', label: "Don't allow" },
    ],
    browserApiHint: 'Requested on demand via Browser Geolocation API.',
  },
  {
    id: 'microphone',
    label: 'Microphone',
    purpose: 'Video/reel recording & voice features',
    detailDescription:
      'Records sound only when you shoot a reel or story video with audio inside SocialX.',
    runtimeCapable: true,
    defaultMode: 'while_using',
    options: [
      { value: 'while_using', label: 'Allow only while using the app' },
      { value: 'ask_every_time', label: 'Ask every time' },
      { value: 'denied', label: "Don't allow" },
    ],
    browserApiHint: 'Requested on demand via MediaDevices Microphone API.',
  },
  {
    id: 'nearby_devices',
    label: 'Nearby devices',
    purpose: 'Casting & local device sharing',
    detailDescription:
      'Supports optional casting of reels to nearby displays and Bluetooth audio accessories while recording.',
    runtimeCapable: false,
    optionalBadge: true,
    defaultMode: 'allow',
    options: [
      { value: 'allow', label: 'Allow' },
      { value: 'ask_every_time', label: 'Ask every time' },
      { value: 'denied', label: "Don't allow" },
    ],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    purpose: 'Likes, comments, follows, messages',
    detailDescription:
      'Keeps you updated on new comments, mentions, follows, reactions, and direct messages in real time.',
    runtimeCapable: true,
    defaultMode: 'allow',
    options: [
      { value: 'allow', label: 'Allow' },
      { value: 'denied', label: "Don't allow" },
    ],
    browserApiHint: 'Synced live with the browser Notification permission.',
  },
  {
    id: 'phone',
    label: 'Phone',
    purpose: 'Call & device state when required',
    detailDescription:
      'Automatically pauses reel audio playback during incoming calls or active voice sessions.',
    runtimeCapable: false,
    optionalBadge: true,
    defaultMode: 'allow',
    options: [
      { value: 'allow', label: 'Allow' },
      { value: 'ask_every_time', label: 'Ask every time' },
      { value: 'denied', label: "Don't allow" },
    ],
  },
  {
    id: 'photos_videos',
    label: 'Photos and videos',
    purpose: 'Gallery picker & media upload (supports partial access)',
    detailDescription:
      'Lets you pick images and videos for posts, stories, and reels. Partial/selected access works smoothly without exposing your full library.',
    runtimeCapable: false,
    defaultMode: 'limited',
    options: [
      {
        value: 'allow',
        label: 'Always allow all',
        hint: 'Full gallery selection access',
      },
      {
        value: 'limited',
        label: 'Allow limited access',
        hint: 'Share only the photos and videos you select in the picker',
      },
      { value: 'ask_every_time', label: 'Ask every time' },
      { value: 'denied', label: "Don't allow" },
    ],
  },
];

const ANDROID_MANIFEST_SNIPPET = `<!-- AndroidManifest.xml — SocialX permissions (Android 13/14+) -->
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
<uses-permission android:name="android.permission.READ_MEDIA_VISUAL_USER_SELECTED" />
<uses-permission
    android:name="android.permission.READ_EXTERNAL_STORAGE"
    android:maxSdkVersion="32" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.READ_CONTACTS" />
<uses-permission android:name="android.permission.READ_CALENDAR" />
<uses-permission android:name="android.permission.WRITE_CALENDAR" />
<uses-permission android:name="android.permission.READ_PHONE_STATE" />
<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
<uses-permission
    android:name="android.permission.BLUETOOTH_SCAN"
    android:usesPermissionFlags="neverForLocation" />

<!-- Optional hardware features -->
<uses-feature android:name="android.hardware.camera" android:required="false" />
<uses-feature android:name="android.hardware.microphone" android:required="false" />
<uses-feature android:name="android.hardware.location.gps" android:required="false" />
<uses-feature android:name="android.hardware.bluetooth" android:required="false" />`;

function createDefaultPermissions(): StoredPermissionsMap {
  const now = Date.now();
  return {
    calendar: { mode: 'allow' },
    camera: { mode: 'while_using', lastAccessedAt: now - 1000 * 60 * 60 * 18 },
    contacts: { mode: 'allow', lastAccessedAt: now - 1000 * 60 * 60 * 24 * 3 },
    location: { mode: 'while_using' },
    microphone: { mode: 'while_using', lastAccessedAt: now - 1000 * 60 * 60 * 26 },
    nearby_devices: { mode: 'allow' },
    notifications: { mode: 'allow', lastAccessedAt: now - 1000 * 60 * 35 },
    phone: { mode: 'allow', lastAccessedAt: now - 1000 * 60 * 60 * 24 * 5 },
    photos_videos: { mode: 'limited', lastAccessedAt: now - 1000 * 60 * 12 },
  };
}

function readStoredPermissions(): StoredPermissionsMap {
  const defaults = createDefaultPermissions();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PERMISSIONS);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StoredPermissionsMap>;
    const next: StoredPermissionsMap = { ...defaults };
    for (const item of PERMISSION_LIST) {
      const entry = parsed[item.id];
      if (entry && typeof entry.mode === 'string') {
        next[item.id] = {
          mode: entry.mode as PermissionMode,
          lastAccessedAt:
            typeof entry.lastAccessedAt === 'number'
              ? entry.lastAccessedAt
              : defaults[item.id].lastAccessedAt,
        };
      }
    }
    return next;
  } catch {
    return defaults;
  }
}

function readUnusedSetting(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_UNUSED);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

function formatRecentAccess(timestamp?: number): string | null {
  if (!timestamp) return null;
  const diffMs = Date.now() - timestamp;
  if (diffMs < 0) return 'Accessed just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Accessed just now';
  if (mins < 60) return `Accessed ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Accessed ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Accessed ${days}d ago`;
  return `Accessed ${Math.floor(days / 30)}mo ago`;
}

function formatModeLabel(mode: PermissionMode): string {
  switch (mode) {
    case 'allow':
      return 'Allowed';
    case 'while_using':
      return 'Allowed only while using the app';
    case 'limited':
      return 'Allowed limited access (selected media)';
    case 'ask_every_time':
      return 'Ask every time';
    case 'denied':
      return "Don't allow";
  }
}

function PermissionIcon({ id, className }: { id: PermissionId; className?: string }) {
  switch (id) {
    case 'calendar':
      return <Calendar className={className} />;
    case 'camera':
      return <Camera className={className} />;
    case 'contacts':
      return <Users className={className} />;
    case 'location':
      return <MapPin className={className} />;
    case 'microphone':
      return <Mic className={className} />;
    case 'nearby_devices':
      return <Bluetooth className={className} />;
    case 'notifications':
      return <Bell className={className} />;
    case 'phone':
      return <Phone className={className} />;
    case 'photos_videos':
      return <ImageIcon className={className} />;
  }
}

function copyTextSafe(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

interface AppPermissionsModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function AppPermissionsModal({
  open,
  onClose,
  onNotify,
}: AppPermissionsModalProps) {
  const [permissions, setPermissions] = useState<StoredPermissionsMap>(readStoredPermissions);
  const [manageUnused, setManageUnused] = useState<boolean>(readUnusedSetting);
  const [selectedId, setSelectedId] = useState<PermissionId | null>(null);
  const [actionSheetId, setActionSheetId] = useState<PermissionId | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsGuideOpen, setSettingsGuideOpen] = useState(false);
  const [manifestSheetOpen, setManifestSheetOpen] = useState(false);
  const [requestingId, setRequestingId] = useState<PermissionId | null>(null);
  const [permissionError, setPermissionError] = useState<{
    id: PermissionId;
    message: string;
  } | null>(null);
  const [liveBrowserStatus, setLiveBrowserStatus] = useState<
    Partial<Record<PermissionId, 'granted' | 'denied' | 'prompt'>>
  >({});
  const menuRef = useRef<HTMLDivElement | null>(null);

  const persistPermissions = useCallback((next: StoredPermissionsMap) => {
    setPermissions(next);
    try {
      window.localStorage.setItem(STORAGE_KEY_PERMISSIONS, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const syncBrowserPermissions = useCallback(async (showToastOnDone = false) => {
    const statusMap: Partial<Record<PermissionId, 'granted' | 'denied' | 'prompt'>> = {};

    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') statusMap.notifications = 'granted';
      else if (Notification.permission === 'denied') statusMap.notifications = 'denied';
      else statusMap.notifications = 'prompt';
    }

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      const queries: { id: PermissionId; name: PermissionName }[] = [
        { id: 'camera', name: 'camera' as PermissionName },
        { id: 'microphone', name: 'microphone' as PermissionName },
        { id: 'location', name: 'geolocation' as PermissionName },
      ];
      await Promise.all(
        queries.map(async ({ id, name }) => {
          try {
            const res = await navigator.permissions.query({ name });
            statusMap[id] = res.state;
          } catch {
            // Browser does not support querying this permission name
          }
        })
      );
    }

    setLiveBrowserStatus(statusMap);

    // Promote live browser grants to Allowed and persist in localStorage;
    // avoid overriding user-saved choices with stale/iframe query denials.
    setPermissions((prev) => {
      let changed = false;
      const updated = { ...prev };
      for (const id of ['camera', 'microphone', 'location', 'notifications'] as PermissionId[]) {
        if (statusMap[id] === 'granted' && updated[id].mode === 'denied') {
          updated[id] = {
            ...updated[id],
            mode: id === 'notifications' ? 'allow' : 'while_using',
            lastAccessedAt: Date.now(),
          };
          changed = true;
        }
      }
      if (changed) {
        try {
          window.localStorage.setItem(STORAGE_KEY_PERMISSIONS, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      }
      return prev;
    });

    if (showToastOnDone) {
      onNotify('Permission status refreshed');
    }
  }, [onNotify]);

  useEffect(() => {
    if (!open) {
      setSelectedId(null);
      setActionSheetId(null);
      setMenuOpen(false);
      setSettingsGuideOpen(false);
      setManifestSheetOpen(false);
      setPermissionError(null);
      return;
    }

    void syncBrowserPermissions(false);

    // Subscribe to live permission state changes when supported by the browser
    let active = true;
    const cleanups: Array<() => void> = [];

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      const queries: { id: PermissionId; name: PermissionName }[] = [
        { id: 'camera', name: 'camera' as PermissionName },
        { id: 'microphone', name: 'microphone' as PermissionName },
        { id: 'location', name: 'geolocation' as PermissionName },
      ];
      queries.forEach(({ id, name }) => {
        navigator.permissions
          .query({ name })
          .then((status) => {
            if (!active) return;
            const applyState = () => {
              const state = status.state;
              setLiveBrowserStatus((prev) => ({ ...prev, [id]: state }));
              if (state === 'granted') {
                setPermissionError((err) => (err?.id === id ? null : err));
                setPermissions((prev) => {
                  if (prev[id].mode === 'denied') {
                    const updated: StoredPermissionsMap = {
                      ...prev,
                      [id]: { mode: 'while_using', lastAccessedAt: Date.now() },
                    };
                    try {
                      window.localStorage.setItem(STORAGE_KEY_PERMISSIONS, JSON.stringify(updated));
                    } catch {
                      // ignore
                    }
                    return updated;
                  }
                  return prev;
                });
              }
            };
            applyState();
            const handleChange = () => applyState();
            if (typeof status.addEventListener === 'function') {
              status.addEventListener('change', handleChange);
              cleanups.push(() => status.removeEventListener('change', handleChange));
            } else {
              status.onchange = handleChange;
              cleanups.push(() => {
                if (status.onchange === handleChange) status.onchange = null;
              });
            }
          })
          .catch(() => {
            // Browser does not support querying this permission name
          });
      });
    }

    return () => {
      active = false;
      cleanups.forEach((fn) => fn());
    };
  }, [open, syncBrowserPermissions]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (manifestSheetOpen) setManifestSheetOpen(false);
        else if (settingsGuideOpen) setSettingsGuideOpen(false);
        else if (actionSheetId) setActionSheetId(null);
        else if (menuOpen) setMenuOpen(false);
        else if (selectedId) setSelectedId(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, manifestSheetOpen, settingsGuideOpen, actionSheetId, menuOpen, selectedId, onClose]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const { allowedList, deniedList } = useMemo(() => {
    const allowed: PermissionMeta[] = [];
    const denied: PermissionMeta[] = [];
    for (const item of PERMISSION_LIST) {
      if (permissions[item.id].mode === 'denied') denied.push(item);
      else allowed.push(item);
    }
    return { allowedList: allowed, deniedList: denied };
  }, [permissions]);

  const selectedMeta = useMemo(
    () => (selectedId ? PERMISSION_LIST.find((p) => p.id === selectedId) ?? null : null),
    [selectedId]
  );

  const actionSheetMeta = useMemo(
    () => (actionSheetId ? PERMISSION_LIST.find((p) => p.id === actionSheetId) ?? null : null),
    [actionSheetId]
  );

  const handleToggleUnused = () => {
    const next = !manageUnused;
    setManageUnused(next);
    try {
      window.localStorage.setItem(STORAGE_KEY_UNUSED, String(next));
    } catch {
      // ignore
    }
    onNotify(
      next
        ? 'Unused app protection turned on'
        : 'Unused app protection turned off'
    );
  };

  const handleSetMode = (id: PermissionId, mode: PermissionMode) => {
    const next: StoredPermissionsMap = {
      ...permissions,
      [id]: {
        mode,
        lastAccessedAt: mode === 'denied' ? permissions[id].lastAccessedAt : Date.now(),
      },
    };
    persistPermissions(next);
    const meta = PERMISSION_LIST.find((p) => p.id === id);
    if (meta) {
      onNotify(`${meta.label}: ${formatModeLabel(mode)}`);
    }
  };

  const handleAllowPermission = async (id: PermissionId) => {
    setRequestingId(id);
    setPermissionError((prev) => (prev?.id === id ? null : prev));
    try {
      if (id === 'nearby_devices') {
        handleSetMode('nearby_devices', 'allow');
        setActionSheetId(null);
        return;
      }

      if (id === 'notifications') {
        if (typeof window === 'undefined' || !('Notification' in window)) {
          const msg = 'Notifications are not supported in this browser or preview frame.';
          setPermissionError({ id, message: msg });
          onNotify(msg);
          return;
        }
        const result = await Notification.requestPermission();
        setLiveBrowserStatus((prev) => ({
          ...prev,
          notifications: result === 'granted' ? 'granted' : result === 'denied' ? 'denied' : 'prompt',
        }));
        if (result === 'granted') {
          handleSetMode('notifications', 'allow');
          setActionSheetId(null);
        } else {
          handleSetMode('notifications', 'denied');
          const msg =
            result === 'denied'
              ? 'Notifications are blocked by your browser or iframe. Enable them in browser Site Settings and tap Retry.'
              : 'Notification prompt was dismissed. Tap Retry to allow notifications.';
          setPermissionError({ id, message: msg });
          onNotify(msg);
        }
        return;
      }

      if (id === 'camera') {
        if (!navigator.mediaDevices?.getUserMedia) {
          const msg = 'Camera access is not available in this browser or preview frame.';
          setPermissionError({ id, message: msg });
          onNotify(msg);
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((t) => t.stop());
        setLiveBrowserStatus((prev) => ({ ...prev, camera: 'granted' }));
        handleSetMode('camera', 'while_using');
        setActionSheetId(null);
        return;
      }

      if (id === 'microphone') {
        if (!navigator.mediaDevices?.getUserMedia) {
          const msg = 'Microphone access is not available in this browser or preview frame.';
          setPermissionError({ id, message: msg });
          onNotify(msg);
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        setLiveBrowserStatus((prev) => ({ ...prev, microphone: 'granted' }));
        handleSetMode('microphone', 'while_using');
        setActionSheetId(null);
        return;
      }

      if (id === 'location') {
        if (!navigator.geolocation) {
          const msg = 'Location access is not available in this browser or preview frame.';
          setPermissionError({ id, message: msg });
          onNotify(msg);
          return;
        }
        await new Promise<void>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            () => resolve(),
            (err) => reject(err),
            { timeout: 10000 }
          );
        });
        setLiveBrowserStatus((prev) => ({ ...prev, location: 'granted' }));
        handleSetMode('location', 'while_using');
        setActionSheetId(null);
        return;
      }

      // Non-browser-prompt permissions (Calendar, Contacts, Phone, Photos and videos)
      handleSetMode(id, id === 'photos_videos' ? 'limited' : 'allow');
      setActionSheetId(null);
    } catch (err) {
      const label = PERMISSION_LIST.find((p) => p.id === id)?.label ?? 'Permission';
      const code =
        err && typeof err === 'object' && 'code' in err
          ? (err as { code?: number }).code
          : undefined;
      const errName = err instanceof DOMException ? err.name : '';
      let msg = `${label} prompt was blocked by your browser or iframe. Allow it in site settings, then tap Retry.`;
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        msg = `No ${label.toLowerCase()} device was found. Connect one and tap Retry.`;
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        msg = `${label} is currently in use by another app. Close it and tap Retry.`;
      } else if (code === 3) {
        msg = 'Location request timed out. Make sure location services are on and tap Retry.';
      }
      setLiveBrowserStatus((prev) => ({ ...prev, [id]: 'denied' }));
      handleSetMode(id, 'denied');
      setPermissionError({ id, message: msg });
      onNotify(msg);
    } finally {
      setRequestingId(null);
    }
  };

  const handleRequestRuntime = handleAllowPermission;

  const handleResetDefaults = () => {
    const defaults = createDefaultPermissions();
    persistPermissions(defaults);
    setManageUnused(true);
    try {
      window.localStorage.setItem(STORAGE_KEY_UNUSED, 'true');
    } catch {
      // ignore
    }
    setMenuOpen(false);
    onNotify('Permission preferences reset to defaults');
  };

  const handleCopyManifest = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ANDROID_MANIFEST_SNIPPET);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) copied = copyTextSafe(ANDROID_MANIFEST_SNIPPET);
    onNotify(copied ? 'Android manifest snippet copied' : 'Select and copy the snippet manually');
  };

  const handleDownloadManifest = () => {
    try {
      const link = document.createElement('a');
      link.href = '/android/AndroidManifest.xml';
      link.download = 'AndroidManifest.xml';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onNotify('Downloading AndroidManifest.xml');
    } catch {
      onNotify('Use Copy XML snippet to save AndroidManifest.xml');
    }
  };

  const [requestingAll, setRequestingAll] = useState(false);

  const handleEnableBrowserPermissions = async () => {
    setRequestingAll(true);
    try {
      const targets: PermissionId[] = ['notifications', 'camera', 'microphone', 'location'];
      for (const id of targets) {
        if (liveBrowserStatus[id] !== 'granted') {
          await handleAllowPermission(id);
        }
      }
      await syncBrowserPermissions(false);
    } finally {
      setRequestingAll(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#F2F4F7] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="App permissions"
    >
      {/* Top Bar */}
      <header className="shrink-0 sticky top-0 z-10 bg-white border-b border-[#E4E6EB]">
        <div className="status-bar-inset" aria-hidden="true" />
        <div className="h-14 px-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (selectedId) setSelectedId(null);
              else onClose();
            }}
            aria-label={selectedId ? 'Back to app permissions' : 'Close app permissions'}
            className="w-11 h-11 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#1F1F1F] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[19px] font-semibold text-[#1F1F1F] truncate">
            {selectedMeta ? `${selectedMeta.label} permission` : 'App permissions'}
          </h1>
        </div>

        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="More permission options"
            aria-expanded={menuOpen}
            className="w-11 h-11 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#1F1F1F] transition-colors cursor-pointer"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-1 top-12 w-60 bg-white rounded-2xl border border-[#E4E6EB] shadow-xl py-1.5 z-30">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void syncBrowserPermissions(true);
                }}
                className="w-full px-4 py-2.5 flex items-center gap-3 text-left text-[14px] font-medium text-[#1F1F1F] hover:bg-[#F0F2F5] cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-[#5F6368]" />
                Refresh permission status
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSettingsGuideOpen(true);
                }}
                className="w-full px-4 py-2.5 flex items-center gap-3 text-left text-[14px] font-medium text-[#1F1F1F] hover:bg-[#F0F2F5] cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 text-[#5F6368]" />
                Open System Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setManifestSheetOpen(true);
                }}
                className="w-full px-4 py-2.5 flex items-center gap-3 text-left text-[14px] font-medium text-[#1F1F1F] hover:bg-[#F0F2F5] cursor-pointer"
              >
                <Code2 className="w-4 h-4 text-[#5F6368]" />
                Android manifest reference
              </button>
              <div className="my-1 border-t border-[#E4E6EB]" />
              <button
                type="button"
                onClick={handleResetDefaults}
                className="w-full px-4 py-2.5 flex items-center gap-3 text-left text-[14px] font-medium text-[#1F1F1F] hover:bg-[#F0F2F5] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-[#5F6368]" />
                Reset saved choices
              </button>
            </div>
          )}
        </div>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-[640px] mx-auto px-4 py-5 space-y-5 pb-12">
          {!selectedMeta ? (
            <>
              {/* App Identity Card */}
              <section className="flex flex-col items-center text-center pt-1 pb-2 gap-2.5">
                <div className="p-2 bg-white rounded-2xl shadow-xs border border-[#E4E6EB]">
                  <SocialXLogo size="lg" showWordmark={false} />
                </div>
                <div>
                  <h2 className="text-[22px] font-semibold text-[#1F1F1F] leading-tight">
                    SocialX
                  </h2>
                  <p className="text-[13px] text-[#5F636B] mt-0.5">
                    Version 1.0 &middot; App info &amp; privacy permissions
                  </p>
                </div>
              </section>

              {/* Quick Live Permissions Banner */}
              <section className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-semibold text-[#1F1F1F]">
                      Enable SocialX device permissions
                    </p>
                    <p className="text-[12.5px] text-[#5F6368] leading-snug mt-0.5">
                      Request Notifications, Camera, Microphone, and Location access right now in your browser or WebView.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={requestingAll || requestingId !== null}
                    onClick={() => void handleEnableBrowserPermissions()}
                    className="flex-1 min-w-[160px] h-10 px-3 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {requestingAll ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        Requesting...
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        Allow Permissions
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setManifestSheetOpen(true)}
                    className="h-10 px-3.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#1F1F1F] text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Code2 className="w-4 h-4 text-[#1877F2]" />
                    Android Manifest
                  </button>
                </div>
              </section>

              {/* Global Blocked-Prompt Error Banner with Retry */}
              {permissionError && !actionSheetId && (
                <div
                  role="alert"
                  className="rounded-2xl bg-[#FCE8E6] border border-[#F5C2C0] p-3.5 flex items-start gap-3"
                >
                  <AlertCircle className="w-5 h-5 text-[#C5221F] shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-[13px] text-[#7A1B19] leading-snug font-medium">
                      {permissionError.message}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={requestingId === permissionError.id}
                        onClick={() => void handleAllowPermission(permissionError.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#C5221F] hover:bg-[#A51B18] disabled:opacity-60 text-white text-[12px] font-semibold cursor-pointer"
                      >
                        {requestingId === permissionError.id ? 'Retrying...' : 'Retry'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettingsGuideOpen(true)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#F5C2C0] text-[#7A1B19] text-[12px] font-semibold hover:bg-[#FFF5F5] cursor-pointer"
                      >
                        Open guide
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermissionError(null)}
                        className="px-2 py-1.5 text-[12px] font-medium text-[#7A1B19]/80 hover:text-[#7A1B19] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Allowed Section */}
              <section className="space-y-1.5">
                <h3 className="px-2 text-[13px] font-semibold text-[#1877F2]">
                  Allowed
                </h3>
                <div className="bg-white rounded-2xl border border-[#E4E6EB] divide-y divide-[#F0F2F5] overflow-hidden">
                  {allowedList.length === 0 ? (
                    <div className="px-4 py-5 text-[14px] text-[#5F6368]">
                      No permissions currently allowed.
                    </div>
                  ) : (
                    allowedList.map((item) => {
                      const entry = permissions[item.id];
                      const recent = formatRecentAccess(entry.lastAccessedAt);
                      const browserState = liveBrowserStatus[item.id];
                      const usesActionSheet =
                        item.id === 'camera' ||
                        item.id === 'location' ||
                        item.id === 'microphone' ||
                        item.id === 'nearby_devices' ||
                        item.id === 'notifications';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (usesActionSheet) {
                              setPermissionError((err) => (err?.id === item.id ? err : null));
                              setActionSheetId(item.id);
                            } else {
                              setSelectedId(item.id);
                            }
                          }}
                          className="w-full px-4 py-3.5 min-h-[60px] flex items-center gap-4 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                        >
                          <span className="w-10 h-10 rounded-full bg-[#F0F4FA] text-[#1F1F1F] flex items-center justify-center shrink-0">
                            <PermissionIcon id={item.id} className="w-5 h-5" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[15.5px] font-medium text-[#1F1F1F] truncate">
                                {item.label}
                              </span>
                              {item.id === 'photos_videos' && entry.mode === 'limited' && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#E7F3FF] text-[#1877F2] shrink-0">
                                  Selected
                                </span>
                              )}
                              {browserState === 'granted' && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#E6F4EA] text-[#137333] shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                            <p className="text-[13px] text-[#5F6368] leading-snug mt-0.5">
                              {item.purpose}
                            </p>
                            {recent && (
                              <p className="text-[12px] text-[#7A8089] mt-0.5">{recent}</p>
                            )}
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#8A8D91] shrink-0" />
                        </button>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Not Allowed / Denied Section */}
              <section className="space-y-1.5">
                <h3 className="px-2 text-[13px] font-semibold text-[#1877F2]">
                  Not allowed
                </h3>
                <div className="bg-white rounded-2xl border border-[#E4E6EB] divide-y divide-[#F0F2F5] overflow-hidden">
                  {deniedList.length === 0 ? (
                    <div className="px-4 py-4 flex items-center gap-3.5 text-[14.5px] text-[#5F6368]">
                      <ShieldCheck className="w-5 h-5 text-[#137333] shrink-0" />
                      <span>No permissions denied</span>
                    </div>
                  ) : (
                    deniedList.map((item) => {
                      const isBusy = requestingId === item.id;
                      const openActionSheet = () => {
                        setPermissionError((err) => (err?.id === item.id ? err : null));
                        setActionSheetId(item.id);
                      };
                      return (
                        <div
                          key={item.id}
                          className="px-4 py-3.5 flex items-center gap-3.5"
                        >
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={openActionSheet}
                            className="flex-1 min-w-0 flex items-center gap-3.5 text-left cursor-pointer disabled:opacity-60"
                          >
                            <span className="w-10 h-10 rounded-full bg-[#FCE8E6] text-[#C5221F] flex items-center justify-center shrink-0">
                              <PermissionIcon id={item.id} className="w-5 h-5" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-[15.5px] font-medium text-[#1F1F1F] truncate">
                                {item.label}
                              </p>
                              <p className="text-[13px] text-[#C5221F] leading-snug">
                                {isBusy
                                  ? 'Requesting permission...'
                                  : item.id === 'camera' || item.id === 'microphone'
                                    ? 'Denied · Tap to allow'
                                    : 'Denied · Tap to manage'}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={openActionSheet}
                            className="px-3 py-2 min-h-[38px] rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] disabled:opacity-60 text-[12.5px] font-semibold text-[#1877F2] shrink-0 cursor-pointer"
                          >
                            {isBusy ? 'Requesting...' : 'Settings'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Unused App Settings */}
              <section className="space-y-1.5">
                <h3 className="px-2 text-[13px] font-semibold text-[#1877F2]">
                  Unused app settings
                </h3>
                <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[15.5px] font-medium text-[#1F1F1F]">
                        Manage app if unused
                      </p>
                      <p className="text-[13px] text-[#5F6368] leading-relaxed mt-1">
                        Remove permissions, delete temporary files, stop notifications,
                        and archive the app if unused for a few months.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={manageUnused}
                      aria-label="Manage app if unused"
                      onClick={handleToggleUnused}
                      className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        manageUnused ? 'bg-[#1877F2]' : 'bg-[#CED0D4]'
                      }`}
                    >
                      <span
                        className={`inline-block h-5.5 w-5.5 transform rounded-full bg-white shadow-sm transition-transform ${
                          manageUnused ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl bg-[#F7F8FA] border border-[#E4E6EB] p-3">
                    <Info className="w-4.5 h-4.5 text-[#5F6368] shrink-0 mt-0.5" />
                    <div className="text-[12.5px] text-[#5F6368] leading-relaxed space-y-1">
                      <p className="font-semibold text-[#1F1F1F]">
                        {manageUnused
                          ? 'Auto-revoke enabled on inactivity'
                          : 'Auto-revoke currently paused'}
                      </p>
                      <p>
                        If SocialX is not opened for a few months, these permissions may
                        be automatically revoked: Calendar, Camera, Contacts, Location,
                        Microphone, Nearby devices, Notifications, Phone, and Photos and
                        videos.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* System Settings Action */}
              <section className="pt-1">
                <button
                  type="button"
                  onClick={() => setSettingsGuideOpen(true)}
                  className="w-full h-12 rounded-2xl bg-[#1877F2] hover:bg-[#166FE5] text-white font-semibold text-[15px] flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-4.5 h-4.5" />
                  Open System Settings
                </button>
                <p className="text-[12px] text-[#65676B] text-center mt-2.5 px-3 leading-relaxed">
                  Runtime permissions are only requested when you tap the feature
                  (Camera, Photos, Microphone, Location, or Notifications). Partial media
                  selection is supported without interrupting uploads.
                </p>
              </section>
            </>
          ) : (
            /* Permission Detail Sub-view */
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-[#E4E6EB] p-5 flex items-start gap-4">
                <span className="w-12 h-12 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center shrink-0">
                  <PermissionIcon id={selectedMeta.id} className="w-6 h-6" />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-[18px] font-semibold text-[#1F1F1F]">
                    {selectedMeta.label} access for SocialX
                  </h2>
                  <p className="text-[14px] text-[#5F6368] leading-relaxed">
                    {selectedMeta.detailDescription}
                  </p>
                  {formatRecentAccess(permissions[selectedMeta.id].lastAccessedAt) && (
                    <p className="text-[12.5px] font-medium text-[#1877F2] pt-1">
                      {formatRecentAccess(permissions[selectedMeta.id].lastAccessedAt)}
                    </p>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E4E6EB] divide-y divide-[#F0F2F5] overflow-hidden">
                {selectedMeta.options.map((opt) => {
                  const active = permissions[selectedMeta.id].mode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSetMode(selectedMeta.id, opt.value)}
                      className="w-full px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[15.5px] font-medium text-[#1F1F1F]">
                          {opt.label}
                        </p>
                        {opt.hint && (
                          <p className="text-[12.5px] text-[#5F6368] mt-0.5">{opt.hint}</p>
                        )}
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

              {selectedMeta.id === 'photos_videos' && (
                <div className="flex items-start gap-3 rounded-2xl bg-[#E7F3FF] border border-[#CBE2FF] p-4 text-[13px] text-[#0B4A99] leading-relaxed">
                  <Info className="w-4.5 h-4.5 shrink-0 mt-0.5" />
                  <p>
                    Partial media access keeps your photo library private. The New post
                    composer and uploads work with individual files selected through the
                    picker.
                  </p>
                </div>
              )}

              {selectedMeta.runtimeCapable && (
                <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[14.5px] font-semibold text-[#1F1F1F]">
                        Browser permission status
                      </p>
                      <p className="text-[12.5px] text-[#5F6368]">
                        {selectedMeta.browserApiHint}
                      </p>
                    </div>
                    <span
                      className={`text-[12px] font-semibold px-2.5 py-1 rounded-lg capitalize shrink-0 ${
                        liveBrowserStatus[selectedMeta.id] === 'granted'
                          ? 'bg-[#E6F4EA] text-[#137333]'
                          : liveBrowserStatus[selectedMeta.id] === 'denied'
                          ? 'bg-[#FCE8E6] text-[#C5221F]'
                          : 'bg-[#F0F2F5] text-[#5F6368]'
                      }`}
                    >
                      {liveBrowserStatus[selectedMeta.id] ?? 'prompt'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={requestingId === selectedMeta.id}
                    onClick={() => void handleRequestRuntime(selectedMeta.id)}
                    className="w-full h-11 rounded-xl bg-[#E7F3FF] hover:bg-[#D8EBFF] disabled:opacity-60 text-[#1877F2] font-semibold text-[14.5px] transition-colors cursor-pointer"
                  >
                    {requestingId === selectedMeta.id
                      ? 'Requesting permission...'
                      : `Request ${selectedMeta.label} now`}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSettingsGuideOpen(true)}
                className="w-full h-12 rounded-2xl bg-white border border-[#D8DCE3] hover:bg-[#F7F8FA] text-[#1F1F1F] font-semibold text-[14.5px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 text-[#1877F2]" />
                Open System Settings
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Permission Action Sheet Modal */}
      {actionSheetMeta && (() => {
        const currentMode = permissions[actionSheetMeta.id].mode;
        const isAllowed = currentMode !== 'denied';
        const isBusy = requestingId === actionSheetMeta.id;
        const allowLabel =
          actionSheetMeta.id === 'camera' ||
          actionSheetMeta.id === 'location' ||
          actionSheetMeta.id === 'microphone'
            ? 'Allow while using the app'
            : 'Allow';
        const sheetError =
          permissionError && permissionError.id === actionSheetMeta.id
            ? permissionError.message
            : null;
        return (
          <div
            className="fixed inset-0 z-[82] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setActionSheetId(null)}
          >
            <div
              className="w-full sm:max-w-[440px] bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={`${actionSheetMeta.label} permission options`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
                      isAllowed
                        ? 'bg-[#E6F4EA] text-[#137333]'
                        : 'bg-[#FCE8E6] text-[#C5221F]'
                    }`}
                  >
                    <PermissionIcon id={actionSheetMeta.id} className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[17px] font-bold text-[#1F1F1F] truncate">
                      {actionSheetMeta.label}
                    </h3>
                    <p
                      className={`text-[12.5px] font-semibold ${
                        isAllowed ? 'text-[#137333]' : 'text-[#C5221F]'
                      }`}
                    >
                      {isAllowed ? formatModeLabel(currentMode) : 'Denied'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActionSheetId(null)}
                  aria-label="Close permission dialog"
                  className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#5F6368] shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-[13.5px] text-[#5F6368] leading-relaxed">
                {actionSheetMeta.detailDescription}
              </p>

              {actionSheetMeta.id === 'nearby_devices' && (
                <div className="flex items-start gap-2.5 rounded-xl bg-[#E7F3FF] border border-[#CBE2FF] px-3.5 py-2.5 text-[12.5px] text-[#0B4A99] leading-snug">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Web Bluetooth / Android APK handles hardware device scanning when enabled.
                  </span>
                </div>
              )}

              {sheetError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FCE8E6] border border-[#F5C2C0] p-3 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4.5 h-4.5 text-[#C5221F] shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-[12.5px] text-[#7A1B19] leading-snug">
                      {sheetError}
                    </p>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAllowPermission(actionSheetMeta.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#C5221F] hover:bg-[#A51B18] disabled:opacity-60 text-white text-[12px] font-semibold cursor-pointer"
                    >
                      {isBusy ? 'Retrying...' : 'Retry'}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleAllowPermission(actionSheetMeta.id)}
                  className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white font-semibold text-[14.5px] flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isBusy ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Requesting...
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      {allowLabel}
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setPermissionError((err) =>
                      err?.id === actionSheetMeta.id ? null : err
                    );
                    handleSetMode(actionSheetMeta.id, 'denied');
                    setActionSheetId(null);
                  }}
                  className="w-full h-11 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] disabled:opacity-60 text-[#1F1F1F] font-semibold text-[14.5px] cursor-pointer"
                >
                  Don&apos;t allow
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActionSheetId(null);
                    setSettingsGuideOpen(true);
                  }}
                  className="w-full h-10 rounded-xl border border-[#D8DCE3] hover:bg-[#F7F8FA] text-[#1877F2] font-semibold text-[13.5px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open browser/system guide
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* System Settings Guidance Sheet */}
      {settingsGuideOpen && (
        <div
          className="fixed inset-0 z-[85] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSettingsGuideOpen(false)}
        >
          <div
            className="w-full sm:max-w-[440px] bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Open System Settings instructions"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 text-[#1877F2]" />
                <h3 className="text-[17px] font-bold text-[#1F1F1F]">
                  Open System Settings
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSettingsGuideOpen(false)}
                aria-label="Close instructions"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#5F6368] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-[13.5px] text-[#5F6368] leading-relaxed">
              Web browsers cannot jump directly into device OS settings. Use these steps
              to update SocialX permissions manually:
            </p>

            <div className="space-y-3 text-[13.5px] text-[#1F1F1F]">
              <div className="rounded-2xl bg-[#F7F8FA] p-3.5 border border-[#E4E6EB]">
                <p className="font-semibold mb-1">Android App Info / Chrome</p>
                <p className="text-[#5F6368] leading-relaxed">
                  Settings &rarr; Apps &rarr; SocialX (or Chrome) &rarr; Permissions &rarr;
                  choose Camera, Microphone, Location, Notifications, or Photos and videos.
                </p>
              </div>
              <div className="rounded-2xl bg-[#F7F8FA] p-3.5 border border-[#E4E6EB]">
                <p className="font-semibold mb-1">Site Settings (Desktop &amp; Mobile)</p>
                <p className="text-[#5F6368] leading-relaxed">
                  Tap the lock or tune icon next to the address bar &rarr; Permissions
                  &rarr; adjust Camera, Microphone, Location, or Notifications.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSettingsGuideOpen(false);
                void syncBrowserPermissions(true);
              }}
              className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white font-semibold text-[14.5px] cursor-pointer"
            >
              Done &amp; Refresh Status
            </button>
          </div>
        </div>
      )}

      {/* Android Manifest Reference Sheet */}
      {manifestSheetOpen && (
        <div
          className="fixed inset-0 z-[85] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setManifestSheetOpen(false)}
        >
          <div
            className="w-full sm:max-w-[520px] bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Android manifest permissions reference"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Code2 className="w-5 h-5 text-[#1877F2]" />
                <h3 className="text-[17px] font-bold text-[#1F1F1F]">
                  Android Manifest Reference
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setManifestSheetOpen(false)}
                aria-label="Close reference"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#5F6368] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl bg-[#FFF8E1] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] text-[#92400E] leading-relaxed">
              If Android <strong>App info</strong> shows <em>&ldquo;No permissions requested&rdquo;</em>, replace or merge these declarations into your APK&apos;s <code className="font-mono">android/app/src/main/AndroidManifest.xml</code> and rebuild the APK.
            </div>
            <p className="text-[13px] text-[#5F6368] leading-relaxed">
              Includes all 9 SocialX permission groups (Calendar, Camera, Contacts, Location, Microphone, Nearby devices, Notifications, Phone, and Photos &amp; videos with Android 14+ partial access).
            </p>
            <pre className="bg-[#0F172A] text-[#E2E8F0] rounded-2xl p-3.5 text-[11.5px] leading-relaxed overflow-x-auto select-all max-h-[260px]">
              {ANDROID_MANIFEST_SNIPPET}
            </pre>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyManifest()}
                className="h-11 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white font-semibold text-[14px] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                Copy XML
              </button>
              <button
                type="button"
                onClick={handleDownloadManifest}
                className="h-11 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#1F1F1F] font-semibold text-[14px] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download XML
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
