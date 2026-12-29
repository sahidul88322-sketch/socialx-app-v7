import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Check,
  Clock,
  Globe,
  Image as ImageIcon,
  Link2,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Search,
  Send,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PublicUser, ReelOverlayItem } from '../types/socialx';
import {
  isValidCloudinaryVideoUrl,
  uploadImageToCloudinary,
  uploadVideoWithSegmentsToCloudinary,
} from '../lib/cloudinary';
import { createStory } from '../lib/socialxService';
import {
  classifyMediaFile,
  detectMediaTypeFromUrl,
  isValidSafeUrl,
  makeSafeId,
} from '../lib/validation';
import {
  computeVideoFilterCss,
  formatSeconds,
  getOverlayFontClass,
  REEL_FILTERS,
  REEL_STICKERS,
  REEL_TEXT_COLORS,
  REEL_TEXT_FONTS,
} from '../lib/reelEffects';
import {
  encodeStoryMusicConfig,
  findStoryMusicTrack,
  startStoryMusicLoop,
  STORY_STICKER_BADGES,
  type StoryMusicStyle,
} from '../lib/storyMusic';
import { StoryMusicSheet } from './StoryMusicSheet';
import { StoryMusicClipEditor, StoryMusicSticker } from './StoryMusicClipEditor';
import { Avatar } from './Avatar';

export interface BackgroundStoryUploadPayload {
  sourceFile: File | null;
  mediaURL: string;
  mediaType: 'image' | 'video';
  caption: string;
  musicTrack: string;
  volume: number;
  trimStart: number;
  trimEnd: number;
  overlaysJson: string;
  mentions: string[];
  toggleOptionA: boolean;
  toggleOptionB: boolean;
}

interface StoryEditorModalProps {
  open: boolean;
  currentUser: PublicUser | null;
  users: PublicUser[];
  initialFile?: File | null;
  initialUrl?: string;
  onRequireAuth: () => void;
  onClose: () => void;
  onPublished: (storyId: string) => void;
  onStartBackgroundUpload?: (payload: BackgroundStoryUploadPayload) => void;
  onNotify?: (msg: string) => void;
}

type ActiveTool =
  | 'none'
  | 'music'
  | 'music-editor'
  | 'volume'
  | 'stickers'
  | 'text'
  | 'effects'
  | 'trim'
  | 'mention'
  | 'link'
  | 'audience';

