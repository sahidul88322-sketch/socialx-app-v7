import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  orderBy,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import {
  limitToLast,
  onValue,
  orderByChild,
  query as rtdbQuery,
  ref as rtdbRef,
  remove as rtdbRemove,
  set as rtdbSet,
} from 'firebase/database';
import type { User } from 'firebase/auth';
import {
  auth,
  databaseURL,
  db,
  handleFirestoreError,
  OperationType,
  rtdb,
  storage,
  storageBucketName,
} from './firebase';
import { DEFAULT_COVER_URL } from '../data/showcase';
import type {
  ChatMessage,
  Conversation,
  FeedPost,
  FollowerRecord,
  PaymentAccount,
  PaymentMethod,
  PayoutAdminEntry,
  PublicUser,
  Reel,
  SocialComment,
  SocialNotification,
  Story,
  VideoSegment,
  VideoSegmentationStatus,
  WithdrawalRequest,
} from '../types/socialx';
import type { UploadedVideoSegment } from './cloudinary';
import {
  clampText,
  classifyMediaFile,
  detectMediaTypeFromUrl,
  getExternalVideoEmbed,
  getSortedPair,
  ID_PATTERN,
  isValidSafeUrl,
  isValidVideoUrl,
  LIMITS,
  makeSafeId,
  normalizeUsername,
  resolveMediaContentType,
  resolvePostAuthorName,
  sanitizePlaceholderPayoutField,
} from './validation';

// --- Storage Error & Upload Helpers ---
export function formatStorageError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const fallbackMsg = err instanceof Error ? err.message : String(err || 'Upload failed.');
  const bucketLabel = storageBucketName || 'configured Firebase Storage bucket';

  switch (code) {
    case 'storage/unauthenticated':
      return 'Please sign in with Google before uploading media (storage/unauthenticated).';
    case 'storage/unauthorized':
      return `Upload denied by Firebase Storage rules for ${bucketLabel}. Confirm storage.rules is published and matches this account (storage/unauthorized).`;
    case 'storage/bucket-not-found':
      return `Firebase Storage bucket "${bucketLabel}" was not found. Enable Storage in Firebase Console to create the default bucket (storage/bucket-not-found).`;
    case 'storage/project-not-found':
      return 'Firebase project configuration could not be found for Storage (storage/project-not-found).';
    case 'storage/object-not-found':
      return 'Uploaded file could not be located in Firebase Storage (storage/object-not-found).';
    case 'storage/quota-exceeded':
      return 'Firebase Storage quota exceeded for this project (storage/quota-exceeded).';
    case 'storage/retry-limit-exceeded':
      return 'Upload timed out. Check your connection and try again (storage/retry-limit-exceeded).';
    case 'storage/canceled':
      return 'Upload was canceled before finishing (storage/canceled).';
    case 'storage/invalid-checksum':
      return 'File transfer failed checksum validation. Please retry (storage/invalid-checksum).';
    case 'storage/unknown':
      return `Firebase Storage upload failed on ${bucketLabel}. Verify the bucket exists, CORS allows this origin, and storage.rules is published (storage/unknown).`;
    default:
      return fallbackMsg;
  }
}

export async function uploadMediaFile(
  folder: 'avatars' | 'covers' | 'reels' | 'posts' | 'stories',
  uid: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error(
      'Please sign in with Google before uploading media (storage/unauthenticated).'
    );
  }

  const contentType = resolveMediaContentType(file);
  const mediaKind = classifyMediaFile(file);
  if (!mediaKind) {
    throw new Error('Unsupported file format. Please choose a valid video or image file.');
  }

  if (file.size <= 0) {
    throw new Error('Selected file appears to be empty. Please choose another file.');
  }

  if (!storageBucketName) {
    throw new Error(
      'Firebase Storage bucket is missing in firebase-applet-config.json (storage/bucket-not-found).'
    );
  }

  // Ensure a fresh Firebase Auth ID token is attached before starting Storage upload.
  await currentUser.getIdToken();

  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64)}`;
  const path = `${folder}/${uid}/${safeName}`;
  const storageRef = ref(storage, path);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType,
      customMetadata: {
        ownerUid: uid,
        mediaKind,
      },
    });
    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (error) => {
        const storageError = error as {
          code?: string;
          message?: string;
          customData?: { serverResponse?: string };
        };
        console.error('Firebase Storage Upload Error:', {
          code: storageError.code,
          message: storageError.message,
          bucket: storageBucketName,
          path,
          contentType,
          size: file.size,
          serverResponse: storageError.customData?.serverResponse,
        });
        reject(new Error(formatStorageError(error)));
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          console.error('Firebase Storage getDownloadURL Error:', {
            bucket: storageBucketName,
            path,
            err,
          });
          reject(new Error(formatStorageError(err)));
        }
      }
    );
  });
}

// --- Profile Sync & Management ---
const inFlightProfileSync = new Map<string, Promise<PublicUser>>();

export function ensureUserProfiles(user: User): Promise<PublicUser> {
  const existingPromise = inFlightProfileSync.get(user.uid);
  if (existingPromise) return existingPromise;

  const promise = syncUserProfilesInternal(user).finally(() => {
    inFlightProfileSync.delete(user.uid);
  });
  inFlightProfileSync.set(user.uid, promise);
  return promise;
}

async function syncUserProfilesInternal(user: User): Promise<PublicUser> {
  const uid = user.uid;
  const privateRef = doc(db, 'users', uid);
  const publicRef = doc(db, 'publicUsers', uid);

  try {
    const privateSnap = await getDoc(privateRef);
    const email = (user.email || 'user@socialx.app').slice(0, 254);
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  try {
    const publicSnap = await getDoc(publicRef);
    if (publicSnap.exists()) {
      return publicSnap.data() as PublicUser;
    }
    const emailPrefix = (user.email || '').split('@')[0] || 'creator';
    const rawName = user.displayName || emailPrefix;
    const displayName = clampText(rawName, LIMITS.displayName) || 'SocialX Creator';
    const username = normalizeUsername(emailPrefix, uid);
    const photoURL = user.photoURL && isValidSafeUrl(user.photoURL) ? user.photoURL.slice(0, LIMITS.profileUrl) : '';
    const newProfile: PublicUser = {
      uid,
      displayName,
      username,
      bio: 'Sharing short moments on SocialX.',
      photoURL,
      coverURL: DEFAULT_COVER_URL,
      visibility: 'public',
      followersCount: 0,
      followingCount: 0,
      reelsCount: 0,
      postsCount: 0,
    };
    await setDoc(publicRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicUsers/${uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    username: string;
    bio: string;
    photoURL: string;
    coverURL: string;
  }
): Promise<void> {
  const path = `publicUsers/${uid}`;
  const cleanPhoto = isValidSafeUrl(updates.photoURL) ? updates.photoURL.trim().slice(0, LIMITS.profileUrl) : '';
  const cleanCover = isValidSafeUrl(updates.coverURL) ? updates.coverURL.trim().slice(0, LIMITS.profileUrl) : '';
  try {
    await updateDoc(doc(db, 'publicUsers', uid), {
      displayName: clampText(updates.displayName, LIMITS.displayName) || 'SocialX Creator',
      username: normalizeUsername(updates.username, uid),
      bio: clampText(updates.bio, LIMITS.bio),
      photoURL: cleanPhoto,
      coverURL: cleanCover,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveUserCoverToRealtimeDb(
  uid: string,
  coverUrl: string
): Promise<{ saved: boolean; reason?: string }> {
  if (!rtdb || !databaseURL) {
    return {
      saved: false,
      reason: 'Firebase Realtime Database URL is not configured.',
    };
  }
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    return {
      saved: false,
      reason: 'Not signed in as profile owner.',
    };
  }
  const trimmed = coverUrl.trim();
  const safeRemoteUrl =
    trimmed.startsWith('https://') ? trimmed.slice(0, LIMITS.profileUrl) : '';
  try {
    await rtdbSet(rtdbRef(rtdb, `users/${uid}/profile`), {
      coverUrl: safeRemoteUrl,
      bannerUrl: safeRemoteUrl,
      updatedAt: Date.now(),
    });
    return { saved: true };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.warn('RTDB cover sync skipped:', detail);
    return { saved: false, reason: detail };
  }
}

export async function updateUserCoverBanner(
  uid: string,
  coverURL: string
): Promise<{ rtdbSaved: boolean }> {
  const path = `publicUsers/${uid}`;
  const cleanCover = isValidSafeUrl(coverURL)
    ? coverURL.trim().slice(0, LIMITS.profileUrl)
    : '';
  try {
    await updateDoc(doc(db, 'publicUsers', uid), {
      coverURL: cleanCover,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  const rtdbRes = await saveUserCoverToRealtimeDb(uid, cleanCover);
  return { rtdbSaved: rtdbRes.saved };
}

export async function fetchPublicUsers(max = 40): Promise<PublicUser[]> {
  try {
    const q = query(
      collection(db, 'publicUsers'),
      where('visibility', '==', 'public'),
      limit(max)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicUsers');
  }
}

export async function fetchPublicUserById(uid: string): Promise<PublicUser | null> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) return null;
  const path = `publicUsers/${cleanUid}`;
  try {
    const snap = await getDoc(doc(db, 'publicUsers', cleanUid));
    if (!snap.exists()) return null;
    return snap.data() as PublicUser;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribePublicUsers(
  onData: (users: PublicUser[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'publicUsers'),
    where('visibility', '==', 'public'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as PublicUser)),
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'publicUsers');
    }
  );
}

// --- Notifications Helper (safe fire-and-forget when actor != recipient) ---
async function createNotification(input: {
  recipientId: string;
  actor: PublicUser;
  type: SocialNotification['type'];
  targetId: string;
  targetPreview: string;
}): Promise<void> {
  if (!input.recipientId || input.recipientId === input.actor.uid) return;
  if (input.recipientId.startsWith('socialx-featured')) return;
  const id = makeSafeId('notif');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      recipientId: input.recipientId,
      actorId: input.actor.uid,
      actorName: clampText(input.actor.displayName, LIMITS.displayName) || 'Someone',
      actorPhotoURL: isValidSafeUrl(input.actor.photoURL) ? input.actor.photoURL.slice(0, LIMITS.profileUrl) : '',
      type: input.type,
      targetId: input.targetId.slice(0, 128),
      targetPreview: clampText(input.targetPreview, LIMITS.notificationPreview),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification create skipped:', err);
  }
}

// --- Reels CRUD & Realtime Sync ---
export async function fetchPublicReels(max = 30): Promise<Reel[]> {
  try {
    const q = query(
      collection(db, 'reels'),
      where('visibility', '==', 'public'),
      limit(max)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Reel)
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reels');
  }
}

export function subscribePublicReels(
  onData: (reels: Reel[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'reels'), where('visibility', '==', 'public'), limit(35));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Reel)
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'reels');
    }
  );
}

export function subscribeMyReels(
  uid: string,
  onData: (reels: Reel[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'reels'), where('authorId', '==', uid), limit(35));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Reel)
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'reels');
    }
  );
}

export async function saveReelToRealtimeDb(record: {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  secure_url: string;
  public_id: string;
  thumbnailURL?: string;
  caption?: string;
  visibility: 'public' | 'friends' | 'private';
  location?: string;
  mediaType: 'video' | 'image';
  videoId?: string;
  originalMediaURL?: string;
  originalPublicId?: string;
  segmentDurationSec?: number;
  segmentCount?: number;
  segmentationStatus?: VideoSegmentationStatus;
  segments?: UploadedVideoSegment[];
}): Promise<{ saved: boolean; reason?: string }> {
  if (!rtdb || !databaseURL) {
    return {
      saved: false,
      reason:
        'Firebase Realtime Database URL is not configured yet (set VITE_FIREBASE_DATABASE_URL after enabling Realtime Database in Firebase Console).',
    };
  }
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== record.authorId) {
    throw new Error('Please sign in with Google before saving to Firebase Realtime Database.');
  }
  if (!record.secure_url.startsWith('https://') || !record.public_id.trim()) {
    throw new Error('Cannot save invalid Cloudinary media metadata to Realtime Database.');
  }

  const createdAt = Date.now();
  const payload: Record<string, unknown> = {
    id: record.id,
    authorId: record.authorId,
    authorName: clampText(record.authorName, LIMITS.displayName) || 'SocialX Creator',
    authorUsername: normalizeUsername(record.authorUsername, record.authorId),
    secure_url: record.secure_url.trim().slice(0, LIMITS.url),
    public_id: record.public_id.trim().slice(0, 300),
    thumbnailURL: (record.thumbnailURL || '').trim().slice(0, LIMITS.url),
    caption: clampText(record.caption || '', LIMITS.caption),
    visibility: record.visibility,
    location: clampText(record.location || '', 120),
    mediaType: record.mediaType,
    createdAt,
  };

  if (record.segments && record.segments.length > 0) {
    payload.videoId = record.videoId || record.id;
    payload.originalVideoUrl = (record.originalMediaURL || record.secure_url).trim().slice(0, LIMITS.url);
    payload.originalPublicId = (record.originalPublicId || record.public_id).trim().slice(0, 300);
    payload.segmentDurationSec = record.segmentDurationSec ?? 30;
    payload.segmentCount = record.segmentCount ?? record.segments.length;
    payload.segmentationStatus = record.segmentationStatus ?? 'complete';
    payload.segments = Object.fromEntries(
      record.segments.map((seg) => [
        seg.id,
        {
          segmentNumber: seg.segmentNumber,
          totalSegments: seg.totalSegments,
          mediaURL: seg.mediaURL,
          cloudinaryPublicId: seg.cloudinaryPublicId,
          startSec: seg.startSec,
          endSec: seg.endSec,
          durationSec: seg.durationSec,
          bytes: seg.bytes,
          format: seg.format,
          storedAsAsset: seg.storedAsAsset,
        },
      ])
    );
  }

  try {
    await rtdbSet(rtdbRef(rtdb, `reels/${record.id}`), payload);
    await rtdbSet(rtdbRef(rtdb, `users/${record.authorId}/videos/${record.id}`), {
      id: record.id,
      secure_url: payload.secure_url,
      public_id: payload.public_id,
      thumbnailURL: payload.thumbnailURL,
      visibility: payload.visibility,
      createdAt,
    });
    return { saved: true };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to save video metadata to Firebase Realtime Database: ${detail}`);
  }
}

