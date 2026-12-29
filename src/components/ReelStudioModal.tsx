import { useEffect, useRef, useState } from 'react';
import type { PublicUser } from '../types/socialx';
import {
  deriveCloudinaryVideoPosterUrl,
  isValidCloudinaryVideoUrl,
  isValidHttpsVideoUrl,
  uploadImageToCloudinary,
  uploadVideoWithSegmentsToCloudinary,
} from '../lib/cloudinary';
import {
  createReel,
  createStory,
  saveReelToRealtimeDb,
  saveVideoSegments,
} from '../lib/socialxService';
import {
  classifyMediaFile,
  detectMediaTypeFromUrl,
  isValidSafeUrl,
  makeSafeId,
  resolveMediaContentType,
} from '../lib/validation';
import { ReelCameraModal, type SelectedCameraAudio } from './ReelCameraModal';
import { ReelEditorScreen, type ReelEditorState } from './ReelEditorScreen';
import { ReelMediaPickerScreen } from './ReelMediaPickerScreen';
import { ReelPublishScreen, type ReelPublishSettings } from './ReelPublishScreen';

export interface BackgroundReelUploadPayload {
  reelId: string;
  sourceFile: File | null;
  draft: ReelEditorState;
  settings: ReelPublishSettings;
}

interface ReelStudioModalProps {
  open: boolean;
  currentUser: PublicUser | null;
  users: PublicUser[];
  initialAudioTrack?: string | null;
  initialAudioUrl?: string | null;
  initialStep?: 'picker' | 'publish' | 'editor';
  onRequireAuth: () => void;
  onClose: () => void;
  onStartBackgroundReelUpload?: (payload: BackgroundReelUploadPayload) => void;
  onPublished: (
    reelId: string,
    details: { scheduled: boolean; sharedToStory: boolean; rtdbSaved?: boolean; rtdbReason?: string }
  ) => void;
  onNotify: (msg: string) => void;
}

const DEFAULT_EDITOR: ReelEditorState = {
  mediaURL: '',
  mediaType: 'video',
  fileName: 'socialx_reel.mp4',
  audioTrack: 'Original audio',
  audioUrl: undefined,
  muted: false,
  filterId: 'none',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  trimStart: 0,
  trimEnd: 0,
  duration: 0,
  cropRatio: '9:16',
  overlays: [],
  playbackRate: 1,
  greenScreen: false,
};

const DEFAULT_PUBLISH: ReelPublishSettings = {
  caption: '',
  location: '',
  taggedPeople: [],
  visibility: 'public',
  scheduledFor: '',
  shareToStory: false,
  sharedGroups: [],
  coverBlob: null,
  coverPreviewUrl: '',
};

