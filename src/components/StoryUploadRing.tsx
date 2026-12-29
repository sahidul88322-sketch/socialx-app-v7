import type { ReactNode } from 'react';

export interface StoryUploadProgress {
  status: 'uploading' | 'done' | 'failed';
  progress: number;
}

interface StoryUploadRingProps {
  state: StoryUploadProgress | null;
  children: ReactNode;
  sizePx?: number;
  strokeWidth?: number;
  activeRingClass?: string;
}

/**
 * Wraps any circular Profile Icon / Avatar with a live Facebook-style SVG loading ring
 * while a Story uploads in the background, turning green briefly on completion.
 */
export function StoryUploadRing({
  state,
  children,
  sizePx = 38,
  strokeWidth = 2.75,
  activeRingClass = '',
}: StoryUploadRingProps) {
  if (!state) {
    return (
      <span
        className={`inline-flex items-center justify-center aspect-square rounded-full p-0.5 ${activeRingClass}`}
      >
        {children}
      </span>
    );
  }

  const pct = Math.max(6, Math.min(100, Math.round(state.progress)));
  const radius = (sizePx - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    state.status === 'uploading'
      ? circumference * (1 - pct / 100)
      : 0;

  const strokeColor =
    state.status === 'done'
      ? '#10B981'
      : state.status === 'failed'
        ? '#EF4444'
        : '#1877F2';

  return (
    <span
      className="relative inline-flex items-center justify-center aspect-square rounded-full shrink-0"
      style={{ width: sizePx, height: sizePx }}
      aria-label={
        state.status === 'uploading'
          ? `Uploading story ${pct}%`
          : state.status === 'done'
            ? 'Story shared'
            : 'Story upload failed'
      }
    >
      {/* Background track + live progress arc */}
      <svg
        width={sizePx}
        height={sizePx}
        viewBox={`0 0 ${sizePx} ${sizePx}`}
        className={`absolute inset-0 -rotate-90 pointer-events-none ${
          state.status === 'uploading' && pct < 18 ? 'animate-spin' : ''
        }`}
      >
        <circle
          cx={sizePx / 2}
          cy={sizePx / 2}
          r={radius}
          fill="none"
          stroke={state.status === 'uploading' ? '#DBEAFE' : strokeColor}
          strokeOpacity={state.status === 'uploading' ? 0.95 : 0.25}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={sizePx / 2}
          cy={sizePx / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset,stroke] duration-200"
        />
      </svg>

      {/* Avatar centered inside ring */}
      <span className="relative z-10 inline-flex items-center justify-center aspect-square rounded-full overflow-hidden">
        {children}
      </span>

      {/* Tiny animated status dot while uploading */}
      {state.status === 'uploading' && (
        <span
          className="absolute -bottom-0.5 -right-0.5 z-20 w-2.5 h-2.5 rounded-full bg-[#1877F2] ring-2 ring-white animate-pulse"
          aria-hidden="true"
        />
      )}
    </span>
  );
}
