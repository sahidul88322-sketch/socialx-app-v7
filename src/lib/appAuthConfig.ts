import { DEFAULT_COVER_URL } from '../data/showcase';
import type { PublicUser } from '../types/socialx';

export const APP_AUTH_CONFIG = {
  enableGoogleSignIn: false,
  skipToSaveLoginInfo: true,
  defaultAccount: {
    name: 'Nasima Khatun',
    email: 'nasimakhatun09087@gmail.com',
  },
} as const;

export const LOCAL_SESSION_STORAGE_KEY = 'socialx_local_session';
export const SAVED_ACCOUNT_STORAGE_KEY = 'socialx_saved_account';
export const LOCAL_SESSION_UID_PREFIX = 'local_';

export interface SavedAccountInfo {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  isLocalSession?: boolean;
}

export function isLocalSessionUser(user: PublicUser | null | undefined): boolean {
  return Boolean(user?.uid?.startsWith(LOCAL_SESSION_UID_PREFIX));
}

export function buildDefaultLocalProfile(
  name: string = APP_AUTH_CONFIG.defaultAccount.name,
  email: string = APP_AUTH_CONFIG.defaultAccount.email,
  photoURL = ''
): PublicUser {
  const safeEmail = email.trim() || APP_AUTH_CONFIG.defaultAccount.email;
  const safeName = name.trim() || APP_AUTH_CONFIG.defaultAccount.name;
  const slug = (safeEmail.split('@')[0] || 'nasima')
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 24);
  const uid = `${LOCAL_SESSION_UID_PREFIX}${slug || 'user'}`;

  return {
    uid,
    displayName: safeName.slice(0, 60),
    username: (slug || 'socialx_user').slice(0, 30),
    bio: 'Welcome to SocialX.',
    photoURL,
    coverURL: DEFAULT_COVER_URL,
    visibility: 'public',
    followersCount: 0,
    followingCount: 0,
    reelsCount: 0,
    postsCount: 0,
  };
}

export function readStoredLocalSession(): PublicUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedAccountInfo>;
    if (!parsed || (!parsed.displayName && !parsed.email)) return null;
    return buildDefaultLocalProfile(
      parsed.displayName || APP_AUTH_CONFIG.defaultAccount.name,
      parsed.email || APP_AUTH_CONFIG.defaultAccount.email,
      parsed.photoURL || ''
    );
  } catch {
    return null;
  }
}

export function storeLocalSession(info: {
  displayName: string;
  email: string;
  photoURL?: string;
}): PublicUser {
  const profile = buildDefaultLocalProfile(
    info.displayName,
    info.email,
    info.photoURL || ''
  );

  if (typeof window !== 'undefined') {
    const payload: SavedAccountInfo = {
      uid: profile.uid,
      displayName: profile.displayName,
      email: info.email.trim() || APP_AUTH_CONFIG.defaultAccount.email,
      photoURL: profile.photoURL,
      isLocalSession: true,
    };
    try {
      localStorage.setItem(LOCAL_SESSION_STORAGE_KEY, JSON.stringify(payload));
      localStorage.setItem(SAVED_ACCOUNT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }

  return profile;
}

export function clearStoredLocalSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LOCAL_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
