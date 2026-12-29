import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  BlockedUserRecord,
  CallRecord,
  CallStatus,
  CallType,
  ChatPrefRecord,
  IceCandidateRecord,
  PresenceRecord,
  PublicUser,
  SdpPayload,
  UserReportReason,
} from '../types/socialx';
import { db, handleFirestoreError, OperationType } from './firebase';
import { clampText, isValidSafeUrl, LIMITS, makeSafeId } from './validation';

function getTimeMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (
    typeof val === 'object' &&
    val !== null &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function safeAvatarUrl(url: string | undefined): string {
  const clean = (url || '').trim();
  return clean && isValidSafeUrl(clean) ? clean.slice(0, LIMITS.profileUrl) : '';
}

function clampSdp(sdp: RTCSessionDescriptionInit): SdpPayload {
  const type = sdp.type === 'answer' ? 'answer' : 'offer';
  const raw = sdp.sdp || '';
  if (raw.length > 16000) {
    throw new Error('Session description exceeds supported size.');
  }
  return { type, sdp: raw };
}

// --- WebRTC Call Signaling & History ---
export async function createCallDoc(params: {
  callId: string;
  conversationId: string;
  caller: PublicUser;
  callee: Pick<PublicUser, 'uid' | 'displayName' | 'photoURL'>;
  type: CallType;
  offer: RTCSessionDescriptionInit;
}): Promise<void> {
  const ref = doc(db, 'calls', params.callId);
  try {
    await setDoc(ref, {
      id: params.callId,
      conversationId: params.conversationId,
      callerId: params.caller.uid,
      callerName: clampText(params.caller.displayName || 'Creator', LIMITS.displayName) || 'Creator',
      callerPhotoURL: safeAvatarUrl(params.caller.photoURL),
      calleeId: params.callee.uid,
      calleeName: clampText(params.callee.displayName || 'Creator', LIMITS.displayName) || 'Creator',
      calleePhotoURL: safeAvatarUrl(params.callee.photoURL),
      participantIds: [params.caller.uid, params.callee.uid],
      type: params.type,
      status: 'ringing' as CallStatus,
      offer: clampSdp(params.offer),
      durationSec: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      throw new Error('Unable to place this call right now.');
    }
    handleFirestoreError(error, OperationType.CREATE, `calls/${params.callId}`);
  }
}

export async function answerCallDoc(
  callId: string,
  answer: RTCSessionDescriptionInit
): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      answer: clampSdp(answer),
      status: 'accepted' as CallStatus,
      answeredAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `calls/${callId}`);
  }
}

export async function updateCallStatus(
  callId: string,
  status: CallStatus,
  extras?: { durationSec?: number; endReason?: string }
): Promise<void> {
  const isTerminal =
    status === 'rejected' || status === 'missed' || status === 'ended' || status === 'failed';
  const payload: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (typeof extras?.durationSec === 'number') {
    payload.durationSec = Math.max(0, Math.min(86400, Math.floor(extras.durationSec)));
  }
  if (extras?.endReason) {
    payload.endReason = clampText(extras.endReason, 60);
  }
  if (isTerminal) {
    payload.endedAt = serverTimestamp();
  }
  try {
    await updateDoc(doc(db, 'calls', callId), payload);
  } catch {
    // Terminal guard may reject duplicate hangup writes from both peers simultaneously; safe to ignore.
  }
}

export async function addIceCandidateDoc(
  callId: string,
  role: 'caller' | 'callee',
  senderId: string,
  candidate: RTCIceCandidateInit
): Promise<void> {
  const rawCandidate = (candidate.candidate || '').trim();
  if (!rawCandidate || rawCandidate.length > 4000) return;
  const sub = role === 'caller' ? 'callerCandidates' : 'calleeCandidates';
  const candId = makeSafeId('ice');
  try {
    await setDoc(doc(db, 'calls', callId, sub, candId), {
      candidate: rawCandidate,
      sdpMid: candidate.sdpMid ? candidate.sdpMid.slice(0, 64) : null,
      sdpMLineIndex:
        typeof candidate.sdpMLineIndex === 'number' &&
        candidate.sdpMLineIndex >= 0 &&
        candidate.sdpMLineIndex <= 32
          ? Math.floor(candidate.sdpMLineIndex)
          : null,
      senderId,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Ignore late ICE candidates after call enters terminal state.
  }
}

export function subscribeIncomingCalls(
  uid: string,
  onData: (calls: CallRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'calls'),
    where('participantIds', 'array-contains', uid),
    where('status', '==', 'ringing'),
    limit(10)
  );
  return onSnapshot(
    q,
    (snap) => {
      const incoming = snap.docs
        .map((d) => d.data() as CallRecord)
        .filter((c) => c.calleeId === uid && c.status === 'ringing')
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(incoming);
    },
    (err) => {
      console.warn('Incoming call listener error:', err);
    }
  );
}

export function subscribeCallDoc(
  callId: string,
  onData: (call: CallRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'calls', callId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as CallRecord) : null);
    },
    (err) => {
      console.warn('Call doc listener error:', err);
    }
  );
}

