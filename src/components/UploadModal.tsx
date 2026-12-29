import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Film,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Link2,
  Lock,
  MapPin,
  Music2,
  Pencil,
  Radio,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import {
  deriveCloudinaryVideoPosterUrl,
  isValidCloudinaryVideoUrl,
  isValidHttpsVideoUrl,
  uploadImageToCloudinary,
  uploadVideoWithSegmentsToCloudinary,
} from '../lib/cloudinary';
import {
  createPost,
  createReel,
  createStory,
  saveMediaUrlFallback,
  saveReelToRealtimeDb,
  saveVideoSegments,
  saveVlogToRealtimeDb,
} from '../lib/socialxService';
import {
  classifyMediaFile,
  computeAspectRatioLabel,
  detectMediaTypeFromUrl,
  formatDuration,
  formatFileSize,
  getExternalVideoEmbed,
  isValidSafeUrl,
  isValidVideoUrl,
  isVlogVideoFile,
  LIMITS,
  makeSafeId,
} from '../lib/validation';
import {
  computeVideoFilterCss,
  REEL_FILTERS,
  REEL_LOCATIONS,
} from '../lib/reelEffects';
import {
  findStoryMusicTrack,
  startStoryMusicLoop,
  STORY_MUSIC_TRACKS,
} from '../lib/storyMusic';
import { StoryMusicSheet } from './StoryMusicSheet';
import { Avatar } from './Avatar';

export type UploadMode = 'reel' | 'post' | 'story' | 'vlog';

export interface ActiveVlogUpload {
  id: string;
  kind?: 'reel' | 'vlog';
  title: string;
  description: string;
  previewUrl: string;
  thumbnailDataUrl?: string;
  progress: number;
  stageText?: string;
  status: 'uploading' | 'posting' | 'posted' | 'done' | 'failed' | 'interrupted';
  errorMessage?: string;
  updatedAt?: number;
}

const VLOG_MAX_SIZE_MB = 500; // সর্বোচ্চ ৫০০ মেগাবাইট
const VLOG_DIRECT_MAX_BYTES = VLOG_MAX_SIZE_MB * 1024 * 1024;
const CLOUDINARY_FREE_MAX_BYTES = 100 * 1024 * 1024; // 100 MB (Cloudinary free single-request limit)
const VLOG_MAX_DURATION_SEC = 60; // 1 minute = 60 seconds max (single complete video)

interface LocalMediaItem {
  id: string;
  file: File;
  url: string;
  kind: 'image' | 'video';
}

interface UploadModalProps {
  open: boolean;
  defaultMode?: UploadMode;
  currentUser: PublicUser | null;
  users?: PublicUser[];
  onRequireAuth: () => void;
  onOpenReelStudio?: () => void;
  onOpenStoryEditor?: (file?: File | null, url?: string) => void;
  onStartBackgroundVlogUpload?: (payload: {
    file: File;
    title: string;
    description: string;
    visibility: 'public' | 'private';
    aspectRatio: string;
    durationSec: number | null;
  }) => void;
  onClose: () => void;
  onPublished: (mode: UploadMode) => void;
}

type ComposerPanel = 'none' | 'music' | 'tag' | 'location' | 'gif' | 'live' | 'url' | 'edit';

const GIF_PRESETS = [
  { id: 'celebrate', label: 'Celebrate', emoji: '🎉', bg: 'from-pink-500 to-amber-500' },
  { id: 'fire', label: 'Trending', emoji: '🔥', bg: 'from-orange-500 to-red-600' },
  { id: 'love', label: 'Love it', emoji: '❤️', bg: 'from-rose-500 to-pink-600' },
  { id: 'music', label: 'Good vibes', emoji: '🎵', bg: 'from-indigo-500 to-cyan-500' },
  { id: 'laugh', label: 'LOL', emoji: '😂', bg: 'from-amber-400 to-orange-500' },
  { id: 'clap', label: 'Bravo', emoji: '👏', bg: 'from-emerald-500 to-teal-600' },
];