export async function createReel(
  author: PublicUser,
  input: {
    id?: string;
    caption: string;
    mediaURL: string;
    mediaType: 'video' | 'image';
    thumbnailURL?: string;
    cloudinaryPublicId?: string;
    audioTrack?: string;
    visibility?: 'public' | 'friends' | 'private';
    location?: string;
    taggedPeople?: string[];
    scheduledFor?: string;
    shareToStory?: boolean;
    sharedGroups?: string[];
    filterId?: string;
    trimStart?: number;
    trimEnd?: number;
    cropRatio?: '9:16' | '4:5' | '1:1' | '16:9';
    brightness?: number;
    contrast?: number;
    saturation?: number;
    overlaysJson?: string;
    videoId?: string;
    originalMediaURL?: string;
    originalPublicId?: string;
    segmentDurationSec?: number;
    segmentCount?: number;
    segmentationStatus?: VideoSegmentationStatus;
  }
): Promise<string> {
  const id = input.id && /^[a-zA-Z0-9_-]{1,120}$/.test(input.id) ? input.id : makeSafeId('reel');
  const cleanMedia = input.mediaURL.trim().slice(0, LIMITS.url);
  if (!isValidSafeUrl(cleanMedia, false)) {
    throw new Error('Please provide a valid HTTPS video or image URL.');
  }
  const cleanThumb =
    input.thumbnailURL && isValidSafeUrl(input.thumbnailURL)
      ? input.thumbnailURL.trim().slice(0, LIMITS.url)
      : input.mediaType === 'image'
        ? cleanMedia
        : '';

  const visibility: 'public' | 'friends' | 'private' =
    input.visibility === 'friends' || input.visibility === 'private' ? input.visibility : 'public';

  const reelDoc: Record<string, unknown> = {
    id,
    authorId: author.uid,
    authorName: clampText(author.displayName, LIMITS.displayName) || 'SocialX Creator',
    authorUsername: normalizeUsername(author.username, author.uid),
    authorPhotoURL: isValidSafeUrl(author.photoURL) ? author.photoURL.slice(0, LIMITS.profileUrl) : '',
    caption: clampText(input.caption, LIMITS.caption),
    mediaURL: cleanMedia,
    mediaType: input.mediaType,
    thumbnailURL: cleanThumb,
    audioTrack: clampText(input.audioTrack || `Original audio — ${author.displayName}`, LIMITS.audioTrack),
    visibility,
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    viewsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.cloudinaryPublicId && input.cloudinaryPublicId.trim()) {
    reelDoc.cloudinaryPublicId = input.cloudinaryPublicId.trim().slice(0, 300);
  }
  if (input.videoId && ID_PATTERN.test(input.videoId)) {
    reelDoc.videoId = input.videoId;
  }
  if (input.originalMediaURL && isValidSafeUrl(input.originalMediaURL)) {
    reelDoc.originalMediaURL = input.originalMediaURL.trim().slice(0, LIMITS.url);
  }
  if (input.originalPublicId && input.originalPublicId.trim()) {
    reelDoc.originalPublicId = input.originalPublicId.trim().slice(0, 300);
  }
  if (typeof input.segmentDurationSec === 'number' && Number.isFinite(input.segmentDurationSec)) {
    reelDoc.segmentDurationSec = Math.max(5, Math.min(300, Math.round(input.segmentDurationSec)));
  }
  if (typeof input.segmentCount === 'number' && Number.isFinite(input.segmentCount)) {
    reelDoc.segmentCount = Math.max(0, Math.min(120, Math.round(input.segmentCount)));
  }
  if (input.segmentationStatus) {
    reelDoc.segmentationStatus = input.segmentationStatus;
  }

  if (input.location && input.location.trim()) {
    reelDoc.location = clampText(input.location.trim(), 120);
  }
  if (input.taggedPeople && input.taggedPeople.length > 0) {
    reelDoc.taggedPeople = input.taggedPeople.slice(0, 10).map((name) => clampText(name, 60));
  }
  if (input.scheduledFor && input.scheduledFor.trim()) {
    reelDoc.scheduledFor = input.scheduledFor.trim().slice(0, 40);
  }
  if (typeof input.shareToStory === 'boolean') {
    reelDoc.shareToStory = input.shareToStory;
  }
  if (input.sharedGroups && input.sharedGroups.length > 0) {
    reelDoc.sharedGroups = input.sharedGroups.slice(0, 10).map((g) => clampText(g, 60));
  }
  if (input.filterId && input.filterId !== 'none') {
    reelDoc.filterId = input.filterId.slice(0, 40);
  }
  if (typeof input.trimStart === 'number' && input.trimStart >= 0) {
    reelDoc.trimStart = Math.round(input.trimStart * 100) / 100;
  }
  if (typeof input.trimEnd === 'number' && input.trimEnd > 0) {
    reelDoc.trimEnd = Math.round(input.trimEnd * 100) / 100;
  }
  if (input.cropRatio) {
    reelDoc.cropRatio = input.cropRatio;
  }
  if (typeof input.brightness === 'number' && input.brightness !== 100) {
    reelDoc.brightness = Math.min(200, Math.max(0, Math.round(input.brightness)));
  }
  if (typeof input.contrast === 'number' && input.contrast !== 100) {
    reelDoc.contrast = Math.min(200, Math.max(0, Math.round(input.contrast)));
  }
  if (typeof input.saturation === 'number' && input.saturation !== 100) {
    reelDoc.saturation = Math.min(200, Math.max(0, Math.round(input.saturation)));
  }
  if (input.overlaysJson && input.overlaysJson.length <= 4000) {
    reelDoc.overlaysJson = input.overlaysJson;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'reels', id), reelDoc);
  batch.update(doc(db, 'publicUsers', author.uid), {
    reelsCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reels/${id}`);
  }
}

export async function deleteReel(reel: Reel): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'reels', reel.id));
  batch.update(doc(db, 'publicUsers', reel.authorId), {
    reelsCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    if (rtdb) {
      await Promise.allSettled([
        rtdbRemove(rtdbRef(rtdb, `reels/${reel.id}`)),
        rtdbRemove(rtdbRef(rtdb, `users/${reel.authorId}/videos/${reel.id}`)),
        rtdbRemove(rtdbRef(rtdb, `users/${reel.authorId}/savedReels/${reel.id}`)),
        rtdbRemove(rtdbRef(rtdb, `users/${reel.authorId}/reelPrefs/${reel.id}`)),
      ]);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reels/${reel.id}`);
  }
}

