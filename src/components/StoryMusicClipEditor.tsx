import { useMemo, useRef, useState } from 'react';
import {
  Ban,
  Disc3,
  Music2,
  Pause,
  Play,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import {
  getTrackHighlightMarks,
  type StoryMusicStyle,
  type StoryMusicTrack,
} from '../lib/storyMusic';
import { formatSeconds } from '../lib/reelEffects';

const WAVE_BAR_COUNT = 38;

/** Generates deterministic, realistic-looking waveform bar heights for a track */
function buildWaveformHeights(seedText: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < WAVE_BAR_COUNT; i += 1) {
    hash = Math.imul(hash ^ (i + 17), 16777619);
    const n = (Math.abs(hash) % 100) / 100;
    // Soft bell envelope toward the middle so it looks organic like a music waveform
    const wave = Math.sin((i / WAVE_BAR_COUNT) * Math.PI * 3.2) * 0.18 + 0.52;
    const heightPct = Math.round(Math.min(92, Math.max(20, (wave + n * 0.48) * 78)));
    bars.push(heightPct);
  }
  return bars;
}

/**
 * Reusable music sticker renderer for both the live editor preview and StoryViewer.
 * Returns null for `audio-only` when `inEditor` is false.
 */
export function StoryMusicSticker({
  track,
  style,
  playing = true,
  inEditor = false,
}: {
  track: StoryMusicTrack;
  style: StoryMusicStyle;
  playing?: boolean;
  inEditor?: boolean;
}) {
  if (style === 'audio-only') {
    if (!inEditor) return null;
    return (
      <div className="text-center px-6 max-w-[300px] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] select-none">
        <p className="text-[19px] font-bold text-white tracking-tight">Audio only</p>
        <p className="text-[14px] text-white/95 font-medium leading-snug mt-1">
          The song will play in your story, but the sticker will be invisible.
        </p>
      </div>
    );
  }

  if (style === 'disc') {
    return (
      <div className="flex flex-col items-center gap-2 select-none">
        <div
          className={`relative w-24 h-24 rounded-full bg-gradient-to-br ${track.coverGradient} p-2 shadow-2xl ring-2 ring-white/80 flex items-center justify-center ${
            playing ? 'animate-spin' : ''
          }`}
          style={{ animationDuration: '6s' }}
        >
          <div className="w-full h-full rounded-full border-2 border-white/25 flex items-center justify-center bg-black/20">
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-inner">
              <Music2 className="w-4 h-4 text-slate-900" />
            </div>
          </div>
        </div>
        <div className="px-3 py-1 rounded-full bg-black/55 backdrop-blur-md text-center border border-white/15">
          <p className="text-xs font-bold text-white max-w-[190px] truncate">{track.title}</p>
        </div>
      </div>
    );
  }

  if (style === 'card-wide') {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-white text-slate-900 p-2.5 pr-4 shadow-2xl max-w-[270px] select-none">
        <div
          className={`w-12 h-12 rounded-xl bg-gradient-to-br ${track.coverGradient} flex items-center justify-center text-white shrink-0 shadow-xs`}
        >
          <Music2 className="w-6 h-6" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900 truncate leading-tight">
            {track.title}
          </p>
          <p className="text-xs text-slate-500 truncate mt-0.5">{track.artist}</p>
        </div>
        <div className="flex items-end gap-[2.5px] h-4 shrink-0">
          <span className={`w-[3px] rounded-full bg-[#1877F2] ${playing ? 'h-3 animate-pulse' : 'h-1.5'}`} />
          <span className={`w-[3px] rounded-full bg-[#1877F2] ${playing ? 'h-4 animate-bounce' : 'h-2.5'}`} />
          <span className={`w-[3px] rounded-full bg-[#1877F2] ${playing ? 'h-2.5 animate-pulse' : 'h-2'}`} />
        </div>
      </div>
    );
  }

  if (style === 'card-compact') {
    return (
      <div className="flex items-center gap-2.5 rounded-full bg-black/65 backdrop-blur-md text-white pl-2 pr-3.5 py-2 shadow-2xl border border-white/20 max-w-[260px] select-none">
        <div
          className={`w-9 h-9 rounded-full bg-gradient-to-br ${track.coverGradient} flex items-center justify-center text-white shrink-0`}
        >
          <Music2 className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-white truncate leading-tight">{track.title}</p>
          <p className="text-[10px] text-white/75 truncate">{track.artist}</p>
        </div>
      </div>
    );
  }

  if (style === 'card-mini') {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-black/70 backdrop-blur-md text-white p-2 pr-3 shadow-xl border border-white/15 max-w-[220px] select-none">
        <div
          className={`w-10 h-10 rounded-lg bg-gradient-to-br ${track.coverGradient} flex items-center justify-center text-white shrink-0`}
        >
          <Music2 className="w-5 h-5" />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-bold text-white truncate leading-none">{track.title}</p>
          <p className="text-[10px] text-white/75 truncate leading-none">{track.artist}</p>
        </div>
      </div>
    );
  }

  // card-vertical
  return (
    <div className="w-40 rounded-2xl overflow-hidden bg-white text-slate-900 shadow-2xl select-none">
      <div
        className={`w-full h-36 bg-gradient-to-br ${track.coverGradient} flex items-center justify-center text-white relative`}
      >
        <Music2 className="w-12 h-12 drop-shadow-md" />
      </div>
      <div className="px-3 py-2.5 text-center">
        <p className="text-xs font-bold text-slate-900 truncate leading-tight">
          {track.title}
        </p>
        <p className="text-[10px] text-slate-500 truncate mt-0.5">{track.artist}</p>
      </div>
    </div>
  );
}

