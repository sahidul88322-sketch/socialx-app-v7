import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app, db } from './firebase';

const VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim() || '';

export type BrowserNotificationState = 'unsupported' | 'default' | 'granted' | 'denied';

export function getBrowserNotificationPermission(): BrowserNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isFcmConfigured(): boolean {
  return Boolean(VAPID_KEY);
}

function hashTokenId(token: string): string {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `tok_${Math.abs(hash >>> 0).toString(16)}`;
}

function detectPlatformLabel(): string {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android-web';
  if (ua.includes('iphone') || ua.includes('ipad')) return 'ios-web';
  return 'desktop-web';
}

export async function registerFcmTokenForUser(uid: string): Promise<string | null> {
  if (!uid || !VAPID_KEY) return null;
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return null;
  }
  if (Notification.permission !== 'granted') return null;

  try {
    const supported = await isSupported();
    if (!supported) return null;

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    if (!token) return null;

    const tokenId = hashTokenId(token);
    await setDoc(
      doc(db, 'users', uid, 'fcmTokens', tokenId),
      {
        uid,
        token: token.slice(0, 512),
        platform: detectPlatformLabel(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return token;
  } catch {
    return null;
  }
}

export async function requestCallNotificationPermission(
  uid?: string
): Promise<BrowserNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted' && uid) {
      void registerFcmTokenForUser(uid);
    }
    return perm;
  } catch {
    return Notification.permission;
  }
}

export function showLocalIncomingCallNotification(params: {
  callId: string;
  callerName: string;
  callerPhotoURL?: string;
  callType: 'audio' | 'video';
}): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const label = params.callType === 'video' ? 'Incoming Video Call' : 'Incoming Audio Call';
  try {
    const notif = new Notification(`${params.callerName} — ${label}`, {
      body: 'Tap to answer or decline in SocialX.',
      icon: params.callerPhotoURL || undefined,
      tag: `socialx-call-${params.callId}`,
      requireInteraction: true,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus errors
      }
      notif.close();
    };
  } catch {
    // Some Android browsers require ServiceWorkerRegistration.showNotification
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(`${params.callerName} — ${label}`, {
            body: 'Tap to answer or decline in SocialX.',
            icon: params.callerPhotoURL || undefined,
            tag: `socialx-call-${params.callId}`,
            requireInteraction: true,
            data: { callId: params.callId, type: 'incoming_call' },
          })
        )
        .catch(() => {});
    }
  }
}