export function StoryEditorModal({
  open,
  currentUser,
  users,
  initialFile = null,
  initialUrl = '',
  onRequireAuth,
  onClose,
  onPublished,
  onStartBackgroundUpload,
  onNotify,
}: StoryEditorModalProps) {
  // Media state
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [mediaURL, setMediaURL] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [urlInput, setUrlInput] = useState('');
  const [showUrlBox, setShowUrlBox] = useState(false);

  // Editing tool state
  const [activeTool, setActiveTool] = useState<ActiveTool>('none');
  const [musicTrack, setMusicTrack] = useState<string>('none');
  const [musicStartSec, setMusicStartSec] = useState<number>(0);
  const [musicStyle, setMusicStyle] = useState<StoryMusicStyle>('audio-only');
  const [musicCurrentSec, setMusicCurrentSec] = useState<number>(0);
  const [musicPlaying, setMusicPlaying] = useState<boolean>(false);
  const [musicMenuOpen, setMusicMenuOpen] = useState<boolean>(false);
  const musicBackupRef = useRef<{
    trackId: string;
    startSec: number;
    style: StoryMusicStyle;
  } | null>(null);
  const [filterId, setFilterId] = useState<string>('none');
  const [linkUrlInput, setLinkUrlInput] = useState<string>('');
  const [linkLabelInput, setLinkLabelInput] = useState<string>('');
  const [volume, setVolume] = useState<number>(100);
  const [paused, setPaused] = useState<boolean>(false);

  // Video trim state
  const [duration, setDuration] = useState<number>(0);
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);

  // Overlays (Text & Stickers)
  const [overlays, setOverlays] = useState<ReelOverlayItem[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);

  // Text composer state
  const [editingOverlayId, setEditingOverlayId] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [textColor, setTextColor] = useState('#FFFFFF');
  const [textFont, setTextFont] = useState<NonNullable<ReelOverlayItem['fontFamily']>>('bold');
  const [textBg, setTextBg] = useState<NonNullable<ReelOverlayItem['bgStyle']>>('translucent');
  const [textSize, setTextSize] = useState(26);

  // Mentions state
  const [mentions, setMentions] = useState<string[]>([]);
  const [mentionQuery, setMentionQuery] = useState('');

  // Two separate toggle controls — default strictly OFF
  const [allowRepliesToggle, setAllowRepliesToggle] = useState(false);
  const [allowSharingToggle, setAllowSharingToggle] = useState(false);

  // Optional caption + publish state
  const [caption, setCaption] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stopMusicRef = useRef<(() => void) | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const isVideo = mediaType === 'video';
  const hasMedia = Boolean(mediaURL);
  const activeTrackObj = useMemo(() => findStoryMusicTrack(musicTrack), [musicTrack]);
  const filterCss = useMemo(() => computeVideoFilterCss(filterId), [filterId]);

  // Helper to stop Web Audio preview safely
  function stopMusicPreview() {
    if (stopMusicRef.current) {
      stopMusicRef.current();
      stopMusicRef.current = null;
    }
    setMusicPlaying(false);
  }

  // Cleanup on close/unmount
  function resetAll() {
    stopMusicPreview();
    setMediaURL((prev) => {
      if (prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return '';
    });
    setSourceFile(null);
    setMediaType('image');
    setUrlInput('');
    setShowUrlBox(false);
    setActiveTool('none');
    setMusicTrack('none');
    setMusicStartSec(0);
    setMusicStyle('audio-only');
    setMusicCurrentSec(0);
    musicBackupRef.current = null;
    setMusicMenuOpen(false);
    setFilterId('none');
    setLinkUrlInput('');
    setLinkLabelInput('');
    setVolume(100);
    setPaused(false);
    setDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
    setCurrentTime(0);
    setOverlays([]);
    setSelectedOverlayId(null);
    setEditingOverlayId(null);
    setTextInput('');
    setTextColor('#FFFFFF');
    setTextFont('bold');
    setTextBg('translucent');
    setTextSize(26);
    setMentions([]);
    setMentionQuery('');
    setAllowRepliesToggle(false);
    setAllowSharingToggle(false);
    setCaption('');
    setSubmitting(false);
    setProgress(null);
    setStatusText(null);
    setError(null);
  }

  // Load initial file/url when opened
  useEffect(() => {
    if (!open) {
      stopMusicPreview();
      return;
    }
    if (initialFile) {
      handleApplyFile(initialFile);
    } else if (initialUrl && isValidSafeUrl(initialUrl.trim(), false)) {
      const detected = detectMediaTypeFromUrl(initialUrl.trim());
      setSourceFile(null);
      setMediaURL(initialUrl.trim());
      setMediaType(detected === 'video' ? 'video' : 'image');
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile, initialUrl]);

  // Sync video volume & playback state
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !isVideo || !hasMedia) return;
    el.volume = Math.min(Math.max(volume / 100, 0), 1);
    el.muted = volume <= 0;
    if (paused) el.pause();
    else void el.play().catch(() => {});
  }, [volume, paused, isVideo, hasMedia, mediaURL]);

  // Sync live music preview volume / track change
  useEffect(() => {
    if (!musicPlaying) return;
    if (activeTrackObj.id === 'none') {
      stopMusicPreview();
      return;
    }
    if (stopMusicRef.current) stopMusicRef.current();
    const clipLen = Math.min(15, Math.max(activeTrackObj.durationSec || 15, 1));
    stopMusicRef.current = startStoryMusicLoop(
      activeTrackObj.id,
      Math.max(volume, 25),
      {
        startSec: musicStartSec,
        clipDurationSec: clipLen,
        onProgress: (sec) => setMusicCurrentSec(sec),
      }
    );
    return () => {
      if (stopMusicRef.current) {
        stopMusicRef.current();
        stopMusicRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicTrack, volume, musicPlaying]);

  useEffect(() => {
    return () => {
      stopMusicPreview();
    };
  }, []);

  const mentionCandidates = useMemo(() => {
    const q = mentionQuery.trim().toLowerCase().replace(/^@/, '');
    return users
      .filter((u) => u.uid !== currentUser?.uid)
      .filter((u) => {
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q)
        );
      })
      .slice(0, 20);
  }, [users, mentionQuery, currentUser?.uid]);

  if (!open) return null;

  function handleClose() {
    if (submitting) return;
    resetAll();
    onClose();
  }

  function handleApplyFile(file: File) {
    setError(null);
    const kind = classifyMediaFile(file);
    if (!kind) {
      setError('Please select a valid photo (JPG, PNG, WebP) or video (MP4, WebM, MOV).');
      return;
    }
    const maxBytes = kind === 'video' ? 100 * 1024 * 1024 : 15 * 1024 * 1024;
    if (file.size <= 0) {
      setError('Selected file appears empty. Please try another file.');
      return;
    }
    if (file.size > maxBytes) {
      setError(`File exceeds maximum allowed size (${kind === 'video' ? '100 MB' : '15 MB'}).`);
      return;
    }
    if (mediaURL.startsWith('blob:')) URL.revokeObjectURL(mediaURL);
    const blobUrl = URL.createObjectURL(file);
    setSourceFile(file);
    setMediaURL(blobUrl);
    setMediaType(kind);
    setDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
    setCurrentTime(0);
    setPaused(false);
    setActiveTool('none');
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    handleApplyFile(file);
  }

  function handleUseUrl() {
    setError(null);
    const trimmed = urlInput.trim();
    if (!isValidSafeUrl(trimmed, false)) {
      setError('Please enter a valid HTTPS photo or video URL.');
      return;
    }
    if (mediaURL.startsWith('blob:')) URL.revokeObjectURL(mediaURL);
    const detected = detectMediaTypeFromUrl(trimmed);
    setSourceFile(null);
    setMediaURL(trimmed);
    setMediaType(detected === 'video' ? 'video' : 'image');
    setDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
    setCurrentTime(0);
    setShowUrlBox(false);
    setActiveTool('none');
  }

  // Video metadata & trim looping
  function handleLoadedMetadata() {
    const el = videoRef.current;
    if (!el) return;
    const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
    setDuration(d);
    if (d > 0 && trimEnd <= 0) {
      setTrimStart(0);
      setTrimEnd(Number(Math.min(d, 60).toFixed(1)));
    }
    el.volume = Math.min(Math.max(volume / 100, 0), 1);
    el.muted = volume <= 0;
  }

  function handleTimeUpdate() {
    const el = videoRef.current;
    if (!el) return;
    const t = el.currentTime;
    const end = trimEnd > trimStart ? trimEnd : duration || el.duration || 0;
    if (end > 0 && (t >= end || t < trimStart - 0.15)) {
      el.currentTime = trimStart;
      setCurrentTime(trimStart);
    } else {
      setCurrentTime(t);
    }
  }

  function handleTrimStartChange(val: number) {
    const maxStart = Math.max(0, (trimEnd || duration || 1) - 0.5);
    const next = Math.min(Math.max(val, 0), maxStart);
    setTrimStart(Number(next.toFixed(1)));
    if (videoRef.current) {
      videoRef.current.currentTime = next;
      setCurrentTime(next);
    }
  }

  function handleTrimEndChange(val: number) {
    const total = duration || 60;
    const minEnd = Math.min(total, trimStart + 0.5);
    const next = Math.max(Math.min(val, total), minEnd);
    setTrimEnd(Number(next.toFixed(1)));
    if (videoRef.current && videoRef.current.currentTime > next) {
      videoRef.current.currentTime = trimStart;
      setCurrentTime(trimStart);
    }
  }

  function playMusicFrom(trackId: string, startSec: number) {
    if (trackId === 'none') {
      stopMusicPreview();
      return;
    }
    const found = findStoryMusicTrack(trackId);
    const clipLen = Math.min(15, Math.max(found.durationSec || 15, 1));
    if (stopMusicRef.current) stopMusicRef.current();
    setMusicCurrentSec(startSec);
    stopMusicRef.current = startStoryMusicLoop(trackId, Math.max(volume, 25), {
      startSec,
      clipDurationSec: clipLen,
      onProgress: (sec) => setMusicCurrentSec(sec),
    });
    setMusicPlaying(true);
  }

  // Music selection: tapping any track opens the full-screen waveform clip editor
  function handleSelectTrack(trackId: string, openEditor = false) {
    if (trackId === 'none') {
      setMusicTrack('none');
      setMusicStartSec(0);
      setMusicStyle('audio-only');
      setMusicCurrentSec(0);
      musicBackupRef.current = null;
      stopMusicPreview();
      if (activeTool === 'music-editor') setActiveTool('none');
      return;
    }

    if (openEditor && !musicBackupRef.current) {
      musicBackupRef.current = {
        trackId: activeTrackObj.id,
        startSec: musicStartSec,
        style: musicStyle,
      };
    }

    const isSameTrack = activeTrackObj.id === trackId;
    const nextStart = isSameTrack ? musicStartSec : 0;
    setMusicTrack(trackId);
    setMusicStartSec(nextStart);
    playMusicFrom(trackId, nextStart);
    if (openEditor) {
      setActiveTool('music-editor');
    }
  }

  function handleClipStartChange(nextSec: number, commit = false) {
    setMusicStartSec(nextSec);
    setMusicCurrentSec(nextSec);
    if (commit && activeTrackObj.id !== 'none') {
      playMusicFrom(activeTrackObj.id, nextSec);
    }
  }

  function handleCancelMusicEditor() {
    const backup = musicBackupRef.current;
    musicBackupRef.current = null;
    if (backup) {
      setMusicTrack(backup.trackId);
      setMusicStartSec(backup.startSec);
      setMusicStyle(backup.style);
      if (backup.trackId === 'none') {
        stopMusicPreview();
      } else {
        playMusicFrom(backup.trackId, backup.startSec);
      }
    }
    setActiveTool('none');
  }

  function handleDoneMusicEditor() {
    musicBackupRef.current = null;
    setActiveTool('none');
  }

  function toggleMusicPreview() {
    if (activeTrackObj.id === 'none') return;
    if (musicPlaying) {
      stopMusicPreview();
    } else {
      playMusicFrom(activeTrackObj.id, musicStartSec);
    }
  }

  // Overlays: Add / Edit / Remove / Drag
  function addSticker(content: string) {
    if (overlays.length >= 16) {
      setError('Maximum 16 stickers and text items per story.');
      return;
    }
    const offset = (overlays.length % 5) * 4;
    const item: ReelOverlayItem = {
      id: makeSafeId('stk'),
      kind: 'sticker',
      content,
      x: 50 + (overlays.length % 2 === 0 ? -offset : offset),
      y: 42 + offset,
      size: content.length > 2 ? 22 : 44,
    };
    setOverlays((prev) => [...prev, item]);
    setSelectedOverlayId(item.id);
    setActiveTool('none');
  }

  function openNewText() {
    setEditingOverlayId(null);
    setTextInput('');
    setTextColor('#FFFFFF');
    setTextFont('bold');
    setTextBg('translucent');
    setTextSize(26);
    setActiveTool('text');
  }

  function openEditText(item: ReelOverlayItem) {
    setEditingOverlayId(item.id);
    setTextInput(item.content);
    setTextColor(item.color || '#FFFFFF');
    setTextFont(item.fontFamily || 'bold');
    setTextBg(item.bgStyle || 'translucent');
    setTextSize(item.size || 26);
    setActiveTool('text');
  }

  function saveTextOverlay() {
    const clean = textInput.trim().slice(0, 120);
    if (!clean) {
      setActiveTool('none');
      return;
    }
    if (editingOverlayId) {
      setOverlays((prev) =>
        prev.map((o) =>
          o.id === editingOverlayId
            ? {
                ...o,
                content: clean,
                color: textColor,
                fontFamily: textFont,
                bgStyle: textBg,
                size: textSize,
              }
            : o
        )
      );
      setSelectedOverlayId(editingOverlayId);
    } else {
      if (overlays.length >= 16) {
        setError('Maximum 16 stickers and text items per story.');
        return;
      }
      const item: ReelOverlayItem = {
        id: makeSafeId('txt'),
        kind: 'text',
        content: clean,
        x: 50,
        y: 35 + ((overlays.length % 4) * 6),
        color: textColor,
        fontFamily: textFont,
        bgStyle: textBg,
        size: textSize,
      };
      setOverlays((prev) => [...prev, item]);
      setSelectedOverlayId(item.id);
    }
    setTextInput('');
    setEditingOverlayId(null);
    setActiveTool('none');
  }

  function removeOverlay(id: string) {
    setOverlays((prev) => prev.filter((o) => o.id !== id));
    if (selectedOverlayId === id) setSelectedOverlayId(null);
  }

  function handleOverlayPointerDown(
    e: React.PointerEvent<HTMLDivElement>,
    item: ReelOverlayItem
  ) {
    e.stopPropagation();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setSelectedOverlayId(item.id);
    dragRef.current = {
      id: item.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
    };
  }

  function handleOverlayPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dxPct = ((e.clientX - dragRef.current.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - dragRef.current.startY) / rect.height) * 100;
    const targetId = dragRef.current.id;
    const nextX = Math.min(Math.max(dragRef.current.origX + dxPct, 8), 92);
    const nextY = Math.min(Math.max(dragRef.current.origY + dyPct, 10), 88);
    setOverlays((prev) =>
      prev.map((o) => (o.id === targetId ? { ...o, x: nextX, y: nextY } : o))
    );
  }

  function handleOverlayPointerUp() {
    dragRef.current = null;
  }

  // Mentions
  function toggleMention(username: string) {
    const clean = username.replace(/^@+/, '').trim();
    if (!clean) return;
    setMentions((prev) => {
      if (prev.includes(clean)) return prev.filter((u) => u !== clean);
      if (prev.length >= 10) {
        setError('You can mention up to 10 people in a story.');
        return prev;
      }
      return [...prev, clean];
    });
  }

  // Share / Publish story to Cloudinary + Firebase Firestore
  async function handleShare() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!hasMedia) {
      setError('Select a photo or video first.');
      return;
    }
    if (!sourceFile && !isValidSafeUrl(mediaURL, false)) {
      setError('Invalid HTTPS media URL.');
      return;
    }

    const safeOverlays = overlays.map((o) => ({
      ...o,
      x: Number(o.x.toFixed(1)),
      y: Number(o.y.toFixed(1)),
    }));
    let overlaysJson = '';
    if (safeOverlays.length > 0) {
      const serialized = JSON.stringify(safeOverlays);
      overlaysJson = serialized.length <= 4000 ? serialized : '';
    }

    const payload: BackgroundStoryUploadPayload = {
      sourceFile,
      mediaURL,
      mediaType,
      caption: caption.trim(),
      musicTrack:
        activeTrackObj.id !== 'none'
          ? encodeStoryMusicConfig(activeTrackObj.id, musicStartSec, musicStyle)
          : '',
      volume,
      trimStart: isVideo ? trimStart : 0,
      trimEnd: isVideo && trimEnd > trimStart ? trimEnd : 0,
      overlaysJson,
      mentions: [...mentions],
      toggleOptionA: allowRepliesToggle,
      toggleOptionB: allowSharingToggle,
    };

    stopMusicPreview();

    // Background mode: close editor right away and show loading ring on the profile icon
    if (onStartBackgroundUpload) {
      resetAll();
      onClose();
      onStartBackgroundUpload(payload);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      let finalMediaUrl = mediaURL;
      if (sourceFile) {
        setStatusText(isVideo ? 'Uploading video...' : 'Uploading photo...');
        setProgress(5);
        if (isVideo) {
          const storyVideoId = makeSafeId('story');
          const segmented = await uploadVideoWithSegmentsToCloudinary(sourceFile, {
            videoId: storyVideoId,
            onProgress: (p, stage) => {
              setProgress(p);
              if (stage) setStatusText(stage);
            },
          });
          if (!isValidCloudinaryVideoUrl(segmented.original.secure_url)) {
            throw new Error('Cloudinary returned an invalid video URL. Story was not published.');
          }
          finalMediaUrl = segmented.original.secure_url;
        } else {
          const uploaded = await uploadImageToCloudinary(sourceFile, (p) => setProgress(p));
          finalMediaUrl = uploaded.secure_url;
        }
      } else if (!isValidSafeUrl(finalMediaUrl, false)) {
        throw new Error('Invalid HTTPS media URL.');
      }

      setStatusText('Sharing to your story...');
      setProgress(100);

      const safeOverlays = overlays.map((o) => ({
        ...o,
        x: Number(o.x.toFixed(1)),
        y: Number(o.y.toFixed(1)),
      }));
      let overlaysJson = '';
      if (safeOverlays.length > 0) {
        const serialized = JSON.stringify(safeOverlays);
        overlaysJson = serialized.length <= 4000 ? serialized : '';
      }

      const storyId = await createStory(currentUser, {
        mediaURL: finalMediaUrl,
        mediaType,
        caption: caption.trim(),
        musicTrack:
          activeTrackObj.id !== 'none'
            ? encodeStoryMusicConfig(activeTrackObj.id, musicStartSec, musicStyle)
            : '',
        volume,
        trimStart: isVideo ? trimStart : 0,
        trimEnd: isVideo && trimEnd > trimStart ? trimEnd : 0,
        overlaysJson,
        mentions,
        toggleOptionA: allowRepliesToggle,
        toggleOptionB: allowSharingToggle,
      });

      resetAll();
      onPublished(storyId);
      onNotify?.('Story shared! Visible for 24 hours.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish story. Please try again.');
    } finally {
      setSubmitting(false);
      setProgress(null);
      setStatusText(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create story"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Full-screen on Android mobile, sleek 9:16 phone frame on desktop */}
      <div className="relative w-full h-full sm:w-[430px] sm:h-[min(90vh,820px)] sm:rounded-3xl overflow-hidden bg-slate-950 text-white flex flex-col shadow-2xl">
        {/* ==================== PICK MEDIA SCREEN ==================== */}
        {!hasMedia ? (
          <div className="flex flex-col h-full bg-[#F0F2F5] text-slate-900">
            <div className="flex items-center justify-between px-4 py-3.5 bg-white border-b border-slate-200">
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close create story"
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-800" />
              </button>
              <h2 className="text-base font-bold text-slate-900">Create story</h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
                <Clock className="w-3 h-3" /> 24h
              </span>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center p-6 gap-5">
              <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-sm border border-slate-200 text-center space-y-4">
                <div className="mx-auto w-16 h-16 rounded-2xl bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center">
                  <ImageIcon className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-slate-900">
                    Share a photo or video
                  </h3>
                  <p className="text-sm text-slate-500">
                    After selecting media, you can add music, stickers, text, mentions, trim video, and more.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3.5 px-5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  Select photo or video
                </button>

                <button
                  type="button"
                  onClick={() => setShowUrlBox((v) => !v)}
                  className="w-full py-2.5 px-4 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {showUrlBox ? 'Hide HTTPS URL input' : 'Use HTTPS photo or video URL'}
                </button>

                {showUrlBox && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://example.com/story.jpg"
                      className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                    />
                    <button
                      type="button"
                      onClick={handleUseUrl}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Open
                    </button>
                  </div>
                )}

                {error && (
                  <p className="text-xs font-medium text-red-600 bg-red-50 rounded-xl px-3 py-2">
                    {error}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Globe className="w-3.5 h-3.5" />
                <span>Stories are Public and automatically expire after 24 hours.</span>
              </div>
            </div>
          </div>
        ) : (
          /* ==================== FULL-SCREEN STORY EDITOR ==================== */
          <div className="relative flex-1 flex flex-col overflow-hidden bg-black">
            {/* Editable Preview Stage */}
            <div
              ref={stageRef}
              onClick={() => {
                setSelectedOverlayId(null);
                if (activeTool === 'none' && isVideo) setPaused((p) => !p);
              }}
              className="relative flex-1 overflow-hidden select-none touch-none"
            >
              {isVideo ? (
                <video
                  ref={videoRef}
                  src={mediaURL}
                  autoPlay
                  loop
                  playsInline
                  muted={volume <= 0}
                  onLoadedMetadata={handleLoadedMetadata}
                  onTimeUpdate={handleTimeUpdate}
                  style={filterCss ? { filter: filterCss } : undefined}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <img
                  src={mediaURL}
                  alt="Story preview"
                  referrerPolicy="no-referrer"
                  style={filterCss ? { filter: filterCss } : undefined}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}

              {/* Subtle top/bottom scrims for legibility */}
              <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 via-black/25 to-transparent pointer-events-none" />
              <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 via-black/35 to-transparent pointer-events-none" />

              {/* Top Bar */}
              <div
                className="relative z-20 flex items-center justify-between px-3.5 pt-3.5 gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Close editor"
                    className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-5 h-5 text-white" />
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-3 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Change
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {isVideo && (
                    <button
                      type="button"
                      onClick={() => setPaused((p) => !p)}
                      aria-label={paused ? 'Play video' : 'Pause video'}
                      className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center cursor-pointer"
                    >
                      {paused ? (
                        <Play className="w-4 h-4 fill-white text-white" />
                      ) : (
                        <Pause className="w-4 h-4 fill-white text-white" />
                      )}
                    </button>
                  )}
                  <span className="h-9 px-3 rounded-full bg-black/45 backdrop-blur-xs text-[11px] font-semibold text-white/95 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" /> 24h
                  </span>
                </div>
              </div>

              {/* Selected Music Pill (Top Bar) with Thumbnail, Equalizer Bars, Clear (X), and Three-Dot Menu */}
              {activeTrackObj.id !== 'none' && (
                <div
                  className="relative z-25 flex justify-center mt-2.5 px-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="relative inline-flex items-center gap-2 rounded-full bg-black/65 backdrop-blur-md pl-1.5 pr-2 py-1.5 border border-white/20 shadow-lg max-w-full">
                    {/* Thumbnail Cover + Play/Pause Tap */}
                    <button
                      type="button"
                      onClick={toggleMusicPreview}
                      aria-label={musicPlaying ? 'Pause music' : 'Play music'}
                      className={`relative w-8 h-8 rounded-full bg-gradient-to-br ${activeTrackObj.coverGradient} text-white flex items-center justify-center cursor-pointer shrink-0 shadow-xs overflow-hidden`}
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

                    {/* Title & Artist (tap to open clip trimmer & sticker editor) */}
                    <button
                      type="button"
                      onClick={() => {
                        musicBackupRef.current = {
                          trackId: activeTrackObj.id,
                          startSec: musicStartSec,
                          style: musicStyle,
                        };
                        setActiveTool('music-editor');
                      }}
                      className="text-left min-w-0 max-w-[145px] cursor-pointer"
                    >
                      <p className="text-xs font-bold text-white leading-tight truncate flex items-center gap-1">
                        <span className="truncate">{activeTrackObj.title}</span>
                      </p>
                      <p className="text-[10px] text-white/75 leading-tight truncate">
                        {activeTrackObj.artist}
                      </p>
                    </button>

                    {/* Animated Equalizer Badge when playing */}
                    {musicPlaying && (
                      <div className="flex items-end gap-[2px] h-3 px-1 shrink-0" aria-label="Playing">
                        <span className="w-[2px] h-2 bg-[#60A5FA] rounded-full animate-pulse" />
                        <span className="w-[2px] h-3 bg-[#60A5FA] rounded-full animate-bounce" />
                        <span className="w-[2px] h-1.5 bg-[#60A5FA] rounded-full animate-pulse" />
                      </div>
                    )}

                    {/* Three-dot Menu */}
                    <button
                      type="button"
                      onClick={() => setMusicMenuOpen((v) => !v)}
                      aria-label="Music options"
                      className="w-6 h-6 rounded-full hover:bg-white/15 text-white/90 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>

                    {/* Clear (X) Button */}
                    <button
                      type="button"
                      onClick={() => {
                        setMusicMenuOpen(false);
                        handleSelectTrack('none');
                      }}
                      aria-label="Remove music track"
                      className="w-6 h-6 rounded-full bg-white/15 hover:bg-red-500/80 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>

                    {musicMenuOpen && (
                      <div className="absolute right-0 top-12 z-40 w-44 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-white/15 shadow-2xl py-1.5 text-left">
                        <button
                          type="button"
                          onClick={() => {
                            setMusicMenuOpen(false);
                            setActiveTool('music');
                          }}
                          className="w-full px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                        >
                          <Music2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                          Change track
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMusicMenuOpen(false);
                            musicBackupRef.current = {
                              trackId: activeTrackObj.id,
                              startSec: musicStartSec,
                              style: musicStyle,
                            };
                            setActiveTool('music-editor');
                          }}
                          className="w-full px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                        >
                          <Scissors className="w-3.5 h-3.5 text-[#60A5FA]" />
                          Trim audio
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMusicMenuOpen(false);
                            setActiveTool('volume');
                          }}
                          className="w-full px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                          Adjust volume
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMusicMenuOpen(false);
                            handleSelectTrack('none');
                          }}
                          className="w-full px-3.5 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/15 flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove track
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Right-Side Vertical Facebook-Style Editing Toolbar */}
              <div
                className="absolute right-3 top-20 z-20 flex flex-col items-center gap-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                <ToolbarButton
                  icon={<Music2 className="w-5 h-5" />}
                  label="Music"
                  active={activeTool === 'music' || activeTrackObj.id !== 'none'}
                  onClick={() => setActiveTool(activeTool === 'music' ? 'none' : 'music')}
                />
                <ToolbarButton
                  icon={volume <= 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                  label="Volume"
                  active={activeTool === 'volume' || volume !== 100}
                  onClick={() => setActiveTool(activeTool === 'volume' ? 'none' : 'volume')}
                />
                <ToolbarButton
                  icon={<Smile className="w-5 h-5" />}
                  label="Stickers"
                  active={activeTool === 'stickers'}
                  onClick={() => setActiveTool(activeTool === 'stickers' ? 'none' : 'stickers')}
                />
                <ToolbarButton
                  icon={<Type className="w-5 h-5" />}
                  label="Text"
                  active={activeTool === 'text'}
                  onClick={() => (activeTool === 'text' ? setActiveTool('none') : openNewText())}
                />
                <ToolbarButton
                  icon={<Scissors className="w-5 h-5" />}
                  label="Trim"
                  active={activeTool === 'trim' || (isVideo && (trimStart > 0 || (duration > 0 && trimEnd < duration - 0.1)))}
                  onClick={() => setActiveTool(activeTool === 'trim' ? 'none' : 'trim')}
                />
                <ToolbarButton
                  icon={<AtSign className="w-5 h-5" />}
                  label="Mention"
                  badge={mentions.length > 0 ? String(mentions.length) : undefined}
                  active={activeTool === 'mention' || mentions.length > 0}
                  onClick={() => setActiveTool(activeTool === 'mention' ? 'none' : 'mention')}
                />
              </div>

              {/* Live Music Sticker on Story Preview (when visible style is selected) */}
              {activeTrackObj.id !== 'none' &&
                musicStyle !== 'audio-only' &&
                activeTool !== 'music-editor' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      musicBackupRef.current = {
                        trackId: activeTrackObj.id,
                        startSec: musicStartSec,
                        style: musicStyle,
                      };
                      setActiveTool('music-editor');
                    }}
                    aria-label="Edit music clip and sticker"
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-15 cursor-pointer"
                  >
                    <StoryMusicSticker
                      track={activeTrackObj}
                      style={musicStyle}
                      playing={musicPlaying}
                    />
                  </button>
                )}

              {/* Draggable Text & Sticker Overlays */}
              {overlays.map((item) => {
                const isSelected = selectedOverlayId === item.id;
                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => handleOverlayPointerDown(e, item)}
                    onPointerMove={handleOverlayPointerMove}
                    onPointerUp={handleOverlayPointerUp}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (item.kind === 'text') openEditText(item);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedOverlayId(item.id);
                    }}
                    style={{
                      left: `${item.x}%`,
                      top: `${item.y}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute z-15 cursor-grab active:cursor-grabbing ${
                      isSelected ? 'ring-2 ring-white/90 rounded-xl' : ''
                    }`}
                  >
                    {isSelected && (
                      <div className="absolute -top-8 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-black/75 rounded-full px-1.5 py-1 shadow-lg">
                        {item.kind === 'text' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditText(item);
                            }}
                            aria-label="Edit text"
                            className="px-2 py-0.5 text-[10px] font-semibold text-white hover:text-[#60A5FA] cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeOverlay(item.id);
                          }}
                          aria-label="Remove item"
                          className="p-0.5 text-red-400 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {item.kind === 'sticker' ? (
                      item.content.length > 2 && STORY_STICKER_BADGES.includes(item.content) ? (
                        <span className="inline-block px-3.5 py-1.5 rounded-xl bg-[#1877F2] text-white font-black tracking-wider text-base shadow-lg border-2 border-white">
                          {item.content}
                        </span>
                      ) : (
                        <span
                          className="block leading-none drop-shadow-lg"
                          style={{ fontSize: `${item.size || 44}px` }}
                        >
                          {item.content}
                        </span>
                      )
                    ) : (
                      <span
                        className={`inline-block px-3 py-1.5 rounded-xl max-w-[260px] text-center break-words leading-snug shadow-md ${getOverlayFontClass(
                          item.fontFamily
                        )} ${
                          item.bgStyle === 'solid'
                            ? 'bg-slate-900'
                            : item.bgStyle === 'translucent'
                              ? 'bg-black/55 backdrop-blur-xs'
                              : ''
                        }`}
                        style={{
                          color: item.color || '#FFFFFF',
                          fontSize: `${item.size || 26}px`,
                        }}
                      >
                        {item.content}
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Mentioned Users Pills on Preview */}
              {mentions.length > 0 && (
                <div
                  className="absolute bottom-3 left-3 right-16 z-15 flex flex-wrap gap-1.5 pointer-events-none"
                >
                  {mentions.map((handle) => (
                    <span
                      key={handle}
                      className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full bg-white/95 text-[#1877F2] text-xs font-bold shadow-sm"
                    >
                      @{handle}
                    </span>
                  ))}
                </div>
              )}

              {/* Upload Progress Overlay */}
              {submitting && (
                <div className="absolute inset-0 z-40 bg-black/75 backdrop-blur-xs flex flex-col items-center justify-center p-6 gap-3 text-center">
                  <div className="w-12 h-12 rounded-full border-4 border-white/20 border-t-[#1877F2] animate-spin" />
                  <p className="text-sm font-bold text-white">
                    {statusText || 'Publishing story...'}
                  </p>
                  {progress !== null && (
                    <div className="w-56 h-2 rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full bg-[#1877F2] transition-all duration-150"
                        style={{ width: `${Math.min(progress, 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ==================== MODERN ADD MUSIC SHEET ==================== */}
            {activeTool === 'music' && (
              <StoryMusicSheet
                selectedTrackId={activeTrackObj.id}
                isPlaying={musicPlaying}
                onSelectTrack={(trackId) => handleSelectTrack(trackId, trackId !== 'none')}
                onTogglePlay={(trackId) => {
                  if (activeTrackObj.id !== trackId) handleSelectTrack(trackId, false);
                  else toggleMusicPreview();
                }}
                onRemoveTrack={() => handleSelectTrack('none')}
                onDone={() => setActiveTool('none')}
              />
            )}

            {/* ==================== FULL-SCREEN MUSIC CLIP EDITOR ==================== */}
            {activeTool === 'music-editor' && activeTrackObj.id !== 'none' && (
              <StoryMusicClipEditor
                track={activeTrackObj}
                startSec={musicStartSec}
                currentSec={musicCurrentSec}
                style={musicStyle}
                isPlaying={musicPlaying}
                onStartSecChange={handleClipStartChange}
                onStyleChange={(nextStyle) => setMusicStyle(nextStyle)}
                onTogglePlay={toggleMusicPreview}
                onRestartClip={() => playMusicFrom(activeTrackObj.id, musicStartSec)}
                onChangeTrack={() => setActiveTool('music')}
                onRemoveTrack={() => handleSelectTrack('none')}
                onCancel={handleCancelMusicEditor}
                onDone={handleDoneMusicEditor}
              />
            )}

            {/* ==================== OTHER TOOL BOTTOM SHEETS ==================== */}
            {activeTool !== 'none' && activeTool !== 'music' && activeTool !== 'music-editor' && (
              <div
                className="relative z-30 bg-white text-slate-900 rounded-t-3xl px-4 pt-3 pb-4 max-h-[48%] overflow-y-auto shadow-2xl border-t border-slate-200"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mb-3" />

                {/* VOLUME SHEET */}
                {activeTool === 'volume' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Volume2 className="w-4 h-4 text-[#1877F2]" /> Volume
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTool('none')}
                        className="text-xs font-semibold text-[#1877F2] cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                    <div className="bg-slate-50 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span>{isVideo ? 'Video volume' : 'Music preview volume'}</span>
                        <span className="text-[#1877F2] font-bold">{volume}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={volume}
                        onChange={(e) => setVolume(Number(e.target.value))}
                        aria-label="Volume level"
                        className="w-full accent-[#1877F2] cursor-pointer"
                      />
                      <div className="flex items-center gap-2">
                        {[
                          { label: 'Mute', val: 0 },
                          { label: '50%', val: 50 },
                          { label: '100%', val: 100 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setVolume(preset.val)}
                            className={`flex-1 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                              volume === preset.val
                                ? 'bg-[#1877F2] text-white'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* STICKERS SHEET */}
                {activeTool === 'stickers' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Smile className="w-4 h-4 text-[#1877F2]" /> Stickers
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTool('none')}
                        className="text-xs font-semibold text-[#1877F2] cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {STORY_STICKER_BADGES.map((badge) => (
                        <button
                          key={badge}
                          type="button"
                          onClick={() => addSticker(badge)}
                          className="px-3 py-1.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-black tracking-wide cursor-pointer"
                        >
                          {badge}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-6 gap-2 pt-1">
                      {REEL_STICKERS.filter((s) => s !== 'NEW').map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => addSticker(emoji)}
                          className="h-11 rounded-xl bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-2xl cursor-pointer transition-transform active:scale-95"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500 text-center">
                      Tip: Drag stickers anywhere on your story. Tap to remove.
                    </p>
                  </div>
                )}

                {/* TEXT SHEET */}
                {activeTool === 'text' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Type className="w-4 h-4 text-[#1877F2]" />
                        {editingOverlayId ? 'Edit text' : 'Add text'}
                      </h3>
                      <button
                        type="button"
                        onClick={saveTextOverlay}
                        className="px-3.5 py-1 rounded-full bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={120}
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder="Write something on your story..."
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2] resize-none"
                    />
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {REEL_TEXT_FONTS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setTextFont(f.id)}
                          className={`px-3 py-1.5 rounded-full text-xs shrink-0 cursor-pointer border ${
                            textFont === f.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          } ${f.cssClass}`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        {REEL_TEXT_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setTextColor(c)}
                            aria-label={`Color ${c}`}
                            className={`w-6 h-6 rounded-full border cursor-pointer ${
                              textColor === c
                                ? 'ring-2 ring-[#1877F2] ring-offset-1 border-white'
                                : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1 bg-slate-100 rounded-full p-0.5">
                        {(['none', 'translucent', 'solid'] as const).map((bg) => (
                          <button
                            key={bg}
                            type="button"
                            onClick={() => setTextBg(bg)}
                            className={`px-2 py-1 rounded-full text-[10px] font-semibold capitalize cursor-pointer ${
                              textBg === bg ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                            }`}
                          >
                            {bg === 'translucent' ? 'Blur' : bg}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-semibold text-slate-500 shrink-0">Size</span>
                      <input
                        type="range"
                        min={16}
                        max={48}
                        value={textSize}
                        onChange={(e) => setTextSize(Number(e.target.value))}
                        className="flex-1 accent-[#1877F2]"
                      />
                      <span className="text-xs font-bold text-slate-700 w-7 text-right">{textSize}</span>
                    </div>
                  </div>
                )}

                {/* TRIM SHEET */}
                {activeTool === 'trim' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Scissors className="w-4 h-4 text-[#1877F2]" /> Trim video
                      </h3>
                      <div className="flex items-center gap-3">
                        {isVideo && duration > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setTrimStart(0);
                              setTrimEnd(Number(duration.toFixed(1)));
                            }}
                            className="text-xs font-semibold text-slate-500 flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" /> Reset
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTool('none')}
                          className="text-xs font-semibold text-[#1877F2] cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </div>

                    {!isVideo ? (
                      <div className="bg-slate-50 rounded-2xl p-4 text-center text-xs text-slate-600">
                        Trim is available when a video is selected. Tap <strong>Change</strong> to pick a video.
                      </div>
                    ) : (
                      <div className="bg-slate-50 rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                          <span>Start: {formatSeconds(trimStart)}</span>
                          <span className="text-[#1877F2]">
                            Clip: {formatSeconds(Math.max(0, (trimEnd || duration) - trimStart))}
                          </span>
                          <span>End: {formatSeconds(trimEnd || duration)}</span>
                        </div>

                        <div className="space-y-2">
                          <label className="block text-[11px] font-medium text-slate-500">
                            Start time ({formatSeconds(trimStart)})
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(duration || 1, 1)}
                            step={0.1}
                            value={trimStart}
                            onChange={(e) => handleTrimStartChange(Number(e.target.value))}
                            className="w-full accent-[#1877F2]"
                          />
                          <label className="block text-[11px] font-medium text-slate-500">
                            End time ({formatSeconds(trimEnd || duration)})
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(duration || 1, 1)}
                            step={0.1}
                            value={trimEnd || duration || 1}
                            onChange={(e) => handleTrimEndChange(Number(e.target.value))}
                            className="w-full accent-[#1877F2]"
                          />
                        </div>

                        <div className="text-[11px] text-slate-500 flex items-center justify-between">
                          <span>Playing: {formatSeconds(currentTime)}</span>
                          <span>Total: {formatSeconds(duration)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* MENTION SHEET */}
                {activeTool === 'mention' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <AtSign className="w-4 h-4 text-[#1877F2]" /> Mention people
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTool('none')}
                        className="text-xs font-semibold text-[#1877F2] cursor-pointer"
                      >
                        Done
                      </button>
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={mentionQuery}
                        onChange={(e) => setMentionQuery(e.target.value)}
                        placeholder="Search SocialX users..."
                        className="w-full pl-9 pr-3 py-2 rounded-full bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                      />
                    </div>

                    {mentions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {mentions.map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => toggleMention(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E7F3FF] text-[#1877F2] text-xs font-semibold cursor-pointer"
                          >
                            @{u} <X className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="space-y-1 max-h-40 overflow-y-auto">
                      {mentionCandidates.length === 0 ? (
                        <p className="text-xs text-slate-500 text-center py-4">
                          No matching users found.
                        </p>
                      ) : (
                        mentionCandidates.map((u) => {
                          const selected = mentions.includes(u.username);
                          return (
                            <button
                              key={u.uid}
                              type="button"
                              onClick={() => toggleMention(u.username)}
                              className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                                selected ? 'bg-[#E7F3FF]' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                                <div className="min-w-0 text-left">
                                  <p className="text-sm font-semibold text-slate-900 truncate">
                                    {u.displayName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    @{u.username}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                                  selected
                                    ? 'bg-[#1877F2] text-white'
                                    : 'border border-slate-300 text-transparent'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* EFFECTS SHEET */}
                {activeTool === 'effects' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-[#1877F2]" /> Effects & Filters
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTool('none')}
                        className="text-xs font-semibold text-[#1877F2] cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                    <div className="flex gap-2.5 overflow-x-auto pb-1">
                      {REEL_FILTERS.map((preset) => {
                        const selected = filterId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setFilterId(preset.id)}
                            className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <div
                              className={`w-16 h-20 rounded-xl overflow-hidden border-2 transition-colors ${
                                selected ? 'border-[#1877F2] shadow-sm' : 'border-slate-200'
                              }`}
                            >
                              {isVideo ? (
                                <div
                                  className="w-full h-full bg-gradient-to-br from-sky-500 via-indigo-500 to-rose-500"
                                  style={preset.css ? { filter: preset.css } : undefined}
                                />
                              ) : (
                                <img
                                  src={mediaURL}
                                  alt={preset.label}
                                  referrerPolicy="no-referrer"
                                  style={preset.css ? { filter: preset.css } : undefined}
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </div>
                            <span
                              className={`text-[11px] font-semibold ${
                                selected ? 'text-[#1877F2]' : 'text-slate-600'
                              }`}
                            >
                              {preset.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* LINK STICKER SHEET */}
                {activeTool === 'link' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Link2 className="w-4 h-4 text-[#1877F2]" /> Add Link
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTool('none')}
                        className="text-xs font-semibold text-slate-500 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="space-y-2.5">
                      <input
                        type="url"
                        value={linkUrlInput}
                        onChange={(e) => setLinkUrlInput(e.target.value)}
                        placeholder="https://example.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                      />
                      <input
                        type="text"
                        maxLength={40}
                        value={linkLabelInput}
                        onChange={(e) => setLinkLabelInput(e.target.value)}
                        placeholder="Sticker label (optional, e.g. Learn more)"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const raw = linkUrlInput.trim();
                          if (!isValidSafeUrl(raw, false)) {
                            setError('Enter a valid HTTPS link URL (starting with https://).');
                            return;
                          }
                          setError(null);
                          const display =
                            linkLabelInput.trim() ||
                            raw.replace(/^https?:\/\/(www\.)?/, '').slice(0, 32);
                          const item: ReelOverlayItem = {
                            id: makeSafeId('lnk'),
                            kind: 'text',
                            content: `🔗 ${display}`,
                            x: 50,
                            y: 72,
                            color: '#1877F2',
                            fontFamily: 'bold',
                            bgStyle: 'solid',
                            size: 18,
                          };
                          setOverlays((prev) => [...prev, item]);
                          setSelectedOverlayId(item.id);
                          setLinkUrlInput('');
                          setLinkLabelInput('');
                          setActiveTool('none');
                        }}
                        className="w-full py-2.5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-sm font-bold cursor-pointer"
                      >
                        Add link sticker
                      </button>
                    </div>
                  </div>
                )}

                {/* AUDIENCE INFO SHEET */}
                {activeTool === 'audience' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Globe className="w-4 h-4 text-[#1877F2]" /> Story audience
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTool('none')}
                        className="text-xs font-semibold text-[#1877F2] cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                    <div className="bg-[#E7F3FF] border border-[#1877F2]/25 rounded-2xl p-3.5 flex items-start gap-3">
                      <div className="w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                        <Globe className="w-4 h-4" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-bold text-slate-900">Public</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Anyone on SocialX can see your story for 24 hours.
                        </p>
                      </div>
                      <Check className="w-4 h-4 text-[#1877F2] shrink-0 mt-1" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">
                        Optional caption
                      </label>
                      <input
                        type="text"
                        maxLength={240}
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        placeholder="Add a short caption..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==================== BOTTOM DOCK (2 TOGGLES + AUDIENCE + SHARE) ==================== */}
            <div className="relative z-20 bg-slate-950 border-t border-white/10 px-3.5 pt-2.5 pb-4 space-y-2.5">
              {error && (
                <div className="text-xs text-red-200 bg-red-600/30 border border-red-400/40 rounded-xl px-3 py-1.5">
                  {error}
                </div>
              )}

              {/* Quick Audio Trim / Delete Bar when a track is selected */}
              {activeTrackObj.id !== 'none' && activeTool === 'none' && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/8 border border-white/10">
                  <span className="text-[11px] font-semibold text-white/90 truncate flex items-center gap-1.5">
                    <Music2 className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                    <span className="truncate">{activeTrackObj.title}</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        musicBackupRef.current = {
                          trackId: activeTrackObj.id,
                          startSec: musicStartSec,
                          style: musicStyle,
                        };
                        setActiveTool('music-editor');
                      }}
                      className="px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/20 text-[10px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Scissors className="w-3 h-3" />
                      Trim
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTrack('none')}
                      aria-label="Delete selected audio"
                      className="px-2.5 py-1 rounded-full bg-red-500/20 hover:bg-red-500/35 text-[10px] font-semibold text-red-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete
                    </button>
                  </div>
                </div>
              )}

              {/* Bottom Editing Toolbar: Music, Stickers, Text, Effects, Mention, Link */}
              <div className="grid grid-cols-6 gap-1">
                <BottomToolPill
                  icon={<Music2 className="w-4 h-4" />}
                  label="Music"
                  active={activeTool === 'music' || activeTrackObj.id !== 'none'}
                  onClick={() => setActiveTool(activeTool === 'music' ? 'none' : 'music')}
                />
                <BottomToolPill
                  icon={<Smile className="w-4 h-4" />}
                  label="Stickers"
                  active={activeTool === 'stickers'}
                  onClick={() => setActiveTool(activeTool === 'stickers' ? 'none' : 'stickers')}
                />
                <BottomToolPill
                  icon={<Type className="w-4 h-4" />}
                  label="Text"
                  active={activeTool === 'text'}
                  onClick={() => (activeTool === 'text' ? setActiveTool('none') : openNewText())}
                />
                <BottomToolPill
                  icon={<Sparkles className="w-4 h-4" />}
                  label="Effects"
                  active={activeTool === 'effects' || filterId !== 'none'}
                  onClick={() => setActiveTool(activeTool === 'effects' ? 'none' : 'effects')}
                />
                <BottomToolPill
                  icon={<AtSign className="w-4 h-4" />}
                  label="Mention"
                  active={activeTool === 'mention' || mentions.length > 0}
                  onClick={() => setActiveTool(activeTool === 'mention' ? 'none' : 'mention')}
                />
                <BottomToolPill
                  icon={<Link2 className="w-4 h-4" />}
                  label="Link"
                  active={activeTool === 'link'}
                  onClick={() => setActiveTool(activeTool === 'link' ? 'none' : 'link')}
                />
              </div>

              {/* Two separate toggle controls — default strictly OFF */}
              <div className="grid grid-cols-2 gap-2">
                <ToggleSwitchRow
                  label="Allow replies"
                  checked={allowRepliesToggle}
                  onChange={() => setAllowRepliesToggle((v) => !v)}
                />
                <ToggleSwitchRow
                  label="Allow sharing"
                  checked={allowSharingToggle}
                  onChange={() => setAllowSharingToggle((v) => !v)}
                />
              </div>

              {/* Audience: Public + Share button */}
              <div className="flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTool(activeTool === 'audience' ? 'none' : 'audience')}
                  className="h-11 px-4 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Globe className="w-4 h-4 text-[#60A5FA]" />
                  <span>Public</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleShare()}
                  className="flex-1 h-11 px-5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Sharing...' : 'Share'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ToolbarButton({
  icon,
  label,
  active,
  badge,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-0.5 cursor-pointer group"
      aria-label={label}
    >
      <span
        className={`relative w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-xs transition-colors ${
          active
            ? 'bg-[#1877F2] text-white shadow-md'
            : 'bg-black/45 text-white group-hover:bg-black/65'
        }`}
      >
        {icon}
        {badge && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {badge}
          </span>
        )}
      </span>
      <span className="text-[10px] font-semibold text-white drop-shadow-xs">{label}</span>
    </button>
  );
}

function BottomToolPill({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl transition-colors cursor-pointer ${
        active
          ? 'bg-[#1877F2]/25 text-[#60A5FA] border border-[#1877F2]/40'
          : 'bg-white/6 hover:bg-white/12 text-white/85 border border-transparent'
      }`}
    >
      {icon}
      <span className="text-[10px] font-semibold leading-none truncate max-w-full">
        {label}
      </span>
    </button>
  );
}

function ToggleSwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/8 hover:bg-white/12 transition-colors cursor-pointer"
    >
      <span className="text-[11px] font-semibold text-white/90 truncate">{label}</span>
      <span
        className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${
          checked ? 'bg-[#1877F2]' : 'bg-white/25'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
