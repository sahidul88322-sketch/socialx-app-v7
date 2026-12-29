export const LIMITS = {
  displayName: 60,
  usernameMin: 3,
  usernameMax: 30,
  bio: 240,
  caption: 500,
  vlogTitle: 160,
  postText: 1200,
  audioTrack: 100,
  comment: 500,
  message: 1500,
  lastMessagePreview: 300,
  notificationPreview: 160,
  url: 1500,
  profileUrl: 1000,
} as const;

export const USERNAME_PATTERN = /^[a-z0-9_.]+$/;
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function normalizeUsername(raw: string, fallbackSeed = 'user'): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .replace(/\.+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, LIMITS.usernameMax);
  if (cleaned.length >= LIMITS.usernameMin) {
    return cleaned;
  }
  const safeSeed = fallbackSeed.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'creator';
  return `${cleaned || 'user'}_${safeSeed}`.slice(0, LIMITS.usernameMax);
}

export function isValidSafeUrl(url: string, allowEmpty = true): boolean {
  const trimmed = url.trim();
  if (!trimmed) return allowEmpty;
  if (trimmed.length > LIMITS.url) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/src/assets/images/')
  );
}

export function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

export function getSortedPair(uidA: string, uidB: string): [string, string, string] {
  const [first, second] = uidA < uidB ? [uidA, uidB] : [uidB, uidA];
  return [first, second, `${first}_${second}`];
}

export function formatCompactCount(num: number): string {
  if (!Number.isFinite(num) || num < 0) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(num);
}