interface StoryMusicClipEditorProps {
  track: StoryMusicTrack;
  startSec: number;
  currentSec: number;
  style: StoryMusicStyle;
  isPlaying: boolean;
  onStartSecChange: (nextSec: number, commit?: boolean) => void;
  onStyleChange: (nextStyle: StoryMusicStyle) => void;
  onTogglePlay: () => void;
  onRestartClip: () => void;
  onChangeTrack: () => void;
  onRemoveTrack: () => void;
  onCancel: () => void;
  onDone: () => void;
}

const STYLE_OPTIONS: Array<{
  id: StoryMusicStyle;
  label: string;
}> = [
  { id: 'audio-only', label: 'Audio only' },
  { id: 'disc', label: 'Vinyl disc' },
  { id: 'card-wide', label: 'Horizontal card' },
  { id: 'card-compact', label: 'Compact pill' },
  { id: 'card-mini', label: 'Mini card' },
  { id: 'card-vertical', label: 'Album card' },
];

function StyleIcon({ id, active }: { id: StoryMusicStyle; active: boolean }) {
  const stroke = active ? 'currentColor' : 'currentColor';
  if (id === 'audio-only') {
    return <Ban className="w-5 h-5" />;
  }
  if (id === 'disc') {
    return <Disc3 className="w-5 h-5" />;
  }
  if (id === 'card-wide') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke={stroke} strokeWidth="2">
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <rect x="5.5" y="8.5" width="4.5" height="7" rx="0.8" fill="currentColor" stroke="none" />
        <line x1="12.5" y1="10" x2="18" y2="10" strokeLinecap="round" />
        <line x1="12.5" y1="14" x2="16.5" y2="14" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'card-compact') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke={stroke} strokeWidth="2">
        <rect x="3" y="7" width="18" height="10" rx="2.5" />
        <line x1="6.5" y1="10.5" x2="13" y2="10.5" strokeLinecap="round" />
        <line x1="6.5" y1="13.5" x2="17" y2="13.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'card-mini') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke={stroke} strokeWidth="2">
        <rect x="3" y="6.5" width="7.5" height="11" rx="1.8" />
        <line x1="13.5" y1="10" x2="20" y2="10" strokeLinecap="round" />
        <line x1="13.5" y1="14" x2="18" y2="14" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke={stroke} strokeWidth="2">
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <rect x="7.5" y="6" width="9" height="8" rx="1" fill="currentColor" stroke="none" />
      <line x1="8" y1="17" x2="16" y2="17" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Full-screen Facebook-style Story Music Clip Editor & Waveform Scrubber.
 * Mount directly over the story photo/video stage so users preview the sticker and drag/trim audio live.
 */
