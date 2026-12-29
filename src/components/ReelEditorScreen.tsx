import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  Download,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ReelOverlayItem } from '../types/socialx';
import {
  computeVideoFilterCss,
  formatSeconds,
  getCropAspectClass,
  getOverlayFontClass,
  REEL_FILTERS,
  REEL_STICKERS,
  REEL_TEXT_COLORS,
  REEL_TEXT_FONTS,
} from '../lib/reelEffects';
import {
  findStoryMusicTrack,
  startStoryMusicLoop,
  STORY_MUSIC_TRACKS,
  type StoryMusicStyle,
} from '../lib/storyMusic';
import { StoryMusicSheet } from './StoryMusicSheet';
import { StoryMusicClipEditor } from './StoryMusicClipEditor';

export interface ReelEditorState {
  mediaURL: string;
  mediaType: 'video' | 'image';
  fileName: string;
  audioTrack: string;
  audioUrl?: string;
  muted: boolean;
  filterId: string;
  brightness: number;
  contrast: number;
  saturation: number;
  trimStart: number;
  trimEnd: number;
  duration: number;
  cropRatio: '9:16' | '4:5' | '1:1' | '16:9';
  overlays: ReelOverlayItem[];
  playbackRate?: number;
  greenScreen?: boolean;
}

interface ReelEditorScreenProps {
  draft: ReelEditorState;
  onChange: (patch: Partial<ReelEditorState>) => void;
  onBack: () => void;
  onChangeMedia: () => void;
  onNext: () => void;
  onDownload: () => void;
}

type ToolSheet = 'none' | 'audio' | 'audio-editor' | 'edit' | 'effects' | 'text' | 'stickers';

