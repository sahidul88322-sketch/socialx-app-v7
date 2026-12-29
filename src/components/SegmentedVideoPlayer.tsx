import { useEffect, useRef, useState } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface SegmentedVideoPlayerProps {
  parentCollection: 'posts' | 'reels';
  videoId: string;
  originalMediaURL: string;
  posterURL?: string;
  segmentCount?: number;
  knownDurationSec?: number | null;
  className?: string;
  containerClassName?: string;
  isVlog?: boolean;
  mutedDefault?: boolean;
  controlsVisible?: boolean;
  onVideoErrorFallback?: () => void;
}

/**
 * Plays ONE complete original video URL directly from beginning to end.
 * STRICT RULE: Never splits, fetches segments, or divides videos into multiple clips.
 */
export function SegmentedVideoPlayer({
  originalMediaURL,
  posterURL,
  className = 'w-full h-full object-contain',
  containerClassName = 'relative w-full h-full bg-slate-950 flex items-center justify-center overflow-hidden',
  mutedDefault = false,
  controlsVisible = true,
  onVideoErrorFallback,
}: SegmentedVideoPlayerProps) {
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  useEffect(() => {
    retryCountRef.current = 0;
    setReloadNonce(0);
    setPlaybackError(null);
    if (retryTimerRef.current) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, [originalMediaURL]);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    };
  }, []);

  function handleManualRetry() {
    retryCountRef.current = 0;
    setPlaybackError(null);
    setReloadNonce((n) => n + 1);
  }

  return (
    <div className={containerClassName}>
      <video
        key={`${originalMediaURL}-r${reloadNonce}`}
        src={originalMediaURL}
        poster={posterURL || undefined}
        controls={controlsVisible}
        muted={mutedDefault}
        playsInline
        preload="metadata"
        onError={() => {
          if (retryCountRef.current < 1 && originalMediaURL) {
            retryCountRef.current += 1;
            if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
            retryTimerRef.current = window.setTimeout(() => {
              retryTimerRef.current = null;
              setReloadNonce((n) => n + 1);
            }, 900);
          } else {
            setPlaybackError('Video could not be loaded. Check your connection and retry.');
            onVideoErrorFallback?.();
          }
        }}
        onLoadedData={() => setPlaybackError(null)}
        onPlaying={() => setPlaybackError(null)}
        className={className}
      />
      {playbackError && (
        <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-2.5 px-4 text-center text-white">
          <AlertCircle className="w-7 h-7 text-amber-400" />
          <p className="text-xs font-medium max-w-[260px]">{playbackError}</p>
          <button
            type="button"
            onClick={handleManualRetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
