import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  Gauge,
  ImagePlus,
  Link2,
  Music2,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { REEL_FILTERS } from '../lib/reelEffects';
import {
  findStoryMusicTrack,
  STORY_MUSIC_TRACKS,
} from '../lib/storyMusic';
import { StoryMusicSheet } from './StoryMusicSheet';
import type { ReelEditorState } from './ReelEditorScreen';

interface ReelMediaPickerScreenProps {
  draft: ReelEditorState;
  error: string | null;
  onChangeDraft: (patch: Partial<ReelEditorState>) => void;
  onPickGallery: () => void;
  onOpenCamera: () => void;
  onUseVideoUrl: (url: string) => void;
  onContinueToEditor: () => void;
  onClose: () => void;
}

const SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const;

export function ReelMediaPickerScreen({
  draft,
  error,
  onChangeDraft,
  onPickGallery,
  onOpenCamera,
  onUseVideoUrl,
  onContinueToEditor,
  onClose,
}: ReelMediaPickerScreenProps) {
  const [toolSheet, setToolSheet] = useState<'none' | 'music' | 'speed' | 'effects' | 'url'>('none');
  const [urlDraft, setUrlDraft] = useState('');

  const selectedTrack = findStoryMusicTrack(draft.audioTrack);
  const currentSpeed = draft.playbackRate || 1;
  const activeFilter =
    REEL_FILTERS.find((f) => f.id === draft.filterId) || REEL_FILTERS[0];
  const hasCustomAudio =
    Boolean(draft.audioTrack) && draft.audioTrack.trim().toLowerCase() !== 'original audio';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1012] text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Add photos or videos"
    >
      {/* Top Header */}
      <header className="h-14 px-3 flex items-center justify-between border-b border-white/10 shrink-0 bg-[#0F1012]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
        >
          <X className="w-6 h-6" />
        </button>
        <h1 className="text-[17px] font-bold tracking-tight">Add photos or videos</h1>
        <button
          type="button"
          onClick={onOpenCamera}
          aria-label="Open camera"
          className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
        >
          <Camera className="w-5 h-5" />
        </button>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Selected Audio Pill */}
        {hasCustomAudio && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-full bg-white/10 border border-white/15">
            <button
              type="button"
              onClick={() => setToolSheet('music')}
              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                <Music2 className="w-3.5 h-3.5" />
              </span>
              <span className="text-[13px] font-semibold text-white truncate">
                {draft.audioTrack}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onChangeDraft({ audioTrack: 'Original audio', audioUrl: undefined })}
              aria-label="Remove audio"
              className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Camera Tools Row: Music | Speed | Effects | Green screen */}
        <div className="space-y-2">
          <p className="text-[11.5px] font-bold text-white/60 uppercase tracking-wider px-0.5">
            Camera tools
          </p>
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => setToolSheet('music')}
              className={`rounded-2xl p-3 flex flex-col items-center gap-1.5 border transition-colors cursor-pointer ${
                hasCustomAudio
                  ? 'bg-[#1877F2]/25 border-[#1877F2] text-white'
                  : 'bg-white/8 border-white/10 text-white/90 hover:bg-white/14'
              }`}
            >
              <Music2 className="w-5 h-5" />
              <span className="text-[11.5px] font-semibold leading-tight">Music</span>
            </button>

            <button
              type="button"
              onClick={() => setToolSheet('speed')}
              className={`rounded-2xl p-3 flex flex-col items-center gap-1.5 border transition-colors cursor-pointer ${
                currentSpeed !== 1
                  ? 'bg-[#1877F2]/25 border-[#1877F2] text-white'
                  : 'bg-white/8 border-white/10 text-white/90 hover:bg-white/14'
              }`}
            >
              <Gauge className="w-5 h-5" />
              <span className="text-[11.5px] font-semibold leading-tight">
                {currentSpeed !== 1 ? `${currentSpeed}x` : 'Speed'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setToolSheet('effects')}
              className={`rounded-2xl p-3 flex flex-col items-center gap-1.5 border transition-colors cursor-pointer ${
                draft.filterId !== 'none'
                  ? 'bg-[#1877F2]/25 border-[#1877F2] text-white'
                  : 'bg-white/8 border-white/10 text-white/90 hover:bg-white/14'
              }`}
            >
              <Sparkles className="w-5 h-5" />
              <span className="text-[11.5px] font-semibold leading-tight truncate max-w-full">
                {draft.filterId !== 'none' ? activeFilter.label : 'Effects'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeDraft({ greenScreen: !draft.greenScreen })}
              className={`rounded-2xl p-3 flex flex-col items-center gap-1.5 border transition-colors cursor-pointer ${
                draft.greenScreen
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                  : 'bg-white/8 border-white/10 text-white/90 hover:bg-white/14'
              }`}
            >
              <UserRound className="w-5 h-5" />
              <span className="text-[11px] font-semibold leading-tight text-center">
                Green screen
              </span>
            </button>
          </div>
        </div>

        {/* Source Header: Gallery */}
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={onPickGallery}
            className="inline-flex items-center gap-1.5 text-[15px] font-bold text-white cursor-pointer"
          >
            <span>Gallery</span>
            <ChevronDown className="w-4 h-4 text-white/75" />
          </button>

          <button
            type="button"
            onClick={() => {
              setUrlDraft('');
              setToolSheet('url');
            }}
            className="text-[12.5px] font-semibold text-[#60A5FA] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            Paste URL
          </button>
        </div>

        {/* Source Grid: Camera & Gallery */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onOpenCamera}
            className="aspect-[3/4] rounded-2xl bg-gradient-to-b from-[#1E293B] to-[#0F172A] border border-white/15 hover:border-[#1877F2] flex flex-col items-center justify-center gap-2.5 p-4 cursor-pointer transition-colors"
          >
            <span className="w-12 h-12 rounded-full bg-white/15 text-white flex items-center justify-center">
              <Camera className="w-6 h-6" />
            </span>
            <span className="text-[14px] font-bold text-white">Camera</span>
            <span className="text-[11.5px] text-white/65 text-center leading-snug">
              Record a new reel
            </span>
          </button>

          <button
            type="button"
            onClick={onPickGallery}
            className="aspect-[3/4] rounded-2xl bg-gradient-to-b from-[#0B4FD6]/30 to-[#1877F2]/15 border border-[#1877F2]/60 hover:border-[#38BDF8] flex flex-col items-center justify-center gap-2.5 p-4 cursor-pointer transition-colors"
          >
            <span className="w-12 h-12 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow-lg">
              <ImagePlus className="w-6 h-6" />
            </span>
            <span className="text-[14px] font-bold text-white">Gallery</span>
            <span className="text-[11.5px] text-white/75 text-center leading-snug">
              Choose photo or video
            </span>
          </button>
        </div>

        {/* If a clip is already loaded, allow returning directly to preview/edit */}
        {draft.mediaURL && (
          <button
            type="button"
            onClick={onContinueToEditor}
            className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-bold cursor-pointer"
          >
            Continue with selected clip
          </button>
        )}

        {draft.greenScreen && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-3.5 py-2.5 text-[12px] text-emerald-100">
            Green screen backdrop mode is active for your next clip.
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-3.5 py-2.5 text-[12px] text-red-100">
            {error}
          </div>
        )}
      </div>

      {/* Tool Sheets */}
      {toolSheet === 'music' && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 flex items-end justify-center"
          onClick={() => setToolSheet('none')}
        >
          <div
            className="w-full max-w-lg max-h-[75vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <StoryMusicSheet
              selectedTrackId={selectedTrack.id}
              isPlaying={false}
              onSelectTrack={(trackId) => {
                const found = STORY_MUSIC_TRACKS.find((t) => t.id === trackId);
                onChangeDraft({
                  audioTrack: !found || found.id === 'none' ? 'Original audio' : found.title,
                  audioUrl: undefined,
                });
              }}
              onTogglePlay={() => {}}
              onRemoveTrack={() =>
                onChangeDraft({ audioTrack: 'Original audio', audioUrl: undefined })
              }
              onDone={() => setToolSheet('none')}
            />
          </div>
        </div>
      )}

      {toolSheet === 'speed' && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 flex items-end justify-center"
          onClick={() => setToolSheet('none')}
        >
          <div
            className="w-full max-w-lg bg-[#1A1C20] border-t border-white/10 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Playback speed</h2>
              <button
                type="button"
                onClick={() => setToolSheet('none')}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => {
                    onChangeDraft({ playbackRate: spd });
                    setToolSheet('none');
                  }}
                  className={`h-11 rounded-xl text-sm font-bold border cursor-pointer ${
                    currentSpeed === spd
                      ? 'bg-[#1877F2] border-[#1877F2] text-white'
                      : 'bg-white/8 border-white/10 text-white/85 hover:bg-white/14'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {toolSheet === 'effects' && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 flex items-end justify-center"
          onClick={() => setToolSheet('none')}
        >
          <div
            className="w-full max-w-lg bg-[#1A1C20] border-t border-white/10 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Camera effects</h2>
              <button
                type="button"
                onClick={() => setToolSheet('none')}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {REEL_FILTERS.map((preset) => {
                const active = draft.filterId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onChangeDraft({ filterId: preset.id });
                      setToolSheet('none');
                    }}
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-bold shrink-0 border cursor-pointer ${
                      active
                        ? 'bg-[#1877F2] border-[#1877F2] text-white'
                        : 'bg-white/8 border-white/10 text-white/85 hover:bg-white/14'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {toolSheet === 'url' && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 flex items-end justify-center"
          onClick={() => setToolSheet('none')}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!urlDraft.trim()) return;
              onUseVideoUrl(urlDraft.trim());
              setToolSheet('none');
            }}
            className="w-full max-w-lg bg-[#1A1C20] border-t border-white/10 rounded-t-3xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Paste video or photo URL</h2>
              <button
                type="button"
                onClick={() => setToolSheet('none')}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="url"
              required
              autoFocus
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://example.com/my-reel.mp4"
              className="w-full h-11 rounded-xl bg-white/10 border border-white/15 px-3.5 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            />
            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-bold cursor-pointer"
            >
              Use media URL
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