export function ReelEditorScreen({
  draft,
  onChange,
  onBack,
  onChangeMedia,
  onNext,
  onDownload,
}: ReelEditorScreenProps) {
  const [activeSheet, setActiveSheet] = useState<ToolSheet>('none');
  const [menuOpen, setMenuOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [currentTime, setCurrentTime] = useState(draft.trimStart || 0);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicStartSec, setMusicStartSec] = useState(0);
  const [musicCurrentSec, setMusicCurrentSec] = useState(0);
  const [musicStyle, setMusicStyle] = useState<StoryMusicStyle>('audio-only');
  const [musicMenuOpen, setMusicMenuOpen] = useState(false);
  const stopMusicRef = useRef<(() => void) | null>(null);
  const musicBackupRef = useRef<{
    audioTrack: string;
    startSec: number;
    style: StoryMusicStyle;
  } | null>(null);

  // Text composer state
  const [editingOverlayId, setEditingOverlayId] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [textColor, setTextColor] = useState('#FFFFFF');
  const [textFont, setTextFont] = useState<NonNullable<ReelOverlayItem['fontFamily']>>('bold');
  const [textBg, setTextBg] = useState<NonNullable<ReelOverlayItem['bgStyle']>>('translucent');
  const [textSize, setTextSize] = useState(26);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const selectedTrack = findStoryMusicTrack(draft.audioTrack);
  const isCustomAudioLabel =
    Boolean(draft.audioTrack) &&
    draft.audioTrack.trim().toLowerCase() !== 'original audio' &&
    selectedTrack.id === 'none';
  const hasSelectedMusic =
    Boolean(draft.audioTrack) &&
    draft.audioTrack.trim().toLowerCase() !== 'original audio';

  function stopMusicPreview() {
    if (stopMusicRef.current) {
      stopMusicRef.current();
      stopMusicRef.current = null;
    }
    setMusicPlaying(false);
  }

  function playMusicFrom(trackId: string, startSec: number) {
    const found = findStoryMusicTrack(trackId);
    if (!found || found.id === 'none') {
      stopMusicPreview();
      return;
    }
    const clipLen = Math.min(15, Math.max(found.durationSec || 15, 1));
    if (stopMusicRef.current) stopMusicRef.current();
    setMusicCurrentSec(startSec);
    stopMusicRef.current = startStoryMusicLoop(found.id, draft.muted ? 35 : 65, {
      startSec,
      clipDurationSec: clipLen,
      onProgress: (sec) => setMusicCurrentSec(sec),
    });
    setMusicPlaying(true);
  }

  function handleSelectMusicTrack(trackId: string, openEditor = false) {
    const found = STORY_MUSIC_TRACKS.find((t) => t.id === trackId);
    if (!found || found.id === 'none') {
      stopMusicPreview();
      setMusicStartSec(0);
      setMusicCurrentSec(0);
      setMusicStyle('audio-only');
      musicBackupRef.current = null;
      onChange({ audioTrack: 'Original audio', audioUrl: undefined });
      if (activeSheet === 'audio-editor') setActiveSheet('none');
      return;
    }
    if (openEditor && !musicBackupRef.current) {
      musicBackupRef.current = {
        audioTrack: draft.audioTrack,
        startSec: musicStartSec,
        style: musicStyle,
      };
    }
    const isSame = selectedTrack.id === found.id;
    const nextStart = isSame ? musicStartSec : 0;
    onChange({ audioTrack: found.title, audioUrl: undefined });
    setMusicStartSec(nextStart);
    playMusicFrom(found.id, nextStart);
    if (openEditor) {
      setActiveSheet('audio-editor');
    }
  }

  function handleClipStartChange(nextSec: number, commit = false) {
    setMusicStartSec(nextSec);
    setMusicCurrentSec(nextSec);
    if (commit && selectedTrack.id !== 'none') {
      playMusicFrom(selectedTrack.id, nextSec);
    }
  }

  function handleCancelMusicEditor() {
    const backup = musicBackupRef.current;
    musicBackupRef.current = null;
    if (backup) {
      onChange({ audioTrack: backup.audioTrack });
      setMusicStartSec(backup.startSec);
      setMusicStyle(backup.style);
      const prevTrack = findStoryMusicTrack(backup.audioTrack);
      if (prevTrack.id === 'none') stopMusicPreview();
      else playMusicFrom(prevTrack.id, backup.startSec);
    }
    setActiveSheet('none');
  }

  function handleToggleMusicPlay(trackId: string) {
    if (selectedTrack.id !== trackId) {
      handleSelectMusicTrack(trackId, false);
      return;
    }
    if (musicPlaying) {
      stopMusicPreview();
    } else {
      playMusicFrom(trackId, musicStartSec);
    }
  }

  useEffect(() => {
    return () => stopMusicPreview();
  }, []);

  const isVideo = draft.mediaType === 'video';
  const filterCss = computeVideoFilterCss(
    draft.filterId,
    draft.brightness,
    draft.contrast,
    draft.saturation
  );

  // Sync play/pause, mute & playback speed
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !isVideo) return;
    el.muted = draft.muted;
    el.playbackRate = draft.playbackRate || 1;
    if (paused) el.pause();
    else void el.play().catch(() => {});
  }, [paused, draft.muted, draft.playbackRate, isVideo, draft.mediaURL]);

  // Progress bar & trim loop for video
  function handleTimeUpdate() {
    const el = videoRef.current;
    if (!el) return;
    const t = el.currentTime;
    const end = draft.trimEnd > draft.trimStart ? draft.trimEnd : el.duration || 1;
    if (t >= end || t < draft.trimStart - 0.15) {
      el.currentTime = draft.trimStart;
      setCurrentTime(draft.trimStart);
    } else {
      setCurrentTime(t);
    }
  }

  function handleLoadedMetadata() {
    const el = videoRef.current;
    if (!el) return;
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 15;
    if (draft.duration !== dur) {
      onChange({
        duration: dur,
        trimEnd: draft.trimEnd > 0 ? Math.min(draft.trimEnd, dur) : dur,
      });
    }
  }

  // Dragging overlays on the canvas
  function handlePointerDownOverlay(e: React.PointerEvent, item: ReelOverlayItem) {
    e.stopPropagation();
    setSelectedOverlayId(item.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      id: item.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
    };
  }

  function handlePointerMoveOverlay(e: React.PointerEvent) {
    if (!dragRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const dx = ((e.clientX - dragRef.current.startX) / rect.width) * 100;
    const dy = ((e.clientY - dragRef.current.startY) / rect.height) * 100;
    const nextX = Math.min(92, Math.max(8, dragRef.current.origX + dx));
    const nextY = Math.min(88, Math.max(12, dragRef.current.origY + dy));
    const targetId = dragRef.current.id;
    onChange({
      overlays: draft.overlays.map((ov) =>
        ov.id === targetId ? { ...ov, x: nextX, y: nextY } : ov
      ),
    });
  }

  function handlePointerUpOverlay() {
    dragRef.current = null;
  }

  function handleAddText() {
    const clean = textInput.trim();
    if (!clean) return;
    if (editingOverlayId) {
      onChange({
        overlays: draft.overlays.map((ov) =>
          ov.id === editingOverlayId
            ? {
                ...ov,
                content: clean.slice(0, 80),
                color: textColor,
                bgStyle: textBg,
                fontFamily: textFont,
                size: textSize,
              }
            : ov
        ),
      });
      setSelectedOverlayId(editingOverlayId);
      setEditingOverlayId(null);
      setTextInput('');
      setActiveSheet('none');
      return;
    }
    const newItem: ReelOverlayItem = {
      id: `txt_${Date.now()}`,
      kind: 'text',
      content: clean.slice(0, 80),
      x: 50,
      y: 35 + (draft.overlays.length % 4) * 8,
      color: textColor,
      bgStyle: textBg,
      fontFamily: textFont,
      size: textSize,
    };
    onChange({ overlays: [...draft.overlays.slice(-11), newItem] });
    setTextInput('');
    setSelectedOverlayId(newItem.id);
    setActiveSheet('none');
  }

  function handleStartEditText(item: ReelOverlayItem) {
    setEditingOverlayId(item.id);
    setTextInput(item.content);
    setTextColor(item.color || '#FFFFFF');
    setTextFont(item.fontFamily || 'bold');
    setTextBg(item.bgStyle || 'translucent');
    setTextSize(item.size || 26);
    setActiveSheet('text');
  }

  function handleAddSticker(emoji: string) {
    const newItem: ReelOverlayItem = {
      id: `stk_${Date.now()}`,
      kind: 'sticker',
      content: emoji,
      x: 50,
      y: 50 + (draft.overlays.length % 3) * 6,
      size: emoji.length > 2 ? 22 : 44,
    };
    onChange({ overlays: [...draft.overlays.slice(-14), newItem] });
    setSelectedOverlayId(newItem.id);
  }

  function handleDeleteOverlay(id: string) {
    onChange({ overlays: draft.overlays.filter((o) => o.id !== id) });
    if (selectedOverlayId === id) setSelectedOverlayId(null);
    if (editingOverlayId === id) setEditingOverlayId(null);
  }

  function handleResetEdits() {
    onChange({
      filterId: 'none',
      brightness: 100,
      contrast: 100,
      saturation: 100,
      trimStart: 0,
      trimEnd: draft.duration || 0,
      cropRatio: '9:16',
      overlays: [],
      muted: false,
      audioTrack: 'Original audio',
      audioUrl: undefined,
    });
    setSelectedOverlayId(null);
    setMenuOpen(false);
  }

  const effectiveDuration = Math.max(0.5, (draft.trimEnd || draft.duration || 1) - draft.trimStart);
  const progressPct = isVideo
    ? Math.min(100, Math.max(0, ((currentTime - draft.trimStart) / effectiveDuration) * 100))
    : 100;

  const selectedOverlay = draft.overlays.find((o) => o.id === selectedOverlayId) || null;

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col select-none">
      {/* Main Full-Screen Preview Stage */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-black">
        <div
          ref={stageRef}
          onClick={() => {
            setSelectedOverlayId(null);
            setMenuOpen(false);
            if (activeSheet === 'none' && isVideo) setPaused((p) => !p);
          }}
          className={`relative flex items-center justify-center overflow-hidden ${
            draft.greenScreen ? 'bg-emerald-950 ring-2 ring-inset ring-emerald-400/50' : 'bg-black'
          } ${
            draft.cropRatio === '9:16'
              ? 'w-full h-full sm:w-auto sm:aspect-[9/16]'
              : `${getCropAspectClass(draft.cropRatio)} w-full max-w-[480px] max-h-full`
          }`}
        >
          {isVideo ? (
            <video
              ref={videoRef}
              src={draft.mediaURL}
              playsInline
              loop
              muted={draft.muted}
              onLoadedMetadata={handleLoadedMetadata}
              onTimeUpdate={handleTimeUpdate}
              style={{ filter: filterCss || undefined }}
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              src={draft.mediaURL}
              alt="Reel editor preview"
              referrerPolicy="no-referrer"
              style={{ filter: filterCss || undefined }}
              className="w-full h-full object-cover"
            />
          )}

          {/* Subtle top/bottom scrims for control legibility */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/60 to-transparent" />

          {/* Draggable Text & Sticker Overlays */}
          {draft.overlays.map((item) => {
            const isSelected = selectedOverlayId === item.id;
            const fontCls = getOverlayFontClass(item.fontFamily);
            const isText = item.kind === 'text';
            return (
              <div
                key={item.id}
                onPointerDown={(e) => handlePointerDownOverlay(e, item)}
                onPointerMove={handlePointerMoveOverlay}
                onPointerUp={handlePointerUpOverlay}
                onPointerCancel={handlePointerUpOverlay}
                style={{
                  left: `${item.x}%`,
                  top: `${item.y}%`,
                  transform: 'translate(-50%, -50%)',
                  fontSize: `${item.size || (isText ? 26 : 44)}px`,
                  color: isText ? item.color || '#FFFFFF' : '#FFFFFF',
                }}
                className={`absolute z-20 cursor-grab active:cursor-grabbing touch-none whitespace-pre-wrap text-center max-w-[82%] leading-tight ${
                  isSelected ? 'ring-2 ring-white/80 ring-offset-2 ring-offset-black/40 rounded-lg' : ''
                }`}
              >
                {isText ? (
                  <span
                    className={`${fontCls} px-2.5 py-1 rounded-lg inline-block drop-shadow-md ${
                      item.bgStyle === 'solid'
                        ? 'bg-black/90'
                        : item.bgStyle === 'translucent'
                          ? 'bg-black/45 backdrop-blur-xs'
                          : ''
                    }`}
                  >
                    {item.content}
                  </span>
                ) : item.content === 'NEW' ? (
                  <span className="px-3 py-1 rounded-lg bg-[#1877F2] text-white font-black text-base tracking-wider shadow-lg">
                    NEW
                  </span>
                ) : (
                  <span className="drop-shadow-lg leading-none">{item.content}</span>
                )}
              </div>
            );
          })}

          {/* Pause Center Indicator */}
          {isVideo && paused && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
              <span className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-xs flex items-center justify-center">
                <Play className="w-8 h-8 fill-white ml-0.5" />
              </span>
            </div>
          )}
        </div>

        {/* Top Bar matching Screenshot 1 */}
        <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-3 pt-4 pb-2 gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-7 h-7 stroke-[2.2]" />
          </button>

          {hasSelectedMusic ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex items-center gap-2 pl-1.5 pr-2 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/20 max-w-[270px] shadow-lg"
            >
              {isCustomAudioLabel ? (
                <span className="w-8 h-8 rounded-full bg-[#1877F2] flex items-center justify-center text-white shrink-0">
                  <Music2 className="w-4 h-4" />
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleToggleMusicPlay(selectedTrack.id)}
                  aria-label={musicPlaying ? 'Pause music' : 'Play music'}
                  className={`w-8 h-8 rounded-full bg-gradient-to-br ${selectedTrack.coverGradient} flex items-center justify-center text-white shrink-0 cursor-pointer`}
                >
                  {musicPlaying ? (
                    <span className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
                      <span className="w-[3px] h-2 bg-white rounded-full animate-bounce" />
                      <span className="w-[3px] h-3.5 bg-white rounded-full animate-pulse" />
                      <span className="w-[3px] h-2.5 bg-white rounded-full animate-bounce" />
                    </span>
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveSheet('audio')}
                className="text-left min-w-0 flex-1 leading-tight cursor-pointer"
              >
                <p className="text-xs font-bold text-white truncate">
                  {isCustomAudioLabel ? draft.audioTrack : selectedTrack.title}
                </p>
                <p className="text-[10px] text-white/75 truncate">
                  {isCustomAudioLabel ? 'Selected reel audio' : selectedTrack.artist}
                </p>
              </button>
              {!isCustomAudioLabel && musicPlaying && (
                <div className="flex items-end gap-[2px] h-3 shrink-0" aria-label="Playing">
                  <span className="w-[2px] h-2 bg-[#60A5FA] rounded-full animate-pulse" />
                  <span className="w-[2px] h-3 bg-[#60A5FA] rounded-full animate-bounce" />
                  <span className="w-[2px] h-1.5 bg-[#60A5FA] rounded-full animate-pulse" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setMusicMenuOpen((v) => !v)}
                aria-label="Music options"
                className="w-6 h-6 rounded-full hover:bg-white/15 text-white/90 flex items-center justify-center cursor-pointer shrink-0"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMusicMenuOpen(false);
                  handleSelectMusicTrack('none');
                }}
                aria-label="Remove music"
                className="w-6 h-6 rounded-full bg-white/15 hover:bg-red-500/80 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              {musicMenuOpen && (
                <div className="absolute right-0 top-12 w-44 rounded-2xl bg-[#1E1F22] border border-white/10 shadow-2xl py-1.5 z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setMusicMenuOpen(false);
                      setActiveSheet('audio');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                  >
                    <Music2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                    Change music
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMusicMenuOpen(false);
                      setActiveSheet('audio');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                  >
                    <Scissors className="w-3.5 h-3.5 text-[#60A5FA]" />
                    Trim audio
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMusicMenuOpen(false);
                      onChange({ muted: !draft.muted });
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                  >
                    {draft.muted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    {draft.muted ? 'Unmute video' : 'Mute video'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMusicMenuOpen(false);
                      handleSelectMusicTrack('none');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-red-400 hover:bg-red-500/15 flex items-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove track
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setActiveSheet((s) => (s === 'audio' ? 'none' : 'audio'))}
              className="flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/10 max-w-[230px] cursor-pointer transition-colors"
            >
              <Music2 className="w-4 h-4 text-white shrink-0" />
              <div className="text-left min-w-0 leading-tight">
                <p className="text-xs font-bold text-white truncate">
                  {draft.audioTrack && draft.audioTrack !== 'Original audio'
                    ? draft.audioTrack
                    : 'Add audio'}
                </p>
                <p className="text-[10px] text-white/75 truncate">
                  Discover suggestions
                </p>
              </div>
            </button>
          )}

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((o) => !o);
              }}
              aria-label="Editor options"
              className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
            >
              <MoreHorizontal className="w-6 h-6" />
            </button>
            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-11 w-48 rounded-2xl bg-[#1E1F22] border border-white/10 shadow-2xl py-1.5 z-40"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onChangeMedia();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-white/80" />
                  Change video
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDownload();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-white/80" />
                  Download clip
                </button>
                <button
                  type="button"
                  onClick={handleResetEdits}
                  className="w-full px-3.5 py-2.5 text-left text-sm text-red-400 hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset all edits
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Selected Overlay Quick Control Bar */}
        {selectedOverlay && activeSheet === 'none' && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/15">
            <span className="text-[11px] text-white/80 pr-1 whitespace-nowrap">Drag to move</span>
            {selectedOverlay.kind === 'text' && (
              <button
                type="button"
                onClick={() => handleStartEditText(selectedOverlay)}
                className="px-2.5 h-7 rounded-full bg-[#1877F2] hover:bg-[#1463CC] text-[11px] font-bold text-white cursor-pointer"
              >
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onChange({
                  overlays: draft.overlays.map((o) =>
                    o.id === selectedOverlay.id
                      ? { ...o, size: Math.max(16, (o.size || 28) - 4) }
                      : o
                  ),
                })
              }
              className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  overlays: draft.overlays.map((o) =>
                    o.id === selectedOverlay.id
                      ? { ...o, size: Math.min(64, (o.size || 28) + 4) }
                      : o
                  ),
                })
              }
              className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
            >
              A+
            </button>
            <button
              type="button"
              onClick={() => handleDeleteOverlay(selectedOverlay.id)}
              aria-label="Remove item"
              className="w-7 h-7 rounded-full bg-red-600/80 hover:bg-red-600 flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Modern Royalty-Free Music Picker Sheet (shared with Story Editor) */}
        {activeSheet === 'audio' && (
          <div className="absolute inset-x-0 bottom-0 z-30 flex flex-col max-h-[75%]">
            <StoryMusicSheet
              selectedTrackId={selectedTrack.id}
              isPlaying={musicPlaying}
              onSelectTrack={(trackId) => handleSelectMusicTrack(trackId, trackId !== 'none')}
              onTogglePlay={handleToggleMusicPlay}
              onRemoveTrack={() => handleSelectMusicTrack('none')}
              onDone={() => setActiveSheet('none')}
            />
          </div>
        )}

        {/* Full-screen Music Clip Editor & Waveform Scrubber */}
        {activeSheet === 'audio-editor' && selectedTrack.id !== 'none' && (
          <StoryMusicClipEditor
            track={selectedTrack}
            startSec={musicStartSec}
            currentSec={musicCurrentSec}
            style={musicStyle}
            isPlaying={musicPlaying}
            onStartSecChange={handleClipStartChange}
            onStyleChange={setMusicStyle}
            onTogglePlay={() => handleToggleMusicPlay(selectedTrack.id)}
            onRestartClip={() => playMusicFrom(selectedTrack.id, musicStartSec)}
            onChangeTrack={() => setActiveSheet('audio')}
            onRemoveTrack={() => handleSelectMusicTrack('none')}
            onCancel={handleCancelMusicEditor}
            onDone={() => {
              musicBackupRef.current = null;
              setActiveSheet('none');
            }}
          />
        )}

        {/* Active Other Tool Sheet */}
        {activeSheet !== 'none' && activeSheet !== 'audio' && activeSheet !== 'audio-editor' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-30 bg-[#141518]/96 backdrop-blur-xl border-t border-white/10 rounded-t-3xl max-h-[55%] flex flex-col"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
              <h3 className="text-sm font-bold text-white capitalize">
                {activeSheet === 'edit'
                  ? 'Trim, Crop & Adjust'
                  : activeSheet === 'effects'
                    ? 'Effects & Filters'
                    : activeSheet === 'text'
                      ? 'Add Text'
                      : 'Stickers & Emojis'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close tool panel"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 space-y-4">

              {activeSheet === 'edit' && (
                <div className="space-y-4">
                  {/* Crop ratio */}
                  <div>
                    <p className="text-xs font-semibold text-white/75 mb-2">Crop / Aspect ratio</p>
                    <div className="grid grid-cols-4 gap-2">
                      {(['9:16', '4:5', '1:1', '16:9'] as const).map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => onChange({ cropRatio: ratio })}
                          className={`h-9 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                            draft.cropRatio === ratio
                              ? 'bg-[#1877F2] border-[#1877F2] text-white'
                              : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Playback Speed */}
                  {isVideo && (
                    <div>
                      <p className="text-xs font-semibold text-white/75 mb-2">Speed</p>
                      <div className="grid grid-cols-4 gap-2">
                        {([0.5, 1, 1.5, 2] as const).map((spd) => {
                          const active = (draft.playbackRate || 1) === spd;
                          return (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => onChange({ playbackRate: spd })}
                              className={`h-9 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                                active
                                  ? 'bg-[#1877F2] border-[#1877F2] text-white'
                                  : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'
                              }`}
                            >
                              {spd}x
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Trim controls for video */}
                  {isVideo && draft.duration > 0 && (
                    <div className="space-y-2.5 bg-white/5 rounded-xl p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-white/85">Trim clip</span>
                        <span className="text-white/70 tabular-nums">
                          {formatSeconds(draft.trimStart)} – {formatSeconds(draft.trimEnd || draft.duration)}
                        </span>
                      </div>
                      <label className="block text-[11px] text-white/65">
                        Start ({formatSeconds(draft.trimStart)})
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, (draft.trimEnd || draft.duration) - 0.5)}
                          step={0.1}
                          value={draft.trimStart}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            onChange({ trimStart: val });
                            if (videoRef.current) videoRef.current.currentTime = val;
                          }}
                          className="w-full accent-[#1877F2] mt-1"
                        />
                      </label>
                      <label className="block text-[11px] text-white/65">
                        End ({formatSeconds(draft.trimEnd || draft.duration)})
                        <input
                          type="range"
                          min={Math.min(draft.duration, draft.trimStart + 0.5)}
                          max={draft.duration}
                          step={0.1}
                          value={draft.trimEnd || draft.duration}
                          onChange={(e) => onChange({ trimEnd: parseFloat(e.target.value) })}
                          className="w-full accent-[#1877F2] mt-1"
                        />
                      </label>
                    </div>
                  )}

                  {/* Color adjustments */}
                  <div className="space-y-2.5 bg-white/5 rounded-xl p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white/85">Adjust</span>
                      <button
                        type="button"
                        onClick={() => onChange({ brightness: 100, contrast: 100, saturation: 100 })}
                        className="text-[11px] font-semibold text-[#60A5FA] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                    <label className="block text-[11px] text-white/65">
                      Brightness ({draft.brightness}%)
                      <input
                        type="range"
                        min={50}
                        max={150}
                        value={draft.brightness}
                        onChange={(e) => onChange({ brightness: Number(e.target.value) })}
                        className="w-full accent-[#1877F2] mt-1"
                      />
                    </label>
                    <label className="block text-[11px] text-white/65">
                      Contrast ({draft.contrast}%)
                      <input
                        type="range"
                        min={50}
                        max={150}
                        value={draft.contrast}
                        onChange={(e) => onChange({ contrast: Number(e.target.value) })}
                        className="w-full accent-[#1877F2] mt-1"
                      />
                    </label>
                    <label className="block text-[11px] text-white/65">
                      Saturation ({draft.saturation}%)
                      <input
                        type="range"
                        min={0}
                        max={180}
                        value={draft.saturation}
                        onChange={(e) => onChange({ saturation: Number(e.target.value) })}
                        className="w-full accent-[#1877F2] mt-1"
                      />
                    </label>
                  </div>
                </div>
              )}

              {activeSheet === 'effects' && (
                <>
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {REEL_FILTERS.map((preset) => {
                    const active = draft.filterId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onChange({ filterId: preset.id })}
                        className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <div
                          className={`w-16 h-20 rounded-xl overflow-hidden border-2 bg-slate-800 ${
                            active ? 'border-[#1877F2]' : 'border-white/15'
                          }`}
                        >
                          {isVideo ? (
                            <video
                              src={draft.mediaURL}
                              muted
                              playsInline
                              preload="metadata"
                              style={{ filter: preset.css || undefined }}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <img
                              src={draft.mediaURL}
                              alt={preset.label}
                              style={{ filter: preset.css || undefined }}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-semibold ${
                            active ? 'text-[#60A5FA]' : 'text-white/80'
                          }`}
                        >
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => onChange({ greenScreen: !draft.greenScreen })}
                  className={`mt-3 w-full h-10 rounded-xl px-3.5 text-xs font-bold flex items-center justify-between border cursor-pointer transition-colors ${
                    draft.greenScreen
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                      : 'bg-white/5 border-white/10 text-white/85 hover:bg-white/10'
                  }`}
                >
                  <span>Green screen backdrop</span>
                  <span>{draft.greenScreen ? 'On' : 'Off'}</span>
                </button>
              </>
              )}

              {activeSheet === 'text' && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={textInput}
                      maxLength={80}
                      autoFocus
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder="Type text to overlay..."
                      className="flex-1 h-10 rounded-xl bg-white/10 border border-white/15 px-3 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                    />
                    <button
                      type="button"
                      onClick={handleAddText}
                      disabled={!textInput.trim()}
                      className="px-4 h-10 rounded-xl bg-[#1877F2] disabled:opacity-40 hover:bg-[#1463CC] text-xs font-bold cursor-pointer"
                    >
                      {editingOverlayId ? 'Update' : 'Add'}
                    </button>
                  </div>

                  {/* Font row */}
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                    {REEL_TEXT_FONTS.map((font) => (
                      <button
                        key={font.id}
                        type="button"
                        onClick={() => setTextFont(font.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs shrink-0 cursor-pointer border ${
                          textFont === font.id
                            ? 'bg-white text-black border-white font-bold'
                            : 'bg-white/10 text-white border-white/10'
                        }`}
                      >
                        <span className={font.cssClass}>{font.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Color swatches */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                      {REEL_TEXT_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setTextColor(hex)}
                          aria-label={`Text color ${hex}`}
                          style={{ backgroundColor: hex }}
                          className={`w-7 h-7 rounded-full shrink-0 border-2 cursor-pointer ${
                            textColor === hex ? 'border-[#1877F2] scale-110' : 'border-white/40'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {(['none', 'translucent', 'solid'] as const).map((bg) => (
                        <button
                          key={bg}
                          type="button"
                          onClick={() => setTextBg(bg)}
                          className={`px-2 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${
                            textBg === bg ? 'bg-[#1877F2] text-white' : 'bg-white/10 text-white/70'
                          }`}
                        >
                          {bg === 'none' ? 'Plain' : bg === 'translucent' ? 'Box' : 'Solid'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block text-[11px] text-white/65">
                    Size ({textSize}px)
                    <input
                      type="range"
                      min={18}
                      max={44}
                      value={textSize}
                      onChange={(e) => setTextSize(Number(e.target.value))}
                      className="w-full accent-[#1877F2] mt-1"
                    />
                  </label>
                </div>
              )}

              {activeSheet === 'stickers' && (
                <div className="grid grid-cols-8 gap-2">
                  {REEL_STICKERS.map((sticker) => (
                    <button
                      key={sticker}
                      type="button"
                      onClick={() => handleAddSticker(sticker)}
                      className="h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl cursor-pointer transition-transform active:scale-90"
                    >
                      {sticker === 'NEW' ? (
                        <span className="text-[10px] font-black text-white bg-[#1877F2] px-1.5 py-0.5 rounded">
                          NEW
                        </span>
                      ) : (
                        sticker
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Seekable Thin White Playback Progress Bar directly above bottom toolbar */}
      <div
        role={isVideo ? 'slider' : undefined}
        aria-label={isVideo ? 'Seek video playback' : undefined}
        aria-valuemin={isVideo ? 0 : undefined}
        aria-valuemax={isVideo ? Math.round(effectiveDuration) : undefined}
        aria-valuenow={isVideo ? Math.round(Math.max(0, currentTime - draft.trimStart)) : undefined}
        onClick={(e) => {
          if (!isVideo || !videoRef.current) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          const targetTime = draft.trimStart + ratio * effectiveDuration;
          videoRef.current.currentTime = targetTime;
          setCurrentTime(targetTime);
        }}
        className={`h-2 w-full bg-black flex items-center shrink-0 ${isVideo ? 'cursor-pointer' : ''}`}
      >
        <div className="h-[3px] w-full bg-white/25 relative">
          <div
            className="h-full bg-white transition-all duration-100 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Bottom Facebook-Style Circular Tool Dock matching Screenshot 1 */}
      <div className="bg-black px-3 py-3.5 flex items-center justify-between gap-2 pb-safe shrink-0">
        <button
          type="button"
          onClick={() => setActiveSheet((s) => (s === 'audio' ? 'none' : 'audio'))}
          className="flex flex-col items-center gap-1.5 cursor-pointer group"
        >
          <span
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              activeSheet === 'audio'
                ? 'bg-[#1877F2] text-white'
                : 'bg-[#262626] group-hover:bg-[#333333] text-white'
            }`}
          >
            <Music2 className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-medium text-white/90">Audio</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSheet((s) => (s === 'edit' ? 'none' : 'edit'))}
          className="flex flex-col items-center gap-1.5 cursor-pointer group"
        >
          <span
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              activeSheet === 'edit'
                ? 'bg-[#1877F2] text-white'
                : 'bg-[#262626] group-hover:bg-[#333333] text-white'
            }`}
          >
            <Scissors className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-medium text-white/90">Edit</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSheet((s) => (s === 'effects' ? 'none' : 'effects'))}
          className="flex flex-col items-center gap-1.5 cursor-pointer group"
        >
          <span
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              activeSheet === 'effects'
                ? 'bg-[#1877F2] text-white'
                : 'bg-[#262626] group-hover:bg-[#333333] text-white'
            }`}
          >
            <Sparkles className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-medium text-white/90">Effects</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSheet((s) => (s === 'text' ? 'none' : 'text'))}
          className="flex flex-col items-center gap-1.5 cursor-pointer group"
        >
          <span
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              activeSheet === 'text'
                ? 'bg-[#1877F2] text-white'
                : 'bg-[#262626] group-hover:bg-[#333333] text-white'
            }`}
          >
            <Type className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-medium text-white/90">Text</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSheet((s) => (s === 'stickers' ? 'none' : 'stickers'))}
          className="flex flex-col items-center gap-1.5 cursor-pointer group"
        >
          <span
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              activeSheet === 'stickers'
                ? 'bg-[#1877F2] text-white'
                : 'bg-[#262626] group-hover:bg-[#333333] text-white'
            }`}
          >
            <Smile className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-medium text-white/90">Stickers</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          className="flex flex-col items-center gap-1.5 cursor-pointer group"
        >
          <span className="w-12 h-12 rounded-full bg-[#1877F2] group-hover:bg-[#1463CC] text-white flex items-center justify-center shadow-lg transition-colors">
            <ArrowRight className="w-6 h-6 stroke-[2.4]" />
          </span>
          <span className="text-[11px] font-semibold text-white">Next</span>
        </button>
      </div>

      {/* Tiny discrete play/pause toggle for desktop accessibility */}
      {isVideo && (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Play preview' : 'Pause preview'}
          className="hidden sm:flex fixed right-5 top-16 z-30 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white items-center justify-center cursor-pointer"
        >
          {paused ? <Play className="w-4 h-4 fill-white" /> : <Pause className="w-4 h-4 fill-white" />}
        </button>
      )}
    </div>
  );
}
