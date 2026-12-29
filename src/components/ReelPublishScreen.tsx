import { useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderDown,
  Globe,
  Image as ImageIcon,
  Lightbulb,
  Link2,
  Lock,
  MapPin,
  Music2,
  Play,
  PlusCircle,
  Search,
  SlidersHorizontal,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import {
  captureVideoFrameBlob,
  computeVideoFilterCss,
  formatSeconds,
  getOverlayFontClass,
  REEL_GROUPS,
  REEL_LOCATIONS,
} from '../lib/reelEffects';
import { classifyMediaFile, LIMITS } from '../lib/validation';
import { Avatar } from './Avatar';
import type { ReelEditorState } from './ReelEditorScreen';

export interface ReelPublishSettings {
  caption: string;
  location: string;
  taggedPeople: string[];
  visibility: 'public' | 'friends' | 'private';
  scheduledFor: string;
  shareToStory: boolean;
  sharedGroups: string[];
  coverBlob: Blob | null;
  coverPreviewUrl: string;
}

interface ReelPublishScreenProps {
  draft: ReelEditorState;
  settings: ReelPublishSettings;
  currentUser: PublicUser | null;
  users: PublicUser[];
  progress: number | null;
  uploadStatus?: string | null;
  submitting: boolean;
  error: string | null;
  onChangeSettings: (patch: Partial<ReelPublishSettings>) => void;
  onPickVideo: () => void;
  onUseVideoUrl: (url: string) => void;
  onOpenEditor: () => void;
  onBack: () => void;
  onDownload: () => void;
  onPublish: () => void;
}

type ModalSheet =
  | 'none'
  | 'url'
  | 'cover'
  | 'location'
  | 'tag'
  | 'tips'
  | 'privacy'
  | 'schedule'
  | 'story'
  | 'groups';

export function ReelPublishScreen({
  draft,
  settings,
  currentUser,
  users,
  progress,
  uploadStatus,
  submitting,
  error,
  onChangeSettings,
  onPickVideo,
  onUseVideoUrl,
  onOpenEditor,
  onBack,
  onDownload,
  onPublish,
}: ReelPublishScreenProps) {
  const [sheet, setSheet] = useState<ModalSheet>('none');
  const [urlDraft, setUrlDraft] = useState('');
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [locationQuery, setLocationQuery] = useState(settings.location);
  const [tagQuery, setTagQuery] = useState('');
  const [coverTime, setCoverTime] = useState(draft.trimStart || 0);
  const [capturingCover, setCapturingCover] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const coverVideoRef = useRef<HTMLVideoElement | null>(null);
  const coverFileRef = useRef<HTMLInputElement | null>(null);

  const filterCss = computeVideoFilterCss(
    draft.filterId,
    draft.brightness,
    draft.contrast,
    draft.saturation
  );

  const privacyLabel =
    settings.visibility === 'public'
      ? 'Public'
      : settings.visibility === 'friends'
        ? 'Friends'
        : 'Only me';

  const PrivacyIcon =
    settings.visibility === 'public'
      ? Globe
      : settings.visibility === 'friends'
        ? Users
        : Lock;

  const filteredLocations = REEL_LOCATIONS.filter((loc) =>
    loc.toLowerCase().includes(locationQuery.trim().toLowerCase())
  );

  const otherCreators = users
    .filter((u) => u.uid !== currentUser?.uid)
    .filter((u) => {
      const q = tagQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
      );
    });

  function togglePreviewPlayback() {
    if (draft.mediaType !== 'video' || settings.coverPreviewUrl) return;
    const el = previewVideoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().then(() => setPreviewPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setPreviewPlaying(false);
    }
  }

  async function handleCaptureCoverFrame() {
    if (draft.mediaType !== 'video') return;
    setCapturingCover(true);
    setCoverError(null);
    try {
      const blob = await captureVideoFrameBlob(draft.mediaURL, coverTime);
      if (blob) {
        if (settings.coverPreviewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(settings.coverPreviewUrl);
        }
        onChangeSettings({
          coverBlob: blob,
          coverPreviewUrl: URL.createObjectURL(blob),
        });
        setPreviewPlaying(false);
        setSheet('none');
      } else {
        setCoverError(
          'Could not capture a frame from this video link. Try uploading a custom cover photo instead.'
        );
      }
    } finally {
      setCapturingCover(false);
    }
  }

  function handleCoverFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (classifyMediaFile(file) !== 'image') {
      setCoverError('Please choose a valid image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setCoverError('Cover image must be 15 MB or smaller.');
      return;
    }
    setCoverError(null);
    if (settings.coverPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(settings.coverPreviewUrl);
    }
    onChangeSettings({
      coverBlob: file,
      coverPreviewUrl: URL.createObjectURL(file),
    });
    setPreviewPlaying(false);
    setSheet('none');
  }

  function toggleTaggedPerson(name: string) {
    const exists = settings.taggedPeople.includes(name);
    const next = exists
      ? settings.taggedPeople.filter((n) => n !== name)
      : [...settings.taggedPeople.slice(0, 9), name];
    onChangeSettings({ taggedPeople: next });
  }

  function toggleGroup(name: string) {
    const exists = settings.sharedGroups.includes(name);
    const next = exists
      ? settings.sharedGroups.filter((g) => g !== name)
      : [...settings.sharedGroups.slice(0, 9), name];
    onChangeSettings({ sharedGroups: next });
  }

  return (
    <div className="fixed inset-0 z-50 bg-white text-[#050505] flex flex-col">
      {/* Top Header matching Facebook New reel screenshot */}
      <header className="h-14 px-3 border-b border-[#E4E6EB] flex items-center justify-between shrink-0 bg-white">
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          aria-label="Back to editor"
          className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer disabled:opacity-40"
        >
          <ChevronLeft className="w-7 h-7 stroke-[2.2]" />
        </button>
        <h1 className="text-[18px] font-bold tracking-tight text-[#050505]">New reel</h1>
        <Avatar
          src={currentUser?.photoURL}
          name={currentUser?.displayName || 'SocialX'}
          size="sm"
        />
      </header>

      {/* Scrollable Main Area */}
      <div className="flex-1 overflow-y-auto bg-white">
        <div className="max-w-lg mx-auto px-4 pt-5 pb-4 space-y-5">
          {/* Centered Vertical Video Preview with Edit cover pill */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative w-[178px] aspect-[9/16] rounded-2xl overflow-hidden bg-slate-950 shadow-sm">
              {!draft.mediaURL ? (
                <button
                  type="button"
                  onClick={onPickVideo}
                  className="w-full h-full bg-[#F0F2F5] hover:bg-[#E4E6EB] border-2 border-dashed border-[#BCC0C4] rounded-2xl flex flex-col items-center justify-center gap-2.5 p-4 text-center cursor-pointer transition-colors"
                >
                  <span className="w-11 h-11 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow-xs">
                    <Upload className="w-5 h-5" />
                  </span>
                  <span className="text-sm font-bold text-[#050505] leading-snug">
                    Select video from gallery
                  </span>
                  <span className="text-[11px] text-[#65676B]">
                    MP4, WebM, MOV or photo
                  </span>
                </button>
              ) : settings.coverPreviewUrl ? (
                <img
                  src={settings.coverPreviewUrl}
                  alt="Reel cover preview"
                  className="w-full h-full object-cover"
                />
              ) : draft.mediaType === 'video' ? (
                <video
                  ref={previewVideoRef}
                  src={draft.mediaURL}
                  muted={draft.muted}
                  loop
                  playsInline
                  preload="metadata"
                  onClick={togglePreviewPlayback}
                  onPause={() => setPreviewPlaying(false)}
                  onPlay={() => setPreviewPlaying(true)}
                  style={{ filter: filterCss || undefined }}
                  className="w-full h-full object-cover cursor-pointer"
                />
              ) : (
                <img
                  src={draft.mediaURL}
                  alt="Reel preview"
                  referrerPolicy="no-referrer"
                  style={{ filter: filterCss || undefined }}
                  className="w-full h-full object-cover"
                />
              )}

              {/* Saved Text & Sticker Overlays inside preview */}
              {draft.mediaURL &&
                !settings.coverPreviewUrl &&
                draft.overlays.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    style={{
                      left: `${item.x}%`,
                      top: `${item.y}%`,
                      transform: 'translate(-50%, -50%)',
                      fontSize: `${Math.max(10, Math.round((item.size || 24) * 0.44))}px`,
                      color: item.kind === 'text' ? item.color || '#FFFFFF' : '#FFFFFF',
                    }}
                    className="pointer-events-none absolute whitespace-nowrap max-w-[90%] truncate drop-shadow-sm"
                  >
                    <span className={item.kind === 'text' ? getOverlayFontClass(item.fontFamily) : ''}>
                      {item.content}
                    </span>
                  </div>
                ))}

              {/* Subtle center play indicator when paused */}
              {draft.mediaURL &&
                draft.mediaType === 'video' &&
                !settings.coverPreviewUrl &&
                !previewPlaying && (
                  <button
                    type="button"
                    onClick={togglePreviewPlayback}
                    aria-label="Play video preview"
                    className="absolute inset-0 flex items-center justify-center cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-full bg-black/40 text-white flex items-center justify-center backdrop-blur-xs">
                      <Play className="w-4 h-4 fill-white ml-0.5" />
                    </span>
                  </button>
                )}

              {/* Edit cover button at bottom-left inside preview */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCoverError(null);
                  setSheet('cover');
                }}
                className="absolute bottom-2.5 left-2.5 px-2.5 py-1.5 rounded-lg bg-black/65 hover:bg-black/80 backdrop-blur-xs text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Edit cover
              </button>
            </div>

            {/* Subtle quick controls under preview */}
            <div className="flex items-center gap-3 text-xs font-semibold">
              {draft.mediaURL ? (
                <>
                  <button
                    type="button"
                    onClick={onOpenEditor}
                    className="text-[#1877F2] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Edit video
                  </button>
                  <span className="text-[#CCD0D5]">·</span>
                  <button
                    type="button"
                    onClick={onPickVideo}
                    className="text-[#65676B] hover:text-[#050505] cursor-pointer"
                  >
                    Change video
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setUrlDraft('');
                    setSheet('url');
                  }}
                  className="text-[#1877F2] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Or paste a video URL
                </button>
              )}
            </div>

            {/* Selected Audio Pill */}
            {draft.audioTrack && draft.audioTrack.trim().toLowerCase() !== 'original audio' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF2FE] border border-[#BFDBFE] text-[#0B4FD6] text-[12px] font-semibold max-w-[280px]">
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{draft.audioTrack}</span>
              </div>
            )}
          </div>

          {/* Add a caption... clean borderless field */}
          <div className="min-h-[80px]">
            <textarea
              rows={3}
              value={settings.caption}
              maxLength={LIMITS.caption}
              onChange={(e) => onChangeSettings({ caption: e.target.value })}
              placeholder="Add a caption..."
              className="w-full text-[17px] text-[#050505] placeholder:text-[#65676B] bg-transparent border-0 focus:outline-none resize-none leading-snug"
            />
            {settings.caption.length > 0 && (
              <p className="text-right text-[11px] text-[#65676B] tabular-nums">
                {settings.caption.length}/{LIMITS.caption}
              </p>
            )}
          </div>

          {/* 3-Button Outlined Action Row matching screenshot: Location | Tag/collaborate | Tips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSheet('location')}
              className={`h-9 px-3 rounded-full border text-[13px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                settings.location
                  ? 'border-[#1877F2] bg-[#EAF2FE] text-[#1877F2]'
                  : 'border-[#CCD0D5] bg-white text-[#050505] hover:bg-[#F0F2F5]'
              }`}
            >
              <MapPin className="w-4 h-4 stroke-[2.2]" />
              <span className="max-w-[116px] truncate">{settings.location || 'Location'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSheet('tag')}
              className={`h-9 px-3 rounded-full border text-[13px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                settings.taggedPeople.length > 0
                  ? 'border-[#1877F2] bg-[#EAF2FE] text-[#1877F2]'
                  : 'border-[#CCD0D5] bg-white text-[#050505] hover:bg-[#F0F2F5]'
              }`}
            >
              <UserPlus className="w-4 h-4 stroke-[2.2]" />
              <span>
                {settings.taggedPeople.length > 0
                  ? `Tagged (${settings.taggedPeople.length})`
                  : 'Tag/collaborate'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSheet('tips')}
              className="h-9 px-3 rounded-full border border-[#CCD0D5] bg-white hover:bg-[#F0F2F5] text-[13px] font-semibold text-[#050505] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <Lightbulb className="w-4 h-4 stroke-[2.2]" />
              <span>Tips</span>
            </button>
          </div>
        </div>

        {/* Clean Facebook-style Settings List Rows (single top divider matching screenshot) */}
        <div className="border-t border-[#E4E6EB] max-w-lg mx-auto py-1">
          <button
            type="button"
            onClick={() => setSheet('privacy')}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7F8FA] text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <PrivacyIcon className="w-6 h-6 text-[#050505] stroke-[2] shrink-0" />
              <div className="min-w-0">
                <p className="text-[16px] font-semibold text-[#050505] leading-snug">
                  Who can see this reel?
                </p>
                <p className="text-[13px] text-[#65676B]">{privacyLabel}</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setSheet('schedule')}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7F8FA] text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <Clock className="w-6 h-6 text-[#050505] stroke-[2] shrink-0" />
              <div className="min-w-0">
                <p className="text-[16px] font-semibold text-[#050505] leading-snug">
                  Scheduling options
                </p>
                {settings.scheduledFor && (
                  <p className="text-[13px] text-[#1877F2] truncate">
                    Scheduled: {settings.scheduledFor.replace('T', ' ')}
                  </p>
                )}
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setSheet('story')}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7F8FA] text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <PlusCircle className="w-6 h-6 text-[#050505] stroke-[2] shrink-0" />
              <div className="min-w-0">
                <p className="text-[16px] font-semibold text-[#050505] leading-snug">
                  Share to story
                </p>
                <p className="text-[13px] text-[#65676B]">
                  {settings.shareToStory
                    ? settings.visibility === 'public'
                      ? 'Public'
                      : 'Switch privacy to Public to share to Stories'
                    : 'Off'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setSheet('groups')}
            className="w-full px-4 py-3.5 flex items-start justify-between gap-3 hover:bg-[#F7F8FA] text-left cursor-pointer"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <Users className="w-6 h-6 text-[#050505] stroke-[2] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[16px] font-semibold text-[#050505] leading-snug">
                  Share to groups
                </p>
                <p className="text-[13px] text-[#65676B] mt-0.5 leading-snug">
                  {settings.sharedGroups.length > 0
                    ? settings.sharedGroups.join(', ')
                    : 'Off'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0 mt-1" />
          </button>
        </div>

        {/* Upload Progress & Error Feedback */}
        {(progress !== null || error) && (
          <div className="max-w-lg mx-auto px-4 pt-2 pb-5 space-y-3">
            {progress !== null && (
              <div className="rounded-xl bg-[#EAF2FE] border border-[#BFDBFE] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                  <span>{uploadStatus || 'Uploading video to Cloudinary...'}</span>
                  <span className="tabular-nums text-[#1877F2]">{progress}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-white overflow-hidden">
                  <div
                    className="h-full bg-[#1877F2] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 leading-relaxed">
                {error}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Fixed Bar matching screenshot: Grey Save/Download icon + Large Blue Share now button */}
      <footer className="border-t border-[#E4E6EB] bg-white px-4 py-3 pb-safe shrink-0">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onDownload}
            aria-label="Download or save reel"
            title="Download / Save reel"
            className="w-12 h-12 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] disabled:opacity-50 text-[#050505] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <FolderDown className="w-5 h-5 fill-[#050505]/15 stroke-[2.2]" />
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onPublish}
            className="flex-1 h-12 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] disabled:opacity-60 text-white text-[16px] font-bold flex items-center justify-center shadow-xs cursor-pointer transition-colors"
          >
            {submitting
              ? progress !== null
                ? `Uploading ${progress}%...`
                : 'Publishing...'
              : settings.scheduledFor
                ? 'Schedule reel'
                : 'Share now'}
          </button>
        </div>
      </footer>

      {/* Bottom Sheets for Every Button */}
      {sheet !== 'none' && (
        <div
          onClick={() => setSheet('none')}
          className="fixed inset-0 z-[60] bg-black/50 flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[82vh] bg-white rounded-t-3xl flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E4E6EB]">
              <h2 className="text-base font-bold text-[#050505]">
                {sheet === 'url'
                  ? 'Add video URL'
                  : sheet === 'cover'
                  ? 'Edit cover'
                  : sheet === 'location'
                    ? 'Add location'
                    : sheet === 'tag'
                      ? 'Tag / Collaborate'
                      : sheet === 'tips'
                        ? 'Reel tips'
                        : sheet === 'privacy'
                          ? 'Who can see this reel?'
                          : sheet === 'schedule'
                            ? 'Scheduling options'
                            : sheet === 'story'
                              ? 'Share to story'
                              : 'Share to groups'}
              </h2>
              <button
                type="button"
                onClick={() => setSheet('none')}
                aria-label="Close sheet"
                className="w-8 h-8 rounded-full bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 space-y-3 pb-safe">
              {sheet === 'url' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!urlDraft.trim()) return;
                    onUseVideoUrl(urlDraft.trim());
                    setSheet('none');
                  }}
                  className="space-y-3"
                >
                  <input
                    type="url"
                    required
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    placeholder="https://example.com/my-reel.mp4"
                    className="w-full h-11 rounded-xl bg-[#F0F2F5] px-3.5 text-sm text-[#050505] placeholder:text-[#65676B] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                  />
                  <button
                    type="submit"
                    className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-bold cursor-pointer"
                  >
                    Use video link
                  </button>
                </form>
              )}

              {sheet === 'cover' && (
                <div className="space-y-4">
                  <input
                    ref={coverFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleCoverFile}
                  />
                  {draft.mediaURL && draft.mediaType === 'video' && (
                    <div className="space-y-3 bg-[#F4F7FB] rounded-2xl p-3.5">
                      <div className="flex justify-center">
                        <div className="w-32 aspect-[9/16] rounded-xl overflow-hidden bg-black shadow-sm">
                          <video
                            ref={coverVideoRef}
                            src={draft.mediaURL}
                            muted
                            playsInline
                            preload="metadata"
                            style={{ filter: filterCss || undefined }}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                        <span>Scrub frame from video</span>
                        <span className="tabular-nums text-[#1877F2]">
                          {formatSeconds(coverTime)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={draft.trimStart || 0}
                        max={Math.max(draft.trimStart + 0.1, draft.trimEnd || draft.duration || 5)}
                        step={0.1}
                        value={coverTime}
                        onChange={(e) => {
                          const t = parseFloat(e.target.value);
                          setCoverTime(t);
                          if (coverVideoRef.current) coverVideoRef.current.currentTime = t;
                        }}
                        className="w-full accent-[#1877F2]"
                      />
                      <button
                        type="button"
                        disabled={capturingCover}
                        onClick={() => void handleCaptureCoverFrame()}
                        className="w-full h-10 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                      >
                        {capturingCover ? 'Saving cover frame...' : 'Use this frame'}
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => coverFileRef.current?.click()}
                    className="w-full h-11 rounded-xl border border-[#CBD8EC] bg-white hover:bg-[#F4F7FB] text-sm font-semibold text-[#050505] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-[#1877F2]" />
                    Upload cover from gallery
                  </button>
                  {coverError && (
                    <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                      {coverError}
                    </div>
                  )}
                  {settings.coverPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeSettings({ coverBlob: null, coverPreviewUrl: '' });
                        setSheet('none');
                      }}
                      className="w-full h-10 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      Reset to default cover
                    </button>
                  )}
                </div>
              )}

              {sheet === 'location' && (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={locationQuery}
                      maxLength={80}
                      onChange={(e) => setLocationQuery(e.target.value)}
                      placeholder="Type a city or place..."
                      className="w-full h-10 rounded-full bg-[#F0F2F5] pl-10 pr-4 text-sm text-[#050505] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                    />
                  </div>
                  {locationQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeSettings({ location: locationQuery.trim() });
                        setSheet('none');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#EAF2FE] text-left text-sm font-semibold text-[#1877F2] cursor-pointer"
                    >
                      Use &ldquo;{locationQuery.trim()}&rdquo;
                    </button>
                  )}
                  <div className="divide-y divide-[#F0F2F5]">
                    {filteredLocations.map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => {
                          onChangeSettings({ location: loc });
                          setLocationQuery(loc);
                          setSheet('none');
                        }}
                        className="w-full px-2 py-3 flex items-center justify-between text-sm text-[#050505] hover:bg-[#F7F8FA] cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <MapPin className="w-4 h-4 text-[#65676B]" />
                          {loc}
                        </span>
                        {settings.location === loc && (
                          <Check className="w-4 h-4 text-[#1877F2]" />
                        )}
                      </button>
                    ))}
                  </div>
                  {settings.location && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeSettings({ location: '' });
                        setLocationQuery('');
                        setSheet('none');
                      }}
                      className="w-full h-10 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      Remove location
                    </button>
                  )}
                </div>
              )}

              {sheet === 'tag' && (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={tagQuery}
                      onChange={(e) => setTagQuery(e.target.value)}
                      placeholder="Search creators to tag..."
                      className="w-full h-10 rounded-full bg-[#F0F2F5] pl-10 pr-4 text-sm text-[#050505] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                    />
                  </div>
                  {otherCreators.length === 0 ? (
                    <p className="text-xs text-[#65676B] text-center py-6">
                      No matching creators found yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F0F2F5]">
                      {otherCreators.map((u) => {
                        const checked = settings.taggedPeople.includes(u.displayName);
                        return (
                          <button
                            key={u.uid}
                            type="button"
                            onClick={() => toggleTaggedPerson(u.displayName)}
                            className="w-full py-2.5 flex items-center justify-between gap-3 cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                              <div className="text-left min-w-0">
                                <p className="text-sm font-semibold text-[#050505] truncate">
                                  {u.displayName}
                                </p>
                                <p className="text-xs text-[#65676B] truncate">@{u.username}</p>
                              </div>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-[#1877F2] border-[#1877F2] text-white'
                                  : 'border-[#CCD0D5]'
                              }`}
                            >
                              {checked && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setSheet('none')}
                    className="w-full h-10 rounded-xl bg-[#1877F2] text-white text-sm font-bold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              )}

              {sheet === 'tips' && (
                <div className="space-y-3 text-sm text-[#334155]">
                  <div className="p-3.5 rounded-xl bg-[#EAF2FE]/70">
                    <p className="font-bold text-[#0F172A]">Hook viewers early</p>
                    <p className="text-xs mt-0.5 text-[#52627A]">
                      Use the Trim tool so action starts within the first 2 seconds.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F4F7FB]">
                    <p className="font-bold text-[#0F172A]">Pick a sharp cover frame</p>
                    <p className="text-xs mt-0.5 text-[#52627A]">
                      Tap Edit cover to choose the clearest frame for the Reels feed and your Profile.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F4F7FB]">
                    <p className="font-bold text-[#0F172A]">Add a clear caption &amp; location</p>
                    <p className="text-xs mt-0.5 text-[#52627A]">
                      Descriptive captions and tags help people discover your Reel faster.
                    </p>
                  </div>
                </div>
              )}

              {sheet === 'privacy' && (
                <div className="space-y-1.5">
                  {(
                    [
                      {
                        id: 'public',
                        label: 'Public',
                        desc: 'Anyone on or off SocialX can watch this Reel.',
                        icon: Globe,
                      },
                      {
                        id: 'friends',
                        label: 'Friends',
                        desc: 'Your followers and friends on SocialX.',
                        icon: Users,
                      },
                      {
                        id: 'private',
                        label: 'Only me',
                        desc: 'Only you can view this Reel on your profile.',
                        icon: Lock,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = settings.visibility === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangeSettings({ visibility: opt.id });
                          setSheet('none');
                        }}
                        className={`w-full p-3 rounded-xl flex items-center justify-between gap-3 text-left cursor-pointer ${
                          active ? 'bg-[#EAF2FE]' : 'hover:bg-[#F7F8FA]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-full bg-[#E4E6EB] flex items-center justify-center shrink-0">
                            <Icon className="w-5 h-5 text-[#050505]" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#050505]">{opt.label}</p>
                            <p className="text-xs text-[#65676B]">{opt.desc}</p>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                            active ? 'border-[#1877F2] bg-[#1877F2]' : 'border-[#CCD0D5]'
                          }`}
                        >
                          {active && <span className="w-2 h-2 rounded-full bg-white" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {sheet === 'schedule' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeSettings({ scheduledFor: '' });
                      setSheet('none');
                    }}
                    className={`w-full p-3 rounded-xl border text-left cursor-pointer ${
                      !settings.scheduledFor
                        ? 'border-[#1877F2] bg-[#EAF2FE]'
                        : 'border-[#E4E6EB]'
                    }`}
                  >
                    <p className="text-sm font-bold text-[#050505]">Publish right now</p>
                    <p className="text-xs text-[#65676B]">Immediately visible to your selected audience.</p>
                  </button>

                  <div className="space-y-2 p-3 rounded-xl border border-[#E4E6EB]">
                    <label className="block text-xs font-bold text-[#050505]">
                      Schedule date &amp; time
                    </label>
                    <input
                      type="datetime-local"
                      value={settings.scheduledFor}
                      onChange={(e) => onChangeSettings({ scheduledFor: e.target.value })}
                      className="w-full h-11 rounded-xl bg-[#F0F2F5] px-3 text-sm text-[#050505] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                    />
                    <button
                      type="button"
                      onClick={() => setSheet('none')}
                      className="w-full h-10 rounded-xl bg-[#1877F2] text-white text-sm font-bold cursor-pointer"
                    >
                      Save schedule
                    </button>
                  </div>
                </div>
              )}

              {sheet === 'story' && (
                <div className="space-y-3">
                  <p className="text-sm text-[#334155]">
                    Automatically post this Reel to your SocialX Story strip when you publish.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeSettings({ shareToStory: !settings.shareToStory });
                      setSheet('none');
                    }}
                    className="w-full p-3.5 rounded-xl bg-[#F4F7FB] flex items-center justify-between cursor-pointer"
                  >
                    <span className="text-sm font-bold text-[#050505]">
                      Share reel to Story
                    </span>
                    <span
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                        settings.shareToStory ? 'bg-[#1877F2] justify-end' : 'bg-[#CCD0D5] justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                  {settings.visibility !== 'public' && (
                    <p className="text-xs text-[#65676B]">
                      Note: Stories are public. Switch &ldquo;Who can see this reel?&rdquo; to Public if you want it shared to Stories too.
                    </p>
                  )}
                </div>
              )}

              {sheet === 'groups' && (
                <div className="space-y-2">
                  {REEL_GROUPS.map((grp) => {
                    const checked = settings.sharedGroups.includes(grp.name);
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => toggleGroup(grp.name)}
                        className="w-full p-3 rounded-xl hover:bg-[#F7F8FA] flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center shrink-0">
                            <Users className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#050505] truncate">
                              {grp.name}
                            </p>
                            <p className="text-xs text-[#65676B]">{grp.members}</p>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#1877F2] border-[#1877F2] text-white'
                              : 'border-[#CCD0D5]'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSheet('none')}
                    className="w-full h-10 rounded-xl bg-[#1877F2] text-white text-sm font-bold cursor-pointer mt-2"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
