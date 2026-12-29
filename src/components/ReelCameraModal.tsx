import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Music2,
  Pause,
  Play,
  RefreshCw,
  SwitchCamera,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { computeVideoFilterCss } from '../lib/reelEffects';
import {
  findStoryMusicTrack,
  startStoryMusicToNodes,
  STORY_MUSIC_TRACKS,
} from '../lib/storyMusic';
import { StoryMusicSheet } from './StoryMusicSheet';

export interface SelectedCameraAudio {
  label: string;
  url?: string;
}

interface ReelCameraModalProps {
  open: boolean;
  audioTrack: string;
  audioUrl?: string;
  filterId: string;
  greenScreen?: boolean;
  onChangeAudio: (next: SelectedCameraAudio) => void;
  onClose: () => void;
  onRecorded: (file: File, selectedAudio: SelectedCameraAudio) => void;
}

type FacingMode = 'environment' | 'user';

function formatTimer(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function pickRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((type) => {
    try {
      return MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

function describeCameraError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Camera or microphone permission was denied. Please allow camera and mic access in your browser settings and tap Retry.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'No camera was found on this device. You can close this screen and choose a video from Gallery instead.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Your camera is currently in use by another app. Close the other app and tap Retry.';
    }
    if (err.name === 'SecurityError') {
      return 'Camera access is blocked in this context. Ensure you are using HTTPS and allow camera permissions.';
    }
  }
  return 'Unable to start the video camera. Please check camera permissions in your browser settings and try again.';
}

export function ReelCameraModal({
  open,
  audioTrack,
  audioUrl,
  filterId,
  greenScreen,
  onChangeAudio,
  onClose,
  onRecorded,
}: ReelCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const cancelledRef = useRef(false);

  // Web Audio API graph refs (for mixing music + mic into recorded stream)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const mediaElSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const synthStopRef = useRef<(() => void) | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);

  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [starting, setStarting] = useState(true);
  const [recording, setRecording] = useState(false);
  const [pausedRecording, setPausedRecording] = useState(false);
  const [videoOnly, setVideoOnly] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const [musicSheetOpen, setMusicSheetOpen] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [previewingMusic, setPreviewingMusic] = useState(false);

  const selectedTrack = findStoryMusicTrack(audioTrack);
  const hasBuiltInTrack = selectedTrack.id !== 'none';
  const hasCustomAudio =
    Boolean(audioTrack) && audioTrack.trim().toLowerCase() !== 'original audio';
  const hasPlayableUrl = Boolean(audioUrl && audioUrl.trim().length > 0);
  const hasSelectedAudio = hasCustomAudio && (hasPlayableUrl || hasBuiltInTrack);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopSynthLoop = useCallback(() => {
    if (synthStopRef.current) {
      synthStopRef.current();
      synthStopRef.current = null;
    }
  }, []);

  const stopReelAudioPlayer = useCallback((resetTime: boolean) => {
    stopSynthLoop();
    const audioEl = audioElRef.current;
    if (audioEl) {
      try {
        audioEl.pause();
        if (resetTime) audioEl.currentTime = 0;
      } catch {
        // ignore audio stop errors
      }
    }
    setPreviewingMusic(false);
  }, [stopSynthLoop]);

  const disconnectMicSource = useCallback(() => {
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    stopTimer();
    stopReelAudioPlayer(true);
    disconnectMicSource();

    const activeRecorder = recorderRef.current;
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      try {
        activeRecorder.ondataavailable = null;
        activeRecorder.onstop = null;
        activeRecorder.onerror = null;
        activeRecorder.stop();
      } catch {
        // ignore stop errors on teardown
      }
    }
    recorderRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop error
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setRecording(false);
    setPausedRecording(false);
  }, [disconnectMicSource, stopReelAudioPlayer, stopTimer]);

  // Clean up AudioContext only on unmount / modal close
  const closeAudioContext = useCallback(() => {
    stopSynthLoop();
    disconnectMicSource();
    if (mediaElSourceRef.current) {
      try {
        mediaElSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      mediaElSourceRef.current = null;
    }
    if (musicGainRef.current) {
      try {
        musicGainRef.current.disconnect();
      } catch {
        // ignore
      }
      musicGainRef.current = null;
    }
    audioDestRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
  }, [disconnectMicSource, stopSynthLoop]);

  // Lazily create/resume AudioContext synchronously inside user gesture handlers
  function ensureAudioGraph(): {
    ctx: AudioContext;
    dest: MediaStreamAudioDestinationNode;
    musicGain: GainNode;
  } | null {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      let ctx = audioCtxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        audioCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      let dest = audioDestRef.current;
      if (!dest) {
        dest = ctx.createMediaStreamDestination();
        audioDestRef.current = dest;
      }

      let musicGain = musicGainRef.current;
      if (!musicGain) {
        musicGain = ctx.createGain();
        musicGain.gain.value = audioMuted ? 0 : 0.9;
        musicGain.connect(ctx.destination);
        musicGain.connect(dest);
        musicGainRef.current = musicGain;
      } else {
        musicGain.gain.value = audioMuted ? 0 : 0.9;
      }

      return { ctx, dest, musicGain };
    } catch {
      return null;
    }
  }

  // Keep mute toggle synced in real time
  useEffect(() => {
    if (musicGainRef.current) {
      musicGainRef.current.gain.value = audioMuted ? 0 : 0.9;
    }
    if (audioElRef.current) {
      audioElRef.current.muted = audioMuted;
    }
  }, [audioMuted]);

  useEffect(() => {
    if (!open) return;

    let active = true;
    cancelledRef.current = false;
    setStarting(true);
    setError(null);
    setElapsedSec(0);

    async function initCamera() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (active) {
          setStarting(false);
          setError(
            'In-app camera recording is not supported in this browser. Please allow permissions or use a modern mobile/desktop browser.'
          );
        }
        return;
      }

      stopStream();

      try {
        let stream: MediaStream;
        let isVideoOnly = false;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode },
            audio: true,
          });
        } catch (primaryErr) {
          // 1. Fall back to video-only mode if microphone/audio permission or device failed
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode },
              audio: false,
            });
            isVideoOnly = true;
          } catch (videoOnlyErr) {
            // 2. If facingMode constraint failed (e.g. desktop without rear camera), retry default camera
            if (
              videoOnlyErr instanceof DOMException &&
              (videoOnlyErr.name === 'OverconstrainedError' ||
                videoOnlyErr.name === 'NotFoundError')
            ) {
              try {
                stream = await navigator.mediaDevices.getUserMedia({
                  video: true,
                  audio: true,
                });
              } catch {
                stream = await navigator.mediaDevices.getUserMedia({
                  video: true,
                  audio: false,
                });
                isVideoOnly = true;
              }
            } else {
              throw primaryErr;
            }
          }
        }

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        setVideoOnly(isVideoOnly);
        streamRef.current = stream;
        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play().catch(() => {
            // autoplay muted video may resolve after metadata
          });
        }
        setStarting(false);
      } catch (err) {
        if (!active) return;
        setVideoOnly(false);
        setStarting(false);
        setError(describeCameraError(err));
      }
    }

    void initCamera();

    return () => {
      active = false;
      cancelledRef.current = true;
      stopStream();
    };
  }, [open, facingMode, retryKey, stopStream]);

  useEffect(() => {
    if (!open) {
      closeAudioContext();
    }
  }, [open, closeAudioContext]);

  useEffect(() => {
    return () => {
      closeAudioContext();
    };
  }, [closeAudioContext]);

  const handleClose = useCallback(() => {
    cancelledRef.current = true;
    stopStream();
    closeAudioContext();
    onClose();
  }, [closeAudioContext, onClose, stopStream]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (musicSheetOpen) setMusicSheetOpen(false);
        else handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, musicSheetOpen, handleClose]);

  if (!open) return null;

  function handleFlipCamera() {
    if (recording) return;
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  }

  function connectSelectedAudioAndPlay(resetTime: boolean) {
    const graph = ensureAudioGraph();
    const audioEl = audioElRef.current;

    if (hasPlayableUrl && audioEl) {
      audioEl.muted = audioMuted;
      if (resetTime) {
        try {
          audioEl.currentTime = 0;
        } catch {
          // ignore seek error before metadata
        }
      }

      // Connect <audio id="reelAudioPlayer"> to Web Audio destination once per element
      if (graph && !mediaElSourceRef.current) {
        try {
          const srcNode = graph.ctx.createMediaElementSource(audioEl);
          srcNode.connect(graph.musicGain);
          mediaElSourceRef.current = srcNode;
        } catch {
          // Cross-origin or already-connected fallback: still allow element playback
        }
      }

      // Trigger playback synchronously inside user click handler for mobile browsers
      void audioEl.play().catch(() => {
        // Autoplay fallback if browser blocks unmuted playback
      });
      setPreviewingMusic(true);
      return graph;
    }

    if (hasBuiltInTrack && graph) {
      stopSynthLoop();
      synthStopRef.current = startStoryMusicToNodes(
        graph.ctx,
        [graph.musicGain],
        selectedTrack.id,
        audioMuted ? 0 : 75
      );
      setPreviewingMusic(true);
    }

    return graph;
  }

  function handleTogglePreviewMusic() {
    if (!hasSelectedAudio) {
      setMusicSheetOpen(true);
      return;
    }
    if (previewingMusic) {
      stopReelAudioPlayer(false);
    } else {
      connectSelectedAudioAndPlay(false);
    }
  }

  function handleStartRecording() {
    const camStream = streamRef.current;
    if (!camStream || recording) return;

    if (typeof MediaRecorder === 'undefined') {
      setError('Video recording (MediaRecorder) is not supported in this browser.');
      return;
    }

    try {
      setError(null);
      setMusicSheetOpen(false);
      chunksRef.current = [];

      // 1. Set up audio playback & Web Audio API mixing inside the click gesture
      stopSynthLoop();
      const graph = hasSelectedAudio ? connectSelectedAudioAndPlay(true) : ensureAudioGraph();
      let streamToRecord: MediaStream = camStream;

      if (graph) {
        disconnectMicSource();
        const micTracks = camStream.getAudioTracks();
        if (micTracks.length > 0) {
          try {
            const micStream = new MediaStream(micTracks);
            const micNode = graph.ctx.createMediaStreamSource(micStream);
            micNode.connect(graph.dest);
            micSourceRef.current = micNode;
          } catch {
            // proceed with music track only if mic routing fails
          }
        }

        const mixedAudioTracks = graph.dest.stream.getAudioTracks();
        if (hasSelectedAudio || mixedAudioTracks.length > 0) {
          streamToRecord = new MediaStream([
            ...camStream.getVideoTracks(),
            ...mixedAudioTracks,
          ]);
        }
      }

      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(streamToRecord, { mimeType })
        : new MediaRecorder(streamToRecord);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopTimer();
        stopReelAudioPlayer(true);
        disconnectMicSource();
        setRecording(false);
        setPausedRecording(false);
        if (cancelledRef.current) return;

        const chunks = chunksRef.current;
        chunksRef.current = [];
        if (chunks.length === 0) {
          setError('No video data was captured. Please record for at least a second.');
          return;
        }

        const resolvedType = recorder.mimeType || mimeType || 'video/webm';
        const ext = resolvedType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: resolvedType });
        const file = new File([blob], `socialx_reel_${Date.now()}.${ext}`, {
          type: resolvedType,
        });

        const selectedAudioPayload: SelectedCameraAudio = {
          label: audioTrack || 'Original audio',
          url: audioUrl,
        };
        stopStream();
        closeAudioContext();
        onRecorded(file, selectedAudioPayload);
      };

      recorder.onerror = () => {
        stopTimer();
        stopReelAudioPlayer(true);
        setRecording(false);
        setPausedRecording(false);
        setError('Recording stopped unexpectedly. Please try again.');
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setElapsedSec(0);
      setRecording(true);
      setPausedRecording(false);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      stopReelAudioPlayer(true);
      setError(describeCameraError(err));
    }
  }

  function handlePauseOrResumeRecording() {
    const recorder = recorderRef.current;
    if (!recorder || !recording) return;

    if (!pausedRecording && recorder.state === 'recording') {
      try {
        recorder.pause();
        stopTimer();
        stopReelAudioPlayer(false);
        setPausedRecording(true);
      } catch {
        // ignore if pause unsupported
      }
    } else if (pausedRecording && recorder.state === 'paused') {
      try {
        recorder.resume();
        if (hasSelectedAudio) {
          connectSelectedAudioAndPlay(false);
        }
        setPausedRecording(false);
        timerRef.current = window.setInterval(() => {
          setElapsedSec((prev) => prev + 1);
        }, 1000);
      } catch {
        // ignore if resume unsupported
      }
    }
  }

  function handleStopRecording() {
    stopReelAudioPlayer(true);
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    try {
      recorder.stop();
    } catch {
      stopTimer();
      setRecording(false);
      setPausedRecording(false);
    }
  }

  function handleNativeCameraFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    stopStream();
    closeAudioContext();
    onRecorded(file, { label: audioTrack || 'Original audio', url: audioUrl });
  }

  function handleSelectMusicTrack(trackId: string) {
    stopReelAudioPlayer(true);
    const found = STORY_MUSIC_TRACKS.find((t) => t.id === trackId);
    if (!found || found.id === 'none') {
      onChangeAudio({ label: 'Original audio', url: undefined });
      return;
    }
    onChangeAudio({ label: found.title, url: undefined });
    const graph = ensureAudioGraph();
    if (graph) {
      synthStopRef.current = startStoryMusicToNodes(
        graph.ctx,
        [graph.musicGain],
        found.id,
        audioMuted ? 0 : 70
      );
      setPreviewingMusic(true);
    }
  }

  const filterCss = computeVideoFilterCss(filterId, 100, 100, 100);

  return (
    <div
      className="fixed inset-0 z-[70] bg-black text-white flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Video Camera"
    >
      {/* Always-mounted audio player for selected track (e.g. from Use Audio) */}
      <audio
        id="reelAudioPlayer"
        ref={audioElRef}
        src={audioUrl || undefined}
        crossOrigin="anonymous"
        loop
        playsInline
        preload="auto"
        muted={audioMuted}
        className="hidden"
      />

      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="video/*"
        capture="environment"
        onChange={handleNativeCameraFile}
        className="hidden"
      />

      {/* Full-screen Live Camera Feed */}
      <div
        className={`relative flex-1 min-h-0 flex items-center justify-center overflow-hidden ${
          greenScreen ? 'bg-emerald-950' : 'bg-black'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            filter: filterCss || undefined,
            transform: facingMode === 'user' ? 'scaleX(-1)' : undefined,
          }}
          className={`w-full h-full object-cover ${error ? 'opacity-20' : 'opacity-100'}`}
        />

        {/* Top Bar: Close, Timer / Audio Pill, Flip Camera */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/70 to-transparent" />
        <div className="absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-2 px-3 pt-4 pb-2">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close camera"
            className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-6 h-6" />
          </button>

          <div className="flex flex-col items-center gap-1 min-w-0">
            {recording ? (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/90 text-white text-xs font-bold tabular-nums shadow-lg">
                <span
                  className={`w-2 h-2 rounded-full bg-white ${
                    pausedRecording ? '' : 'animate-pulse'
                  }`}
                />
                {formatTimer(elapsedSec)}
                {pausedRecording ? ' · Paused' : ''}
              </div>
            ) : hasCustomAudio ? (
              <button
                type="button"
                onClick={handleTogglePreviewMusic}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-xs font-semibold text-white max-w-[230px] cursor-pointer"
              >
                <Music2 className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                <span className="truncate">{audioTrack}</span>
                {hasSelectedAudio && (
                  <span className="shrink-0 ml-0.5 text-white/80">
                    {previewingMusic ? (
                      <Pause className="w-3 h-3 fill-white" />
                    ) : (
                      <Play className="w-3 h-3 fill-white" />
                    )}
                  </span>
                )}
              </button>
            ) : (
              <span className="text-xs font-semibold text-white/90 drop-shadow-sm">
                Video Camera
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleFlipCamera}
            disabled={recording || starting}
            aria-label="Flip camera"
            title={facingMode === 'environment' ? 'Switch to front camera' : 'Switch to rear camera'}
            className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 disabled:opacity-40 backdrop-blur-xs flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <SwitchCamera className="w-5 h-5" />
          </button>
        </div>

        {/* Right Side Toolbar: Active Music switcher & Mute/Unmute track controls */}
        {!error && (
          <div className="absolute right-3 top-24 z-20 flex flex-col items-center gap-3">
            <button
              type="button"
              disabled={recording}
              onClick={() => {
                stopReelAudioPlayer(false);
                setMusicSheetOpen(true);
              }}
              aria-label="Switch music"
              className="flex flex-col items-center gap-1 disabled:opacity-45 cursor-pointer"
            >
              <span
                className={`w-10 h-10 rounded-full backdrop-blur-xs flex items-center justify-center transition-colors ${
                  hasCustomAudio
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-black/45 hover:bg-black/65 text-white'
                }`}
              >
                <Music2 className="w-5 h-5" />
              </span>
              <span className="text-[10.5px] font-semibold drop-shadow-sm">Music</span>
            </button>

            {hasSelectedAudio && (
              <button
                type="button"
                onClick={() => setAudioMuted((m) => !m)}
                aria-label={audioMuted ? 'Unmute track' : 'Mute track'}
                className="flex flex-col items-center gap-1 cursor-pointer"
              >
                <span
                  className={`w-10 h-10 rounded-full backdrop-blur-xs flex items-center justify-center transition-colors ${
                    audioMuted
                      ? 'bg-red-600/80 text-white'
                      : 'bg-black/45 hover:bg-black/65 text-white'
                  }`}
                >
                  {audioMuted ? (
                    <VolumeX className="w-5 h-5" />
                  ) : (
                    <Volume2 className="w-5 h-5" />
                  )}
                </span>
                <span className="text-[10.5px] font-semibold drop-shadow-sm">
                  {audioMuted ? 'Muted' : 'Audio'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Starting Spinner */}
        {starting && !error && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-black/45">
            <RefreshCw className="w-7 h-7 animate-spin text-white" />
            <p className="text-sm font-semibold text-white/90">Starting camera...</p>
          </div>
        )}

        {/* Video-only indicator when microphone permission is denied */}
        {videoOnly && !error && !starting && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-amber-500/85 text-black text-[11px] font-bold whitespace-nowrap shadow-lg">
            Video only · Microphone blocked
          </div>
        )}

        {/* Permission Denied / Blocked / Error State with Retry + Use Native Camera fallback */}
        {error && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-black/80">
            <div className="w-full max-w-sm rounded-3xl bg-[#16181D] border border-white/12 p-6 text-center space-y-4 shadow-2xl">
              <div className="w-14 h-14 mx-auto rounded-full bg-red-500/15 text-red-400 flex items-center justify-center">
                {error.toLowerCase().includes('denied') || error.toLowerCase().includes('blocked') ? (
                  <AlertCircle className="w-7 h-7" />
                ) : (
                  <VideoOff className="w-7 h-7" />
                )}
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-white">Camera access unavailable</h2>
                <p className="text-[13px] text-white/75 leading-relaxed">{error}</p>
              </div>
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Use Native Camera
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="h-10 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => setRetryKey((k) => k + 1)}
                    className="h-10 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Record / Pause / Stop Controls */}
      <div className="bg-black px-6 pt-5 pb-8 pb-safe flex items-center justify-center gap-8 shrink-0">
        {recording ? (
          <button
            type="button"
            onClick={handlePauseOrResumeRecording}
            aria-label={pausedRecording ? 'Resume recording' : 'Pause recording'}
            className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
          >
            {pausedRecording ? (
              <Play className="w-5 h-5 fill-white ml-0.5" />
            ) : (
              <Pause className="w-5 h-5 fill-white" />
            )}
          </button>
        ) : (
          <div className="w-12" />
        )}

        <div className="flex flex-col items-center gap-2">
          {recording ? (
            <button
              type="button"
              onClick={handleStopRecording}
              aria-label="Stop recording"
              className="w-20 h-20 rounded-full border-4 border-white flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <span className="w-8 h-8 rounded-md bg-red-600" />
            </button>
          ) : (
            <button
              type="button"
              disabled={starting || Boolean(error)}
              onClick={handleStartRecording}
              aria-label="Start recording"
              className="w-20 h-20 rounded-full border-4 border-white disabled:opacity-40 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <span className="w-15 h-15 rounded-full bg-red-600 hover:bg-red-500 transition-colors" />
            </button>
          )}
          <span className="text-[11.5px] font-semibold text-white/85">
            {recording ? 'Tap to stop' : 'Record'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleFlipCamera}
          disabled={recording || starting || Boolean(error)}
          aria-label="Flip camera"
          className="w-12 h-12 rounded-full bg-white/12 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center text-white cursor-pointer"
        >
          <SwitchCamera className="w-5 h-5" />
        </button>
      </div>

      {/* Music Switcher Sheet */}
      {musicSheetOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/55 flex items-end justify-center"
          onClick={() => {
            stopReelAudioPlayer(false);
            setMusicSheetOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg max-h-[75vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <StoryMusicSheet
              selectedTrackId={selectedTrack.id}
              isPlaying={previewingMusic}
              onSelectTrack={handleSelectMusicTrack}
              onTogglePlay={handleTogglePreviewMusic}
              onRemoveTrack={() => {
                stopReelAudioPlayer(true);
                onChangeAudio({ label: 'Original audio', url: undefined });
              }}
              onDone={() => {
                stopReelAudioPlayer(false);
                setMusicSheetOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