export function subscribeIceCandidates(
  callId: string,
  role: 'caller' | 'callee',
  onCandidate: (cand: IceCandidateRecord) => void
): Unsubscribe {
  const sub = role === 'caller' ? 'callerCandidates' : 'calleeCandidates';
  const q = query(collection(db, 'calls', callId, sub), limit(100));
  const seen = new Set<string>();
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type === 'added' && !seen.has(change.doc.id)) {
          seen.add(change.doc.id);
          onCandidate(change.doc.data() as IceCandidateRecord);
        }
      });
    },
    (err) => {
      console.warn('ICE listener error:', err);
    }
  );
}

export function subscribeCallHistory(
  uid: string,
  onData: (calls: CallRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'calls'),
    where('participantIds', 'array-contains', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as CallRecord)
        .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
      onData(list);
    },
    (err) => {
      console.warn('Call history listener error:', err);
    }
  );
}

export async function sendMissedCallNotification(params: {
  recipientId: string;
  actor: PublicUser;
  conversationId: string;
  callType: CallType;
}): Promise<void> {
  if (!params.recipientId || params.recipientId === params.actor.uid) return;
  const id = makeSafeId('notif');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      recipientId: params.recipientId,
      actorId: params.actor.uid,
      actorName: clampText(params.actor.displayName || 'Creator', LIMITS.displayName) || 'Creator',
      actorPhotoURL: safeAvatarUrl(params.actor.photoURL),
      type: 'call',
      targetId: params.conversationId,
      targetPreview:
        params.callType === 'video' ? 'Missed video call' : 'Missed audio call',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking: recipient may have blocked caller or been unreachable.
  }
}

// --- Private Block List (Owner-Only) ---
export function subscribeBlockedUsers(
  ownerUid: string,
  onData: (items: BlockedUserRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users', ownerUid, 'blockedUsers'),
    where('ownerUid', '==', ownerUid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as BlockedUserRecord));
    },
    (err) => {
      console.warn('Blocked users listener error:', err);
    }
  );
}

export async function blockUser(
  ownerUid: string,
  target: Pick<PublicUser, 'uid' | 'displayName' | 'username' | 'photoURL'>
): Promise<void> {
  if (!ownerUid || !target.uid || ownerUid === target.uid) return;
  try {
    await setDoc(doc(db, 'users', ownerUid, 'blockedUsers', target.uid), {
      ownerUid,
      blockedUid: target.uid,
      blockedName: clampText(target.displayName || 'User', LIMITS.displayName) || 'User',
      blockedUsername: clampText(target.username || 'user', 30) || 'user',
      blockedPhotoURL: safeAvatarUrl(target.photoURL),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${ownerUid}/blockedUsers/${target.uid}`);
  }
}

export async function unblockUser(ownerUid: string, targetUid: string): Promise<void> {
  if (!ownerUid || !targetUid) return;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'blockedUsers', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${ownerUid}/blockedUsers/${targetUid}`);
  }
}

// --- Private Per-User Chat Preferences (Mute & Soft Delete) ---
export function subscribeChatPrefs(
  ownerUid: string,
  onData: (map: Record<string, ChatPrefRecord>) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users', ownerUid, 'chatPrefs'),
    where('ownerUid', '==', ownerUid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const next: Record<string, ChatPrefRecord> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as ChatPrefRecord;
        next[data.conversationId] = data;
      });
      onData(next);
    },
    (err) => {
      console.warn('Chat prefs listener error:', err);
    }
  );
}

export async function setConversationMuted(
  ownerUid: string,
  conversationId: string,
  muted: boolean,
  existingDeletedAt?: number
): Promise<void> {
  try {
    await setDoc(doc(db, 'users', ownerUid, 'chatPrefs', conversationId), {
      ownerUid,
      conversationId,
      muted,
      ...(typeof existingDeletedAt === 'number' ? { deletedAt: existingDeletedAt } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${ownerUid}/chatPrefs/${conversationId}`);
  }
}

export async function softDeleteConversation(
  ownerUid: string,
  conversationId: string,
  existingMuted = false
): Promise<void> {
  try {
    await setDoc(doc(db, 'users', ownerUid, 'chatPrefs', conversationId), {
      ownerUid,
      conversationId,
      muted: existingMuted,
      deletedAt: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${ownerUid}/chatPrefs/${conversationId}`);
  }
}

// --- User Safety Reports ---
export async function submitUserReport(params: {
  reporterUid: string;
  reportedUid: string;
  conversationId?: string;
  reason: UserReportReason;
  details: string;
}): Promise<string> {
  const id = makeSafeId('urpt');
  try {
    await setDoc(doc(db, 'userReports', id), {
      id,
      reporterUid: params.reporterUid,
      reportedUid: params.reportedUid,
      ...(params.conversationId ? { conversationId: params.conversationId } : {}),
      reason: params.reason,
      details: clampText(params.details, 1000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `userReports/${id}`);
  }
}

// --- Lightweight Presence / Availability ---
export async function updateMyPresence(uid: string, online: boolean): Promise<void> {
  if (!uid) return;
  try {
    await setDoc(doc(db, 'presence', uid), {
      uid,
      online,
      lastSeen: serverTimestamp(),
    });
  } catch {
    // Non-critical; ignore transient offline write errors.
  }
}

export function subscribePeerPresence(
  peerUid: string,
  onData: (record: PresenceRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'presence', peerUid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as PresenceRecord) : null);
    },
    () => {
      // Blocked users receive permission denied; cleanly hide availability.
      onData(null);
    }
  );
}