export function UploadModal({
  open,
  defaultMode = 'post',
  currentUser,
  users = [],
  onRequireAuth,
  onOpenReelStudio,
  onOpenStoryEditor,
  onStartBackgroundVlogUpload,
  onClose,
  onPublished,
}: UploadModalProps) {
  const [mode, setMode] = useState<UploadMode>(defaultMode);
  const [step, setStep] = useState<'compose' | 'review'>('compose');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [sourceType, setSourceType] = useState<'file' | 'url'>('file');

  // Content fields
  const [vlogTitle, setVlogTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [audioTrackId, setAudioTrackId] = useState('none');
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [taggedUsers, setTaggedUsers] = useState<string[]>([]);
  const [tagQuery, setTagQuery] = useState('');
  const [location, setLocation] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [isLiveDraft, setIsLiveDraft] = useState(false);
  const [selectedGifLabel, setSelectedGifLabel] = useState<string | null>(null);

  // Media fields (supports Select multiple gallery view for regular posts)
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaItems, setMediaItems] = useState<LocalMediaItem[]>([]);
  const [activeMediaId, setActiveMediaId] = useState<string | null>(null);
  const [selectMultiple, setSelectMultiple] = useState(false);
  const [galleryPermissionDismissed, setGalleryPermissionDismissed] = useState(false);
  const [filterId, setFilterId] = useState('none');

  // Vlog video metadata
  const [vlogDurationSec, setVlogDurationSec] = useState<number | null>(null);
  const [vlogAspectRatio, setVlogAspectRatio] = useState('16:9');
  const [vlogExceedsCloudinaryLimit, setVlogExceedsCloudinaryLimit] = useState(false);
  const [vlogExceedsDurationLimit, setVlogExceedsDurationLimit] = useState(false);
  const [vlogInfoMsg, setVlogInfoMsg] = useState<string | null>(null);

  // Active bottom tool panel
  const [panel, setPanel] = useState<ComposerPanel>('none');

  // Publish state
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadStage, setUploadStage] = useState('');
  const [uploadCanceled, setUploadCanceled] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stopMusicRef = useRef<(() => void) | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setStep('compose');
      setVisibility('public');
      setError(null);
      setPanel('none');
      setUploadCanceled(false);
      setUploadFailed(false);
      setProgress(null);
      if (defaultMode === 'vlog') {
        setSelectMultiple(false);
        setSelectedGifLabel(null);
        setIsLiveDraft(false);
        setVlogExceedsCloudinaryLimit(false);
        setVlogExceedsDurationLimit(false);
        setVlogInfoMsg(null);
      }
    } else {
      stopMusic();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultMode]);

  useEffect(() => {
    return () => stopMusic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopMusic() {
    if (stopMusicRef.current) {
      stopMusicRef.current();
      stopMusicRef.current = null;
    }
    setMusicPlaying(false);
  }

  function handleSelectMusicTrack(trackId: string) {
    setAudioTrackId(trackId);
    if (trackId === 'none') {
      stopMusic();
      return;
    }
    if (stopMusicRef.current) stopMusicRef.current();
    stopMusicRef.current = startStoryMusicLoop(trackId, 60);
    setMusicPlaying(true);
  }

  function handleToggleMusicPlay(trackId: string) {
    if (audioTrackId !== trackId) {
      handleSelectMusicTrack(trackId);
      return;
    }
    if (musicPlaying) stopMusic();
    else {
      stopMusicRef.current = startStoryMusicLoop(trackId, 60);
      setMusicPlaying(true);
    }
  }

  const activeTrack = useMemo(() => findStoryMusicTrack(audioTrackId), [audioTrackId]);
  const hasMusic = activeTrack.id !== 'none';

  const activeMedia = useMemo(() => {
    if (mediaItems.length === 0) return null;
    return mediaItems.find((m) => m.id === activeMediaId) || mediaItems[0];
  }, [mediaItems, activeMediaId]);

  const filterCss = useMemo(() => computeVideoFilterCss(filterId), [filterId]);

  const isVlogMode = mode === 'vlog';

  const hasValidVlogUrl = useMemo(
    () => isValidVideoUrl(mediaUrl.trim()),
    [mediaUrl]
  );

  const vlogUrlEmbed = useMemo(
    () => (isVlogMode && sourceType === 'url' ? getExternalVideoEmbed(mediaUrl.trim()) : null),
    [isVlogMode, sourceType, mediaUrl]
  );

  const hasMedia =
    isVlogMode
      ? (sourceType === 'file' && Boolean(activeMedia && activeMedia.kind === 'video')) ||
        (sourceType === 'url' && hasValidVlogUrl)
      : (sourceType === 'file' && Boolean(activeMedia)) ||
        (sourceType === 'url' && isValidSafeUrl(mediaUrl.trim(), false));

  const canAdvance = isVlogMode
    ? Boolean(
        vlogTitle.trim().length > 0 &&
          ((sourceType === 'url' && hasValidVlogUrl) ||
            (sourceType === 'file' &&
              activeMedia &&
              activeMedia.kind === 'video' &&
              !vlogExceedsCloudinaryLimit &&
              !vlogExceedsDurationLimit))
      )
    : mode === 'post'
      ? Boolean(caption.trim() || hasMedia || selectedGifLabel || isLiveDraft)
      : hasMedia;

  const tagCandidates = useMemo(() => {
    const q = tagQuery.trim().toLowerCase().replace(/^@/, '');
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
  }, [users, tagQuery, currentUser?.uid]);

  if (!open) return null;

  function resetForm() {
    stopMusic();
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
    mediaItems.forEach((m) => {
      if (m.url.startsWith('blob:')) URL.revokeObjectURL(m.url);
    });
    setMediaItems([]);
    setActiveMediaId(null);
    setSelectMultiple(false);
    setVlogTitle('');
    setCaption('');
    setAudioTrackId('none');
    setTaggedUsers([]);
    setTagQuery('');
    setLocation('');
    setLocationInput('');
    setIsLiveDraft(false);
    setSelectedGifLabel(null);
    setMediaUrl('');
    setSourceType('file');
    setVisibility('public');
    setFilterId('none');
    setVlogDurationSec(null);
    setVlogAspectRatio('16:9');
    setVlogExceedsCloudinaryLimit(false);
    setVlogExceedsDurationLimit(false);
    setVlogInfoMsg(null);
    setPanel('none');
    setStep('compose');
    setProgress(null);
    setUploadCanceled(false);
    setUploadFailed(false);
    setError(null);
  }

  function handleCancelUpload() {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
      setUploadCanceled(true);
    }
  }

  function handleClose() {
    if (submitting) {
      handleCancelUpload();
      return;
    }
    resetForm();
    onClose();
  }

  function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setError(null);

    // Strict Vlog-Only video check (blocks images, GIFs, and multi-select)
    if (isVlogMode) {
      const file = files[0];
      if (!isVlogVideoFile(file)) {
        setError(
          'Vlog mode accepts video files only (MP4, MOV, WebM, MKV, AVI). Images and GIFs are blocked.'
        );
        return;
      }
      if (file.size <= 0) {
        setError('Selected video file appears empty.');
        return;
      }
      mediaItems.forEach((m) => {
        if (m.url.startsWith('blob:')) URL.revokeObjectURL(m.url);
      });
      const blobUrl = URL.createObjectURL(file);
      const nextItem: LocalMediaItem = {
        id: makeSafeId('vlogmedia'),
        file,
        url: blobUrl,
        kind: 'video',
      };
      setMediaItems([nextItem]);
      setActiveMediaId(nextItem.id);
      setSelectMultiple(false);
      setVlogDurationSec(null);
      setVlogAspectRatio('16:9');
      setVlogExceedsDurationLimit(false);
      setVlogInfoMsg(null);
      setUploadCanceled(false);
      setUploadFailed(false);
      setProgress(null);

      const sizeMB = file.size / (1024 * 1024);
      const hasCustomChunkHook =
        typeof window !== 'undefined' && typeof window.uploadSocialxChunked === 'function';
      if (file.size > VLOG_DIRECT_MAX_BYTES && !hasCustomChunkHook) {
        setVlogExceedsCloudinaryLimit(true);
        setSourceType('file');
        setError(`ভিডিওটি ${sizeMB.toFixed(1)} MB। সর্বোচ্চ ৫০০ MB পর্যন্ত আপলোড করা যাবে।`);
        setPanel('none');
        return;
      }

      setVlogExceedsCloudinaryLimit(false);
      setSourceType('file');

      // Validate duration (max 1 hour = 3600 seconds) immediately from metadata
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      const probeUrl = URL.createObjectURL(file);
      probe.onloadedmetadata = () => {
        URL.revokeObjectURL(probeUrl);
        const dur = probe.duration;
        if (probe.videoWidth > 0 && probe.videoHeight > 0) {
          setVlogAspectRatio(computeAspectRatioLabel(probe.videoWidth, probe.videoHeight));
        }
        if (Number.isFinite(dur) && dur > VLOG_MAX_DURATION_SEC + 0.5) {
          setVlogDurationSec(Math.round(dur));
          setVlogExceedsDurationLimit(true);
          setVlogInfoMsg(null);
          setError('১ মিনিটের (৬০ সেকেন্ড) বেশি ভিডিও আপলোড করা যাবে না। একটি সম্পূর্ণ ভিডিও (সর্বোচ্চ ৬০ সেকেন্ড) বেছে নিন।');
        } else {
          const rounded = Number.isFinite(dur) && dur > 0 ? Math.round(dur) : null;
          setVlogDurationSec(rounded);
          setVlogExceedsDurationLimit(false);
          setError(null);
          const durText = rounded
            ? ` · ${Math.floor(rounded / 60)}m ${Math.floor(rounded % 60)}s`
            : '';
          setVlogInfoMsg(
            `ভিডিও প্রস্তুত—এখন সরাসরি আপলোড করুন। (${file.name} · ${sizeMB.toFixed(1)} MB${durText})`
          );
        }
      };
      probe.onerror = () => {
        URL.revokeObjectURL(probeUrl);
        setVlogExceedsDurationLimit(false);
        setVlogInfoMsg(null);
        setError('ভিডিও ফাইলটি পড়া যায়নি।');
      };
      probe.src = probeUrl;
      setPanel('none');
      return;
    }

    // If Story mode and callback provided, hand off immediately to StoryEditorModal
    if (mode === 'story' && onOpenStoryEditor) {
      resetForm();
      onClose();
      onOpenStoryEditor(files[0]);
      return;
    }

    const accepted: LocalMediaItem[] = [];
    for (const file of files) {
      const mediaKind = classifyMediaFile(file);
      if (!mediaKind) {
        setError('Please select valid photo (JPG, PNG, WebP) or video (MP4, WebM, MOV) files.');
        continue;
      }
      const isVideo = mediaKind === 'video';
      const maxBytes =
        mode === 'reel'
          ? (isVideo ? 100 : 15) * 1024 * 1024
          : (isVideo ? 60 : 15) * 1024 * 1024;
      if (file.size <= 0) {
        setError('One selected file appears empty.');
        continue;
      }
      if (file.size > maxBytes) {
        const limitLabel = `${Math.round(maxBytes / (1024 * 1024))} MB`;
        setError(`"${file.name}" exceeds maximum size (${limitLabel}).`);
        continue;
      }
      accepted.push({
        id: makeSafeId('media'),
        file,
        url: URL.createObjectURL(file),
        kind: mediaKind,
      });
    }

    if (accepted.length === 0) return;
    setSourceType('file');
    if (selectMultiple) {
      setMediaItems((prev) => {
        const next = [...prev, ...accepted].slice(0, 8);
        return next;
      });
      if (!activeMediaId) setActiveMediaId(accepted[0].id);
    } else {
      // Replace current preview or append if user clicked "Add media"
      setMediaItems((prev) => {
        const next = prev.length > 0 ? [...prev, ...accepted].slice(0, 8) : [accepted[0]];
        return next;
      });
      setActiveMediaId(accepted[0].id);
    }
    setPanel('none');
  }

  function removeMediaItem(id: string) {
    setMediaItems((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target?.url.startsWith('blob:')) URL.revokeObjectURL(target.url);
      const next = prev.filter((m) => m.id !== id);
      if (activeMediaId === id) {
        setActiveMediaId(next[0]?.id ?? null);
      }
      return next;
    });
  }

  function toggleTaggedUser(username: string) {
    const clean = username.replace(/^@+/, '').trim();
    if (!clean) return;
    setTaggedUsers((prev) =>
      prev.includes(clean) ? prev.filter((u) => u !== clean) : [...prev, clean].slice(0, 10)
    );
  }

  function buildFinalPostText(): string {
    const parts: string[] = [];
    if (isLiveDraft) parts.push('🔴 LIVE');
    if (caption.trim()) parts.push(caption.trim());
    if (selectedGifLabel) parts.push(selectedGifLabel);
    if (hasMusic) parts.push(`🎵 ${activeTrack.title} — ${activeTrack.artist}`);
    if (location.trim()) parts.push(`📍 ${location.trim()}`);
    if (taggedUsers.length > 0) parts.push(`with ${taggedUsers.map((u) => `@${u}`).join(', ')}`);
    return parts.join('\n').slice(0, LIMITS.postText);
  }

  async function handlePublish() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    setUploadCanceled(false);
    setUploadFailed(false);

    if (isVlogMode) {
      if (!vlogTitle.trim()) {
        setError('শিরোনাম লিখুন।');
        return;
      }
      if (sourceType === 'file') {
        if (!activeMedia || activeMedia.kind !== 'video') {
          setError('গ্যালারি থেকে ভিডিও বেছে নিন।');
          return;
        }
        if (vlogExceedsCloudinaryLimit && activeMedia) {
          const sizeMB = activeMedia.file.size / (1024 * 1024);
          setError(`ভিডিওটি ${sizeMB.toFixed(1)} MB। সর্বোচ্চ ৫০০ MB পর্যন্ত আপলোড করা যাবে।`);
          return;
        }
        if (vlogExceedsDurationLimit) {
          setError('১ ঘণ্টার বেশি ভিডিও আপলোড করা যাবে না।');
          return;
        }
      } else if (!isValidVideoUrl(mediaUrl.trim())) {
        setError('সঠিক ভিডিও লিংক (http/https) দিন। YouTube, Google Drive, Vimeo বা সরাসরি ভিডিও URL সমর্থিত।');
        return;
      }
    }

    if ((mode === 'reel' || mode === 'story') && sourceType === 'file' && !activeMedia) {
      setError(
        mode === 'story'
          ? 'Select a photo or short video to add to your Story.'
          : 'Select a short video or photo to publish to Reels.'
      );
      return;
    }
    if ((mode === 'reel' || mode === 'story') && sourceType === 'url' && !isValidSafeUrl(mediaUrl, false)) {
      setError('Enter a valid HTTPS video or image URL.');
      return;
    }

    const finalText = buildFinalPostText();
    if (
      isVlogMode &&
      sourceType === 'file' &&
      activeMedia &&
      activeMedia.kind === 'video' &&
      onStartBackgroundVlogUpload
    ) {
      onStartBackgroundVlogUpload({
        file: activeMedia.file,
        title: vlogTitle.trim(),
        description: finalText,
        visibility,
        aspectRatio: vlogAspectRatio || '16:9',
        durationSec: vlogDurationSec,
      });
      resetForm();
      onClose();
      return;
    }

    if (mode === 'post' && !finalText && !hasMedia) {
      setError('Add text or attach a photo/video for your post.');
      return;
    }

    setSubmitting(true);
    stopMusic();

    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      const targetId = makeSafeId(isVlogMode ? 'vlog' : mode === 'reel' ? 'reel' : 'post');
      let finalUrl = '';
      let finalType: 'none' | 'image' | 'video' = 'none';
      let cloudinaryPublicId = '';
      let uploadedDuration: number | null = vlogDurationSec;
      let uploadedFileSizeMB: number | null =
        sourceType === 'file' && activeMedia
          ? Number((activeMedia.file.size / (1024 * 1024)).toFixed(2))
          : null;
      let detectedAspect = vlogAspectRatio || '16:9';
      let segmentedResult: Awaited<ReturnType<typeof uploadVideoWithSegmentsToCloudinary>> | null = null;

      if (sourceType === 'file' && activeMedia) {
        setProgress(0);
        if (activeMedia.kind === 'video') {
          setUploadStage('Uploading video...');
          segmentedResult = await uploadVideoWithSegmentsToCloudinary(activeMedia.file, {
            videoId: targetId,
            onProgress: (pct, stage) => {
              setProgress(pct);
              if (stage) setUploadStage(stage);
            },
            signal: controller.signal,
          });
          const uploaded = segmentedResult.original;
          if (!isValidCloudinaryVideoUrl(uploaded.secure_url)) {
            throw new Error('Cloudinary returned an invalid video URL. Please retry.');
          }
          finalUrl = uploaded.secure_url;
          cloudinaryPublicId = uploaded.public_id;
          finalType = 'video';
          if (typeof segmentedResult.durationSec === 'number' && segmentedResult.durationSec > 0) {
            uploadedDuration = segmentedResult.durationSec;
          } else if (typeof uploaded.duration === 'number' && uploaded.duration > 0) {
            uploadedDuration = Math.round(uploaded.duration);
          }
          if (typeof uploaded.bytes === 'number' && uploaded.bytes > 0) {
            uploadedFileSizeMB = Number((uploaded.bytes / (1024 * 1024)).toFixed(2));
          }
          if (uploaded.width && uploaded.height) {
            detectedAspect = computeAspectRatioLabel(uploaded.width, uploaded.height);
          }
        } else {
          const uploaded = await uploadImageToCloudinary(activeMedia.file, (pct) => setProgress(pct));
          finalUrl = uploaded.secure_url;
          cloudinaryPublicId = uploaded.public_id;
          finalType = 'image';
          if (uploaded.bytes && uploaded.bytes > 0) {
            uploadedFileSizeMB = Number((uploaded.bytes / (1024 * 1024)).toFixed(2));
          }
          if (uploaded.width && uploaded.height) {
            detectedAspect = computeAspectRatioLabel(uploaded.width, uploaded.height);
          }
        }
      } else if (sourceType === 'url' && mediaUrl.trim()) {
        if (!isValidSafeUrl(mediaUrl, false)) {
          throw new Error('Media URL must start with https:// or http://');
        }
        finalUrl = mediaUrl.trim();
        finalType = isVlogMode ? 'video' : detectMediaTypeFromUrl(finalUrl);
      }

      if (isVlogMode) {
        if (sourceType === 'url') {
          await saveMediaUrlFallback({
            author: currentUser,
            url: finalUrl,
            title: vlogTitle.trim(),
            desc: finalText,
            visibility,
            aspectRatio: detectedAspect,
            durationSec: uploadedDuration,
          });
        } else {
          const thumbUrl = deriveCloudinaryVideoPosterUrl(finalUrl);

          await saveVlogToRealtimeDb(targetId, currentUser.uid, {
            title: vlogTitle.trim(),
            description: finalText,
            videoUrl: finalUrl,
            thumbnailUrl: thumbUrl,
            sourceType: 'cloudinary',
            aspectRatio: detectedAspect,
            durationSec: uploadedDuration,
            fileSizeMB: uploadedFileSizeMB,
            videoId: segmentedResult ? targetId : undefined,
            originalVideoUrl: segmentedResult?.original.secure_url,
            originalPublicId: segmentedResult?.original.public_id,
            segmentDurationSec: segmentedResult?.segmentDurationSec,
            segmentCount: segmentedResult ? segmentedResult.segments.length : undefined,
            segmentationStatus: segmentedResult?.segmentationStatus,
            segments: segmentedResult?.segments,
          });

          await createPost(currentUser, {
            id: targetId,
            postType: 'vlog',
            title: vlogTitle.trim(),
            text: finalText,
            mediaURL: finalUrl,
            mediaType: 'video',
            thumbnailURL: thumbUrl,
            sourceType: 'cloudinary',
            aspectRatio: detectedAspect,
            durationSec: uploadedDuration,
            fileSizeMB: uploadedFileSizeMB,
            videoId: segmentedResult ? targetId : undefined,
            originalMediaURL: segmentedResult?.original.secure_url,
            originalPublicId: segmentedResult?.original.public_id,
            segmentDurationSec: segmentedResult?.segmentDurationSec,
            segmentCount: segmentedResult ? segmentedResult.segments.length : undefined,
            segmentationStatus: segmentedResult?.segmentationStatus,
            visibility,
          });

          const validSegments = (segmentedResult?.segments ?? []).filter((s) =>
            isValidHttpsVideoUrl(s.mediaURL)
          );
          if (validSegments.length > 0) {
            await saveVideoSegments('posts', targetId, currentUser.uid, validSegments);
          }
        }
      } else if (mode === 'reel') {
        const thumbUrl =
          finalType === 'video' ? deriveCloudinaryVideoPosterUrl(finalUrl) : finalUrl;
        if (cloudinaryPublicId) {
          await saveReelToRealtimeDb({
            id: targetId,
            authorId: currentUser.uid,
            authorName: currentUser.displayName,
            authorUsername: currentUser.username,
            secure_url: finalUrl,
            public_id: cloudinaryPublicId,
            thumbnailURL: thumbUrl || undefined,
            caption,
            visibility: 'public',
            mediaType: finalType === 'video' ? 'video' : 'image',
            videoId: segmentedResult ? targetId : undefined,
            originalMediaURL: segmentedResult?.original.secure_url,
            originalPublicId: segmentedResult?.original.public_id,
            segmentDurationSec: segmentedResult?.segmentDurationSec,
            segmentCount: segmentedResult ? segmentedResult.segments.length : undefined,
            segmentationStatus: segmentedResult?.segmentationStatus,
            segments: segmentedResult?.segments,
          });
        }
        await createReel(currentUser, {
          id: targetId,
          caption,
          mediaURL: finalUrl,
          mediaType: finalType === 'video' ? 'video' : 'image',
          thumbnailURL: thumbUrl || undefined,
          cloudinaryPublicId: cloudinaryPublicId || undefined,
          videoId: segmentedResult ? targetId : undefined,
          originalMediaURL: segmentedResult?.original.secure_url,
          originalPublicId: segmentedResult?.original.public_id,
          segmentDurationSec: segmentedResult?.segmentDurationSec,
          segmentCount: segmentedResult ? segmentedResult.segments.length : undefined,
          segmentationStatus: segmentedResult?.segmentationStatus,
          audioTrack: hasMusic ? activeTrack.title : 'Original audio',
        });

        const validReelSegments = (segmentedResult?.segments ?? []).filter((s) =>
          isValidHttpsVideoUrl(s.mediaURL)
        );
        if (validReelSegments.length > 0) {
          await saveVideoSegments('reels', targetId, currentUser.uid, validReelSegments);
        }
      } else if (mode === 'story') {
        await createStory(currentUser, {
          mediaURL: finalUrl,
          mediaType: finalType === 'video' ? 'video' : 'image',
          caption,
          musicTrack: hasMusic ? activeTrack.id : '',
        });
      } else {
        await createPost(currentUser, {
          id: targetId,
          text: finalText,
          mediaURL: finalUrl,
          mediaType: finalUrl ? (finalType === 'video' ? 'video' : 'image') : 'none',
          videoId: segmentedResult ? targetId : undefined,
          originalMediaURL: segmentedResult?.original.secure_url,
          originalPublicId: segmentedResult?.original.public_id,
          segmentDurationSec: segmentedResult?.segmentDurationSec,
          segmentCount: segmentedResult ? segmentedResult.segments.length : undefined,
          segmentationStatus: segmentedResult?.segmentationStatus,
          visibility,
        });

        const validPostSegments = (segmentedResult?.segments ?? []).filter((s) =>
          isValidHttpsVideoUrl(s.mediaURL)
        );
        if (validPostSegments.length > 0) {
          await saveVideoSegments('posts', targetId, currentUser.uid, validPostSegments);
        }
      }

      uploadAbortRef.current = null;
      resetForm();
      onPublished(mode);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      if (msg.toLowerCase().includes('canceled')) {
        setUploadCanceled(true);
        setError('Upload canceled. You can retry whenever you are ready.');
      } else {
        setUploadFailed(true);
        setError(msg);
      }
    } finally {
      uploadAbortRef.current = null;
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-white sm:bg-slate-950/60 sm:backdrop-blur-xs flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="New post composer"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={isVlogMode ? 'video/mp4,video/quicktime,video/webm,video/*,.mp4,.mov,.webm,.mkv,.avi' : 'image/*,video/*'}
        multiple={isVlogMode ? false : selectMultiple || mediaItems.length > 0}
        onChange={handleFilesSelected}
        className="hidden"
      />

      {/* Full-screen on Android mobile, sleek tall modal on desktop */}
      <div className="relative w-full h-full sm:w-[460px] sm:h-[min(92vh,820px)] sm:rounded-3xl bg-white text-slate-900 flex flex-col overflow-hidden shadow-2xl">
        {/* ==================== HEADER ==================== */}
        <div className="flex items-center justify-between px-3.5 py-3 border-b border-slate-200 shrink-0 bg-white">
          <button
            type="button"
            onClick={() => {
              if (step === 'review') setStep('compose');
              else handleClose();
            }}
            aria-label={step === 'review' ? 'Back to editor' : 'Close composer'}
            className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-800 cursor-pointer"
          >
            {step === 'review' ? <ChevronLeft className="w-5 h-5" /> : <X className="w-5 h-5" />}
          </button>

          <h2 className="text-base font-bold text-slate-900">
            {isVlogMode
              ? step === 'review'
                ? 'Vlog settings'
                : 'New vlog'
              : step === 'review'
                ? 'Post settings'
                : 'New post'}
          </h2>

          {step === 'compose' ? (
            <button
              type="button"
              disabled={!canAdvance || submitting}
              onClick={() => setStep('review')}
              className={`px-4 py-1.5 rounded-full text-sm font-bold transition-colors ${
                canAdvance && !submitting
                  ? 'bg-[#1877F2] hover:bg-[#166FE5] text-white cursor-pointer'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || !canAdvance}
              onClick={() => void handlePublish()}
              className="px-4 py-1.5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
            >
              {submitting ? 'Publishing...' : isVlogMode ? 'Publish' : 'Post'}
            </button>
          )}
        </div>

        {/* ==================== MODE STRIP (HIDDEN FOR STRICT VLOG-ONLY MODE) ==================== */}
        {step === 'compose' && !isVlogMode && (
          <div className="px-4 py-2 border-b border-slate-100 bg-white shrink-0">
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#F0F2F5] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('post');
                  setError(null);
                }}
                className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  mode === 'post' ? 'bg-white text-[#1877F2] shadow-xs' : 'text-slate-600'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Post
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('vlog');
                  setSelectMultiple(false);
                  setSelectedGifLabel(null);
                  setIsLiveDraft(false);
                  setMediaItems((prev) => prev.filter((m) => m.kind === 'video').slice(0, 1));
                  setError(null);
                }}
                className="h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer text-slate-600"
              >
                <Video className="w-3.5 h-3.5" />
                Vlog
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onOpenStoryEditor) {
                    resetForm();
                    onClose();
                    onOpenStoryEditor();
                    return;
                  }
                  setMode('story');
                }}
                className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  mode === 'story' ? 'bg-white text-[#1877F2] shadow-xs' : 'text-slate-600'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Story
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onOpenReelStudio) {
                    resetForm();
                    onClose();
                    onOpenReelStudio();
                    return;
                  }
                  setMode('reel');
                }}
                className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  mode === 'reel' ? 'bg-white text-[#1877F2] shadow-xs' : 'text-slate-600'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                Reel
              </button>
            </div>
          </div>
        )}

        {step === 'compose' && isVlogMode && (
          <div className="px-4 py-2.5 border-b border-blue-100 bg-[#EFF6FF] shrink-0 space-y-0.5">
            <p className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#1D4ED8]">
              <Video className="w-3.5 h-3.5 shrink-0" />
              Vlog Only · Long Video (16:9 recommended) · Up to 1 hour
            </p>
            <p className="text-[11.5px] font-medium text-[#1E40AF]/85 pl-5">
              ফরম্যাট: MP4, MOV, WebM, MKV, AVI (সর্বোচ্চ দৈর্ঘ্য ১ ঘণ্টা)
            </p>
          </div>
        )}

        {/* ==================== SCROLLABLE BODY ==================== */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          {/* Profile Row + Quick Pills (Music, Tag/collaborate, Location) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={currentUser?.photoURL || ''}
                  name={currentUser?.displayName || 'SocialX User'}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {currentUser?.displayName || 'Sign in to post'}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibility((v) => (v === 'public' ? 'private' : 'public'))
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E7F3FF] text-[#1877F2] text-[11px] font-bold cursor-pointer"
                    >
                      {visibility === 'public' ? (
                        <>
                          <Globe className="w-3 h-3" /> Public
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" /> Only me
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Tool Pills: Music, Tag/collaborate, Location */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setPanel(panel === 'music' ? 'none' : 'music')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border transition-colors ${
                  hasMusic || panel === 'music'
                    ? 'bg-[#E7F3FF] text-[#1877F2] border-[#1877F2]/30'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-transparent'
                }`}
              >
                <Music2 className="w-3.5 h-3.5" />
                {hasMusic ? activeTrack.title : 'Music'}
              </button>

              <button
                type="button"
                onClick={() => setPanel(panel === 'tag' ? 'none' : 'tag')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border transition-colors ${
                  taggedUsers.length > 0 || panel === 'tag'
                    ? 'bg-[#E7F3FF] text-[#1877F2] border-[#1877F2]/30'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-transparent'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                {taggedUsers.length > 0
                  ? `Tagged (${taggedUsers.length})`
                  : 'Tag/collaborate'}
              </button>

              <button
                type="button"
                onClick={() => setPanel(panel === 'location' ? 'none' : 'location')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border transition-colors ${
                  location || panel === 'location'
                    ? 'bg-[#E7F3FF] text-[#1877F2] border-[#1877F2]/30'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-transparent'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                {location || 'Location'}
              </button>
            </div>

            {/* Active Metadata Chips */}
            {(hasMusic || location || taggedUsers.length > 0 || selectedGifLabel || isLiveDraft) && (
              <div className="flex flex-wrap gap-1.5">
                {isLiveDraft && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 text-red-600 text-[11px] font-bold border border-red-200">
                    <Radio className="w-3 h-3" /> Live
                    <button
                      type="button"
                      onClick={() => setIsLiveDraft(false)}
                      className="cursor-pointer ml-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {hasMusic && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-[#1877F2] text-[11px] font-semibold">
                    🎵 {activeTrack.title}
                    <button
                      type="button"
                      onClick={() => handleSelectMusicTrack('none')}
                      className="cursor-pointer ml-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {location && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                    📍 {location}
                    <button
                      type="button"
                      onClick={() => setLocation('')}
                      className="cursor-pointer ml-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {taggedUsers.map((u) => (
                  <span
                    key={u}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold"
                  >
                    @{u}
                    <button
                      type="button"
                      onClick={() => toggleTaggedUser(u)}
                      className="cursor-pointer ml-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                {selectedGifLabel && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-[11px] font-semibold">
                    {selectedGifLabel}
                    <button
                      type="button"
                      onClick={() => setSelectedGifLabel(null)}
                      className="cursor-pointer ml-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Vlog Title Input (Vlog-Only mode) */}
          {isVlogMode && (
            <div className="space-y-1.5">
              <label
                htmlFor="socialx-vlog-title"
                className="block text-xs font-bold text-slate-700"
              >
                শিরোনাম <span className="text-red-500">*</span>
              </label>
              <input
                id="socialx-vlog-title"
                type="text"
                value={vlogTitle}
                maxLength={LIMITS.vlogTitle}
                onChange={(e) => setVlogTitle(e.target.value)}
                placeholder="যেমন: #Video 820p Vlog"
                className="w-full h-11 rounded-xl border border-slate-200 focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20 bg-white px-3.5 text-[15px] font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal outline-none"
              />
            </div>
          )}

          {/* Description / "What's on your mind?" Textarea */}
          <textarea
            rows={isVlogMode ? 2 : hasMedia ? 3 : 4}
            value={caption}
            maxLength={mode === 'reel' ? LIMITS.caption : LIMITS.postText}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={
              isVlogMode
                ? 'ভ্লগ সম্পর্কে লিখুন...'
                : "What's on your mind?"
            }
            className={`w-full leading-relaxed text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none resize-none ${
              isVlogMode ? 'text-[14.5px]' : 'text-[17px]'
            }`}
          />

          {/* ==================== VLOG-ONLY SOURCE PICKER & >100MB FALLBACK ==================== */}
          {isVlogMode && step === 'compose' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F0F2F5] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setSourceType('file');
                    setError(null);
                    setVlogInfoMsg(null);
                    if (activeMedia && activeMedia.kind === 'video') {
                      const sizeMB = activeMedia.file.size / (1024 * 1024);
                      if (vlogExceedsCloudinaryLimit) {
                        setError(`ভিডিওটি ${sizeMB.toFixed(1)} MB। সর্বোচ্চ ৫০০ MB পর্যন্ত আপলোড করা যাবে।`);
                      } else if (vlogExceedsDurationLimit) {
                        setError('১ ঘণ্টার বেশি ভিডিও আপলোড করা যাবে না।');
                      } else {
                        const durText = vlogDurationSec
                          ? ` · ${Math.floor(vlogDurationSec / 60)} মিনিট ${Math.floor(vlogDurationSec % 60)} সেকেন্ড`
                          : '';
                        setVlogInfoMsg(`প্রস্তুত: ${activeMedia.file.name} (${sizeMB.toFixed(1)} MB${durText})`);
                      }
                    }
                  }}
                  className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    sourceType === 'file'
                      ? 'bg-white text-[#1877F2] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload video (≤500MB)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceType('url');
                    setVlogExceedsCloudinaryLimit(false);
                    setVlogExceedsDurationLimit(false);
                    setError(null);
                    const trimmed = mediaUrl.trim();
                    if (trimmed && isValidVideoUrl(trimmed)) {
                      setVlogInfoMsg('Media URL গ্রহণ করা হয়েছে।');
                    } else {
                      setVlogInfoMsg(null);
                    }
                  }}
                  className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    sourceType === 'url'
                      ? 'bg-white text-[#1877F2] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Media URL (&gt;500MB)
                </button>
              </div>

              {sourceType === 'file' && !activeMedia && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full aspect-video rounded-2xl border-2 border-dashed border-[#2563EB] bg-[#F4F8FE] hover:bg-[#EAF2FE] flex flex-col items-center justify-center gap-2 text-[#1D4ED8] transition-colors cursor-pointer px-4 text-center"
                >
                  <span className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center">
                    <Video className="w-6 h-6" />
                  </span>
                  <span className="text-sm font-bold text-[#1D4ED8]">
                    গ্যালারি থেকে ভিডিও বেছে নিন (সর্বোচ্চ ১ ঘণ্টা)
                  </span>
                  <span className="text-xs text-slate-500">
                    MP4, MOV, WebM · যেকোনো রেজোলিউশন
                  </span>
                </button>
              )}

              {sourceType === 'url' && (
                <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2">
                  <label
                    htmlFor="socialx-vlog-url"
                    className="block text-xs font-bold text-slate-700"
                  >
                    YouTube, Google Drive, Vimeo, or direct video link
                  </label>
                  <input
                    id="socialx-vlog-url"
                    type="url"
                    value={mediaUrl}
                    maxLength={LIMITS.url}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMediaUrl(val);
                      const trimmed = val.trim();
                      if (!trimmed) {
                        setError(null);
                        setVlogInfoMsg(null);
                      } else if (isValidVideoUrl(trimmed)) {
                        setError(null);
                        setVlogInfoMsg('Media URL গ্রহণ করা হয়েছে।');
                      } else {
                        setVlogInfoMsg(null);
                        setError('সঠিক ভিডিও লিংক (http/https) দিন।');
                      }
                    }}
                    placeholder="https://... (৫০০MB-এর বেশি বা লিংক ভিডিও)"
                    className="w-full h-11 rounded-xl border border-slate-200 focus:border-[#1877F2] bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                  />
                  <p className="text-[11px] text-slate-500">
                    Use this for vlogs larger than 500 MB (or if your Cloudinary plan enforces a 100 MB single-file limit).
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ==================== MEDIA PREVIEW WITH ADD MEDIA, EDIT & DELETE ==================== */}
          {hasMedia && (
            <div className="space-y-2.5">
              <div
                className={`relative rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center shadow-sm ${
                  isVlogMode ? 'aspect-video' : 'aspect-[4/3]'
                }`}
              >
                {sourceType === 'url' ? (
                  isVlogMode && vlogUrlEmbed?.kind === 'iframe' ? (
                    <iframe
                      src={vlogUrlEmbed.src}
                      title={vlogTitle || 'Vlog preview'}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                      className="w-full h-full border-0"
                    />
                  ) : isVlogMode || detectMediaTypeFromUrl(mediaUrl) === 'video' ? (
                    <video
                      src={mediaUrl.trim()}
                      controls
                      onLoadedMetadata={(e) => {
                        if (!isVlogMode) return;
                        const el = e.currentTarget;
                        if (Number.isFinite(el.duration) && el.duration > 0) {
                          setVlogDurationSec(Math.round(el.duration));
                        }
                        if (el.videoWidth > 0 && el.videoHeight > 0) {
                          setVlogAspectRatio(
                            computeAspectRatioLabel(el.videoWidth, el.videoHeight)
                          );
                        }
                      }}
                      style={filterCss ? { filter: filterCss } : undefined}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <img
                      src={mediaUrl.trim()}
                      alt="Media preview"
                      referrerPolicy="no-referrer"
                      style={filterCss ? { filter: filterCss } : undefined}
                      className="w-full h-full object-cover"
                    />
                  )
                ) : activeMedia?.kind === 'video' ? (
                  <video
                    src={activeMedia.url}
                    controls
                    onLoadedMetadata={(e) => {
                      if (!isVlogMode) return;
                      const el = e.currentTarget;
                      if (Number.isFinite(el.duration) && el.duration > 0) {
                        setVlogDurationSec(Math.round(el.duration));
                      }
                      if (el.videoWidth > 0 && el.videoHeight > 0) {
                        setVlogAspectRatio(
                          computeAspectRatioLabel(el.videoWidth, el.videoHeight)
                        );
                      }
                    }}
                    style={filterCss ? { filter: filterCss } : undefined}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <img
                    src={activeMedia?.url}
                    alt="Upload preview"
                    style={filterCss ? { filter: filterCss } : undefined}
                    className="w-full h-full object-cover"
                  />
                )}

                {/* Top-left "Add media" / "Replace video" button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute top-3 left-3 h-9 px-3 rounded-full bg-white/95 hover:bg-white text-slate-900 text-xs font-bold shadow-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isVlogMode ? (
                    <>
                      <Video className="w-3.5 h-3.5 text-[#1877F2]" />
                      Replace video
                    </>
                  ) : (
                    <>
                      <ImagePlus className="w-3.5 h-3.5 text-[#1877F2]" />
                      Add media
                    </>
                  )}
                </button>

                {/* Top-right Edit & Delete Icons */}
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPanel(panel === 'edit' ? 'none' : 'edit')}
                    aria-label="Edit media"
                    className="w-9 h-9 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center shadow-md cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (sourceType === 'url') setMediaUrl('');
                      else if (activeMedia) removeMediaItem(activeMedia.id);
                      if (isVlogMode) {
                        setVlogDurationSec(null);
                        setVlogExceedsCloudinaryLimit(false);
                        setVlogExceedsDurationLimit(false);
                        setVlogInfoMsg(null);
                        setError(null);
                        setProgress(null);
                        setUploadCanceled(false);
                        setUploadFailed(false);
                      }
                    }}
                    aria-label="Delete media"
                    className="w-9 h-9 rounded-full bg-black/65 hover:bg-red-600 text-white flex items-center justify-center shadow-md cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Vlog File Metadata Bar */}
              {isVlogMode && sourceType === 'file' && activeMedia && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">
                      {activeMedia.file.name}
                    </p>
                    <p className="text-slate-500 mt-0.5 tabular-nums">
                      {formatFileSize(activeMedia.file.size)}
                      {vlogDurationSec ? ` · ${formatDuration(vlogDurationSec)}` : ''}
                      {` · ${vlogAspectRatio}`}
                    </p>
                  </div>
                  {vlogExceedsCloudinaryLimit && (
                    <button
                      type="button"
                      onClick={() => setSourceType('url')}
                      className="px-2.5 py-1 rounded-lg bg-[#1877F2] text-white font-bold shrink-0 cursor-pointer"
                    >
                      Use Media URL
                    </button>
                  )}
                </div>
              )}

              {/* Multiple selected thumbnails strip */}
              {mediaItems.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {mediaItems.map((item, idx) => {
                    const isPrimary = item.id === activeMedia?.id;
                    return (
                      <div key={item.id} className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveMediaId(item.id)}
                          className={`w-16 h-16 rounded-xl overflow-hidden border-2 cursor-pointer block ${
                            isPrimary ? 'border-[#1877F2] ring-2 ring-[#1877F2]/30' : 'border-slate-200'
                          }`}
                        >
                          {item.kind === 'video' ? (
                            <video src={item.url} className="w-full h-full object-cover" />
                          ) : (
                            <img src={item.url} alt="" className="w-full h-full object-cover" />
                          )}
                        </button>
                        <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-[#1877F2] text-white text-[9px] font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeMediaItem(item.id)}
                          aria-label="Remove item"
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==================== STEP 2: REVIEW & AUDIENCE OPTIONS ==================== */}
          {step === 'review' && (
            <div className="space-y-3 pt-1">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-slate-700">Who can see your post?</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibility('public')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      visibility === 'public'
                        ? 'bg-[#E7F3FF] border-[#1877F2]'
                        : 'bg-white border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Globe
                      className={`w-4 h-4 mb-1 ${
                        visibility === 'public' ? 'text-[#1877F2]' : 'text-slate-500'
                      }`}
                    />
                    <p className="text-xs font-bold text-slate-900">Public</p>
                    <p className="text-[10px] text-slate-500">Anyone on SocialX</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('private')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      visibility === 'private'
                        ? 'bg-[#E7F3FF] border-[#1877F2]'
                        : 'bg-white border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Lock
                      className={`w-4 h-4 mb-1 ${
                        visibility === 'private' ? 'text-[#1877F2]' : 'text-slate-500'
                      }`}
                    />
                    <p className="text-xs font-bold text-slate-900">Only me</p>
                    <p className="text-[10px] text-slate-500">Private to you</p>
                  </button>
                </div>
              </div>

              {/* Media URL Fallback (non-vlog modes only; vlog has dedicated Media URL tab) */}
              {!isVlogMode && (
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-[#1877F2]" />
                      Media URL fallback
                    </span>
                    <button
                      type="button"
                      onClick={() => setSourceType(sourceType === 'url' ? 'file' : 'url')}
                      className="text-xs font-semibold text-[#1877F2] cursor-pointer"
                    >
                      {sourceType === 'url' ? 'Use file upload' : 'Paste URL'}
                    </button>
                  </div>
                  {sourceType === 'url' && (
                    <input
                      type="url"
                      value={mediaUrl}
                      maxLength={LIMITS.url}
                      onChange={(e) => setMediaUrl(e.target.value)}
                      placeholder="https://example.com/photo.jpg"
                      className="w-full h-10 rounded-xl bg-slate-100 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* ==================== "MANAGE" PERMISSION BANNER + GALLERY VIEW (NON-VLOG) ==================== */}
          {step === 'compose' && panel === 'none' && !isVlogMode && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              {!galleryPermissionDismissed && (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F0F2F5] px-3.5 py-2.5 border border-slate-200/80">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800">
                      Limited photo access
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Select more photos or videos from your device gallery.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-full bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      Manage
                    </button>
                    <button
                      type="button"
                      onClick={() => setGalleryPermissionDismissed(true)}
                      aria-label="Dismiss banner"
                      className="w-6 h-6 rounded-full hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Gallery Header + Select Multiple Toggle */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Gallery</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSourceType('url');
                      setPanel('url');
                    }}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" />
                    Media URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectMultiple((v) => !v)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      selectMultiple
                        ? 'bg-[#1877F2] text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    Select multiple
                  </button>
                </div>
              </div>

              {/* Compact Gallery Grid */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-square rounded-2xl border-2 border-dashed border-[#CBD8EC] bg-[#F8FAFD] hover:bg-[#EAF2FE] flex flex-col items-center justify-center gap-1 text-[#1877F2] cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-6 h-6" />
                  <span className="text-[11px] font-bold">Add media</span>
                </button>
                {mediaItems.map((item, idx) => {
                  const selected = item.id === activeMedia?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveMediaId(item.id)}
                      className={`relative aspect-square rounded-2xl overflow-hidden border-2 cursor-pointer ${
                        selected ? 'border-[#1877F2]' : 'border-slate-200'
                      }`}
                    >
                      {item.kind === 'video' ? (
                        <video src={item.url} className="w-full h-full object-cover" />
                      ) : (
                        <img src={item.url} alt="" className="w-full h-full object-cover" />
                      )}
                      {selectMultiple && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#1877F2] text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
                          {idx + 1}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Progress Bar (0%-100%) with File Name, Size, Cancel & Retry */}
          {(progress !== null || submitting || uploadCanceled || uploadFailed) && (
            <div className="rounded-2xl border border-[#DCE5F2] bg-[#F4F8FE] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">
                    {activeMedia?.file.name || (isVlogMode ? 'Publishing vlog...' : 'Uploading...')}
                  </p>
                  {activeMedia && (
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {formatFileSize(activeMedia.file.size)}
                      {submitting
                        ? ` · ${uploadStage || 'Uploading to Cloudinary'}`
                        : uploadCanceled
                          ? ' · Canceled'
                          : uploadFailed
                            ? ' · Failed'
                            : ''}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {progress !== null && (
                    <span className="tabular-nums font-bold text-[#1877F2]">
                      {progress}%
                    </span>
                  )}
                  {submitting && (
                    <button
                      type="button"
                      onClick={handleCancelUpload}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-600 hover:border-red-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  {!submitting && (uploadCanceled || uploadFailed) && (
                    <button
                      type="button"
                      onClick={() => void handlePublish()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1877F2] text-white text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Retry
                    </button>
                  )}
                </div>
              </div>
              {progress !== null && (
                <div className="h-2.5 w-full rounded-full bg-[#DCE9FA] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      uploadFailed || uploadCanceled ? 'bg-red-500' : 'bg-[#1877F2]'
                    }`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {isVlogMode && vlogInfoMsg && !error && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-700 leading-relaxed">
              {vlogInfoMsg}
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          )}

          {step === 'review' && (
            <button
              type="button"
              disabled={submitting || !canAdvance}
              onClick={() => void handlePublish()}
              className="w-full h-12 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
            >
              {submitting
                ? 'Publishing...'
                : isVlogMode
                  ? visibility === 'private'
                    ? 'প্রাইভেট ভ্লগ আপলোড করুন'
                    : 'সরাসরি আপলোড করুন'
                  : visibility === 'private'
                    ? 'Post privately'
                    : 'Publish post'}
            </button>
          )}
        </div>

        {/* ==================== SLIDE-UP TOOL PANELS ==================== */}
        {panel === 'music' && (
          <div className="absolute inset-x-0 bottom-0 z-30 flex flex-col max-h-[75%]">
            <StoryMusicSheet
              selectedTrackId={activeTrack.id}
              isPlaying={musicPlaying}
              onSelectTrack={handleSelectMusicTrack}
              onTogglePlay={handleToggleMusicPlay}
              onRemoveTrack={() => handleSelectMusicTrack('none')}
              onDone={() => setPanel('none')}
            />
          </div>
        )}

        {panel === 'tag' && (
          <div className="border-t border-slate-200 bg-white px-4 py-3.5 space-y-3 max-h-[50%] overflow-y-auto shadow-2xl shrink-0">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-[#1877F2]" /> Tag / collaborate
              </h3>
              <button
                type="button"
                onClick={() => setPanel('none')}
                className="text-xs font-bold text-[#1877F2] cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tagQuery}
                onChange={(e) => setTagQuery(e.target.value)}
                placeholder="Search SocialX users..."
                className="w-full h-9 pl-9 pr-3 rounded-full bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
              />
            </div>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {tagCandidates.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-3">No matching users.</p>
              ) : (
                tagCandidates.map((u) => {
                  const selected = taggedUsers.includes(u.username);
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => toggleTaggedUser(u.username)}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer ${
                        selected ? 'bg-[#E7F3FF]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                        <div className="min-w-0 text-left">
                          <p className="text-sm font-semibold text-slate-900 truncate">{u.displayName}</p>
                          <p className="text-[11px] text-slate-500 truncate">@{u.username}</p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          selected ? 'bg-[#1877F2] text-white' : 'border border-slate-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {panel === 'location' && (
          <div className="border-t border-slate-200 bg-white px-4 py-3.5 space-y-3 shrink-0 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#1877F2]" /> Add Location
              </h3>
              <button
                type="button"
                onClick={() => setPanel('none')}
                className="text-xs font-bold text-[#1877F2] cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="City, neighborhood, or place..."
                className="flex-1 h-9 px-3.5 rounded-full bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
              />
              <button
                type="button"
                onClick={() => {
                  if (locationInput.trim()) setLocation(locationInput.trim());
                  setLocationInput('');
                  setPanel('none');
                }}
                className="px-4 h-9 rounded-full bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
              >
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {REEL_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    setLocation(loc);
                    setPanel('none');
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    location === loc
                      ? 'bg-[#1877F2] text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>
        )}

        {panel === 'gif' && (
          <div className="border-t border-slate-200 bg-white px-4 py-3.5 space-y-3 shrink-0 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Choose a GIF vibe</h3>
              <button
                type="button"
                onClick={() => setPanel('none')}
                className="text-xs font-bold text-[#1877F2] cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {GIF_PRESETS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setSelectedGifLabel(`${g.emoji} ${g.label}`);
                    setPanel('none');
                  }}
                  className={`h-16 rounded-2xl bg-gradient-to-br ${g.bg} text-white flex flex-col items-center justify-center gap-0.5 shadow-xs cursor-pointer`}
                >
                  <span className="text-xl">{g.emoji}</span>
                  <span className="text-[11px] font-bold">{g.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {panel === 'url' && (
          <div className="border-t border-slate-200 bg-white px-4 py-3.5 space-y-3 shrink-0 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-[#1877F2]" /> Attach Media URL
              </h3>
              <button
                type="button"
                onClick={() => setPanel('none')}
                className="text-xs font-bold text-[#1877F2] cursor-pointer"
              >
                Done
              </button>
            </div>
            <input
              type="url"
              value={mediaUrl}
              maxLength={LIMITS.url}
              onChange={(e) => {
                setSourceType('url');
                setMediaUrl(e.target.value);
              }}
              placeholder="https://example.com/photo.jpg"
              className="w-full h-10 rounded-xl bg-slate-100 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
            />
          </div>
        )}

        {panel === 'edit' && (
          <div className="border-t border-slate-200 bg-white px-4 py-3.5 space-y-3 shrink-0 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Pencil className="w-4 h-4 text-[#1877F2]" /> Edit media filter
              </h3>
              <button
                type="button"
                onClick={() => setPanel('none')}
                className="text-xs font-bold text-[#1877F2] cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {REEL_FILTERS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setFilterId(preset.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer border ${
                    filterId === preset.id
                      ? 'bg-[#1877F2] text-white border-[#1877F2]'
                      : 'bg-slate-100 text-slate-700 border-transparent'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ==================== BOTTOM SHORTCUTS (NON-VLOG ONLY) ==================== */}
        {!isVlogMode && step === 'compose' && panel !== 'music' && (
          <div className="border-t border-slate-200 bg-white px-4 py-2.5 flex items-center justify-around shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center gap-0.5 text-emerald-600 hover:bg-emerald-50 px-5 py-1.5 rounded-xl cursor-pointer transition-colors"
            >
              <ImageIcon className="w-5 h-5" />
              <span className="text-[11px] font-bold text-slate-700">Gallery</span>
            </button>

            <button
              type="button"
              onClick={() => setPanel(panel === 'gif' ? 'none' : 'gif')}
              className="flex flex-col items-center gap-0.5 text-teal-600 hover:bg-teal-50 px-5 py-1.5 rounded-xl cursor-pointer transition-colors"
            >
              <span className="text-xs font-black border-2 border-teal-600 rounded px-1 leading-tight">
                GIF
              </span>
              <span className="text-[11px] font-bold text-slate-700">GIF</span>
            </button>

            <button
              type="button"
              onClick={() => setIsLiveDraft((v) => !v)}
              className={`flex flex-col items-center gap-0.5 px-5 py-1.5 rounded-xl cursor-pointer transition-colors ${
                isLiveDraft ? 'bg-red-50 text-red-600' : 'text-red-500 hover:bg-red-50'
              }`}
            >
              <Radio className="w-5 h-5" />
              <span className="text-[11px] font-bold text-slate-700">Live</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
