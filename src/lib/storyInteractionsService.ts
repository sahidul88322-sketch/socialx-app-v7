import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampText,
  isValidSafeUrl,
  LIMITS,
  makeSafeId,
  normalizeUsername,
} from './validation';
import type { PublicUser, SocialComment } from '../types/socialx';

export type StoryReactionType = 'like' | 'love' | 'haha' | 'care' | 'wow' | 'sad';

export interface StoryReactionOption {
  type: StoryReactionType;
  emoji: string;
  label: string;
  activeClass: string;
}

export const STORY_REACTIONS: readonly StoryReactionOption[] = [
  { type: 'like', emoji: '👍', label: 'Like', activeClass: 'bg-[#1877F2] text-white' },
  { type: 'love', emoji: '❤️', label: 'Love', activeClass: 'bg-rose-500 text-white' },
  { type: 'haha', emoji: '😆', label: 'Haha', activeClass: 'bg-amber-500 text-white' },
  { type: 'care', emoji: '🥰', label: 'Care', activeClass: 'bg-orange-500 text-white' },
  { type: 'wow', emoji: '😮', label: 'Wow', activeClass: 'bg-yellow-500 text-slate-950' },
  { type: 'sad', emoji: '😢', label: 'Sad', activeClass: 'bg-sky-500 text-white' },
] as const;

export interface StoryReactionsSummary {
  counts: Record<StoryReactionType, number>;
  total: number;
  myReaction: StoryReactionType | null;
}

export function emptyStoryReactionsSummary(): StoryReactionsSummary {
  return {
    counts: { like: 0, love: 0, haha: 0, care: 0, wow: 0, sad: 0 },
    total: 0,
    myReaction: null,
  };
}

function getTimeMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

const VALID_REACTIONS = new Set<StoryReactionType>(['like', 'love', 'haha', 'care', 'wow', 'sad']);

export function subscribeStoryReactions(
  storyId: string,
  currentUid: string | null,
  onData: (summary: StoryReactionsSummary) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `stories/${storyId}/reactions`;
  const q = query(
    collection(db, 'stories', storyId, 'reactions'),
    where('storyId', '==', storyId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const summary = emptyStoryReactionsSummary();
      snap.docs.forEach((d) => {
        const data = d.data() as { userId?: string; reaction?: string };
        const rx = data.reaction as StoryReactionType | undefined;
        if (!rx || !VALID_REACTIONS.has(rx)) return;
        summary.counts[rx] += 1;
        summary.total += 1;
        if (currentUid && (data.userId === currentUid || d.id === currentUid)) {
          summary.myReaction = rx;
        }
      });
      onData(summary);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

/**
 * Sets, changes, or removes the authenticated user's single reaction on a Story.
 * Doc ID strictly equals userId, preventing duplicate reactions per user.
 */
export async function setStoryReaction(
  storyId: string,
  userId: string,
  nextReaction: StoryReactionType | null
): Promise<StoryReactionType | null> {
  const path = `stories/${storyId}/reactions/${userId}`;
  const reactionRef = doc(db, 'stories', storyId, 'reactions', userId);
  try {
    return await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(reactionRef);
      if (nextReaction === null) {
        if (existingSnap.exists()) {
          tx.delete(reactionRef);
        }
        return null;
      }
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as { reaction?: string };
        if (existingData.reaction === nextReaction) {
          // Clicking the same reaction toggles it off
          tx.delete(reactionRef);
          return null;
        }
        tx.update(reactionRef, {
          reaction: nextReaction,
          updatedAt: serverTimestamp(),
        });
        return nextReaction;
      }
      tx.set(reactionRef, {
        userId,
        storyId,
        reaction: nextReaction,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return nextReaction;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeStoryComments(
  storyId: string,
  onData: (comments: SocialComment[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `stories/${storyId}/comments`;
  const q = query(
    collection(db, 'stories', storyId, 'comments'),
    where('targetId', '==', storyId),
    limit(100)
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

export async function addStoryComment(
  storyId: string,
  author: PublicUser,
  text: string
): Promise<SocialComment | null> {
  const cleanText = clampText(text, LIMITS.comment);
  if (!cleanText) return null;
  const commentId = makeSafeId('scmt');
  const path = `stories/${storyId}/comments/${commentId}`;
  const authorName = clampText(author.displayName, LIMITS.displayName) || 'SocialX Creator';
  const authorUsername = normalizeUsername(author.username, author.uid);
  const authorPhotoURL = isValidSafeUrl(author.photoURL)
    ? author.photoURL.slice(0, LIMITS.profileUrl)
    : '';
  try {
    await setDoc(doc(db, 'stories', storyId, 'comments', commentId), {
      id: commentId,
      targetId: storyId,
      authorId: author.uid,
      authorName,
      authorUsername,
      authorPhotoURL,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    return {
      id: commentId,
      targetId: storyId,
      authorId: author.uid,
      authorName,
      authorUsername,
      authorPhotoURL,
      text: cleanText,
      createdAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStoryComment(
  storyId: string,
  commentId: string
): Promise<void> {
  const path = `stories/${storyId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'stories', storyId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
