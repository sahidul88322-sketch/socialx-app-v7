import type { CallType, IceCandidateRecord } from '../types/socialx';
import { buildRtcConfiguration } from './callConfig';
import { addIceCandidateDoc } from './callService';

export interface WebRtcCallbacks {
  onLocalStream: (stream: MediaStream) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
}

export class WebRtcCallManager {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream = new MediaStream();
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private remoteDescriptionReady = false;
  private facingMode: 'user' | 'environment' = 'user';
  private callId = '';
  private role: 'caller' | 'callee' = 'caller';
  private userId = '';
  private disposed = false;

  getFacingMode(): 'user' | 'environment' {
    return this.facingMode;
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  getRemoteStream(): MediaStream {
    return this.remoteStream;
  }

  async initLocalMedia(type: CallType, facing: 'user' | 'environment' = 'user'): Promise<MediaStream> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Your browser does not support camera or microphone calling.');
    }
    this.facingMode = facing;
    const constraints: MediaStreamConstraints = {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video:
        type === 'video'
          ? {
              facingMode: { ideal: facing },
              width: { ideal: 1280, max: 1920 },
              height: { ideal: 720, max: 1080 },
            }
          : false,
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (this.disposed) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error('Call ended before media became ready.');
      }
      this.localStream = stream;
      return stream;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw new Error(
          type === 'video'
            ? 'Camera and microphone permissions are required for video calls.'
            : 'Microphone permission is required for audio calls.'
        );
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        throw new Error(
          type === 'video'
            ? 'No camera or microphone found on this device.'
            : 'No microphone found on this device.'
        );
      }
      throw new Error('Could not access your microphone or camera.');
    }
  }

  private createPeerConnection(
    callId: string,
    role: 'caller' | 'callee',
    userId: string,
    callbacks: WebRtcCallbacks
  ): RTCPeerConnection {
    this.callId = callId;
    this.role = role;
    this.userId = userId;
    this.remoteDescriptionReady = false;
    this.pendingRemoteCandidates = [];
    this.remoteStream = new MediaStream();

    const pc = new RTCPeerConnection(buildRtcConfiguration());
    this.pc = pc;

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
      callbacks.onLocalStream(this.localStream);
    }

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => {
        if (!this.remoteStream.getTracks().some((t) => t.id === track.id)) {
          this.remoteStream.addTrack(track);
        }
      });
      if (event.streams.length === 0 && event.track) {
        if (!this.remoteStream.getTracks().some((t) => t.id === event.track.id)) {
          this.remoteStream.addTrack(event.track);
        }
      }
      callbacks.onRemoteStream(new MediaStream(this.remoteStream.getTracks()));
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && !this.disposed) {
        void addIceCandidateDoc(this.callId, this.role, this.userId, event.candidate.toJSON());
      }
    };

    pc.onconnectionstatechange = () => {
      if (!this.disposed) {
        callbacks.onConnectionStateChange(pc.connectionState);
      }
    };

    return pc;
  }

  async createOffer(
    callId: string,
    userId: string,
    callbacks: WebRtcCallbacks
  ): Promise<RTCSessionDescriptionInit> {
    const pc = this.createPeerConnection(callId, 'caller', userId, callbacks);
    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: Boolean(this.localStream?.getVideoTracks().length),
    });
    await pc.setLocalDescription(offer);
    return offer;
  }

  async createAnswer(
    callId: string,
    userId: string,
    remoteOffer: RTCSessionDescriptionInit,
    callbacks: WebRtcCallbacks
  ): Promise<RTCSessionDescriptionInit> {
    const pc = this.createPeerConnection(callId, 'callee', userId, callbacks);
    await pc.setRemoteDescription(new RTCSessionDescription(remoteOffer));
    this.remoteDescriptionReady = true;
    await this.flushPendingCandidates();

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    return answer;
  }

  async setRemoteAnswer(remoteAnswer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.pc || this.disposed) return;
    if (this.pc.signalingState === 'stable') return;
    await this.pc.setRemoteDescription(new RTCSessionDescription(remoteAnswer));
    this.remoteDescriptionReady = true;
    await this.flushPendingCandidates();
  }

  async addRemoteIceCandidate(record: IceCandidateRecord): Promise<void> {
    if (this.disposed || !record.candidate) return;
    const init: RTCIceCandidateInit = {
      candidate: record.candidate,
      sdpMid: record.sdpMid ?? undefined,
      sdpMLineIndex: record.sdpMLineIndex ?? undefined,
    };
    if (!this.pc || !this.remoteDescriptionReady) {
      this.pendingRemoteCandidates.push(init);
      return;
    }
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(init));
    } catch {
      // Ignore stale or duplicate ICE candidates.
    }
  }

  private async flushPendingCandidates(): Promise<void> {
    if (!this.pc || this.disposed) return;
    const queued = this.pendingRemoteCandidates.splice(0);
    for (const init of queued) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(init));
      } catch {
        // ignore stale candidate
      }
    }
  }

  setMicMuted(muted: boolean): void {
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }

  setCameraEnabled(enabled: boolean): void {
    this.localStream?.getVideoTracks().forEach((track) => {
      track.enabled = enabled;
    });
  }

  async switchCamera(): Promise<'user' | 'environment'> {
    if (!this.localStream || !this.pc) {
      throw new Error('No active video stream.');
    }
    const nextFacing: 'user' | 'environment' =
      this.facingMode === 'user' ? 'environment' : 'user';
    const currentVideoTracks = this.localStream.getVideoTracks();
    const wasEnabled = currentVideoTracks.some((t) => t.enabled);

    const newStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: nextFacing },
        width: { ideal: 1280, max: 1920 },
        height: { ideal: 720, max: 1080 },
      },
      audio: false,
    });
    const newTrack = newStream.getVideoTracks()[0];
    if (!newTrack) {
      throw new Error('Could not switch camera on this device.');
    }
    newTrack.enabled = wasEnabled;

    const sender = this.pc.getSenders().find((s) => s.track && s.track.kind === 'video');
    if (sender) {
      await sender.replaceTrack(newTrack);
    }

    currentVideoTracks.forEach((track) => {
      track.stop();
      this.localStream?.removeTrack(track);
    });
    this.localStream.addTrack(newTrack);
    this.facingMode = nextFacing;
    return nextFacing;
  }

  dispose(): void {
    this.disposed = true;
    this.pendingRemoteCandidates = [];
    this.remoteDescriptionReady = false;

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      this.localStream = null;
    }

    this.remoteStream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore
      }
    });
    this.remoteStream = new MediaStream();

    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      try {
        this.pc.close();
      } catch {
        // ignore
      }
      this.pc = null;
    }
  }
}