export function formatRelativeTime(timestamp: unknown): string {
  if (!timestamp) return 'Just now';
  let ms = 0;
  if (typeof timestamp === 'object' && timestamp !== null && 'toMillis' in timestamp && typeof (timestamp as { toMillis: () => number }).toMillis === 'function') {
    ms = (timestamp as { toMillis: () => number }).toMillis();
  } else if (typeof timestamp === 'number') {
    ms = timestamp;
  } else if (timestamp instanceof Date) {
    ms = timestamp.getTime();
  }
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatFullDateTime(timestamp: unknown): string {
  if (!timestamp) return 'Just now';
  let ms = 0;
  if (
    typeof timestamp === 'object' &&
    timestamp !== null &&
    'toMillis' in timestamp &&
    typeof (timestamp as { toMillis: () => number }).toMillis === 'function'
  ) {
    ms = (timestamp as { toMillis: () => number }).toMillis();
  } else if (typeof timestamp === 'number') {
    ms = timestamp;
  } else if (timestamp instanceof Date) {
    ms = timestamp.getTime();
  }
  if (!ms) return 'Just now';
  const d = new Date(ms);
  const datePart = d.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} at ${timePart}`;
}

export function detectMediaTypeFromUrl(url: string): 'video' | 'image' {
  const lower = url.toLowerCase().split('?')[0];
  if (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.mov') ||
    lower.endsWith('.ogg') ||
    lower.endsWith('.m4v') ||
    (url.includes('res.cloudinary.com') && lower.includes('/video/upload/')) ||
    (url.includes('firebasestorage') && lower.includes('video'))
  ) {
    return 'video';
  }
  return 'image';
}

function getGraphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

export function getInitials(name: string): string {
  const parts = (name || 'S').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) {
    const chars = getGraphemes(parts[0]);
    return chars.slice(0, 2).join('').toUpperCase();
  }
  const first = getGraphemes(parts[0])[0] || '';
  const last = getGraphemes(parts[parts.length - 1])[0] || '';
  return `${first}${last}`.toUpperCase() || 'S';
}

export const DEFAULT_POST_AUTHOR_NAME = 'Sahidul Islam';

/**
 * Resolves a post author name using strict priority:
 * post.authorName -> auth.displayName -> email prefix -> "Sahidul Islam".
 * Never returns an empty string.
 */
export function resolvePostAuthorName(params: {
  postAuthorName?: string | null;
  authDisplayName?: string | null;
  authEmail?: string | null;
  fallbackProfileName?: string | null;
}): string {
  const fromPost = (params.postAuthorName || '').trim();
  if (fromPost) return fromPost;

  const fromAuthName = (params.authDisplayName || '').trim();
  if (fromAuthName) return fromAuthName;

  const email = (params.authEmail || '').trim();
  const emailPrefix = email.includes('@') ? email.split('@')[0].trim() : email;
  if (emailPrefix) return emailPrefix;

  const fromProfile = (params.fallbackProfileName || '').trim();
  if (fromProfile) return fromProfile;

  return DEFAULT_POST_AUTHOR_NAME;
}

const DUMMY_PAYOUT_PLACEHOLDERS = new Set([
  'bank name, a/c number, ifsc / routin',
  'bank name, a/c number, ifsc / routing',
  'account number, ifsc / routing / swift',
  'yourname@upi',
  'draft setup',
  'pending setup',
]);

export function sanitizePlaceholderPayoutField(value?: string | null): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (DUMMY_PAYOUT_PLACEHOLDERS.has(trimmed.toLowerCase())) {
    return '';
  }
  return trimmed;
}

const EXTENSION_MIME_MAP: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm',
  '3gp': 'video/3gpp',
  '3g2': 'video/3gpp2',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  ogv: 'video/ogg',
  ogg: 'video/ogg',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
};

export function resolveMediaContentType(file: File): string {
  const declared = (file.type || '').trim().toLowerCase();
  if (declared.startsWith('video/') || declared.startsWith('image/')) {
    return declared;
  }
  const parts = (file.name || '').toLowerCase().split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1] : '';
  return EXTENSION_MIME_MAP[ext] || declared || 'application/octet-stream';
}

export function classifyMediaFile(file: File): 'video' | 'image' | null {
  const mime = resolveMediaContentType(file);
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('image/')) return 'image';
  return null;
}

const VLOG_ALLOWED_EXTENSIONS = new Set([
  'mp4',
  'mov',
  'webm',
  'mkv',
  'avi',
  'm4v',
  'ogv',
  'ogg',
  '3gp',
  '3g2',
]);

export function isVlogVideoFile(file: File): boolean {
  if (!file) return false;
  const declared = (file.type || '').trim().toLowerCase();
  if (declared.startsWith('image/') || declared === 'image/gif') return false;
  const parts = (file.name || '').toLowerCase().split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1] : '';
  if (ext === 'gif' || ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp' || ext === 'heic' || ext === 'avif') {
    return false;
  }
  if (declared.startsWith('video/')) return true;
  return VLOG_ALLOWED_EXTENSIONS.has(ext);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  if (mb >= 10) return `${mb.toFixed(1)} MB`;
  return `${Math.max(0.1, mb).toFixed(2)} MB`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '';
  }
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function computeAspectRatioLabel(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return '16:9';
  }
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.14) return '16:9';
  if (Math.abs(ratio - 4 / 3) < 0.12) return '4:3';
  if (Math.abs(ratio - 1) < 0.1) return '1:1';
  if (Math.abs(ratio - 9 / 16) < 0.1) return '9:16';
  if (Math.abs(ratio - 4 / 5) < 0.08) return '4:5';
  if (ratio > 1.9) return '21:9';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const w = Math.round(width);
  const h = Math.round(height);
  const d = gcd(w, h) || 1;
  return `${Math.round(w / d)}:${Math.round(h / d)}`.slice(0, 16);
}

export interface ExternalVideoEmbed {
  kind: 'iframe' | 'video' | 'link';
  src: string;
  thumbnailUrl: string;
  provider: string;
}

function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] || '';
    return /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
    const match = url.pathname.match(/\/(embed|shorts|live)\/([a-zA-Z0-9_-]{6,20})/);
    if (match) return match[2];
  }
  return null;
}

function extractGoogleDriveId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'drive.google.com') return null;
  const fileMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch) return fileMatch[1];
  const idParam = url.searchParams.get('id');
  if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) return idParam;
  return null;
}

function extractVimeoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null;
  const match = url.pathname.match(/\/(?:video\/)?(\d{5,15})/);
  return match ? match[1] : null;
}

export function getExternalVideoEmbed(rawUrl: string): ExternalVideoEmbed | null {
  const trimmed = (rawUrl || '').trim();
  if (!isValidSafeUrl(trimmed, false)) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

  const ytId = extractYouTubeId(parsed);
  if (ytId) {
    return {
      kind: 'iframe',
      src: `https://www.youtube-nocookie.com/embed/${ytId}`,
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
      provider: 'YouTube',
    };
  }

  const driveId = extractGoogleDriveId(parsed);
  if (driveId) {
    return {
      kind: 'iframe',
      src: `https://drive.google.com/file/d/${driveId}/preview`,
      thumbnailUrl: '',
      provider: 'Google Drive',
    };
  }

  const vimeoId = extractVimeoId(parsed);
  if (vimeoId) {
    return {
      kind: 'iframe',
      src: `https://player.vimeo.com/video/${vimeoId}`,
      thumbnailUrl: '',
      provider: 'Vimeo',
    };
  }

  const lowerPath = parsed.pathname.toLowerCase();
  const isDirectVideo =
    /\.(mp4|mov|webm|mkv|avi|m4v|ogv|ogg|3gp)$/i.test(lowerPath) ||
    (parsed.hostname.includes('res.cloudinary.com') && lowerPath.includes('/video/upload/'));

  if (isDirectVideo) {
    return {
      kind: 'video',
      src: trimmed,
      thumbnailUrl: '',
      provider: parsed.hostname.includes('res.cloudinary.com') ? 'Cloudinary' : 'Direct video',
    };
  }

  return {
    kind: 'link',
    src: trimmed,
    thumbnailUrl: '',
    provider: parsed.hostname.replace(/^www\./, ''),
  };
}

export function isValidVideoUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !isValidSafeUrl(trimmed, false)) return false;
  if (/\.(gif|jpg|jpeg|png|webp|bmp|svg|heic|avif)(\?.*)?$/i.test(trimmed)) {
    return false;
  }
  const embed = getExternalVideoEmbed(trimmed);
  return Boolean(embed && (embed.kind === 'iframe' || embed.kind === 'video'));
}