export async function toggleReelLike(
  reel: Reel,
  actor: PublicUser,
  currentlyLiked: boolean
): Promise<boolean> {
  const likeRef = doc(db, 'reels', reel.id, 'likes', actor.uid);
  const reelRef = doc(db, 'reels', reel.id);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(reelRef, {
      likesCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(likeRef, {
      userId: actor.uid,
      targetId: reel.id,
      createdAt: serverTimestamp(),
    });
    batch.update(reelRef, {
      likesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    if (!currentlyLiked) {
      void createNotification({
        recipientId: reel.authorId,
        actor,
        type: 'like',
        targetId: reel.id,
        targetPreview: reel.caption || 'liked your reel',
      });
    }
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reels/${reel.id}/likes/${actor.uid}`);
  }
}

export async function fetchUserLikedReelIds(reelIds: string[], uid: string): Promise<Set<string>> {
  const liked = new Set<string>();
  await Promise.all(
    reelIds.slice(0, 25).map(async (reelId) => {
      try {
        const snap = await getDoc(doc(db, 'reels', reelId, 'likes', uid));
        if (snap.exists()) liked.add(reelId);
      } catch {
        // ignore individual read failures
      }
    })
  );
  return liked;
}

export async function incrementReelShare(reel: Reel, actor: PublicUser | null): Promise<void> {
  try {
    await updateDoc(doc(db, 'reels', reel.id), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      void createNotification({
        recipientId: reel.authorId,
        actor,
        type: 'share',
        targetId: reel.id,
        targetPreview: reel.caption || 'shared your reel',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reels/${reel.id}`);
  }
}

export async function incrementReelView(reel: Reel): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return;
  }
  try {
    await updateDoc(doc(db, 'reels', reel.id), {
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking: view increment should never interrupt playback
  }
}

// --- Posts CRUD & Realtime Sync ---
export async function fetchPublicPosts(max = 25): Promise<FeedPost[]> {
  try {
    const q = query(collection(db, 'posts'), where('visibility', '==', 'public'), limit(max));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as FeedPost)
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'posts');
  }
}

export function subscribePublicPosts(
  onData: (posts: FeedPost[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'posts'), where('visibility', '==', 'public'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as FeedPost)
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'posts');
    }
  );
}

export function subscribeMyPosts(
  uid: string,
  onData: (posts: FeedPost[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'posts'), where('authorId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as FeedPost)
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'posts');
    }
  );
}

export async function saveVlogToRealtimeDb(
  vlogId: string,
  authorId: string,
  record: {
    title: string;
    description: string;
    videoUrl: string;
    thumbnailUrl: string;
    sourceType: 'cloudinary' | 'external_url';
    aspectRatio: string;
    durationSec: number | null;
    fileSizeMB: number | null;
    videoId?: string;
    originalVideoUrl?: string;
    originalPublicId?: string;
    segmentDurationSec?: number;
    segmentCount?: number;
    segmentationStatus?: VideoSegmentationStatus;
    segments?: UploadedVideoSegment[];
  }
): Promise<{ saved: boolean; reason?: string }> {
  if (!rtdb || !databaseURL) {
    return {
      saved: false,
      reason: 'Firebase Realtime Database URL is not configured; vlog is saved in Firestore.',
    };
  }
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== authorId) {
    throw new Error('Please sign in with Google before saving a vlog.');
  }
  if (!record.videoUrl.startsWith('https://')) {
    return {
      saved: false,
      reason: 'Realtime Database mirror requires an HTTPS video URL.',
    };
  }

  const createdAt = Date.now();
  const payload: Record<string, unknown> = {
    authorId,
    postType: 'vlog' as const,
    title: clampText(record.title, LIMITS.vlogTitle),
    description: clampText(record.description || '', LIMITS.postText),
    videoUrl: record.videoUrl.trim().slice(0, LIMITS.url),
    thumbnailUrl: (record.thumbnailUrl || '').trim().slice(0, LIMITS.url),
    sourceType: record.sourceType,
    aspectRatio: (record.aspectRatio || '16:9').slice(0, 20),
    durationSec: record.durationSec ?? null,
    fileSizeMB: record.fileSizeMB ?? null,
    views: 0,
    createdAt,
  };

  if (record.segments && record.segments.length > 0) {
    payload.videoId = record.videoId || vlogId;
    payload.originalVideoUrl = (record.originalVideoUrl || record.videoUrl).trim().slice(0, LIMITS.url);
    payload.originalPublicId = (record.originalPublicId || '').trim().slice(0, 300);
    payload.segmentDurationSec = record.segmentDurationSec ?? 30;
    payload.segmentCount = record.segmentCount ?? record.segments.length;
    payload.segmentationStatus = record.segmentationStatus ?? 'complete';
    payload.segments = Object.fromEntries(
      record.segments.map((seg) => [
        seg.id,
        {
          segmentNumber: seg.segmentNumber,
          totalSegments: seg.totalSegments,
          mediaURL: seg.mediaURL,
          cloudinaryPublicId: seg.cloudinaryPublicId,
          startSec: seg.startSec,
          endSec: seg.endSec,
          durationSec: seg.durationSec,
          bytes: seg.bytes,
          format: seg.format,
          storedAsAsset: seg.storedAsAsset,
        },
      ])
    );
  }

  try {
    await rtdbSet(rtdbRef(rtdb, `vlogs/${vlogId}`), payload);
    await rtdbSet(rtdbRef(rtdb, `users/${authorId}/vlogs/${vlogId}`), payload);
    return { saved: true };
  } catch (err) {
    return {
      saved: false,
      reason: err instanceof Error ? err.message : 'Could not mirror vlog to Realtime Database.',
    };
  }
}

export interface SaveMediaUrlFallbackInput {
  id?: string;
  author: PublicUser;
  url: string;
  title: string;
  desc?: string;
  visibility?: 'public' | 'private';
  aspectRatio?: string;
  durationSec?: number | null;
}

/**
 * Fallback saver when a direct video upload fails or exceeds size limits.
 * Validates the HTTP/HTTPS video URL, mirrors the vlog record under the
 * authenticated user's Realtime Database paths (matching database.rules.json),
 * and creates the corresponding Firestore vlog post so it appears in the feed.
 */
export async function saveMediaUrlFallback(
  input: SaveMediaUrlFallbackInput
): Promise<{ vlogId: string; videoUrl: string; rtdbSaved: boolean }> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== input.author.uid) {
    throw new Error('Please sign in with Google before saving a video URL.');
  }

  const cleanUrl = input.url.trim();
  if (!/^https?:\/\/.+/i.test(cleanUrl) || !isValidVideoUrl(cleanUrl)) {
    throw new Error('সঠিক ভিডিও লিংক দিন।');
  }

  const vlogId =
    input.id && ID_PATTERN.test(input.id) ? input.id : makeSafeId('vlog');
  const safeTitle = clampText((input.title || '').trim() || 'New vlog', LIMITS.vlogTitle);
  const safeDesc = clampText((input.desc || '').trim(), LIMITS.postText);
  const embedInfo = getExternalVideoEmbed(cleanUrl);
  const thumbUrl = embedInfo?.thumbnailUrl || '';
  const aspectRatio = (input.aspectRatio || '16:9').slice(0, 20);
  const durationSec = input.durationSec ?? null;

  const rtdbResult = await saveVlogToRealtimeDb(vlogId, input.author.uid, {
    title: safeTitle,
    description: safeDesc,
    videoUrl: cleanUrl,
    thumbnailUrl: thumbUrl,
    sourceType: 'external_url',
    aspectRatio,
    durationSec,
    fileSizeMB: null,
  });

  await createPost(input.author, {
    id: vlogId,
    postType: 'vlog',
    title: safeTitle,
    text: safeDesc,
    mediaURL: cleanUrl,
    mediaType: 'video',
    thumbnailURL: thumbUrl,
    sourceType: 'external_url',
    aspectRatio,
    durationSec,
    fileSizeMB: null,
    visibility: input.visibility ?? 'public',
  });

  return {
    vlogId,
    videoUrl: cleanUrl,
    rtdbSaved: rtdbResult.saved,
  };
}

export interface RealtimePostRecord {
  authorUid: string;
  authorName: string;
  authorAvatar: string;
  mediaUrl: string;
  postType: 'post' | 'vlog';
  caption: string;
  createdAt: number;
}

export async function savePostToRealtimeDb(
  postId: string,
  record: RealtimePostRecord
): Promise<{ saved: boolean }> {
  if (!rtdb || !databaseURL) {
    return { saved: false };
  }
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== record.authorUid) {
    return { saved: false };
  }
  const safeMediaUrl =
    record.mediaUrl && record.mediaUrl.startsWith('https://')
      ? record.mediaUrl.trim().slice(0, LIMITS.url)
      : '';
  const safeAvatarUrl =
    record.authorAvatar && record.authorAvatar.startsWith('https://')
      ? record.authorAvatar.trim().slice(0, LIMITS.profileUrl)
      : '';
  const resolvedName = resolvePostAuthorName({
    postAuthorName: record.authorName,
    authDisplayName: currentUser.displayName,
    authEmail: currentUser.email,
  }).slice(0, 100);

  const payload: RealtimePostRecord = {
    authorUid: record.authorUid,
    authorName: resolvedName,
    authorAvatar: safeAvatarUrl,
    mediaUrl: safeMediaUrl,
    postType: record.postType === 'vlog' ? 'vlog' : 'post',
    caption: clampText(record.caption || '', LIMITS.postText),
    createdAt: Number.isFinite(record.createdAt) ? record.createdAt : Date.now(),
  };

  try {
    await rtdbSet(rtdbRef(rtdb, `posts/${postId}`), payload);
    return { saved: true };
  } catch {
    return { saved: false };
  }
}

export async function removePostFromRealtimeDb(postId: string): Promise<void> {
  if (!rtdb || !databaseURL) return;
  try {
    await rtdbRemove(rtdbRef(rtdb, `posts/${postId}`));
  } catch {
    // Non-blocking cleanup.
  }
}

