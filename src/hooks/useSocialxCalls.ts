import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CallRecord,
  CallType,
  CallUiState,
  ChatPrefRecord,
  PublicUser,
} from '../types/socialx';
import { callTonePlayer } from '../lib/callConfig';
import {
  answerCallDoc,
  createCallDoc,
  sendMissedCallNotification,
  subscribeBlockedUsers,
  subscribeCallDoc,
  subscribeCallHistory,
  subscribeChatPrefs,
  subscribeIncomingCalls,
  subscribeIceCandidates,
  updateCallStatus,
  updateMyPresence,
} from '../lib/callService';
import {
  registerFcmTokenForUser,
  showLocalIncomingCallNotification,
} from '../lib/messaging';
import { makeSafeId } from '../lib/validation';
import { WebRtcCallManager } from '../lib/webrtcCallManager';

export interface ActiveCallView {
  callId: string;
  conversationId: string;
  peerId: string;
  peerName: string;
  peerPhotoURL: string;
  type: CallType;
  role: 'caller' | 'callee';
  uiState: CallUiState;
  durationSec: number;
  micMuted: boolean;
  cameraEnabled: boolean;
  facingMode: 'user' | 'environment';
  errorMessage: string | null;
}

const RING_TIMEOUT_MS = 45_000;

export function useSocialxCalls(params: {
  currentUser: PublicUser | null;
  onNotify: (msg: string) => void;
  onOpenChat?: (conversationId: string) => void;
}) {
  const { currentUser, onNotify, onOpenChat } = params;
  const userId = currentUser?.uid || '';

  const [blockedUserIds, setBlockedUserIds] = useState<Set<string>>(new Set());
  const [chatPrefs, setChatPrefs] = useState<Record<string, ChatPrefRecord>>({});
  const [callHistory, setCallHistory] = useState<CallRecord[]>([]);
  const [incomingCall, setIncomingCall] = useState<CallRecord | null>(null);
  const [acceptingIncoming, setAcceptingIncoming] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCallView | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const blockedIdsRef = useRef<Set<string>>(new Set());
  const activeCallRef = useRef<ActiveCallView | null>(null);
  const managerRef = useRef<WebRtcCallManager | null>(null);
  const callDocUnsubRef = useRef<(() => void) | null>(null);
  const iceUnsubRef = useRef<(() => void) | null>(null);
  const ringTimerRef = useRef<number | null>(null);
  const durationTimerRef = useRef<number | null>(null);
  const closeOverlayTimerRef = useRef<number | null>(null);
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());
  const remoteAnswerAppliedRef = useRef(false);
  const durationSecRef = useRef(0);

  useEffect(() => {
    blockedIdsRef.current = blockedUserIds;
  }, [blockedUserIds]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  const cleanupMediaAndListeners = useCallback(() => {
    callTonePlayer.stop();
    if (ringTimerRef.current !== null) {
      window.clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    if (durationTimerRef.current !== null) {
      window.clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (callDocUnsubRef.current) {
      callDocUnsubRef.current();
      callDocUnsubRef.current = null;
    }
    if (iceUnsubRef.current) {
      iceUnsubRef.current();
      iceUnsubRef.current = null;
    }
    if (managerRef.current) {
      managerRef.current.dispose();
      managerRef.current = null;
    }
    remoteAnswerAppliedRef.current = false;
    setLocalStream(null);
    setRemoteStream(null);
  }, []);

  const scheduleCloseOverlay = useCallback((delayMs = 1600) => {
    if (closeOverlayTimerRef.current !== null) {
      window.clearTimeout(closeOverlayTimerRef.current);
    }
    closeOverlayTimerRef.current = window.setTimeout(() => {
      closeOverlayTimerRef.current = null;
      setActiveCall(null);
    }, delayMs);
  }, []);

  const finishWithTerminalUi = useCallback(
    (state: CallUiState, message?: string) => {
      cleanupMediaAndListeners();
      callTonePlayer.playEndBeep();
      setActiveCall((prev) =>
        prev
          ? {
              ...prev,
              uiState: state,
              errorMessage: message ?? prev.errorMessage,
            }
          : null
      );
      scheduleCloseOverlay(state === 'failed' ? 2400 : 1500);
    },
    [cleanupMediaAndListeners, scheduleCloseOverlay]
  );

  const startDurationTimer = useCallback(() => {
    if (durationTimerRef.current !== null) return;
    durationSecRef.current = 0;
    durationTimerRef.current = window.setInterval(() => {
      durationSecRef.current += 1;
      setActiveCall((prev) =>
        prev ? { ...prev, durationSec: durationSecRef.current } : null
      );
    }, 1000);
  }, []);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      cleanupMediaAndListeners();
      if (closeOverlayTimerRef.current !== null) {
        window.clearTimeout(closeOverlayTimerRef.current);
      }
      callTonePlayer.dispose();
    };
  }, [cleanupMediaAndListeners]);

  // Global subscriptions when signed in
  useEffect(() => {
    if (!userId) {
      setBlockedUserIds(new Set());
      setChatPrefs({});
      setCallHistory([]);
      setIncomingCall(null);
      return;
    }

    const unsubBlocks = subscribeBlockedUsers(userId, (items) => {
      const next = new Set(items.map((b) => b.blockedUid));
      setBlockedUserIds(next);
      setIncomingCall((prev) => (prev && next.has(prev.callerId) ? null : prev));
    });
    const unsubPrefs = subscribeChatPrefs(userId, setChatPrefs);
    const unsubHistory = subscribeCallHistory(userId, setCallHistory);
    const unsubIncoming = subscribeIncomingCalls(userId, (calls) => {
      const valid = calls.find((c) => !blockedIdsRef.current.has(c.callerId)) ?? null;
      if (activeCallRef.current && activeCallRef.current.uiState !== 'idle') {
        // Busy on another call — ignore ring overlay
        setIncomingCall(null);
        return;
      }
      setIncomingCall(valid);
      if (valid) {
        if (!notifiedCallIdsRef.current.has(valid.id)) {
          notifiedCallIdsRef.current.add(valid.id);
          if (document.hidden) {
            showLocalIncomingCallNotification({
              callId: valid.id,
              callerName: valid.callerName,
              callerPhotoURL: valid.callerPhotoURL,
              callType: valid.type,
            });
          }
        }
        callTonePlayer.startIncomingRing();
      } else {
        callTonePlayer.stop();
      }
    });

    // Register FCM token silently if permission already granted and VAPID key configured
    void registerFcmTokenForUser(userId);

    // Lightweight presence tracking
    void updateMyPresence(userId, true);
    const handleVisibility = () => {
      void updateMyPresence(userId, !document.hidden);
    };
    const handleOnline = () => void updateMyPresence(userId, true);
    const handleOffline = () => void updateMyPresence(userId, false);
    const handlePageHide = () => void updateMyPresence(userId, false);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      unsubBlocks();
      unsubPrefs();
      unsubHistory();
      unsubIncoming();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pagehide', handlePageHide);
      void updateMyPresence(userId, false);
    };
  }, [userId]);

  const attachCallConnectionHandler = useCallback(
    (callId: string, state: RTCPeerConnectionState) => {
      if (state === 'connecting') {
        setActiveCall((prev) =>
          prev && prev.uiState !== 'connected' ? { ...prev, uiState: 'connecting' } : prev
        );
      } else if (state === 'connected') {
        callTonePlayer.stop();
        if (ringTimerRef.current !== null) {
          window.clearTimeout(ringTimerRef.current);
          ringTimerRef.current = null;
        }
        startDurationTimer();
        setActiveCall((prev) =>
          prev ? { ...prev, uiState: 'connected', errorMessage: null } : null
        );
        void updateCallStatus(callId, 'connected');
      } else if (state === 'disconnected') {
        setActiveCall((prev) =>
          prev ? { ...prev, uiState: 'disconnected' } : null
        );
      } else if (state === 'failed') {
        void updateCallStatus(callId, 'failed', {
          durationSec: durationSecRef.current,
          endReason: 'connection_failed',
        });
        finishWithTerminalUi('failed', 'Connection lost. Please check your network.');
      }
    },
    [finishWithTerminalUi, startDurationTimer]
  );

  const startCall = useCallback(
    async (
      target: { uid: string; displayName: string; photoURL: string },
      conversationId: string,
      type: CallType
    ) => {
      if (!currentUser) {
        onNotify('Please sign in to place a call.');
        return;
      }
      if (target.uid === currentUser.uid) return;
      if (blockedIdsRef.current.has(target.uid)) {
        onNotify('Unblock this user to place a call.');
        return;
      }
      if (activeCallRef.current && activeCallRef.current.uiState !== 'idle') {
        onNotify('You are already on a call.');
        return;
      }
      if (closeOverlayTimerRef.current !== null) {
        window.clearTimeout(closeOverlayTimerRef.current);
        closeOverlayTimerRef.current = null;
      }

      const callId = makeSafeId('call');
      const manager = new WebRtcCallManager();
      managerRef.current = manager;
      durationSecRef.current = 0;
      remoteAnswerAppliedRef.current = false;

      setActiveCall({
        callId,
        conversationId,
        peerId: target.uid,
        peerName: target.displayName,
        peerPhotoURL: target.photoURL,
        type,
        role: 'caller',
        uiState: 'loading',
        durationSec: 0,
        micMuted: false,
        cameraEnabled: type === 'video',
        facingMode: 'user',
        errorMessage: null,
      });

      try {
        const stream = await manager.initLocalMedia(type, 'user');
        setLocalStream(stream);

        const offer = await manager.createOffer(callId, currentUser.uid, {
          onLocalStream: setLocalStream,
          onRemoteStream: setRemoteStream,
          onConnectionStateChange: (pcState) =>
            attachCallConnectionHandler(callId, pcState),
        });

        await createCallDoc({
          callId,
          conversationId,
          caller: currentUser,
          callee: target,
          type,
          offer,
        });

        setActiveCall((prev) => (prev ? { ...prev, uiState: 'ringing' } : null));
        callTonePlayer.startOutgoingRing();

        // Listen for remote callee ICE candidates
        iceUnsubRef.current = subscribeIceCandidates(callId, 'callee', (cand) => {
          void manager.addRemoteIceCandidate(cand);
        });

        // Listen for answer or rejection/end
        callDocUnsubRef.current = subscribeCallDoc(callId, (docData) => {
          if (!docData) return;
          if (docData.answer && !remoteAnswerAppliedRef.current) {
            remoteAnswerAppliedRef.current = true;
            callTonePlayer.stop();
            if (ringTimerRef.current !== null) {
              window.clearTimeout(ringTimerRef.current);
              ringTimerRef.current = null;
            }
            setActiveCall((prev) =>
              prev && prev.uiState !== 'connected' ? { ...prev, uiState: 'connecting' } : prev
            );
            void manager.setRemoteAnswer(docData.answer);
          }
          if (docData.status === 'rejected') {
            finishWithTerminalUi('declined');
          } else if (docData.status === 'missed') {
            finishWithTerminalUi('missed');
          } else if (docData.status === 'ended') {
            finishWithTerminalUi('ended');
          } else if (docData.status === 'failed') {
            finishWithTerminalUi('failed', 'Call failed.');
          }
        });

        // Real unanswered call timeout (45s) -> mark missed & notify callee
        ringTimerRef.current = window.setTimeout(() => {
          ringTimerRef.current = null;
          if (activeCallRef.current?.callId !== callId) return;
          if (activeCallRef.current.uiState === 'ringing' || activeCallRef.current.uiState === 'calling') {
            void updateCallStatus(callId, 'missed', { endReason: 'no_answer' });
            void sendMissedCallNotification({
              recipientId: target.uid,
              actor: currentUser,
              conversationId,
              callType: type,
            });
            finishWithTerminalUi('missed');
          }
        }, RING_TIMEOUT_MS);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to place this call right now.';
        finishWithTerminalUi('failed', msg);
      }
    },
    [attachCallConnectionHandler, currentUser, finishWithTerminalUi, onNotify]
  );

  const acceptIncomingCall = useCallback(async () => {
    if (!currentUser || !incomingCall || acceptingIncoming) return;
    const remoteOffer = incomingCall.offer;
    if (!remoteOffer) {
      onNotify('Call signal is unavailable.');
      setIncomingCall(null);
      callTonePlayer.stop();
      return;
    }
    setAcceptingIncoming(true);
    callTonePlayer.stop();
    const call = incomingCall;
    setIncomingCall(null);

    if (closeOverlayTimerRef.current !== null) {
      window.clearTimeout(closeOverlayTimerRef.current);
      closeOverlayTimerRef.current = null;
    }

    const manager = new WebRtcCallManager();
    managerRef.current = manager;
    durationSecRef.current = 0;

    setActiveCall({
      callId: call.id,
      conversationId: call.conversationId,
      peerId: call.callerId,
      peerName: call.callerName,
      peerPhotoURL: call.callerPhotoURL,
      type: call.type,
      role: 'callee',
      uiState: 'connecting',
      durationSec: 0,
      micMuted: false,
      cameraEnabled: call.type === 'video',
      facingMode: 'user',
      errorMessage: null,
    });

    try {
      const stream = await manager.initLocalMedia(call.type, 'user');
      setLocalStream(stream);

      const answer = await manager.createAnswer(call.id, currentUser.uid, remoteOffer, {
        onLocalStream: setLocalStream,
        onRemoteStream: setRemoteStream,
        onConnectionStateChange: (pcState) =>
          attachCallConnectionHandler(call.id, pcState),
      });

      await answerCallDoc(call.id, answer);

      iceUnsubRef.current = subscribeIceCandidates(call.id, 'caller', (cand) => {
        void manager.addRemoteIceCandidate(cand);
      });

      callDocUnsubRef.current = subscribeCallDoc(call.id, (docData) => {
        if (!docData) return;
        if (docData.status === 'ended') {
          finishWithTerminalUi('ended');
        } else if (docData.status === 'missed') {
          finishWithTerminalUi('missed');
        } else if (docData.status === 'rejected') {
          finishWithTerminalUi('declined');
        } else if (docData.status === 'failed') {
          finishWithTerminalUi('failed', 'Call failed.');
        }
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not join this call.';
      void updateCallStatus(call.id, 'failed', { endReason: 'accept_error' });
      finishWithTerminalUi('failed', msg);
    } finally {
      setAcceptingIncoming(false);
    }
  }, [acceptingIncoming, attachCallConnectionHandler, currentUser, finishWithTerminalUi, incomingCall, onNotify]);

  const declineIncomingCall = useCallback(async () => {
    if (!incomingCall) return;
    const call = incomingCall;
    setIncomingCall(null);
    callTonePlayer.stop();
    await updateCallStatus(call.id, 'rejected', { endReason: 'declined' });
  }, [incomingCall]);

  const endCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;
    const isTerminal =
      current.uiState === 'missed' ||
      current.uiState === 'declined' ||
      current.uiState === 'ended' ||
      current.uiState === 'failed';
    if (isTerminal) {
      cleanupMediaAndListeners();
      setActiveCall(null);
      return;
    }

    const wasRingingAsCaller =
      current.role === 'caller' &&
      (current.uiState === 'ringing' || current.uiState === 'calling' || current.uiState === 'loading');

    cleanupMediaAndListeners();
    callTonePlayer.playEndBeep();

    if (wasRingingAsCaller && currentUser) {
      await updateCallStatus(current.callId, 'missed', { endReason: 'caller_canceled' });
      void sendMissedCallNotification({
        recipientId: current.peerId,
        actor: currentUser,
        conversationId: current.conversationId,
        callType: current.type,
      });
    } else {
      await updateCallStatus(current.callId, 'ended', {
        durationSec: durationSecRef.current,
        endReason: 'hangup',
      });
    }

    setActiveCall((prev) => (prev ? { ...prev, uiState: 'ended' } : null));
    scheduleCloseOverlay(900);
  }, [cleanupMediaAndListeners, currentUser, scheduleCloseOverlay]);

  const toggleMic = useCallback(() => {
    setActiveCall((prev) => {
      if (!prev) return null;
      const nextMuted = !prev.micMuted;
      managerRef.current?.setMicMuted(nextMuted);
      return { ...prev, micMuted: nextMuted };
    });
  }, []);

  const toggleCamera = useCallback(() => {
    setActiveCall((prev) => {
      if (!prev || prev.type !== 'video') return prev;
      const nextEnabled = !prev.cameraEnabled;
      managerRef.current?.setCameraEnabled(nextEnabled);
      return { ...prev, cameraEnabled: nextEnabled };
    });
  }, []);

  const switchCamera = useCallback(async () => {
    if (!managerRef.current) return;
    try {
      const nextFacing = await managerRef.current.switchCamera();
      const updated = managerRef.current.getLocalStream();
      if (updated) {
        setLocalStream(new MediaStream(updated.getTracks()));
      }
      setActiveCall((prev) => (prev ? { ...prev, facingMode: nextFacing } : null));
    } catch {
      onNotify('Could not switch camera on this device.');
    }
  }, [onNotify]);

  // Handle Service Worker notification actions & URL deep links
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    function onSwMessage(event: MessageEvent) {
      const msg = event.data as {
        type?: string;
        action?: string;
        data?: { conversationId?: string };
      };
      if (msg?.type === 'SOCIALX_NOTIFICATION_ACTION' && msg.data?.conversationId) {
        onOpenChat?.(msg.data.conversationId);
      }
    }
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [onOpenChat]);

  useEffect(() => {
    if (!userId) return;
    const paramsUrl = new URLSearchParams(window.location.search);
    const openChatId = paramsUrl.get('openChat');
    if (openChatId) {
      onOpenChat?.(openChatId);
    }
  }, [userId, onOpenChat]);

  return {
    blockedUserIds,
    chatPrefs,
    callHistory,
    incomingCall,
    acceptingIncoming,
    activeCall,
    localStream,
    remoteStream,
    startCall,
    acceptIncomingCall,
    declineIncomingCall,
    endCall,
    toggleMic,
    toggleCamera,
    switchCamera,
  };
}
