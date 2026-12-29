import { useRef, useState } from 'react';
import { Clapperboard, UploadCloud } from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import {
  deriveCloudinaryVideoPosterUrl,
  isValidCloudinaryVideoUrl,
  isValidHttpsVideoUrl,
  uploadVideoWithSegmentsToCloudinary,
} from '../lib/cloudinary';
import {
  createPost,
  createReel,
  createStory,
  saveReelToRealtimeDb,
  saveVideoSegments,
  saveVlogToRealtimeDb,
} from '../lib/socialxService';
import {
  computeAspectRatioLabel,
  makeSafeId,
} from '../lib/validation';

const MAX_DURATION_SEC = 60;
const STALE_UPLOAD_KEYS = [
  'pendingUpload',
  'failedVlog',
  'socialx_active_upload',
  'activeReelUpload',
];

interface CreatorUploadCardProps {
  currentUser: PublicUser | null;
  onRequireAuth: () => void;
  onPublished?: (kind: 'vlog' | 'reel') => void;
}

export function CreatorUploadCard({
  currentUser,
  onRequireAuth,
  onPublished,
}: CreatorUploadCardProps) {
  const [kind, setKind] = useState<'vlog' | 'reel'>('vlog');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'only_me'>('public');
  const [scheduleAt, setScheduleAt] = useState('');
  const [shareStory, setShareStory] = useState(false);
  const [shareGroups, setShareGroups] = useState(false);
  const [monetiseEnabled, setMonetiseEnabled] = useState(true);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('প্রস্তুত');
  const [statusTone, setStatusTone] = useState<'neutral' | 'info' | 'success' | 'error'>('neutral');
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const probeUrl = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      const sec = Math.round(v.duration || 0);
      if (v.videoWidth > 0 && v.videoHeight > 0) {
        setAspectRatio(computeAspectRatioLabel(v.videoWidth, v.videoHeight));
      }
      URL.revokeObjectURL(probeUrl);
      if (sec > MAX_DURATION_SEC) {
        setSelectedFile(null);
        setDurationSec(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setStatusTone('error');
        setStatusText('১ মিনিটের বেশি ভিডিও নেওয়া যাবে না।');
        return;
      }
      setSelectedFile(file);
      setDurationSec(sec);
      setStatusTone('success');
      setStatusText(`প্রস্তুত: ${file.name} (${sec}s)`);
    };
    v.onerror = () => {
      URL.revokeObjectURL(probeUrl);
      setSelectedFile(null);
      setDurationSec(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setStatusTone('error');
      setStatusText('ভিডিও ফাইলটি পড়া যায়নি।');
    };
    v.src = probeUrl;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      setStatusTone('error');
      setStatusText('আগে লগইন করুন।');
      onRequireAuth();
      return;
    }
    if (!title.trim()) {
      setStatusTone('error');
      setStatusText('শিরোনাম লিখুন।');
      return;
    }
    if (!selectedFile) {
      setStatusTone('error');
      setStatusText('১ মিনিটের মধ্যে একটি ভিডিও বেছে নিন।');
      return;
    }

    setSubmitting(true);
    setProgress(0);
    setStatusTone('info');
    setStatusText('Uploading... 0%');

    try {
      const contentId = makeSafeId(kind === 'reel' ? 'reel' : 'vlog');
      const segmented = await uploadVideoWithSegmentsToCloudinary(selectedFile, {
        videoId: contentId,
        onProgress: (pct, stage) => {
          setProgress(pct);
          setStatusTone('info');
          setStatusText(stage || `Uploading... ${pct}%`);
        },
      });
      const uploaded = segmented.original;
      if (!isValidCloudinaryVideoUrl(uploaded.secure_url)) {
        throw new Error('Cloudinary returned an invalid video URL. Upload was not published.');
      }
      const verifiedSegments = segmented.segments.filter((s) => isValidHttpsVideoUrl(s.mediaURL));

      setProgress(95);
      setStatusText('Saving full video to Firebase...');

      const visibility: 'public' | 'private' = privacy === 'only_me' ? 'private' : 'public';
      const thumbUrl = deriveCloudinaryVideoPosterUrl(uploaded.secure_url);
      const safeTitle = title.trim();
      const safeDesc = desc.trim();
      const combinedText = [
        safeDesc,
        monetiseEnabled ? '' : '',
        scheduleAt ? `Scheduled: ${scheduleAt}` : '',
        shareGroups ? 'Shared to groups' : '',
      ]
        .filter(Boolean)
        .join('\n');
      const fileSizeMB =
        typeof uploaded.bytes === 'number' && uploaded.bytes > 0
          ? Number((uploaded.bytes / (1024 * 1024)).toFixed(2))
          : Number((selectedFile.size / (1024 * 1024)).toFixed(2));
      const finalDuration =
        segmented.durationSec ??
        (typeof uploaded.duration === 'number' && uploaded.duration > 0
          ? Math.round(uploaded.duration)
          : durationSec);
      const detectedAspect =
        uploaded.width && uploaded.height
          ? computeAspectRatioLabel(uploaded.width, uploaded.height)
          : aspectRatio;

      if (kind === 'reel') {
        await saveReelToRealtimeDb({
          id: contentId,
          authorId: currentUser.uid,
          authorName: currentUser.displayName,
          authorUsername: currentUser.username,
          secure_url: uploaded.secure_url,
          public_id: uploaded.public_id,
          thumbnailURL: thumbUrl || undefined,
          caption: safeTitle + (safeDesc ? `\n${safeDesc}` : ''),
          visibility,
          mediaType: 'video',
          videoId: contentId,
          originalMediaURL: uploaded.secure_url,
          originalPublicId: uploaded.public_id,
          segmentDurationSec: segmented.segmentDurationSec,
          segmentCount: verifiedSegments.length,
          segmentationStatus: segmented.segmentationStatus,
          segments: verifiedSegments,
        });

        await createReel(currentUser, {
          id: contentId,
          caption: safeTitle + (safeDesc ? `\n${safeDesc}` : ''),
          mediaURL: uploaded.secure_url,
          mediaType: 'video',
          thumbnailURL: thumbUrl || undefined,
          cloudinaryPublicId: uploaded.public_id,
          videoId: contentId,
          originalMediaURL: uploaded.secure_url,
          originalPublicId: uploaded.public_id,
          segmentDurationSec: segmented.segmentDurationSec,
          segmentCount: verifiedSegments.length,
          segmentationStatus: segmented.segmentationStatus,
          audioTrack: `Original audio — ${currentUser.displayName}`,
          visibility,
          scheduledFor: scheduleAt || undefined,
          shareToStory: shareStory,
          sharedGroups: shareGroups ? ['My groups'] : undefined,
        });

        if (verifiedSegments.length > 0) {
          await saveVideoSegments('reels', contentId, currentUser.uid, verifiedSegments);
        }
      } else {
        await saveVlogToRealtimeDb(contentId, currentUser.uid, {
          title: safeTitle,
          description: combinedText || safeDesc,
          videoUrl: uploaded.secure_url,
          thumbnailUrl: thumbUrl,
          sourceType: 'cloudinary',
          aspectRatio: detectedAspect,
          durationSec: finalDuration,
          fileSizeMB,
          videoId: contentId,
          originalVideoUrl: uploaded.secure_url,
          originalPublicId: uploaded.public_id,
          segmentDurationSec: segmented.segmentDurationSec,
          segmentCount: verifiedSegments.length,
          segmentationStatus: segmented.segmentationStatus,
          segments: verifiedSegments,
        });

        await createPost(currentUser, {
          id: contentId,
          postType: 'vlog',
          title: safeTitle,
          text: combinedText || safeDesc,
          mediaURL: uploaded.secure_url,
          mediaType: 'video',
          thumbnailURL: thumbUrl,
          sourceType: 'cloudinary',
          aspectRatio: detectedAspect,
          durationSec: finalDuration,
          fileSizeMB,
          videoId: contentId,
          originalMediaURL: uploaded.secure_url,
          originalPublicId: uploaded.public_id,
          segmentDurationSec: segmented.segmentDurationSec,
          segmentCount: verifiedSegments.length,
          segmentationStatus: segmented.segmentationStatus,
          visibility,
        });

        if (verifiedSegments.length > 0) {
          await saveVideoSegments('posts', contentId, currentUser.uid, verifiedSegments);
        }
      }

      if (shareStory && visibility === 'public') {
        try {
          await createStory(currentUser, {
            mediaURL: uploaded.secure_url,
            mediaType: 'video',
            caption: safeTitle.slice(0, 240),
          });
        } catch {
          // Primary post/reel succeeded; ignore story mirror errors
        }
      }

      STALE_UPLOAD_KEYS.forEach((key) => {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Ignore storage errors
        }
      });

      setProgress(100);
      setStatusTone('success');
      setStatusText('Published! Creator Dashboard ও Feed-এ সেভ হয়েছে।');
      setTitle('');
      setDesc('');
      setScheduleAt('');
      setShareStory(false);
      setShareGroups(false);
      setMonetiseEnabled(true);
      setSelectedFile(null);
      setDurationSec(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
      onPublished?.(kind);
    } catch (err) {
      setStatusTone('error');
      setStatusText(err instanceof Error && err.message ? err.message : 'সেভ করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  }

  const statusClass =
    statusTone === 'error'
      ? 'text-[#DC2626]'
      : statusTone === 'success'
        ? 'text-[#059669]'
        : statusTone === 'info'
          ? 'text-[#2563EB]'
          : 'text-[#334155]';

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-xs space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#1877F2] flex items-center justify-center">
            {kind === 'reel' ? (
              <Clapperboard className="w-4 h-4" />
            ) : (
              <UploadCloud className="w-4 h-4" />
            )}
          </span>
          <h3 className="text-[16px] font-bold text-[#050505]">
            SocialX Creator Upload
          </h3>
        </div>
        <select
          aria-label="Upload type"
          value={kind}
          onChange={(e) => setKind(e.target.value === 'reel' ? 'reel' : 'vlog')}
          disabled={submitting}
          className="px-2.5 py-1.5 border border-[#94A3B8] rounded-lg text-[12px] font-semibold bg-white text-[#0F172A]"
        >
          <option value="vlog">Vlog</option>
          <option value="reel">Reel</option>
        </select>
      </div>

      <div>
        <label
          htmlFor="socialx-cu-title"
          className="block text-[13px] font-semibold text-[#0F172A] mb-1"
        >
          শিরোনাম / ক্যাপশন *
        </label>
        <input
          id="socialx-cu-title"
          type="text"
          required
          value={title}
          disabled={submitting}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="যেমন: #Video 820p Vlog"
          className="w-full px-3 py-2 border border-[#94A3B8] focus:border-[#2563EB] rounded-lg text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="socialx-cu-desc"
          className="block text-[13px] font-semibold text-[#0F172A] mb-1"
        >
          বিবরণ (ঐচ্ছিক)
        </label>
        <textarea
          id="socialx-cu-desc"
          rows={2}
          value={desc}
          disabled={submitting}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="কন্টেন্ট সম্পর্কে লিখুন..."
          className="w-full px-3 py-2 border border-[#94A3B8] focus:border-[#2563EB] rounded-lg text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] outline-none resize-none"
        />
      </div>

      <div>
        <label
          htmlFor="socialx-cu-file"
          className="block text-[13px] font-semibold text-[#0F172A] mb-1"
        >
          ভিডিও ফাইল (সরাসরি আপলোড · সর্বোচ্চ ১ মিনিট)
        </label>
        <input
          ref={fileInputRef}
          id="socialx-cu-file"
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          disabled={submitting}
          onChange={handleFileChange}
          className="w-full text-[13px] text-[#334155] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#EFF6FF] file:text-[#1D4ED8] file:font-semibold hover:file:bg-[#DBEAFE] file:cursor-pointer"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="socialx-cu-privacy"
            className="block text-[12px] font-semibold text-[#0F172A] mb-1"
          >
            Who can see?
          </label>
          <select
            id="socialx-cu-privacy"
            value={privacy}
            disabled={submitting}
            onChange={(e) =>
              setPrivacy(e.target.value === 'only_me' ? 'only_me' : 'public')
            }
            className="w-full px-2.5 py-2 border border-[#94A3B8] rounded-lg text-[13px] bg-white text-[#0F172A]"
          >
            <option value="public">Public</option>
            <option value="only_me">Only me</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="socialx-cu-schedule"
            className="block text-[12px] font-semibold text-[#0F172A] mb-1"
          >
            Schedule (ঐচ্ছিক)
          </label>
          <input
            id="socialx-cu-schedule"
            type="datetime-local"
            value={scheduleAt}
            disabled={submitting}
            onChange={(e) => setScheduleAt(e.target.value)}
            className="w-full px-2 py-1.5 border border-[#94A3B8] rounded-lg text-[12px] text-[#0F172A]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-x-3.5 gap-y-2 text-[12px] text-[#334155]">
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={shareStory}
            disabled={submitting}
            onChange={(e) => setShareStory(e.target.checked)}
            className="accent-[#2563EB]"
          />
          <span>Share to story</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={shareGroups}
            disabled={submitting}
            onChange={(e) => setShareGroups(e.target.checked)}
            className="accent-[#2563EB]"
          />
          <span>Share to groups</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={monetiseEnabled}
            disabled={submitting}
            onChange={(e) => setMonetiseEnabled(e.target.checked)}
            className="accent-[#2563EB]"
          />
          <span>Monetise ($0.20 RPM)</span>
        </label>
      </div>

      <div className="h-[7px] bg-[#E2E8F0] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#2563EB] transition-all duration-200"
          style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
        />
      </div>

      <p className={`text-[13px] font-medium ${statusClass}`}>{statusText}</p>

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-2.5 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[14px] font-semibold cursor-pointer transition-colors"
      >
        {submitting ? 'Publishing...' : 'Publish to Creator Dashboard & Feed'}
      </button>
    </form>
  );
}
