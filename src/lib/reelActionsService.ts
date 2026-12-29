import {
  onValue,
  ref as rtdbRef,
  remove as rtdbRemove,
  set as rtdbSet,
} from 'firebase/database';
import { databaseURL, rtdb } from './firebase';

export type ReelCommentAudience = 'everyone' | 'followers' | 'off';

export interface ReelNextSummary {
  id?: string;
  authorName?: string;
  authorAvatar?: string;
  caption?: string;
  durationLabel?: string;
  thumbnailURL?: string;
}

export interface RealtimeReelDetails {
  authorUid?: string;
  authorName?: string;
  authorAvatar?: string;
  videoUrl?: string;
  isAiContent?: boolean;
  caption?: string;
  likesCount?: number;
  commentsCount?: number;
  sharesCount?: number;
  durationLabel?: string;
  nextReel?: ReelNextSummary | null;
}

export interface ReelUserPrefs {
  highlighted?: boolean;
  pinned?: boolean;
  remixEnabled?: boolean;
  transcriptText?: string;
  audioLanguage?: string;
  isAiContent?: boolean;
  productNote?: string;
  editedCaption?: string;
  commentAudience?: ReelCommentAudience;
  archived?: boolean;
}

const SAVED_REELS_KEY = 'socialx_saved_reels_v1';
const REEL_PREFS_KEY = 'socialx_reel_prefs_v1';