export function ReelStudioModal({
  open,
  currentUser,
  users,
  initialAudioTrack,
  initialAudioUrl,
  initialStep,
  onRequireAuth,
  onClose,
  onStartBackgroundReelUpload,
  onPublished,
  onNotify,
}: ReelStudioModalProps) {
  const [step, setStep] = useState<'picker' | 'publish' | 'editor'>('publish');
  const [sourceFile, setSourceFile] = useState<File | null>(null);

  const [draft, setDraft] = useState<ReelEditorState>(DEFAULT_EDITOR);
  const [settings, setSettings] = useState<ReelPublishSettings>(DEFAULT_PUBLISH);

  const [progress, setProgress] = useState<number | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const publishingRef = useRef(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  function cleanupUrls() {
    if (draft.mediaURL.startsWith('blob:')) URL.revokeObjectURL(draft.mediaURL);
    if (settings.coverPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(settings.coverPreviewUrl);
  }

  function resetAll(revokeUrls = true) {
    if (revokeUrls) cleanupUrls();
    setStep('publish');
    setSourceFile(null);
    setDraft(DEFAULT_EDITOR);
    setSettings(DEFAULT_PUBLISH);
    setProgress(null);
    setUploadStatus(null);
    setSubmitting(false);
    setPublishError(null);
    setCameraOpen(false);
    publishingRef.current = false;
  }

  useEffect(() => {
    if (!open) return;
    setPublishError(null);
    if (initialStep) {
      setStep(initialStep);
    } else if (initialAudioTrack) {
      setStep('picker');
    }
    if (initialAudioTrack || initialAudioUrl) {
      setDraft((prev) => ({
        ...prev,
        audioTrack: initialAudioTrack || prev.audioTrack,
        audioUrl: initialAudioUrl || undefined,
      }));
    }
  }, [open, initialAudioTrack, initialAudioUrl, initialStep]);

  if (!open) return null;

  function handleClose() {
    if (submitting) return;
    resetAll();
    onClose();
  }

  function handlePickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPublishError(null);

    const mediaKind = classifyMediaFile(file);
    if (!mediaKind) {
      setPublishError('Please select a valid video (MP4, WebM, MOV) or image file.');
      return;
    }
    const isVideo = mediaKind === 'video';
    const maxBytes = isVideo ? 100 * 1024 * 1024 : 15 * 1024 * 1024;
    if (file.size <= 0) {
      setPublishError('Selected file appears to be empty. Please choose another file.');
      return;
    }
    if (file.size > maxBytes) {
      setPublishError(`File exceeds maximum size (${isVideo ? '100 MB' : '15 MB'}).`);
      return;
    }

    cleanupUrls();
    const blobUrl = URL.createObjectURL(file);
    setSourceFile(file);
    setDraft((prev) => ({
      ...DEFAULT_EDITOR,
      audioTrack: prev.audioTrack || 'Original audio',
      filterId: prev.filterId,
      playbackRate: prev.playbackRate || 1,
      greenScreen: Boolean(prev.greenScreen),
      mediaURL: blobUrl,
      mediaType: mediaKind,
      fileName: file.name || (isVideo ? 'socialx_reel.mp4' : 'socialx_reel.jpg'),
    }));
    setSettings((prev) => ({
      ...prev,
      coverBlob: null,
      coverPreviewUrl: '',
    }));
    if (step === 'picker') {
      setStep('editor');
    }
  }

  function handleRecordedVideo(file: File, selectedAudio: SelectedCameraAudio) {
    setPublishError(null);
    cleanupUrls();
    const blobUrl = URL.createObjectURL(file);
    setSourceFile(file);
    setDraft((prev) => ({
      ...DEFAULT_EDITOR,
      audioTrack: selectedAudio.label || prev.audioTrack || 'Original audio',
      audioUrl: selectedAudio.url,
      filterId: prev.filterId,
      playbackRate: prev.playbackRate || 1,
      greenScreen: Boolean(prev.greenScreen),
      mediaURL: blobUrl,
      mediaType: 'video',
      fileName: file.name || `socialx_reel_${Date.now()}.webm`,
    }));
    setSettings((prev) => ({
      ...prev,
      coverBlob: null,
      coverPreviewUrl: '',
    }));
    setCameraOpen(false);
    setStep('editor');
  }

  function handleUseVideoUrl(rawUrl: string) {
    setPublishError(null);
    const trimmed = rawUrl.trim();
    if (!isValidSafeUrl(trimmed, false)) {
      setPublishError('Enter a valid HTTPS video or image URL.');
      return;
    }
    cleanupUrls();
    const detected = detectMediaTypeFromUrl(trimmed);
    setSourceFile(null);
    setDraft((prev) => ({
      ...DEFAULT_EDITOR,
      audioTrack: prev.audioTrack || 'Original audio',
      filterId: prev.filterId,
      playbackRate: prev.playbackRate || 1,
      greenScreen: Boolean(prev.greenScreen),
      mediaURL: trimmed,
      mediaType: detected === 'video' ? 'video' : 'image',
      fileName: detected === 'video' ? 'socialx_reel.mp4' : 'socialx_reel.jpg',
    }));
    setSettings((prev) => ({
      ...prev,
      coverBlob: null,
      coverPreviewUrl: '',
    }));
    if (step === 'picker') {
      setStep('editor');
    }
  }

  function handleDownload() {
    if (!draft.mediaURL) {
      setPublishError('Select a video first to download or save.');
      return;
    }
    try {
      const link = document.createElement('a');
      link.href = draft.mediaURL;
      link.download = draft.fileName || 'socialx_reel.mp4';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onNotify('Reel saved to your device');
    } catch {
      onNotify('Use your browser menu to save this video');
    }
  }

  async function handlePublish() {
    if (publishingRef.current) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!draft.mediaURL) {
      setPublishError('Please select a video from your gallery first.');
      fileInputRef.current?.click();
      return;
    }

    if (onStartBackgroundReelUpload) {
      const reelId = makeSafeId('reel');
      const payload: BackgroundReelUploadPayload = {
        reelId,
        sourceFile,
        draft: { ...draft },
        settings: { ...settings },
      };
      resetAll(false);
      onClose();
      onStartBackgroundReelUpload(payload);
      return;
    }

    publishingRef.current = true;
    setSubmitting(true);
    setPublishError(null);

    try {
      const reelId = makeSafeId('reel');
      let finalMediaUrl = draft.mediaURL;
      let cloudinaryPublicId = '';
      let segmentedResult: Awaited<ReturnType<typeof uploadVideoWithSegmentsToCloudinary>> | null = null;

      if (sourceFile) {
        setProgress(0);
        if (draft.mediaType === 'video') {
          setUploadStatus('Uploading video to Cloudinary...');
          segmentedResult = await uploadVideoWithSegmentsToCloudinary(sourceFile, {
            videoId: reelId,
            onProgress: (pct, stage) => {
              setProgress(Math.min(86, pct));
              if (stage) setUploadStatus(stage);
            },
          });
          if (!isValidCloudinaryVideoUrl(segmentedResult.original.secure_url)) {
            throw new Error('Cloudinary returned an invalid video URL. Reel was not published.');
          }
          finalMediaUrl = segmentedResult.original.secure_url;
          cloudinaryPublicId = segmentedResult.original.public_id;
        } else {
          setUploadStatus('Uploading image to Cloudinary...');
          const uploaded = await uploadImageToCloudinary(sourceFile, (pct) =>
            setProgress(Math.min(86, pct))
          );
          finalMediaUrl = uploaded.secure_url;
          cloudinaryPublicId = uploaded.public_id;
        }
      }

      let finalThumbUrl =
        draft.mediaType === 'video' ? deriveCloudinaryVideoPosterUrl(finalMediaUrl) : '';
      if (settings.coverBlob) {
        setUploadStatus('Uploading cover image...');
        setProgress(88);
        const coverContentType =
          settings.coverBlob instanceof File
            ? resolveMediaContentType(settings.coverBlob)
            : settings.coverBlob.type || 'image/jpeg';
        const coverFile = new File(
          [settings.coverBlob],
          `cover_${Date.now()}.jpg`,
          { type: coverContentType.startsWith('image/') ? coverContentType : 'image/jpeg' }
        );
        const uploadedCover = await uploadImageToCloudinary(coverFile, (pct) =>
          setProgress(Math.min(95, 88 + Math.round(pct * 0.07)))
        );
        finalThumbUrl = uploadedCover.secure_url;
      }

      let rtdbSaved: boolean | undefined;
      let rtdbReason: string | undefined;
      if (cloudinaryPublicId) {
        setUploadStatus('Saving video record to Firebase...');
        setProgress(96);
        const rtdbResult = await saveReelToRealtimeDb({
          id: reelId,
          authorId: currentUser.uid,
          authorName: currentUser.displayName,
          authorUsername: currentUser.username,
          secure_url: finalMediaUrl,
          public_id: cloudinaryPublicId,
          thumbnailURL: finalThumbUrl || undefined,
          caption: settings.caption,
          visibility: settings.visibility,
          location: settings.location || undefined,
          mediaType: draft.mediaType,
          videoId: segmentedResult ? reelId : undefined,
          originalMediaURL: segmentedResult?.original.secure_url,
          originalPublicId: segmentedResult?.original.public_id,
          segmentDurationSec: segmentedResult?.segmentDurationSec,
          segmentCount: segmentedResult ? segmentedResult.segments.length : undefined,
          segmentationStatus: segmentedResult?.segmentationStatus,
          segments: segmentedResult?.segments,
        });
        rtdbSaved = rtdbResult.saved;
        rtdbReason = rtdbResult.reason;
      }

      setUploadStatus('Publishing Reel...');
      setProgress(98);

      const overlaysJson =
        draft.overlays.length > 0 ? JSON.stringify(draft.overlays).slice(0, 3990) : undefined;

      await createReel(currentUser, {
        id: reelId,
        caption: settings.caption,
        mediaURL: finalMediaUrl,
        mediaType: draft.mediaType,
        thumbnailURL: finalThumbUrl || undefined,
        cloudinaryPublicId: cloudinaryPublicId || undefined,
        videoId: segmentedResult ? reelId : undefined,
        originalMediaURL: segmentedResult?.original.secure_url,
        originalPublicId: segmentedResult?.original.public_id,
        segmentDurationSec: segmentedResult?.segmentDurationSec,
        segmentCount: segmentedResult ? segmentedResult.segments.length : undefined,
        segmentationStatus: segmentedResult?.segmentationStatus,
        audioTrack: draft.audioTrack || 'Original audio',
        visibility: settings.visibility,
        location: settings.location || undefined,
        taggedPeople: settings.taggedPeople,
        scheduledFor: settings.scheduledFor || undefined,
        shareToStory: settings.shareToStory,
        sharedGroups: settings.sharedGroups,
        filterId: draft.filterId,
        trimStart: draft.trimStart,
        trimEnd: draft.trimEnd > 0 ? draft.trimEnd : undefined,
        cropRatio: draft.cropRatio,
        brightness: draft.brightness,
        contrast: draft.contrast,
        saturation: draft.saturation,
        overlaysJson,
      });

      const verifiedSegments = (segmentedResult?.segments ?? []).filter((s) =>
        isValidHttpsVideoUrl(s.mediaURL)
      );
      if (verifiedSegments.length > 0) {
        await saveVideoSegments('reels', reelId, currentUser.uid, verifiedSegments);
      }

      let sharedToStory = false;
      if (settings.shareToStory && settings.visibility === 'public') {
        try {
          await createStory(currentUser, {
            mediaURL: finalMediaUrl,
            mediaType: draft.mediaType,
            caption: settings.caption.slice(0, 240),
          });
          sharedToStory = true;
        } catch {
          // Reel succeeded; skip story error gracefully
        }
      }

      setProgress(100);
      const isScheduled = Boolean(settings.scheduledFor);
      resetAll();
      onPublished(reelId, {
        scheduled: isScheduled,
        sharedToStory,
        rtdbSaved,
        rtdbReason,
      });
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not publish Reel.';
      setPublishError(msg);
    } finally {
      publishingRef.current = false;
      setSubmitting(false);
      setProgress(null);
      setUploadStatus(null);
    }
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handlePickFile}
        className="hidden"
      />

      {cameraOpen ? (
        <ReelCameraModal
          open={cameraOpen}
          audioTrack={draft.audioTrack}
          audioUrl={draft.audioUrl}
          filterId={draft.filterId}
          greenScreen={draft.greenScreen}
          onChangeAudio={(next) =>
            setDraft((prev) => ({
              ...prev,
              audioTrack: next.label,
              audioUrl: next.url,
            }))
          }
          onClose={() => setCameraOpen(false)}
          onRecorded={handleRecordedVideo}
        />
      ) : step === 'picker' ? (
        <ReelMediaPickerScreen
          draft={draft}
          error={publishError}
          onChangeDraft={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onPickGallery={() => fileInputRef.current?.click()}
          onOpenCamera={() => {
            setPublishError(null);
            setCameraOpen(true);
          }}
          onUseVideoUrl={handleUseVideoUrl}
          onContinueToEditor={() => setStep('editor')}
          onClose={handleClose}
        />
      ) : step === 'editor' && draft.mediaURL ? (
        <ReelEditorScreen
          draft={draft}
          onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onBack={() => setStep(initialStep === 'picker' ? 'picker' : 'publish')}
          onChangeMedia={() => fileInputRef.current?.click()}
          onNext={() => setStep('publish')}
          onDownload={handleDownload}
        />
      ) : (
        <ReelPublishScreen
          draft={draft}
          settings={settings}
          currentUser={currentUser}
          users={users}
          progress={progress}
          uploadStatus={uploadStatus}
          submitting={submitting}
          error={publishError}
          onChangeSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onPickVideo={() => fileInputRef.current?.click()}
          onUseVideoUrl={handleUseVideoUrl}
          onOpenEditor={() => setStep('editor')}
          onBack={handleClose}
          onDownload={handleDownload}
          onPublish={() => void handlePublish()}
        />
      )}
    </>
  );
}
