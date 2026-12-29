import type { ReelOverlayItem } from '../types/socialx';

export interface ReelFilterPreset {
  id: string;
  label: string;
  css: string;
}

export const REEL_FILTERS: ReelFilterPreset[] = [
  { id: 'none', label: 'Original', css: '' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.38) contrast(1.08)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.22) saturate(1.25) brightness(1.03)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(12deg) saturate(1.1) brightness(1.02)' },
  { id: 'noir', label: 'Noir', css: 'grayscale(1) contrast(1.25)' },
  { id: 'fade', label: 'Fade', css: 'contrast(0.86) brightness(1.08) saturate(0.85)' },
  { id: 'vintage', label: 'Vintage', css: 'sepia(0.4) contrast(0.95) brightness(0.96)' },
  { id: 'cinema', label: 'Cinema', css: 'contrast(1.18) saturate(0.92) brightness(0.94)' },
];

export const REEL_AUDIO_PRESETS: { id: string; title: string; artist: string; duration: string }[] = [
  { id: 'original', title: 'Original audio', artist: 'Video sound', duration: 'Clip' },
  { id: 'blue-hour', title: 'Blue Hour Lo-Fi', artist: 'Ambient Pulse', duration: '0:30' },
  { id: 'golden-coast', title: 'Golden Coast', artist: 'Coastal Drift', duration: '0:45' },
  { id: 'midnight-drive', title: 'Midnight Drive', artist: 'Synth Wave', duration: '0:32' },
  { id: 'market-beat', title: 'Market Beat', artist: 'Street Percussion', duration: '0:28' },
  { id: 'acoustic-breeze', title: 'Acoustic Breeze', artist: 'Studio Strings', duration: '0:40' },
  { id: 'soft-keys', title: 'Soft Piano Keys', artist: 'Quiet Hours', duration: '0:35' },
];

export const REEL_TEXT_FONTS: { id: NonNullable<ReelOverlayItem['fontFamily']>; label: string; cssClass: string }[] = [
  { id: 'sans', label: 'Modern', cssClass: 'font-sans' },
  { id: 'bold', label: 'Strong', cssClass: 'font-sans font-black tracking-tight uppercase' },
  { id: 'serif', label: 'Classic', cssClass: 'font-serif italic' },
  { id: 'mono', label: 'Type', cssClass: 'font-mono tracking-wide' },
  { id: 'script', label: 'Soft', cssClass: 'font-serif font-medium' },
];

export const REEL_TEXT_COLORS = [
  '#FFFFFF',
  '#0F172A',
  '#1877F2',
  '#EF4444',
  '#F59E0B',
  '#10B981',
  '#EC4899',
  '#A855F7',
];

export const REEL_STICKERS = [
  '❤️', '🔥', '✨', '😍', '😂', '😭', '💔', '🎉',
  '🌹', '🌸', '⭐', '💯', '👑', '🎵', '🎶', '🎬',
  '📸', '🚀', '🌈', '🦋', '☀️', '🌙', '💫', '👏',
  '🙌', '🫶', '😎', '🥰', '🤩', '🥳', '📍', 'NEW',
];

export const REEL_LOCATIONS = [
  'Kolkata, India',
  'Dhaka, Bangladesh',
  'Mumbai, India',
  'New Delhi, India',
  'Bengaluru, India',
  'Singapore',
  'Dubai, UAE',
  'London, UK',
  'New York, USA',
];

export const REEL_GROUPS = [
  { id: 'creators', name: 'SocialX Creators Club', members: '12.4k members' },
  { id: 'reels-viral', name: 'Short Videos & Reels Hub', members: '28.9k members' },
  { id: 'travel', name: 'Travel & Coastal Vibes', members: '8.2k members' },
  { id: 'music', name: 'Music & Lip-Sync Stage', members: '15.1k members' },
  { id: 'food', name: 'Street Food & Kitchens', members: '9.7k members' },
  { id: 'daily', name: 'Daily Moments Community', members: '6.5k members' },
];

export function computeVideoFilterCss(
  filterId?: string,
  brightness = 100,
  contrast = 100,
  saturation = 100
): string {
  const parts: string[] = [];
  const preset = REEL_FILTERS.find((f) => f.id === filterId);
  if (preset?.css) parts.push(preset.css);
  if (brightness !== 100) parts.push(`brightness(${(brightness / 100).toFixed(2)})`);
  if (contrast !== 100) parts.push(`contrast(${(contrast / 100).toFixed(2)})`);
  if (saturation !== 100) parts.push(`saturate(${(saturation / 100).toFixed(2)})`);
  return parts.join(' ').trim();
}

export function getOverlayFontClass(fontFamily?: ReelOverlayItem['fontFamily']): string {
  const match = REEL_TEXT_FONTS.find((f) => f.id === fontFamily);
  return match ? match.cssClass : 'font-sans';
}

export function parseReelOverlays(overlaysJson?: string): ReelOverlayItem[] {
  if (!overlaysJson) return [];
  try {
    const parsed = JSON.parse(overlaysJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is ReelOverlayItem => {
        if (!item || typeof item !== 'object') return false;
        const candidate = item as Partial<ReelOverlayItem>;
        return (
          typeof candidate.id === 'string' &&
          (candidate.kind === 'text' || candidate.kind === 'sticker') &&
          typeof candidate.content === 'string' &&
          typeof candidate.x === 'number' &&
          typeof candidate.y === 'number'
        );
      })
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function getCropAspectClass(cropRatio?: string): string {
  switch (cropRatio) {
    case '4:5':
      return 'aspect-[4/5]';
    case '1:1':
      return 'aspect-square';
    case '16:9':
      return 'aspect-video';
    default:
      return 'w-full h-full';
  }
}

export function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export async function captureVideoFrameBlob(
  videoUrl: string,
  timeSec: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    if (!videoUrl.startsWith('blob:')) {
      video.crossOrigin = 'anonymous';
    }
    video.muted = true;
    video.playsInline = true;
    video.src = videoUrl;

    const cleanup = () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 4500);

    video.onloadedmetadata = () => {
      const clamped = Math.min(Math.max(timeSec, 0), Math.max(0, (video.duration || 1) - 0.1));
      video.currentTime = clamped;
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        const targetW = Math.min(video.videoWidth || 540, 720);
        const scale = targetW / (video.videoWidth || 540);
        const targetH = Math.round((video.videoHeight || 960) * scale);
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve(null);
          return;
        }
        ctx.drawImage(video, 0, 0, targetW, targetH);
        canvas.toBlob(
          (blob) => {
            cleanup();
            resolve(blob);
          },
          'image/jpeg',
          0.86
        );
      } catch {
        cleanup();
        resolve(null);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };
  });
}