export function subscribeRealtimeDbPosts(
  onData: (posts: FeedPost[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!rtdb || !databaseURL) {
    onData([]);
    return () => {};
  }

  const postsQuery = rtdbQuery(
    rtdbRef(rtdb, 'posts'),
    orderByChild('createdAt'),
    limitToLast(50)
  );

  return onValue(
    postsQuery,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData([]);
        return;
      }
      const rawMap = snapshot.val() as Record<string, Partial<RealtimePostRecord> | null>;
      const list: FeedPost[] = [];
      for (const [id, rec] of Object.entries(rawMap)) {
        if (!rec || typeof rec !== 'object' || !rec.authorUid) continue;
        const mediaUrl = typeof rec.mediaUrl === 'string' ? rec.mediaUrl.trim() : '';
        const postType: 'post' | 'vlog' = rec.postType === 'vlog' ? 'vlog' : 'post';
        const mediaType: 'none' | 'image' | 'video' = mediaUrl
          ? postType === 'vlog'
            ? 'video'
            : detectMediaTypeFromUrl(mediaUrl)
          : 'none';
        const resolvedName = resolvePostAuthorName({
          postAuthorName: rec.authorName,
        });
        list.push({
          id,
          authorId: rec.authorUid,
          authorName: resolvedName,
          authorUsername: normalizeUsername(resolvedName, rec.authorUid),
          authorPhotoURL: typeof rec.authorAvatar === 'string' ? rec.authorAvatar : '',
          text: typeof rec.caption === 'string' ? rec.caption : '',
          mediaURL: mediaUrl,
          mediaType,
          postType,
          visibility: 'public',
          likesCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
        });
      }
      list.sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function createPost(
  author: PublicUser,
  input: {
    id?: string;
    text: string;
    mediaURL?: string;
    mediaType?: 'none' | 'image' | 'video';
    postType?: 'post' | 'vlog';
    title?: string;
    thumbnailURL?: string;
    sourceType?: 'cloudinary' | 'external_url';
    aspectRatio?: string;
    durationSec?: number | null;
    fileSizeMB?: number | null;
    videoId?: string;
    originalMediaURL?: string;
    originalPublicId?: string;
    segmentDurationSec?: number;
    segmentCount?: number;
    segmentationStatus?: VideoSegmentationStatus;
    visibility?: 'public' | 'private';
  }
): Promise<string> {
  const id = input.id && ID_PATTERN.test(input.id) ? input.id : makeSafeId(input.postType === 'vlog' ? 'vlog' : 'post');
  const rawUrl = (input.mediaURL || '').trim();
  const cleanUrl = rawUrl && isValidSafeUrl(rawUrl) ? rawUrl.slice(0, LIMITS.url) : '';
  const mediaType: 'none' | 'image' | 'video' = cleanUrl ? input.mediaType || 'image' : 'none';
  const visibility: 'public' | 'private' = input.visibility === 'private' ? 'private' : 'public';
  const postType: 'post' | 'vlog' = input.postType === 'vlog' ? 'vlog' : 'post';
  const resolvedAuthorName = clampText(
    resolvePostAuthorName({
      postAuthorName: author.displayName,
      authDisplayName: auth.currentUser?.displayName,
      authEmail: auth.currentUser?.email,
    }),
    LIMITS.displayName
  );
  const cleanAvatar = isValidSafeUrl(author.photoURL)
    ? author.photoURL.slice(0, LIMITS.profileUrl)
    : auth.currentUser?.photoURL && isValidSafeUrl(auth.currentUser.photoURL)
      ? auth.currentUser.photoURL.slice(0, LIMITS.profileUrl)
      : '';
  const cleanText = clampText(input.text, LIMITS.postText);

  const docData: Record<string, unknown> = {
    id,
    authorId: author.uid,
    authorName: resolvedAuthorName,
    authorUsername: normalizeUsername(author.username, author.uid),
    authorPhotoURL: cleanAvatar,
    text: cleanText,
    mediaURL: cleanUrl,
    mediaType,
    visibility,
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (postType === 'vlog') {
    docData.postType = 'vlog';
    docData.title = clampText(input.title || '', LIMITS.vlogTitle);
    docData.thumbnailURL =
      input.thumbnailURL && isValidSafeUrl(input.thumbnailURL)
        ? input.thumbnailURL.slice(0, LIMITS.url)
        : '';
    docData.sourceType = input.sourceType === 'external_url' ? 'external_url' : 'cloudinary';
    docData.aspectRatio = (input.aspectRatio || '16:9').slice(0, 20);
    docData.durationSec =
      typeof input.durationSec === 'number' && Number.isFinite(input.durationSec)
        ? Math.max(0, Math.min(86400, Math.round(input.durationSec)))
        : null;
    docData.fileSizeMB =
      typeof input.fileSizeMB === 'number' && Number.isFinite(input.fileSizeMB)
        ? Math.max(0, Math.min(102400, Number(input.fileSizeMB.toFixed(2))))
        : null;
    docData.viewsCount = 0;
  }

  if (mediaType === 'video') {
    if (input.videoId && ID_PATTERN.test(input.videoId)) {
      docData.videoId = input.videoId;
    }
    if (input.originalMediaURL && isValidSafeUrl(input.originalMediaURL)) {
      docData.originalMediaURL = input.originalMediaURL.trim().slice(0, LIMITS.url);
    }
    if (input.originalPublicId && input.originalPublicId.trim()) {
      docData.originalPublicId = input.originalPublicId.trim().slice(0, 300);
    }
    if (typeof input.segmentDurationSec === 'number' && Number.isFinite(input.segmentDurationSec)) {
      docData.segmentDurationSec = Math.max(5, Math.min(300, Math.round(input.segmentDurationSec)));
    }
    if (typeof input.segmentCount === 'number' && Number.isFinite(input.segmentCount)) {
      docData.segmentCount = Math.max(0, Math.min(120, Math.round(input.segmentCount)));
    }
    if (input.segmentationStatus) {
      docData.segmentationStatus = input.segmentationStatus;
    }
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'posts', id), docData);
  batch.update(doc(db, 'publicUsers', author.uid), {
    postsCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    if (visibility === 'public') {
      await savePostToRealtimeDb(id, {
        authorUid: author.uid,
        authorName: resolvedAuthorName,
        authorAvatar: cleanAvatar,
        mediaUrl: cleanUrl,
        postType,
        caption: cleanText || (postType === 'vlog' ? clampText(input.title || '', LIMITS.postText) : ''),
        createdAt: Date.now(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${id}`);
  }
}

const segmentMemoryCache = new Map<string, VideoSegment[]>();

/**
 * Saves ordered 30-second video segments inside the parent post/reel subcollection
 * (`posts/{videoId}/segments/seg_001` or `reels/{videoId}/segments/seg_001`).
 * Never writes segments to the top-level feed collections, so individual segments
 * can never appear as separate feed posts.
 */
export async function saveVideoSegments(
  parentCollection: 'posts' | 'reels',
  videoId: string,
  authorId: string,
  segments: UploadedVideoSegment[]
): Promise<void> {
  if (!segments || segments.length === 0) return;
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== authorId) {
    throw new Error('Please sign in with Google before saving video segments.');
  }
  const safeVideoId = videoId.trim();
  if (!ID_PATTERN.test(safeVideoId)) return;

  const sorted = [...segments].sort((a, b) => a.segmentNumber - b.segmentNumber).slice(0, 120);
  const chunkSize = 100;

  for (let i = 0; i < sorted.length; i += chunkSize) {
    const slice = sorted.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const seg of slice) {
      if (!isValidSafeUrl(seg.mediaURL, false)) continue;
      const docData: Record<string, unknown> = {
        id: seg.id,
        videoId: safeVideoId,
        authorId,
        segmentNumber: Math.max(1, Math.min(120, Math.floor(seg.segmentNumber))),
        totalSegments: Math.max(1, Math.min(120, Math.floor(seg.totalSegments))),
        mediaURL: seg.mediaURL.trim().slice(0, LIMITS.url),
        cloudinaryPublicId: (seg.cloudinaryPublicId || '').trim().slice(0, 300),
        startSec: Math.max(0, Number(seg.startSec.toFixed(2))),
        endSec: Math.max(0, Number(seg.endSec.toFixed(2))),
        durationSec: Math.max(0, Number(seg.durationSec.toFixed(2))),
        bytes: typeof seg.bytes === 'number' && Number.isFinite(seg.bytes) ? Math.max(0, Math.round(seg.bytes)) : null,
        format: (seg.format || 'mp4').slice(0, 20),
        storedAsAsset: Boolean(seg.storedAsAsset),
        createdAt: serverTimestamp(),
      };
      batch.set(doc(db, parentCollection, safeVideoId, 'segments', seg.id), docData);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${parentCollection}/${safeVideoId}/segments`);
    }
  }

  segmentMemoryCache.set(
    `${parentCollection}:${safeVideoId}`,
    sorted.map((seg) => ({
      ...seg,
      videoId: safeVideoId,
      authorId,
    }))
  );
}

/**
 * Fetches ordered video segments once from Firestore (with in-memory caching)
 * so the continuous video player never re-reads on scroll or re-render.
 */
export async function fetchVideoSegments(
  parentCollection: 'posts' | 'reels',
  videoId: string
): Promise<VideoSegment[]> {
  const safeVideoId = (videoId || '').trim();
  if (!safeVideoId || !ID_PATTERN.test(safeVideoId)) return [];
  const cacheKey = `${parentCollection}:${safeVideoId}`;
  const cached = segmentMemoryCache.get(cacheKey);
  if (cached) return cached;

  try {
    const q = query(
      collection(db, parentCollection, safeVideoId, 'segments'),
      where('videoId', '==', safeVideoId),
      orderBy('segmentNumber', 'asc'),
      limit(120)
    );
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => d.data() as VideoSegment)
      .filter((s) => Boolean(s.mediaURL))
      .sort((a, b) => a.segmentNumber - b.segmentNumber);
    segmentMemoryCache.set(cacheKey, list);
    return list;
  } catch (err) {
    // Fallback without composite orderBy if index isn't deployed yet
    try {
      const qFallback = query(
        collection(db, parentCollection, safeVideoId, 'segments'),
        where('videoId', '==', safeVideoId),
        limit(120)
      );
      const snap = await getDocs(qFallback);
      const list = snap.docs
        .map((d) => d.data() as VideoSegment)
        .filter((s) => Boolean(s.mediaURL))
        .sort((a, b) => a.segmentNumber - b.segmentNumber);
      segmentMemoryCache.set(cacheKey, list);
      return list;
    } catch {
      console.warn('Could not load video segments for', cacheKey, err);
      return [];
    }
  }
}

export async function updatePostVisibility(
  postId: string,
  visibility: 'public' | 'private'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), {
      visibility,
      updatedAt: serverTimestamp(),
    });
    if (visibility === 'private') {
      await removePostFromRealtimeDb(postId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deletePost(post: FeedPost): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'posts', post.id));
  batch.update(doc(db, 'publicUsers', post.authorId), {
    postsCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    await removePostFromRealtimeDb(post.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${post.id}`);
  }
}

export async function togglePostLike(
  post: FeedPost,
  actor: PublicUser,
  currentlyLiked: boolean
): Promise<boolean> {
  const likeRef = doc(db, 'posts', post.id, 'likes', actor.uid);
  const postRef = doc(db, 'posts', post.id);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(postRef, {
      likesCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(likeRef, {
      userId: actor.uid,
      targetId: post.id,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, {
      likesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    if (!currentlyLiked) {
      void createNotification({
        recipientId: post.authorId,
        actor,
        type: 'like',
        targetId: post.id,
        targetPreview: post.text || 'liked your post',
      });
    }
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/likes/${actor.uid}`);
  }
}

export async function fetchUserLikedPostIds(postIds: string[], uid: string): Promise<Set<string>> {
  const liked = new Set<string>();
  await Promise.all(
    postIds.slice(0, 25).map(async (postId) => {
      try {
        const snap = await getDoc(doc(db, 'posts', postId, 'likes', uid));
        if (snap.exists()) liked.add(postId);
      } catch {
        // ignore individual read failures
      }
    })
  );
  return liked;
}

export async function incrementPostShare(post: FeedPost, actor: PublicUser | null): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', post.id), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      void createNotification({
        recipientId: post.authorId,
        actor,
        type: 'share',
        targetId: post.id,
        targetPreview: post.text || 'shared your post',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${post.id}`);
  }
}

// --- Saved Posts (Owner-only bookmarks) ---
export function subscribeSavedPostIds(
  uid: string,
  onData: (ids: Set<string>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'savedPosts', uid, 'items'),
    where('userId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const ids = new Set<string>();
      snap.docs.forEach((d) => {
        const data = d.data() as { postId?: string };
        if (data.postId) ids.add(data.postId);
      });
      onData(ids);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, `savedPosts/${uid}/items`);
    }
  );
}

export async function toggleSavePost(
  uid: string,
  postId: string,
  currentlySaved: boolean
): Promise<boolean> {
  const path = `savedPosts/${uid}/items/${postId}`;
  const saveRef = doc(db, 'savedPosts', uid, 'items', postId);
  const postRef = doc(db, 'posts', postId);
  try {
    return await runTransaction(db, async (tx) => {
      const savedSnap = await tx.get(saveRef);
      const postSnap = await tx.get(postRef);
      const rawCount = postSnap.exists()
        ? (postSnap.data()?.savesCount as unknown)
        : undefined;
      const currentCount =
        typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount >= 0
          ? Math.floor(rawCount)
          : 0;

      if (currentlySaved) {
        // Idempotent Unsave: if already absent in DB, do not decrement again
        if (!savedSnap.exists()) return false;
        tx.delete(saveRef);
        if (postSnap.exists()) {
          tx.update(postRef, {
            savesCount: Math.max(0, currentCount - 1),
            updatedAt: serverTimestamp(),
          });
        }
        return false;
      }

      // Idempotent Save: if already saved by this user in DB, do not increment again
      if (savedSnap.exists()) return true;
      tx.set(saveRef, {
        userId: uid,
        postId,
        createdAt: serverTimestamp(),
      });
      if (postSnap.exists()) {
        tx.update(postRef, {
          savesCount: currentCount + 1,
          updatedAt: serverTimestamp(),
        });
      }
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const STORY_TTL_MS = 24 * 60 * 60 * 1000;

export function isStoryActive(story: Story, nowMs = Date.now()): boolean {
  if (story.isFeatured) return true;
  if (typeof story.expiresAt === 'number' && Number.isFinite(story.expiresAt)) {
    return story.expiresAt > nowMs;
  }
  const createdMs = getTimeMs(story.createdAt);
  if (createdMs <= 0) return true; // Newly optimistic/pending serverTimestamp doc
  return createdMs + STORY_TTL_MS > nowMs;
}

// --- Stories CRUD & Realtime Sync ---
export async function fetchPublicStories(max = 25): Promise<Story[]> {
  try {
    const q = query(collection(db, 'stories'), where('visibility', '==', 'public'), limit(max));
    const snap = await getDocs(q);
    const now = Date.now();
    return snap.docs
      .map((d) => d.data() as Story)
      .filter((s) => isStoryActive(s, now))
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stories');
  }
}

export function subscribePublicStories(
  onData: (stories: Story[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'stories'), where('visibility', '==', 'public'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const list = snap.docs
        .map((d) => d.data() as Story)
        .filter((s) => isStoryActive(s, now))
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'stories');
    }
  );
}

export async function createStory(
  author: PublicUser,
  input: {
    mediaURL: string;
    mediaType: 'image' | 'video';
    caption?: string;
    musicTrack?: string;
    volume?: number;
    trimStart?: number;
    trimEnd?: number;
    overlaysJson?: string;
    mentions?: string[];
    toggleOptionA?: boolean;
    toggleOptionB?: boolean;
  }
): Promise<string> {
  const id = makeSafeId('story');
  const cleanMedia = input.mediaURL.trim().slice(0, LIMITS.url);
  if (!isValidSafeUrl(cleanMedia, false)) {
    throw new Error('Please provide a valid HTTPS photo or video URL.');
  }

  const safeVolume = Math.min(Math.max(Number(input.volume ?? 100) || 0, 0), 100);
  const safeTrimStart = Math.min(Math.max(Number(input.trimStart ?? 0) || 0, 0), 3600);
  const safeTrimEnd = Math.min(Math.max(Number(input.trimEnd ?? 0) || 0, 0), 3600);
  const safeMentions = Array.from(
    new Set(
      (input.mentions || [])
        .map((m) => m.replace(/^@+/, '').trim().slice(0, 40))
        .filter(Boolean)
    )
  ).slice(0, 10);
  const safeOverlays =
    typeof input.overlaysJson === 'string' && input.overlaysJson.length <= 4000
      ? input.overlaysJson
      : '';

  try {
    await setDoc(doc(db, 'stories', id), {
      id,
      authorId: author.uid,
      authorName: clampText(author.displayName, LIMITS.displayName) || 'SocialX Creator',
      authorUsername: normalizeUsername(author.username, author.uid),
      authorPhotoURL: isValidSafeUrl(author.photoURL) ? author.photoURL.slice(0, LIMITS.profileUrl) : '',
      mediaURL: cleanMedia,
      mediaType: input.mediaType,
      caption: clampText(input.caption || '', 240),
      visibility: 'public',
      musicTrack: clampText(input.musicTrack || '', 100),
      volume: Math.round(safeVolume),
      trimStart: Number(safeTrimStart.toFixed(2)),
      trimEnd: Number(safeTrimEnd.toFixed(2)),
      overlaysJson: safeOverlays,
      mentions: safeMentions,
      toggleOptionA: Boolean(input.toggleOptionA),
      toggleOptionB: Boolean(input.toggleOptionB),
      expiresAt: Date.now() + STORY_TTL_MS,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stories/${id}`);
  }
}

