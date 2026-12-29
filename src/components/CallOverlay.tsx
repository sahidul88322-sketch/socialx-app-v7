import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  RefreshCw,
  SwitchCamera,
  Video,
  VideoOff,
  WifiOff,
} from 'lucide-react';
import type { CallType, CallUiState } from '../types/socialx';
import { formatCallDuration } from '../lib/callConfig';
import { Avatar } from './Avatar';

interface CallOverlayProps {
  peerName: string;
  peerPhotoURL: string;
  callType: CallType;
  uiState: CallUiState;
  durationSec: number;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micMuted: boolean;
  cameraEnabled: boolean;
  facingMode: 'user' | 'environment';
  errorMessage?: string | null;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onEndCall: () => void;
}

function getStatusLabel(state: CallUiState): string {
  switch (state) {
    case 'loading':
      return 'Preparing devices...';
    case 'calling':
      return 'Calling...';
    case 'ringing':
      return 'Ringing...';
    case 'connecting':
      return 'Connecting...';
    case 'connected':
      return 'Connected';
    case 'disconnected':
      return 'Reconnecting...';
    case 'missed':
      return 'No answer';
    case 'declined':
      return 'Call declined';
    case 'ended':
      return 'Call ended';
    case 'failed':
      return 'Connection failed';
    default:
      return '';
  }
}

