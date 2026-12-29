import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Film,
  Image as ImageIcon,
  Link2,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import {
  isValidCloudinaryVideoUrl,
  isValidHttpsVideoUrl,
  uploadImageToCloudinary,
  uploadVideoWithSegmentsToCloudinary,
} from '../lib/cloudinary';
import { createPost, saveVideoSegments } from '../lib/socialxService';
import {
  incrementWeeklyDashboardPostCount,
  saveUserUploadToRealtimeDb,
} from '../lib/creatorDashboardService';
import {
  classifyMediaFile,
  detectMediaTypeFromUrl,
  formatFileSize,
  getExternalVideoEmbed,
  isValidSafeUrl,
  LIMITS,
  makeSafeId,
} from '../lib/validation';

const CLOUDINARY_FREE_MAX_BYTES = 100 * 1024 * 1024; // 100 MB

interface QuickMediaUploadModalProps {
  open: boolean;
  currentUser: PublicUser | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onUploaded: (mediaType: 'image' | 'video') => void;
}

export function QuickMediaUploadModal({
  open,
  currentUser,
  onClose,
  onRequireAuth,
  onUploaded,
}: QuickMediaUploadModalProps) {
  const [sourceType, setSourceType] = useState<'file' | 'url'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedKind, setSelectedKind] = useState<'image' | 'video' | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [exceedsLimit, setExceedsLimit] = useState(false);

  const [progress, setProgress] = useState<number | null>(null);
  const [uploadStage, setUploadStage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [canceled, setCanceled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
      setSourceType('file');
      setSelectedFile(null);
      setSelectedKind(null);
      setPreviewUrl('');
      setMediaUrl('');
      setExceedsLimit(false);
      setProgress(null);
      setUploading(false);
      setCanceled(false);
      setFailed(false);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const urlEmbed = useMemo(
    () => (sourceType === 'url' ? getExternalVideoEmbed(mediaUrl.trim()) : null),
    [sourceType, mediaUrl]
  );

  const isUrlValid = useMemo(
    () => isValidSafeUrl(mediaUrl.trim(), false),
    [mediaUrl]
  );

  const canUpload =
    (sourceType === 'file' && Boolean(selectedFile && selectedKind && !exceedsLimit)) ||
    (sourceType === 'url' && isUrlValid);

  if (!open) return null;

  function clearFile() {
    if (previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setSelectedKind(null);
    setPreviewUrl('');
    setExceedsLimit(false);
    setProgress(null);
    setCanceled(false);
    setFailed(false);
    setError(null);
  }

  function handleCancel() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setCanceled(true);
    }
  }

  function handleClose() {
    if (uploading) {
      handleCancel();
      return;
    }
    onClose();
  }

  function handleFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setCanceled(false);
    setFailed(false);
    setProgress(null);

    const kind = classifyMediaFile(file);
    if (!kind) {
      setError('Select a photo (JPG, PNG, WebP, GIF) or video (MP4, MOV, WebM, MKV, AVI).');
      return;
    }
    if (file.size <= 0) {
      setError('Selected file appears empty.');
      return;
    }

    if (previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }

    setSelectedFile(file);
    setSelectedKind(kind);
    setPreviewUrl(URL.createObjectURL(file));
    setSourceType('file');

    if (file.size > CLOUDINARY_FREE_MAX_BYTES) {
      setExceedsLimit(true);
      setError(
        `${file.name} (${formatFileSize(file.size)}) exceeds Cloudinary's 100 MB free limit. Switch to Media URL to post larger videos.`
      );
    } else if (kind === 'video') {
      setExceedsLimit(false);
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      const probeUrl = URL.createObjectURL(file);
      probe.onloadedmetadata = () => {
        URL.revokeObjectURL(probeUrl);
        if (Number.isFinite(probe.duration) && probe.duration > 60.5) {
          setExceedsLimit(true);
          setError(
            `Videos must be 60 seconds or shorter (${Math.round(probe.duration)}s selected). Choose one complete video up to 1 minute.`
          );
        }
      };
      probe.onerror = () => {
        URL.revokeObjectURL(probeUrl);
      };
      probe.src = probeUrl;
    } else {
      setExceedsLimit(false);
    }
  }

  async function handleSubmit() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!canUpload) return;

    setUploading(true);
    setError(null);
    setCanceled(false);
    setFailed(false);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const uploadId = makeSafeId('upload');
      let finalUrl = '';
      let finalType: 'image' | 'video' = 'image';
      let finalSource: 'cloudinary' | 'external_url' = 'cloudinary';
      let segmentedResult: Awaited<ReturnType<typeof uploadVideoWithSegmentsToCloudinary>> | null = null;

      if (sourceType === 'file' && selectedFile && selectedKind) {
        setProgress(0);
        if (selectedKind === 'video') {
          setUploadStage('Uploading video...');
          segmentedResult = await uploadVideoWithSegmentsToCloudinary(selectedFile, {
            videoId: uploadId,
            onProgress: (pct, stage) => {
              setProgress(pct);
              if (stage) setUploadStage(stage);
            },
            signal: controller.signal,
          });
          if (!isValidCloudinaryVideoUrl(segmentedResult.original.secure_url)) {
            throw new Error('Cloudinary returned an invalid video URL. Please retry.');
          }
          finalUrl = segmentedResult.original.secure_url;
        } else {
          const uploaded = await uploadImageToCloudinary(selectedFile, (pct) => setProgress(pct), {
            signal: controller.signal,
          });
          finalUrl = uploaded.secure_url;
        }
        finalType = selectedKind;
        finalSource = 'cloudinary';
      } else {
        finalUrl = mediaUrl.trim();
        finalSource = 'external_url';
        finalType =
          urlEmbed?.kind === 'iframe' || detectMediaTypeFromUrl(finalUrl) === 'video'
            ? 'video'
            : 'image';
      }

      await saveUserUploadToRealtimeDb(uploadId, {
        authorUid: currentUser.uid,
        mediaType: finalType,
        mediaUrl: finalUrl,
        sourceType: finalSource,
        createdAt: Date.now(),
      });

      await createPost(currentUser, {
        id: uploadId,
        text: '',
        mediaURL: finalUrl,
        mediaType: finalType,
        videoId: segmentedResult ? uploadId : undefined,
        originalMediaURL: segmentedResult?.original.secure_url,
        originalPublicId: segmentedResult?.original.public_id,
        segmentDurationSec: segmentedResult?.segmentDurationSec,
        segmentCount: segmentedResult ? segmentedResult.segments.length : undefined,
        segmentationStatus: segmentedResult?.segmentationStatus,
        visibility: 'public',
      });

      const verifiedSegments = (segmentedResult?.segments ?? []).filter((s) =>
        isValidHttpsVideoUrl(s.mediaURL)
      );
      if (verifiedSegments.length > 0) {
        await saveVideoSegments('posts', uploadId, currentUser.uid, verifiedSegments);
      }

      await incrementWeeklyDashboardPostCount(currentUser.uid);

      abortRef.current = null;
      onUploaded(finalType);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      if (msg.toLowerCase().includes('canceled')) {
        setCanceled(true);
        setError('Upload canceled.');
      } else {
        setFailed(true);
        setError(msg);
      }
    } finally {
      abortRef.current = null;
      setUploading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upload photo or video"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,video/*,.mp4,.mov,.webm,.mkv,.avi"
        onChange={handleFilePicked}
        className="hidden"
      />

      <div className="w-full sm:max-w-md max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 h-14 px-4 border-b border-[#E4E6EB] flex items-center justify-between">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <h2 className="text-[16px] font-bold text-[#050505]">Upload</h2>

          <button
            type="button"
            disabled={!canUpload || uploading}
            onClick={() => void handleSubmit()}
            className={`h-8 px-4 rounded-full text-[13px] font-bold transition-colors ${
              canUpload && !uploading
                ? 'bg-[#1877F2] hover:bg-[#1463CC] text-white cursor-pointer'
                : 'bg-[#E4E6EB] text-[#94A3B8] cursor-not-allowed'
            }`}
          >
            {uploading ? 'Uploading...' : 'Post'}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Source Switch */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F0F2F5] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setSourceType('file');
                setError(null);
              }}
              className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                sourceType === 'file'
                  ? 'bg-white text-[#1877F2] shadow-xs'
                  : 'text-[#52627A]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Photo / Video
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceType('url');
                setExceedsLimit(false);
                setError(null);
              }}
              className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                sourceType === 'url'
                  ? 'bg-white text-[#1877F2] shadow-xs'
                  : 'text-[#52627A]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Media URL
            </button>
          </div>

          {/* File Picker */}
          {sourceType === 'file' && !selectedFile && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[210px] rounded-2xl border-2 border-dashed border-[#B7CCF0] bg-[#F4F8FE] hover:bg-[#EAF2FE] flex flex-col items-center justify-center gap-3 p-6 text-center cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-white shadow-xs flex items-center justify-center text-emerald-600">
                  <ImageIcon className="w-5.5 h-5.5" />
                </span>
                <span className="w-11 h-11 rounded-2xl bg-white shadow-xs flex items-center justify-center text-[#1877F2]">
                  <Film className="w-5.5 h-5.5" />
                </span>
              </div>
              <span className="text-[14.5px] font-bold text-[#050505]">
                Tap to select photo or video
              </span>
              <span className="text-[12px] text-[#65676B]">
                JPG, PNG, WebP, GIF · MP4, MOV, WebM, MKV, AVI
              </span>
            </button>
          )}

          {/* File Preview (no forced crop) */}
          {sourceType === 'file' && selectedFile && previewUrl && (
            <div className="space-y-2.5">
              <div className="relative rounded-2xl bg-black overflow-hidden flex items-center justify-center max-h-[320px]">
                {selectedKind === 'video' ? (
                  <video
                    src={previewUrl}
                    controls
                    playsInline
                    className="w-full max-h-[320px] object-contain"
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt="Selected preview"
                    className="w-full max-h-[320px] object-contain"
                  />
                )}
                <button
                  type="button"
                  onClick={clearFile}
                  aria-label="Remove file"
                  className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl border border-[#E4E6EB] bg-[#F8FAFC] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#050505] truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-[#65676B] tabular-nums">
                    {formatFileSize(selectedFile.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[#1877F2] font-bold shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>
            </div>
          )}

          {/* Media URL Input (for large >100MB videos or direct links) */}
          {sourceType === 'url' && (
            <div className="space-y-3">
              <input
                type="url"
                value={mediaUrl}
                maxLength={LIMITS.url}
                onChange={(e) => {
                  setMediaUrl(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="https://youtube.com/... or https://drive.google.com/..."
                className="w-full h-11 rounded-xl border border-[#CBD2D9] focus:border-[#1877F2] bg-white px-3.5 text-sm text-[#050505] placeholder:text-[#94A3B8] outline-none"
              />
              {isUrlValid && (
                <div className="rounded-2xl bg-black overflow-hidden aspect-video flex items-center justify-center">
                  {urlEmbed?.kind === 'iframe' ? (
                    <iframe
                      src={urlEmbed.src}
                      title="Media preview"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                      className="w-full h-full border-0"
                    />
                  ) : detectMediaTypeFromUrl(mediaUrl.trim()) === 'video' ? (
                    <video
                      src={mediaUrl.trim()}
                      controls
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <img
                      src={mediaUrl.trim()}
                      alt="Media preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Progress Bar (0%-100%) + Cancel / Retry */}
          {(progress !== null || uploading || canceled || failed) && (
            <div className="rounded-2xl border border-[#DCE5F2] bg-[#F4F8FE] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#050505] truncate">
                    {selectedFile?.name || 'Publishing...'}
                  </p>
                  {selectedFile && (
                    <p className="text-[11px] text-[#65676B] tabular-nums">
                      {formatFileSize(selectedFile.size)}
                      {uploading && uploadStage ? ` · ${uploadStage}` : ''}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {progress !== null && (
                    <span className="tabular-nums font-bold text-[#1877F2]">
                      {progress}%
                    </span>
                  )}
                  {uploading && (
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#334155] hover:text-red-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  {!uploading && (canceled || failed) && (
                    <button
                      type="button"
                      onClick={() => void handleSubmit()}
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
                      canceled || failed ? 'bg-red-500' : 'bg-[#1877F2]'
                    }`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 leading-relaxed flex items-center justify-between gap-2">
              <span>{error}</span>
              {exceedsLimit && (
                <button
                  type="button"
                  onClick={() => setSourceType('url')}
                  className="px-2.5 py-1 rounded-lg bg-[#1877F2] text-white font-bold shrink-0 cursor-pointer"
                >
                  Media URL
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