export function StoryMusicClipEditor({
  track,
  startSec,
  currentSec,
  style,
  isPlaying,
  onStartSecChange,
  onStyleChange,
  onTogglePlay,
  onRestartClip,
  onChangeTrack,
  onRemoveTrack,
  onCancel,
  onDone,
}: StoryMusicClipEditorProps) {
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);

  const totalDur = Math.max(track.durationSec || 30, 15);
  const clipDuration = Math.min(15, totalDur);
  const maxStart = Math.max(0, totalDur - clipDuration);
  const clampedStart = Math.min(Math.max(startSec, 0), maxStart);

  // Percentage geometry for the draggable blue window
  const windowWidthPct = Math.min(72, Math.max(36, (clipDuration / totalDur) * 100));
  const maxLeftPct = 100 - windowWidthPct;
  const windowLeftPct = maxStart > 0 ? (clampedStart / maxStart) * maxLeftPct : 0;

  // Inner playhead sweep progress within [clampedStart, clampedStart + clipDuration]
  const rawProgress =
    clipDuration > 0 ? (Math.max(currentSec, clampedStart) - clampedStart) / clipDuration : 0;
  const sweepPct = Math.min(100, Math.max(0, rawProgress * 100));

  // Rail playhead dot position
  const railDotPct = Math.min(98, Math.max(2, (Math.min(Math.max(currentSec, clampedStart), clampedStart + clipDuration) / totalDur) * 100));

  const waveBars = useMemo(() => buildWaveformHeights(track.id), [track.id]);
  const highlightMarks = useMemo(() => getTrackHighlightMarks(totalDur), [totalDur]);

  function clientXToStartSec(clientX: number): number {
    const el = scrubberRef.current;
    if (!el || maxStart <= 0) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const usableWidth = rect.width * (1 - windowWidthPct / 100);
    const offset = clientX - rect.left - (rect.width * (windowWidthPct / 100)) / 2;
    const ratio = usableWidth > 0 ? Math.min(1, Math.max(0, offset / usableWidth)) : 0;
    return Math.round(ratio * maxStart);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.stopPropagation();
    draggingRef.current = true;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture issues on older WebViews
    }
    const nextSec = clientXToStartSec(e.clientX);
    onStartSecChange(nextSec, false);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    e.stopPropagation();
    const nextSec = clientXToStartSec(e.clientX);
    onStartSecChange(nextSec, false);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
    setIsDragging(false);
    const nextSec = clientXToStartSec(e.clientX);
    onStartSecChange(nextSec, true);
  }

  return (
    <div
      className="absolute inset-0 z-40 flex flex-col justify-between select-none"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Subtle full scrim so text/controls remain ultra-crisp over any photo */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/15 to-black/85 pointer-events-none" />

      {/* TOP BAR: Cancel | Trash | Done */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-1.5 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-xs text-white text-sm font-semibold cursor-pointer transition-colors"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={onRemoveTrack}
          aria-label="Remove music"
          className="w-10 h-10 rounded-full hover:bg-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
        >
          <Trash2 className="w-6 h-6 drop-shadow-md" />
        </button>

        <button
          type="button"
          onClick={onDone}
          className="px-4 py-1.5 rounded-full bg-black/55 hover:bg-[#1877F2] backdrop-blur-xs text-white text-sm font-semibold cursor-pointer transition-colors"
        >
          Done
        </button>
      </div>

      {/* CENTER LIVE STICKER PREVIEW */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 pointer-events-none">
        <StoryMusicSticker
          track={track}
          style={style}
          playing={isPlaying}
          inEditor
        />
      </div>

      {/* LOWER CONTROLS: 6 Style Icons + Star Highlight Rail + Blue Waveform Scrubber */}
      <div className="relative z-10 px-4 pb-4 space-y-4">
        {/* 6 Sticker Style Selector Row */}
        <div className="flex items-center justify-center gap-3.5">
          {STYLE_OPTIONS.map((opt) => {
            const active = style === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onStyleChange(opt.id)}
                aria-label={opt.label}
                aria-pressed={active}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-lg scale-105'
                    : 'bg-black/35 text-white/90 hover:bg-black/55'
                }`}
              >
                <StyleIcon id={opt.id} active={active} />
              </button>
            );
          })}
        </div>

        {/* Time Readout Pill (subtle, crisp, shows exact trimmed range) */}
        <div className="flex justify-center">
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums tracking-tight transition-colors ${
              isDragging
                ? 'bg-[#1877F2] text-white shadow-md'
                : 'bg-black/45 text-white/90'
            }`}
          >
            {formatSeconds(clampedStart)} – {formatSeconds(clampedStart + clipDuration)} / {formatSeconds(totalDur)}
          </span>
        </div>

        {/* Star Highlight Markers Timeline Rail */}
        <div className="relative h-7 flex items-end px-1">
          <div className="w-full h-[2px] bg-white/35 rounded-full relative">
            {/* Active playhead pill on rail */}
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-1 rounded-full bg-white shadow-xs transition-[left] duration-100"
              style={{ left: `${railDotPct}%` }}
            />
          </div>

          {highlightMarks.map((mark, idx) => (
            <button
              key={`${mark.sec}-${idx}`}
              type="button"
              onClick={() => onStartSecChange(mark.sec, true)}
              aria-label={`Jump to highlight at ${formatSeconds(mark.sec)}`}
              style={{ left: `${mark.ratio * 100}%` }}
              className="absolute -top-0.5 -translate-x-1/2 w-6 h-6 rounded-full bg-[#1877F2] border-2 border-white shadow-md flex items-center justify-center cursor-pointer hover:scale-110 transition-transform"
            >
              <Star className="w-3 h-3 fill-white text-white" />
            </button>
          ))}
        </div>

        {/* Draggable Waveform Scrubber Bar */}
        <div
          ref={scrubberRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="slider"
          aria-label="Drag to select music clip range"
          aria-valuemin={0}
          aria-valuemax={Math.round(maxStart)}
          aria-valuenow={Math.round(clampedStart)}
          className="relative h-14 flex items-center justify-between px-1 touch-none cursor-grab active:cursor-grabbing"
        >
          {/* Background Waveform Bars (outside blue selection window) */}
          <div className="absolute inset-x-1 inset-y-2 flex items-center justify-between gap-[3px] pointer-events-none">
            {waveBars.map((h, i) => (
              <span
                key={i}
                className="flex-1 max-w-[4px] rounded-full bg-white/35"
                style={{ height: `${Math.round(h * 0.72)}%` }}
              />
            ))}
          </div>

          {/* Draggable Blue Rounded Clip Selection Window */}
          <div
            style={{
              width: `${windowWidthPct}%`,
              left: `${windowLeftPct}%`,
            }}
            className="absolute inset-y-0 rounded-2xl bg-[#1877F2] p-[5px] shadow-[0_6px_22px_rgba(24,119,242,0.45)] flex items-center pointer-events-none"
          >
            {/* Left & Right Handle Indicator Lines */}
            <div className="absolute left-1.5 top-3 bottom-3 w-[2.5px] rounded-full bg-white/85" />
            <div className="absolute right-1.5 top-3 bottom-3 w-[2.5px] rounded-full bg-white/85" />

            {/* Inner Warm Scrubber Track with Live Playback Sweep */}
            <div className="relative flex-1 h-full mx-2 rounded-xl bg-rose-400/55 overflow-hidden flex items-center justify-between gap-[3px] px-1.5">
              {/* Progress Sweep Fill */}
              <div
                className="absolute inset-y-0 left-0 bg-white/35 transition-[width] duration-100"
                style={{ width: `${sweepPct}%` }}
              />

              {/* Bright White Waveform Bars Inside Selection Window */}
              {waveBars.slice(0, 18).map((h, i) => (
                <span
                  key={i}
                  className="relative z-10 flex-1 max-w-[3.5px] rounded-full bg-white shadow-xs"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM BLACK DOCK BAR (Blue Restart Button | Title + Tap to change | Cover Art + Play/Pause) */}
      <div className="relative z-10 bg-black/95 px-4 py-3 flex items-center gap-3 border-t border-white/10">
        <button
          type="button"
          onClick={onRestartClip}
          aria-label="Replay selected clip"
          className="w-11 h-11 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 shadow-md"
        >
          <RefreshCw className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onChangeTrack}
          className="min-w-0 flex-1 text-center cursor-pointer group"
        >
          <p className="text-[15px] font-bold text-white truncate leading-tight">
            {track.title}
          </p>
          <p className="text-xs text-white/75 truncate mt-0.5">{track.artist}</p>
          <p className="text-[11px] text-white/55 group-hover:text-white/80 mt-0.5 transition-colors">
            Tap to change
          </p>
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause music' : 'Play music'}
          className={`relative w-12 h-12 rounded-xl bg-gradient-to-br ${track.coverGradient} flex items-center justify-center text-white shrink-0 overflow-hidden shadow-md cursor-pointer ring-1 ring-white/20`}
        >
          <Music2 className="w-6 h-6 opacity-35" />
          <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
            {isPlaying ? (
              <Pause className="w-6 h-6 fill-white text-white drop-shadow-md" />
            ) : (
              <Play className="w-6 h-6 fill-white text-white ml-0.5 drop-shadow-md" />
            )}
          </span>
        </button>
      </div>
    </div>
  );
}