export async function deleteStory(story: Story): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', story.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${story.id}`);
  }
}

// --- Comments (Shared for Reels & Posts) ---
export function subscribeComments(
  parentCollection: 'reels' | 'posts',
  targetId: string,
  onData: (comments: SocialComment[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `${parentCollection}/${targetId}/comments`;
  const q = query(
    collection(db, parentCollection, targetId, 'comments'),
    where('targetId', '==', targetId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as SocialComment)
        .sort((a, b) => getTimeMs(a.createdAt) - getTimeMs(b.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function addComment(
  parentCollection: 'reels' | 'posts',
  targetId: string,
  targetAuthorId: string,
  author: PublicUser,
  text: string
): Promise<void> {
  const cleanText = clampText(text, LIMITS.comment);
  if (!cleanText) return;
  const commentId = makeSafeId('cmt');
  const batch = writeBatch(db);
  batch.set(doc(db, parentCollection, targetId, 'comments', commentId), {
    id: commentId,
    targetId,
    authorId: author.uid,
    authorName: clampText(author.displayName, LIMITS.displayName) || 'SocialX Creator',
    authorUsername: normalizeUsername(author.username, author.uid),
    authorPhotoURL: isValidSafeUrl(author.photoURL) ? author.photoURL.slice(0, LIMITS.profileUrl) : '',
    text: cleanText,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, parentCollection, targetId), {
    commentsCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    void createNotification({
      recipientId: targetAuthorId,
      actor: author,
      type: 'comment',
      targetId,
      targetPreview: cleanText,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${parentCollection}/${targetId}/comments/${commentId}`);
  }
}

export async function deleteComment(
  parentCollection: 'reels' | 'posts',
  targetId: string,
  commentId: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, parentCollection, targetId, 'comments', commentId));
  batch.update(doc(db, parentCollection, targetId), {
    commentsCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${parentCollection}/${targetId}/comments/${commentId}`);
  }
}

// --- Follows ---
export function subscribeMyFollowingIds(uid: string, onData: (ids: Set<string>) => void): Unsubscribe {
  const q = query(collection(db, 'follows'), where('followerId', '==', uid), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const ids = new Set<string>();
      snap.docs.forEach((d) => {
        const data = d.data() as { followingId?: string };
        if (data.followingId) ids.add(data.followingId);
      });
      onData(ids);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'follows')
  );
}

export function subscribeProfileFollowers(
  profileUid: string,
  onData: (followers: FollowerRecord[]) => void
): Unsubscribe {
  const path = `publicUsers/${profileUid}/followers`;
  const q = query(
    collection(db, 'publicUsers', profileUid, 'followers'),
    where('followingId', '==', profileUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as FollowerRecord)
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => {
      console.warn('Followers list read skipped:', path, err);
      onData([]);
    }
  );
}

export async function fetchProfileFollowers(profileUid: string): Promise<FollowerRecord[]> {
  try {
    const q = query(
      collection(db, 'publicUsers', profileUid, 'followers'),
      where('followingId', '==', profileUid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as FollowerRecord)
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch {
    return [];
  }
}

export async function toggleFollow(
  actor: PublicUser,
  targetUid: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  if (!targetUid || targetUid === actor.uid || targetUid.startsWith('socialx-featured')) {
    return currentlyFollowing;
  }
  const followId = `${actor.uid}_${targetUid}`;
  const followRef = doc(db, 'follows', followId);
  const followerDocRef = doc(db, 'publicUsers', targetUid, 'followers', actor.uid);
  const myRef = doc(db, 'publicUsers', actor.uid);
  const targetRef = doc(db, 'publicUsers', targetUid);

  // Guard against duplicate follows or stale UI state directly against Firestore
  const existingFollow = await getDoc(followRef);
  const actuallyFollowing = existingFollow.exists();
  if (currentlyFollowing && !actuallyFollowing) return false;
  if (!currentlyFollowing && actuallyFollowing) return true;

  const batch = writeBatch(db);
  if (actuallyFollowing) {
    batch.delete(followRef);
    batch.delete(followerDocRef);
    batch.update(myRef, { followingCount: increment(-1), updatedAt: serverTimestamp() });
    batch.update(targetRef, { followersCount: increment(-1), updatedAt: serverTimestamp() });
  } else {
    batch.set(followRef, {
      id: followId,
      followerId: actor.uid,
      followingId: targetUid,
      createdAt: serverTimestamp(),
    });
    batch.set(followerDocRef, {
      followerId: actor.uid,
      followingId: targetUid,
      followerName: clampText(actor.displayName, LIMITS.displayName) || 'SocialX Creator',
      followerUsername: normalizeUsername(actor.username, actor.uid),
      followerPhotoURL: isValidSafeUrl(actor.photoURL) ? actor.photoURL.slice(0, LIMITS.profileUrl) : '',
      createdAt: serverTimestamp(),
    });
    batch.update(myRef, { followingCount: increment(1), updatedAt: serverTimestamp() });
    batch.update(targetRef, { followersCount: increment(1), updatedAt: serverTimestamp() });
  }

  try {
    await batch.commit();
    if (!actuallyFollowing) {
      void createNotification({
        recipientId: targetUid,
        actor,
        type: 'follow',
        targetId: actor.uid,
        targetPreview: 'started following you',
      });
    }
    return !actuallyFollowing;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

// --- Notifications ---
export function subscribeNotifications(
  uid: string,
  onData: (items: SocialNotification[]) => void
): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as SocialNotification)
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
  );
}

export async function fetchNotifications(uid: string): Promise<SocialNotification[]> {
  try {
    const q = query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SocialNotification)
      .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(items: SocialNotification[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  unread.slice(0, 40).forEach((n) => {
    batch.update(doc(db, 'notifications', n.id), { read: true });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotification(notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notificationId}`);
  }
}

// --- Chat Conversations & Messages ---
export function subscribeConversations(
  uid: string,
  onData: (items: Conversation[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('participantIds', 'array-contains', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Conversation)
        .sort((a, b) => getTimeMs(b.lastMessageAt) - getTimeMs(a.lastMessageAt));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
  );
}

export async function getOrCreateConversation(
  me: PublicUser,
  other: PublicUser
): Promise<Conversation> {
  const [first, second, convId] = getSortedPair(me.uid, other.uid);
  const convRef = doc(db, 'conversations', convId);
  const isMeFirst = me.uid === first;
  const payload = {
    id: convId,
    participantIds: [first, second],
    participantA: first,
    participantB: second,
    participantAName: clampText(isMeFirst ? me.displayName : other.displayName, LIMITS.displayName),
    participantAPhoto: isValidSafeUrl(isMeFirst ? me.photoURL : other.photoURL)
      ? (isMeFirst ? me.photoURL : other.photoURL).slice(0, LIMITS.profileUrl)
      : '',
    participantBName: clampText(isMeFirst ? other.displayName : me.displayName, LIMITS.displayName),
    participantBPhoto: isValidSafeUrl(isMeFirst ? other.photoURL : me.photoURL)
      ? (isMeFirst ? other.photoURL : me.photoURL).slice(0, LIMITS.profileUrl)
      : '',
    lastMessageText: '',
    lastMessageSenderId: '',
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return snap.data() as Conversation;
    }
    await setDoc(convRef, payload);
    return {
      ...payload,
      lastMessageAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export function subscribeMessages(
  conversationId: string,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  const q = query(collection(db, 'conversations', conversationId, 'messages'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as ChatMessage)
        .sort((a, b) => getTimeMs(a.createdAt) - getTimeMs(b.createdAt));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function sendMessage(
  conversation: Conversation,
  sender: PublicUser,
  text: string
): Promise<void> {
  const cleanText = clampText(text, LIMITS.message);
  if (!cleanText) return;
  const msgId = makeSafeId('msg');
  const otherUid =
    conversation.participantA === sender.uid ? conversation.participantB : conversation.participantA;

  const batch = writeBatch(db);
  batch.set(doc(db, 'conversations', conversation.id, 'messages', msgId), {
    id: msgId,
    conversationId: conversation.id,
    senderId: sender.uid,
    text: cleanText,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'conversations', conversation.id), {
    lastMessageText: clampText(cleanText, LIMITS.lastMessagePreview),
    lastMessageSenderId: sender.uid,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(conversation.participantA === sender.uid
      ? {
          participantAName: clampText(sender.displayName, LIMITS.displayName),
          participantAPhoto: isValidSafeUrl(sender.photoURL) ? sender.photoURL.slice(0, LIMITS.profileUrl) : '',
        }
      : {
          participantBName: clampText(sender.displayName, LIMITS.displayName),
          participantBPhoto: isValidSafeUrl(sender.photoURL) ? sender.photoURL.slice(0, LIMITS.profileUrl) : '',
        }),
  });

  try {
    await batch.commit();
    void createNotification({
      recipientId: otherUid,
      actor: sender,
      type: 'message',
      targetId: conversation.id,
      targetPreview: cleanText,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversation.id}/messages/${msgId}`);
  }
}

// --- Payment Account & Withdrawals (Strictly Owner-Only) ---
export function maskPaymentDetails(raw: string): string {
  const clean = (raw || '').trim();
  if (clean.length <= 4) return '••••';
  if (clean.includes('@')) {
    const [local, domain] = clean.split('@');
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}•••@${domain}`;
  }
  const head = clean.slice(0, 3);
  const tail = clean.slice(-2);
  return `${head}${'•'.repeat(Math.max(4, Math.min(8, clean.length - 5)))}${tail}`;
}

export function maskTail(raw: string, visibleTail = 4): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  if (clean.length <= visibleTail) return '•'.repeat(Math.max(4, clean.length));
  const tail = clean.slice(-visibleTail);
  return `${'•'.repeat(Math.min(8, Math.max(3, clean.length - visibleTail)))}${tail}`;
}

function requireAuthOwnerUid(requestedUid?: string): string {
  const authUid = auth.currentUser?.uid;
  if (!authUid) {
    throw new Error('Please sign in to access your private earnings and payout settings.');
  }
  if (requestedUid && requestedUid !== authUid) {
    throw new Error('Access denied: you can only access your own payout account.');
  }
  return authUid;
}

export function subscribePaymentAccount(
  uid: string,
  onData: (account: PaymentAccount | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const authUid = auth.currentUser?.uid;
  if (!uid || !authUid || authUid !== uid) {
    onData(null);
    return () => {};
  }
  const path = `paymentAccounts/${authUid}`;
  return onSnapshot(
    doc(db, 'paymentAccounts', authUid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data() as PaymentAccount;
      const cleanBank = sanitizePlaceholderPayoutField(raw.bankAccountDetails);
      const cleanUpi = sanitizePlaceholderPayoutField(raw.upiId);
      const cleanDetails = sanitizePlaceholderPayoutField(raw.paymentDetails);
      onData({
        ...raw,
        bankAccountDetails: cleanBank,
        upiId: cleanUpi,
        paymentDetails: cleanDetails,
      });
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function savePaymentAccount(
  uid: string,
  input: {
    accountHolderName: string;
    paymentMethod: PaymentMethod;
    bankName?: string;
    bankAccountDetails: string;
    bankIfscCode?: string;
    bankCountry?: string;
    bankCurrency?: string;
    addressLine1?: string;
    addressLine2?: string;
    addressCity?: string;
    addressState?: string;
    addressPinCode?: string;
    upiId?: string;
  }
): Promise<void> {
  const ownerUid = requireAuthOwnerUid(uid);
  const path = `paymentAccounts/${ownerUid}`;
  const cleanName = clampText(input.accountHolderName, 80);
  const cleanBankName = clampText(input.bankName || '', 80);
  const cleanBank = clampText(sanitizePlaceholderPayoutField(input.bankAccountDetails), 200);
  const cleanIfsc = clampText((input.bankIfscCode || '').trim().toUpperCase(), 20);
  const cleanCountry = clampText(input.bankCountry || '', 80);
  const cleanCurrency = clampText((input.bankCurrency || '').trim().toUpperCase(), 10);
  const cleanLine1 = clampText(input.addressLine1 || '', 300);
  const cleanLine2 = clampText(input.addressLine2 || '', 160);
  const cleanCity = clampText(input.addressCity || '', 80);
  const cleanState = clampText(input.addressState || '', 80);
  const cleanPin = clampText(input.addressPinCode || '', 20);
  const cleanUpi = '';
  const primaryDetails = cleanBank;

  if (!cleanName) {
    throw new Error('Please enter the account holder name.');
  }
  if (primaryDetails.length > 0 && primaryDetails.length < 4) {
    throw new Error('Please enter a valid bank account number (at least 4 characters), or leave it blank.');
  }

  const refDoc = doc(db, 'paymentAccounts', ownerUid);
  if (auth.currentUser && !auth.currentUser.emailVerified) {
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
    } catch {
      // fall through to explicit check below
    }
    if (!auth.currentUser.emailVerified) {
      throw new Error(
        'Your Google account email is not verified yet. Please sign in with a verified Google account to save payout details.'
      );
    }
  }
  try {
    const existingSnap = await getDoc(refDoc);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      const updatePayload: Record<string, unknown> = {
        accountHolderName: cleanName,
        paymentMethod: 'Bank Transfer',
        paymentDetails: primaryDetails,
        bankAccountDetails: cleanBank,
        upiId: cleanUpi,
        status: 'pending_verification',
        updatedAt: serverTimestamp(),
      };
      if (existingData.earningsBalance === undefined) {
        updatePayload.earningsBalance = 0;
      }
      if (input.bankName !== undefined) updatePayload.bankName = cleanBankName;
      if (input.bankIfscCode !== undefined) updatePayload.bankIfscCode = cleanIfsc;
      if (input.bankCountry !== undefined) updatePayload.bankCountry = cleanCountry;
      if (input.bankCurrency !== undefined) updatePayload.bankCurrency = cleanCurrency;
      if (input.addressLine1 !== undefined) updatePayload.ownerAddress = cleanLine1;
      if (input.addressLine2 !== undefined) updatePayload.addressLine2 = cleanLine2;
      if (input.addressCity !== undefined) updatePayload.addressCity = cleanCity;
      if (input.addressState !== undefined) updatePayload.addressState = cleanState;
      if (input.addressPinCode !== undefined) updatePayload.addressPinCode = cleanPin;
      await updateDoc(refDoc, updatePayload);
    } else {
      await setDoc(refDoc, {
        userId: ownerUid,
        accountHolderName: cleanName,
        paymentMethod: 'Bank Transfer',
        paymentDetails: primaryDetails,
        bankName: cleanBankName,
        bankAccountDetails: cleanBank,
        bankIfscCode: cleanIfsc,
        bankCountry: cleanCountry,
        bankCurrency: cleanCurrency,
        ownerAddress: cleanLine1,
        addressLine2: cleanLine2,
        addressCity: cleanCity,
        addressState: cleanState,
        addressPinCode: cleanPin,
        upiId: cleanUpi,
        earningsBalance: 0,
        totalEarnings: 0,
        availableBalance: 0,
        linkedEarningSources: ['SocialX Stars (web)'],
        taxStatus: 'not_provided',
        status: 'pending_verification',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function clearLocalPayoutDraftCache(uid?: string | null): void {
  const matchPrefixes = [
    'socialx_payout_draft',
    'socialx_payout_form',
    'socialx_payment_account_draft',
  ];
  const clearMatching = (store: Storage | undefined) => {
    if (!store) return;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (!key) continue;
        const lower = key.toLowerCase();
        const isMatch =
          matchPrefixes.some((prefix) => lower.startsWith(prefix)) ||
          (uid ? lower.includes(uid.toLowerCase()) && lower.includes('payout_draft') : false);
        if (isMatch) keysToRemove.push(key);
      }
      keysToRemove.forEach((key) => store.removeItem(key));
    } catch {
      // ignore storage access errors
    }
  };
  if (typeof window !== 'undefined') {
    clearMatching(window.localStorage);
    clearMatching(window.sessionStorage);
  }
}

/**
 * Clears saved bank/payout form fields on paymentAccounts/{uid} and resets status to
 * 'not_configured' ONLY after explicit owner confirmation.
 * Preserves earningsBalance, totalEarnings, availableBalance, withdrawal history,
 * earnings hub rules, and /creators/{uid}/dashboard/weeklyTargets.
 */
export async function resetPaymentAccountPayoutDetails(uid: string): Promise<void> {
  const ownerUid = requireAuthOwnerUid(uid);
  const path = `paymentAccounts/${ownerUid}`;
  clearLocalPayoutDraftCache(ownerUid);
  const refDoc = doc(db, 'paymentAccounts', ownerUid);
  try {
    const existingSnap = await getDoc(refDoc);
    if (!existingSnap.exists()) {
      return;
    }
    const existingData = existingSnap.data();
    const resetPayload: Record<string, unknown> = {
      accountHolderName: '',
      paymentMethod: 'Bank Transfer',
      paymentDetails: '',
      bankName: '',
      bankAccountDetails: '',
      bankIfscCode: '',
      bankCountry: '',
      bankCurrency: '',
      ownerAddress: '',
      addressLine2: '',
      addressCity: '',
      addressState: '',
      addressPinCode: '',
      upiId: '',
      setupCompleted: false,
      setupStep: 1,
      status: 'not_configured',
      updatedAt: serverTimestamp(),
    };
    if (existingData.earningsBalance === undefined) {
      resetPayload.earningsBalance = 0;
    }
    await updateDoc(refDoc, resetPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePayoutSettings(
  uid: string,
  fallbackName: string,
  updates: {
    country?: string;
    businessType?: string;
    businessPhone?: string;
    payoutEmail?: string;
    tinNumber?: string;
    vatGstNumber?: string;
    taxFormType?: string;
    ownerFullName?: string;
    ownerDob?: string;
    ownerAddress?: string;
    payoutAdmins?: PayoutAdminEntry[];
    linkedEarningSources?: string[];
  }
): Promise<void> {
  const ownerUid = requireAuthOwnerUid(uid);
  const path = `paymentAccounts/${ownerUid}`;
  const refDoc = doc(db, 'paymentAccounts', ownerUid);
  const payload: Record<string, unknown> = {
    paymentMethod: 'Bank Transfer',
    status: 'pending_verification',
    updatedAt: serverTimestamp(),
  };

  if (updates.country !== undefined) payload.country = clampText(updates.country, 80);
  if (updates.businessType !== undefined) payload.businessType = clampText(updates.businessType, 40);
  if (updates.businessPhone !== undefined) payload.businessPhone = clampText(updates.businessPhone, 30);
  if (updates.payoutEmail !== undefined) payload.payoutEmail = clampText(updates.payoutEmail, 254);
  if (updates.tinNumber !== undefined) {
    const cleanTin = clampText(updates.tinNumber, 40);
    payload.tinNumber = cleanTin;
    payload.taxStatus = cleanTin.length >= 4 ? 'pending_review' : 'not_provided';
  }
  if (updates.vatGstNumber !== undefined) payload.vatGstNumber = clampText(updates.vatGstNumber, 40);
  if (updates.taxFormType !== undefined) payload.taxFormType = clampText(updates.taxFormType, 60);
  if (updates.ownerFullName !== undefined) payload.ownerFullName = clampText(updates.ownerFullName, 80);
  if (updates.ownerDob !== undefined) payload.ownerDob = clampText(updates.ownerDob, 20);
  if (updates.ownerAddress !== undefined) payload.ownerAddress = clampText(updates.ownerAddress, 300);
  if (updates.payoutAdmins !== undefined) {
    payload.payoutAdmins = updates.payoutAdmins.slice(0, 10).map((a) => ({
      name: clampText(a.name, 80) || 'Admin',
      role: a.role,
      email: clampText(a.email, 254),
    }));
  }
  if (updates.linkedEarningSources !== undefined) {
    payload.linkedEarningSources = updates.linkedEarningSources
      .slice(0, 10)
      .map((s) => clampText(s, 80))
      .filter(Boolean);
  }

  try {
    const existingSnap = await getDoc(refDoc);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.earningsBalance === undefined) {
        payload.earningsBalance = 0;
      }
      await updateDoc(refDoc, payload);
    } else {
      await setDoc(refDoc, {
        userId: ownerUid,
        accountHolderName: clampText(fallbackName, 80) || '',
        paymentMethod: 'Bank Transfer',
        paymentDetails: '',
        earningsBalance: 0,
        totalEarnings: 0,
        availableBalance: 0,
        taxStatus: 'not_provided',
        linkedEarningSources: ['SocialX Stars (web)'],
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePayoutAccountSetup(
  uid: string,
  fallbackName: string,
  input: {
    legalFirstName: string;
    legalMiddleName?: string;
    legalLastName: string;
    ownerDob: string;
    country: string;
    businessCountry: string;
    businessType: string;
    primaryAddress: string;
    addressCity: string;
    addressState: string;
    addressPinCode: string;
    payoutEmail: string;
    businessPhone: string;
    panNumber: string;
    gstinNumber?: string;
    bankCountry: string;
    bankAccountHolderName: string;
    bankAccountNumber: string;
    bankIfscCode: string;
    bankCurrency: string;
    setupStep: number;
    setupCompleted: boolean;
  }
): Promise<void> {
  const ownerUid = requireAuthOwnerUid(uid);
  const path = `paymentAccounts/${ownerUid}`;
  const refDoc = doc(db, 'paymentAccounts', ownerUid);

  const first = clampText(input.legalFirstName, 60);
  const middle = clampText(input.legalMiddleName || '', 60);
  const last = clampText(input.legalLastName, 60);
  const legalFullName = clampText(
    [first, middle, last].filter(Boolean).join(' ') || fallbackName || 'SocialX Creator',
    80
  );
  const cleanHolder = clampText(input.bankAccountHolderName || legalFullName, 80);
  const cleanAcctNum = clampText((input.bankAccountNumber || '').replace(/\s+/g, ''), 40);
  const cleanPan = clampText((input.panNumber || '').trim().toUpperCase(), 20);
  const cleanGstin = clampText((input.gstinNumber || '').trim().toUpperCase(), 20);
  const cleanIfsc = clampText((input.bankIfscCode || '').trim().toUpperCase(), 20);
  const cleanCurrency = clampText((input.bankCurrency || 'INR').trim().toUpperCase(), 10);
  const cleanAddress = clampText(input.primaryAddress || '', 300);
  const cleanCountry = clampText(input.country || 'India', 80);
  const cleanBusinessCountry = clampText(input.businessCountry || cleanCountry, 80);
  const cleanBankCountry = clampText(input.bankCountry || cleanCountry, 80);
  const clampedStep = Math.min(7, Math.max(1, Math.round(input.setupStep || 1)));

  const paymentDetailsValue =
    cleanAcctNum.length >= 4
      ? cleanAcctNum
      : '';

  if (input.setupCompleted && cleanAcctNum.length < 6) {
    throw new Error('Please enter a valid bank account number before submitting.');
  }

  const sharedFields: Record<string, unknown> = {
    accountHolderName: cleanHolder,
    paymentMethod: 'Bank Transfer',
    paymentDetails: paymentDetailsValue,
    bankAccountDetails: cleanAcctNum,
    bankCountry: cleanBankCountry,
    bankIfscCode: cleanIfsc,
    bankCurrency: cleanCurrency,
    country: cleanCountry,
    businessCountry: cleanBusinessCountry,
    businessType: clampText(input.businessType || 'Individual / Sole proprietor / Single-member LLC', 60),
    businessPhone: clampText(input.businessPhone || '', 30),
    payoutEmail: clampText(input.payoutEmail || '', 254),
    ownerFullName: legalFullName,
    legalFirstName: first,
    legalMiddleName: middle,
    legalLastName: last,
    ownerDob: clampText(input.ownerDob || '', 20),
    ownerAddress: cleanAddress,
    addressCity: clampText(input.addressCity || '', 80),
    addressState: clampText(input.addressState || '', 80),
    addressPinCode: clampText(input.addressPinCode || '', 20),
    panNumber: cleanPan,
    gstinNumber: cleanGstin,
    tinNumber: cleanPan,
    vatGstNumber: cleanGstin,
    taxFormType: cleanCountry.toLowerCase() === 'india' ? 'PAN / Local Tax Declaration' : 'W-8 for services',
    taxStatus: cleanPan.length >= 4 ? 'pending_review' : 'not_provided',
    setupStep: clampedStep,
    setupCompleted: Boolean(input.setupCompleted),
    status: 'pending_verification',
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(refDoc);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as PaymentAccount;
      // Do not downgrade an already backend-verified taxStatus during draft saves
      if (existingData.taxStatus === 'verified' && existingData.panNumber === cleanPan) {
        delete sharedFields.taxStatus;
      }
      await updateDoc(refDoc, sharedFields);
    } else {
      await setDoc(refDoc, {
        userId: ownerUid,
        earningsBalance: 0,
        totalEarnings: 0,
        availableBalance: 0,
        linkedEarningSources: ['Content monetisation', 'SocialX Stars (web)'],
        ...sharedFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function upsertPaymentVerificationPatch(
  uid: string,
  buildUpdate: (existing: PaymentAccount | null) => Record<string, unknown>,
  createDefaults?: Record<string, unknown>
): Promise<void> {
  const ownerUid = requireAuthOwnerUid(uid);
  const path = `paymentAccounts/${ownerUid}`;
  const refDoc = doc(db, 'paymentAccounts', ownerUid);
  try {
    const existingSnap = await getDoc(refDoc);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as PaymentAccount;
      const patch = buildUpdate(existingData);
      if (existingData.earningsBalance === undefined) {
        patch.earningsBalance = 0;
      }
      await updateDoc(refDoc, {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } else {
      const patch = buildUpdate(null);
      await setDoc(refDoc, {
        userId: ownerUid,
        accountHolderName: '',
        paymentMethod: 'Bank Transfer',
        paymentDetails: '',
        upiId: '',
        earningsBalance: 0,
        totalEarnings: 0,
        availableBalance: 0,
        linkedEarningSources: ['SocialX Stars (web)'],
        taxStatus: 'not_provided',
        panVerificationStatus: 'not_provided',
        addressVerificationStatus: 'not_provided',
        status: 'pending_verification',
        ...(createDefaults || {}),
        ...patch,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePanCardDetails(
  uid: string,
  input: {
    panHolderName: string;
    panNumber: string;
    panCardImageURL: string;
    panCardFileName: string;
  }
): Promise<void> {
  const cleanHolder = clampText(input.panHolderName, 80);
  const cleanPan = clampText((input.panNumber || '').replace(/\s+/g, '').toUpperCase(), 20);
  const cleanUrl = clampText((input.panCardImageURL || '').trim(), 1500);
  const cleanFileName = clampText((input.panCardFileName || '').trim(), 120);

  if (!cleanHolder) {
    throw new Error('Please enter the PAN card holder name.');
  }
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
    throw new Error('Please enter a valid 10-character PAN number (e.g., ABCDE1234F).');
  }
  if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
    throw new Error('Uploaded PAN card image URL is invalid.');
  }

  await upsertPaymentVerificationPatch(uid, (existing) => {
    const patch: Record<string, unknown> = {
      panHolderName: cleanHolder,
      panNumber: cleanPan,
      panCardImageURL: cleanUrl,
      panCardFileName: cleanFileName,
    };
    const unchangedVerified =
      existing?.panVerificationStatus === 'verified' &&
      existing?.panNumber === cleanPan &&
      existing?.panHolderName === cleanHolder;
    if (!unchangedVerified) {
      patch.panVerificationStatus = 'pending_review';
    }
    return patch;
  });
}

export async function saveTaxInformation(
  uid: string,
  input: {
    taxIdType: string;
    tinNumber: string;
    taxCountry: string;
  }
): Promise<void> {
  const cleanType = clampText(input.taxIdType, 60);
  const cleanTin = clampText((input.tinNumber || '').trim().toUpperCase(), 40);
  const cleanCountry = clampText(input.taxCountry, 80);

  if (!cleanType) {
    throw new Error('Please select a tax ID type.');
  }
  if (cleanTin.length < 4) {
    throw new Error('Please enter a valid tax identification number.');
  }
  if (!cleanCountry) {
    throw new Error('Please select a tax country.');
  }

  await upsertPaymentVerificationPatch(uid, (existing) => {
    const patch: Record<string, unknown> = {
      taxIdType: cleanType,
      taxFormType: cleanType,
      tinNumber: cleanTin,
      taxCountry: cleanCountry,
    };
    const unchangedVerified =
      existing?.taxStatus === 'verified' &&
      existing?.tinNumber === cleanTin &&
      existing?.taxCountry === cleanCountry;
    if (!unchangedVerified) {
      patch.taxStatus = 'pending_review';
    }
    return patch;
  });
}

export async function saveAddressDetails(
  uid: string,
  input: {
    addressHouseFlat: string;
    addressStreetLocality: string;
    addressCity: string;
    addressDistrict: string;
    addressState: string;
    addressPinCode: string;
    addressCountry: string;
  }
): Promise<void> {
  const house = clampText(input.addressHouseFlat, 120);
  const street = clampText(input.addressStreetLocality, 180);
  const city = clampText(input.addressCity, 80);
  const district = clampText(input.addressDistrict, 80);
  const state = clampText(input.addressState, 80);
  const pin = clampText(input.addressPinCode, 20);
  const country = clampText(input.addressCountry, 80);

  if (!house || !street || !city || !district || !state || !pin || !country) {
    throw new Error('Please complete all address fields before continuing.');
  }

  const combinedLine1 = clampText([house, street].filter(Boolean).join(', '), 300);
  const combinedLine2 = clampText([city, district].filter(Boolean).join(', '), 160);

  await upsertPaymentVerificationPatch(uid, (existing) => {
    const patch: Record<string, unknown> = {
      addressHouseFlat: house,
      addressStreetLocality: street,
      addressCity: city,
      addressDistrict: district,
      addressState: state,
      addressPinCode: pin,
      addressCountry: country,
      ownerAddress: combinedLine1,
      addressLine2: combinedLine2,
    };
    const unchangedVerified =
      existing?.addressVerificationStatus === 'verified' &&
      existing?.addressHouseFlat === house &&
      existing?.addressStreetLocality === street &&
      existing?.addressPinCode === pin;
    if (!unchangedVerified) {
      patch.addressVerificationStatus = 'pending_review';
    }
    return patch;
  });
}

export async function submitVerificationReview(uid: string): Promise<void> {
  await upsertPaymentVerificationPatch(uid, (existing) => {
    if (!existing?.panNumber || !existing?.tinNumber || !existing?.addressPinCode) {
      throw new Error('Please complete PAN, Tax, and Address details before submitting.');
    }
    const patch: Record<string, unknown> = {
      verificationSubmittedAt: serverTimestamp(),
    };
    if (existing.panVerificationStatus !== 'verified') {
      patch.panVerificationStatus = 'pending_review';
    }
    if (existing.taxStatus !== 'verified') {
      patch.taxStatus = 'pending_review';
    }
    if (existing.addressVerificationStatus !== 'verified') {
      patch.addressVerificationStatus = 'pending_review';
    }
    return patch;
  });
}

export async function saveDateOfBirth(
  uid: string,
  formattedDDMMYYYY: string
): Promise<void> {
  const cleanDob = clampText(formattedDDMMYYYY, 20);
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(cleanDob)) {
    throw new Error('Please select a valid date of birth (DD/MM/YYYY).');
  }
  await upsertPaymentVerificationPatch(uid, () => ({
    ownerDob: cleanDob,
    dobConfirmed: true,
  }));
}

export async function fetchPaymentAccountOnce(uid: string): Promise<PaymentAccount | null> {
  const ownerUid = requireAuthOwnerUid(uid);
  const path = `paymentAccounts/${ownerUid}`;
  try {
    const snap = await getDoc(doc(db, 'paymentAccounts', ownerUid));
    if (!snap.exists()) return null;
    return snap.data() as PaymentAccount;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export function subscribeWithdrawals(
  uid: string,
  onData: (list: WithdrawalRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const authUid = auth.currentUser?.uid;
  if (!uid || !authUid || authUid !== uid) {
    onData([]);
    return () => {};
  }
  const path = `paymentAccounts/${authUid}/withdrawals`;
  const q = query(
    collection(db, 'paymentAccounts', authUid, 'withdrawals'),
    where('userId', '==', authUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as WithdrawalRequest)
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function createWithdrawalRequest(
  account: PaymentAccount,
  input: { amount: number; note?: string }
): Promise<string> {
  const ownerUid = requireAuthOwnerUid(account.userId);
  const amount = Math.round(Number(input.amount) * 100) / 100;
  const available = Number(account.availableBalance ?? account.earningsBalance ?? 0);
  if (!Number.isFinite(amount) || amount < 25) {
    throw new Error('Minimum payout amount is $25.00 USD.');
  }
  if (amount > 10000) {
    throw new Error('Maximum payout amount is $10,000.00 USD per request.');
  }
  if (amount > available) {
    throw new Error('Insufficient available balance for this withdrawal amount.');
  }
  if (account.status === 'not_configured' || account.status === 'paused') {
    throw new Error('Your payout account must be active and configured before requesting a payout.');
  }
  const rawDest = sanitizePlaceholderPayoutField(
    account.bankAccountDetails || account.paymentDetails || ''
  );
  if (rawDest.length < 4) {
    throw new Error('Please add valid Bank Transfer account details before requesting a payout.');
  }
  const id = makeSafeId('wd');
  const path = `paymentAccounts/${ownerUid}/withdrawals/${id}`;
  try {
    await setDoc(doc(db, 'paymentAccounts', ownerUid, 'withdrawals', id), {
      id,
      userId: ownerUid,
      amount,
      paymentMethod: 'Bank Transfer',
      accountHolderName: clampText(account.accountHolderName, 80),
      accountMasked: maskPaymentDetails(rawDest),
      status: 'pending',
      note: clampText(input.note || '', 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function getCurrentUserUid(): string | null {
  return auth.currentUser?.uid ?? null;
}

function getTimeMs(value: unknown): number {
  if (!value) return 0;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  return 0;
}