function readLocalSavedReels(uid: string | null | undefined): Set<string> {
  if (!uid) return new Set();
  try {
    const raw = window.localStorage.getItem(`${SAVED_REELS_KEY}:${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeLocalSavedReels(uid: string, ids: Set<string>): void {
  try {
    window.localStorage.setItem(`${SAVED_REELS_KEY}:${uid}`, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}

function readLocalReelPrefs(uid: string | null | undefined): Record<string, ReelUserPrefs> {
  if (!uid) return {};
  try {
    const raw = window.localStorage.getItem(`${REEL_PREFS_KEY}:${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ReelUserPrefs>) : {};
  } catch {
    return {};
  }
}

function writeLocalReelPrefs(uid: string, prefs: Record<string, ReelUserPrefs>): void {
  try {
    window.localStorage.setItem(`${REEL_PREFS_KEY}:${uid}`, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function subscribeRealtimeDbReel(
  reelId: string | null | undefined,
  onChange: (details: RealtimeReelDetails | null) => void
): () => void {
  if (!reelId || !rtdb || !databaseURL) {
    onChange(null);
    return () => {};
  }
  const nodeRef = rtdbRef(rtdb, `reels/${reelId}`);
  return onValue(
    nodeRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange(null);
        return;
      }
      const raw = (snapshot.val() || {}) as Record<string, unknown>;
      const nextRaw =
        raw.nextReel && typeof raw.nextReel === 'object'
          ? (raw.nextReel as Record<string, unknown>)
          : null;

      onChange({
        authorUid:
          typeof raw.authorUid === 'string'
            ? raw.authorUid
            : typeof raw.authorId === 'string'
              ? raw.authorId
              : undefined,
        authorName: typeof raw.authorName === 'string' ? raw.authorName : undefined,
        authorAvatar:
          typeof raw.authorAvatar === 'string'
            ? raw.authorAvatar
            : typeof raw.authorPhotoURL === 'string'
              ? raw.authorPhotoURL
              : undefined,
        videoUrl:
          typeof raw.videoUrl === 'string'
            ? raw.videoUrl
            : typeof raw.secure_url === 'string'
              ? raw.secure_url
              : undefined,
        isAiContent: typeof raw.isAiContent === 'boolean' ? raw.isAiContent : undefined,
        caption: typeof raw.caption === 'string' ? raw.caption : undefined,
        likesCount: typeof raw.likesCount === 'number' && Number.isFinite(raw.likesCount) ? raw.likesCount : undefined,
        commentsCount:
          typeof raw.commentsCount === 'number' && Number.isFinite(raw.commentsCount)
            ? raw.commentsCount
            : undefined,
        sharesCount:
          typeof raw.sharesCount === 'number' && Number.isFinite(raw.sharesCount)
            ? raw.sharesCount
            : undefined,
        durationLabel: typeof raw.durationLabel === 'string' ? raw.durationLabel : undefined,
        nextReel: nextRaw
          ? {
              id: typeof nextRaw.id === 'string' ? nextRaw.id : undefined,
              authorName: typeof nextRaw.authorName === 'string' ? nextRaw.authorName : undefined,
              authorAvatar:
                typeof nextRaw.authorAvatar === 'string' ? nextRaw.authorAvatar : undefined,
              caption: typeof nextRaw.caption === 'string' ? nextRaw.caption : undefined,
              durationLabel:
                typeof nextRaw.durationLabel === 'string' ? nextRaw.durationLabel : undefined,
              thumbnailURL:
                typeof nextRaw.thumbnailURL === 'string' ? nextRaw.thumbnailURL : undefined,
            }
          : null,
      });
    },
    () => {
      onChange(null);
    }
  );
}

export function subscribeSavedReelIds(
  uid: string | null | undefined,
  onChange: (ids: Set<string>) => void
): () => void {
  if (!uid) {
    onChange(new Set());
    return () => {};
  }

  onChange(readLocalSavedReels(uid));

  if (!rtdb || !databaseURL) {
    return () => {};
  }

  const nodeRef = rtdbRef(rtdb, `users/${uid}/savedReels`);
  return onValue(
    nodeRef,
    (snapshot) => {
      const next = new Set<string>();
      if (snapshot.exists()) {
        const val = snapshot.val() as Record<string, unknown>;
        Object.entries(val).forEach(([reelId, flag]) => {
          if (flag) next.add(reelId);
        });
      }
      writeLocalSavedReels(uid, next);
      onChange(next);
    },
    () => {
      onChange(readLocalSavedReels(uid));
    }
  );
}

export async function toggleSavedReel(
  uid: string,
  reelId: string,
  currentlySaved: boolean
): Promise<boolean> {
  const nextSaved = !currentlySaved;
  const local = readLocalSavedReels(uid);
  if (nextSaved) local.add(reelId);
  else local.delete(reelId);
  writeLocalSavedReels(uid, local);

  if (rtdb && databaseURL) {
    try {
      const itemRef = rtdbRef(rtdb, `users/${uid}/savedReels/${reelId}`);
      if (nextSaved) {
        await rtdbSet(itemRef, Date.now());
      } else {
        await rtdbRemove(itemRef);
      }
    } catch {
      // keep local persistence silently if RTDB rule/connection unavailable
    }
  }

  return nextSaved;
}

export function subscribeReelPrefs(
  uid: string | null | undefined,
  onChange: (prefs: Record<string, ReelUserPrefs>) => void
): () => void {
  if (!uid) {
    onChange({});
    return () => {};
  }

  onChange(readLocalReelPrefs(uid));

  if (!rtdb || !databaseURL) {
    return () => {};
  }

  const nodeRef = rtdbRef(rtdb, `users/${uid}/reelPrefs`);
  return onValue(
    nodeRef,
    (snapshot) => {
      const next: Record<string, ReelUserPrefs> = {};
      if (snapshot.exists()) {
        const val = snapshot.val() as Record<string, ReelUserPrefs | null>;
        Object.entries(val).forEach(([reelId, item]) => {
          if (item && typeof item === 'object') {
            next[reelId] = item;
          }
        });
      }
      writeLocalReelPrefs(uid, next);
      onChange(next);
    },
    () => {
      onChange(readLocalReelPrefs(uid));
    }
  );
}

export async function saveReelPrefs(
  uid: string,
  reelId: string,
  patch: Partial<ReelUserPrefs>
): Promise<ReelUserPrefs> {
  const all = readLocalReelPrefs(uid);
  const merged: ReelUserPrefs = {
    ...(all[reelId] || {}),
    ...patch,
  };
  all[reelId] = merged;
  writeLocalReelPrefs(uid, all);

  if (rtdb && databaseURL) {
    try {
      await rtdbSet(rtdbRef(rtdb, `users/${uid}/reelPrefs/${reelId}`), merged);
    } catch {
      // keep local persistence silently if RTDB unavailable
    }
  }

  return merged;
}

const SAVED_AUDIO_KEY = 'socialx_saved_audio_v1';

export interface SavedAudioItem {
  key: string;
  title: string;
  creatorName: string;
  audioLabel: string;
  savedAt: number;
}

export function normalizeAudioKey(audioLabel: string): string {
  return (
    audioLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u0980-\u09ff]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80) || 'original_audio'
  );
}