export function CallOverlay({
  peerName,
  peerPhotoURL,
  callType,
  uiState,
  durationSec,
  localStream,
  remoteStream,
  micMuted,
  cameraEnabled,
  facingMode,
  errorMessage,
  onToggleMic,
  onToggleCamera,
  onSwitchCamera,
  onEndCall,
}: CallOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const isVideo = callType === 'video';
  const hasRemoteVideo = Boolean(
    remoteStream && remoteStream.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const hasLocalVideo = Boolean(
    isVideo &&
      cameraEnabled &&
      localStream &&
      localStream.getVideoTracks().some((t) => t.readyState === 'live')
  );

  useEffect(() => {
    if (isVideo && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      if (remoteStream) {
        void remoteVideoRef.current.play().catch(() => {});
      }
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
      if (remoteStream) {
        void remoteAudioRef.current.play().catch(() => {});
      }
    }
  }, [remoteStream, isVideo]);

  useEffect(() => {
    if (isVideo && localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
      if (localStream) {
        void localVideoRef.current.play().catch(() => {});
      }
    }
  }, [localStream, isVideo, cameraEnabled]);

  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  function toggleFullscreen() {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (containerRef.current.requestFullscreen) {
      void containerRef.current.requestFullscreen().catch(() => {});
    }
  }

  const isTerminal =
    uiState === 'missed' ||
    uiState === 'declined' ||
    uiState === 'ended' ||
    uiState === 'failed';

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${isVideo ? 'Video' : 'Audio'} call with ${peerName}`}
      className="fixed inset-0 z-[115] bg-[#0B1120] text-white flex flex-col justify-between overflow-hidden select-none"
    >
      {/* Hidden audio element ensures audio plays reliably on mobile browsers */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Remote Full-Screen Video Layer */}
      {isVideo && hasRemoteVideo && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover bg-black"
        />
      )}

      {/* Subtle gradient scrim for readability */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          isVideo && hasRemoteVideo
            ? 'bg-gradient-to-b from-black/60 via-transparent to-black/75'
            : 'bg-gradient-to-b from-[#0F172A] via-[#0B1120] to-[#020617]'
        }`}
      />

      {/* Top Status Bar */}
      <div className="relative z-10 px-5 pt-6 pb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-bold tracking-tight truncate">{peerName}</p>
          <div className="flex items-center gap-2 mt-0.5 text-xs font-medium text-slate-200">
            {uiState === 'disconnected' && <WifiOff className="w-3.5 h-3.5 text-amber-400" />}
            {(uiState === 'calling' || uiState === 'ringing' || uiState === 'connecting' || uiState === 'loading') && (
              <RefreshCw className="w-3.5 h-3.5 text-sky-300 animate-spin" />
            )}
            <span
              className={
                uiState === 'connected'
                  ? 'text-emerald-300'
                  : uiState === 'disconnected'
                    ? 'text-amber-300'
                    : uiState === 'failed' || uiState === 'declined'
                      ? 'text-rose-300'
                      : 'text-slate-200'
              }
            >
              {uiState === 'connected'
                ? formatCallDuration(durationSec)
                : getStatusLabel(uiState)}
            </span>
          </div>
        </div>

        {isVideo && (
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4.5 h-4.5" />
            ) : (
              <Maximize2 className="w-4.5 h-4.5" />
            )}
          </button>
        )}
      </div>

      {/* Center Avatar for Audio Call or Waiting Video */}
      {(!isVideo || !hasRemoteVideo) && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center gap-5">
          <div className="relative flex items-center justify-center">
            {!isTerminal && (uiState === 'calling' || uiState === 'ringing') && (
              <span className="absolute w-36 h-36 rounded-full bg-[#1877F2]/30 animate-ping" />
            )}
            <div className="relative w-28 h-28 rounded-full ring-4 ring-white/20 overflow-hidden bg-[#1E293B] flex items-center justify-center shadow-2xl">
              <Avatar src={peerPhotoURL} name={peerName} size="xl" />
            </div>
          </div>
          <div className="space-y-1">
            <h2 className="text-2xl font-bold">{peerName}</h2>
            <p className="text-sm text-slate-300">
              {uiState === 'connected'
                ? `Connected · ${formatCallDuration(durationSec)}`
                : getStatusLabel(uiState)}
            </p>
          </div>
        </div>
      )}

      {/* Local PiP Video Preview (Video Calls) */}
      {isVideo && !isTerminal && (
        <div className="absolute right-4 bottom-32 z-20 w-28 h-40 sm:w-36 sm:h-48 rounded-2xl overflow-hidden border-2 border-white/25 bg-[#1E293B] shadow-2xl">
          {hasLocalVideo ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-300 px-2 text-center">
              <VideoOff className="w-5 h-5" />
              <span className="text-[11px] font-medium">Camera off</span>
            </div>
          )}
        </div>
      )}

      {/* Inline Error Banner */}
      {errorMessage && (
        <div className="relative z-20 mx-auto max-w-sm px-4 mb-2">
          <p className="px-4 py-2 rounded-xl bg-rose-600/90 text-xs font-medium text-white text-center shadow-lg">
            {errorMessage}
          </p>
        </div>
      )}

      {/* Bottom Controls Bar */}
      <div className="relative z-20 px-4 pb-10 pt-4 flex items-center justify-center gap-4 sm:gap-5">
        {!isTerminal && (
          <>
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                micMuted
                  ? 'bg-white text-[#0F172A]'
                  : 'bg-white/15 hover:bg-white/25 text-white backdrop-blur-md'
              }`}
            >
              {micMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>

            {isVideo && (
              <button
                type="button"
                onClick={onToggleCamera}
                aria-label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
                className={`w-14 h-14 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  !cameraEnabled
                    ? 'bg-white text-[#0F172A]'
                    : 'bg-white/15 hover:bg-white/25 text-white backdrop-blur-md'
                }`}
              >
                {cameraEnabled ? <Video className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
              </button>
            )}

            {isVideo && (
              <button
                type="button"
                onClick={onSwitchCamera}
                aria-label="Switch front and rear camera"
                className="w-14 h-14 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <SwitchCamera className="w-6 h-6" />
              </button>
            )}
          </>
        )}

        <button
          type="button"
          onClick={onEndCall}
          aria-label={isTerminal ? 'Close call screen' : 'End call'}
          className="w-16 h-14 rounded-full bg-rose-600 hover:bg-rose-500 active:scale-95 text-white flex items-center justify-center shadow-xl transition-all cursor-pointer"
        >
          <PhoneOff className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