export function formatReelAudioLabel(authorName: string, audioTrack?: string | null): string {
  const cleanTrack = (audioTrack || '').trim();
  const cleanAuthor = (authorName || 'Creator').trim() || 'Creator';
  if (!cleanTrack || cleanTrack.toLowerCase() === 'original audio') {
    return `${cleanAuthor} · Original audio`;
  }
  return cleanTrack;
}

export function isOriginalAudioTrack(audioTrack?: string | null): boolean {
  const lower = (audioTrack || '').trim().toLowerCase();
  return !lower || lower === 'original audio' || lower.includes('original audio');
}

function readLocalSavedAudio(uid: string | null | undefined): Record<string, SavedAudioItem> {
  if (!uid) return {};
  try {
    const raw = window.localStorage.getItem(`${SAVED_AUDIO_KEY}:${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SavedAudioItem>) : {};
  } catch {
    return {};
  }
}

function writeLocalSavedAudio(uid: string, items: Record<string, SavedAudioItem>): void {
  try {
    window.localStorage.setItem(`${SAVED_AUDIO_KEY}:${uid}`, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function subscribeSavedAudioKeys(
  uid: string | null | undefined,
  onChange: (keys: Set<string>) => void
): () => void {
  if (!uid) {
    onChange(new Set());
    return () => {};
  }
  const initial = readLocalSavedAudio(uid);
  onChange(new Set(Object.keys(initial)));

  if (!rtdb || !databaseURL) {
    return () => {};
  }

  const nodeRef = rtdbRef(rtdb, `users/${uid}/savedAudio`);
  return onValue(
    nodeRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange(new Set(Object.keys(readLocalSavedAudio(uid))));
        return;
      }
      const val = snapshot.val() as Record<string, SavedAudioItem | boolean | null>;
      const merged: Record<string, SavedAudioItem> = { ...readLocalSavedAudio(uid) };
      Object.entries(val).forEach(([key, entry]) => {
        if (entry && typeof entry === 'object') {
          merged[key] = entry;
        }
      });
      writeLocalSavedAudio(uid, merged);
      onChange(new Set(Object.keys(merged)));
    },
    () => {
      onChange(new Set(Object.keys(readLocalSavedAudio(uid))));
    }
  );
}

export async function toggleSavedAudio(
  uid: string,
  item: Omit<SavedAudioItem, 'savedAt'>,
  currentlySaved: boolean
): Promise<boolean> {
  const nextSaved = !currentlySaved;
  const all = readLocalSavedAudio(uid);
  if (nextSaved) {
    all[item.key] = { ...item, savedAt: Date.now() };
  } else {
    delete all[item.key];
  }
  writeLocalSavedAudio(uid, all);

  if (rtdb && databaseURL) {
    try {
      const nodeRef = rtdbRef(rtdb, `users/${uid}/savedAudio/${item.key}`);
      if (nextSaved) {
        await rtdbSet(nodeRef, all[item.key]);
      } else {
        await rtdbRemove(nodeRef);
      }
    } catch {
      // keep local persistence silently if RTDB rule/connection unavailable
    }
  }

  return nextSaved;
}

