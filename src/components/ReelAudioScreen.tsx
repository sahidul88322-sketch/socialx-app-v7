import { useMemo } from 'react';
import {
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  Disc3,
  Music2,
  Play,
  Share2,
} from 'lucide-react';
import type { Reel } from '../types/socialx';
import {
  formatReelAudioLabel,
  isOriginalAudioTrack,
  normalizeAudioKey,
} from '../lib/reelActionsService';
import { formatCompactCount } from '../lib/validation';
import { Avatar } from './Avatar';

interface ReelAudioScreenProps {
  open: boolean;
  sourceReel: Reel | null;
  allReels: Reel[];
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (payload: {
    key: string;
    title: string;
    creatorName: string;
    audioLabel: string;
  }) => void;
  onUseAudio: (audioLabel: string, audioUrl?: string) => void;
  onOpenProfile: (authorUid: string) => void;
  onSelectReel: (reelId: string) => void;
  onNotify: (msg: string) => void;
}

export function ReelAudioScreen({
  open,
  sourceReel,
  allReels,
  isSaved,
  onClose,
  onToggleSave,
  onUseAudio,
  onOpenProfile,
  onSelectReel,
  onNotify,
}: ReelAudioScreenProps) {
  const audioMeta = useMemo(() => {
    if (!sourceReel) return null;
    const creatorName = (sourceReel.authorName || 'Creator').trim();
    const audioLabel = formatReelAudioLabel(creatorName, sourceReel.audioTrack);
    const isOriginal = isOriginalAudioTrack(sourceReel.audioTrack);
    const title = isOriginal ? 'Original audio' : sourceReel.audioTrack || 'Original audio';
    const key = normalizeAudioKey(audioLabel);
    const duration = sourceReel.durationLabel || '0:00';

    const matchingReels = allReels.filter((r) => {
      const label = formatReelAudioLabel(r.authorName, r.audioTrack);
      return normalizeAudioKey(label) === key;
    });

    const reelsList = matchingReels.length > 0 ? matchingReels : [sourceReel];
    return {
      key,
      title,
      creatorName,
      creatorId: sourceReel.authorId,
      creatorAvatar: sourceReel.authorPhotoURL,
      audioLabel,
      duration,
      coverUrl: sourceReel.thumbnailURL || sourceReel.authorPhotoURL,
      reelsList,
    };
  }, [sourceReel, allReels]);

  if (!open || !audioMeta) return null;

  async function handleShareAudio() {
    if (!audioMeta) return;
    const text = `${audioMeta.audioLabel} on SocialX`;
    try {
      if (navigator.share) {
        await navigator.share({ title: audioMeta.title, text });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      onNotify('Audio link info copied');
    } catch {
      onNotify('Ready to share audio');
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] bg-white text-[#050505] flex flex-col sm:items-center sm:justify-center sm:bg-slate-950/50"
      role="dialog"
      aria-modal="true"
      aria-label={audioMeta.title}
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-[460px] bg-white sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="h-14 px-3 border-b border-[#E4E6EB] flex items-center justify-between shrink-0 bg-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to reels"
            className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
          >
            <ChevronLeft className="w-6.5 h-6.5 stroke-[2.2]" />
          </button>
          <h1 className="text-[17px] font-bold text-[#050505] truncate px-2">
            {audioMeta.title}
          </h1>
          <button
            type="button"
            onClick={() => void handleShareAudio()}
            aria-label="Share audio"
            className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
          >
            <Share2 className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto">
          {/* Audio Hero */}
          <div className="px-4 pt-5 pb-4 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="relative w-20 h-20 rounded-2xl overflow-hidden bg-gradient-to-br from-[#0B4FD6] via-[#1877F2] to-[#38BDF8] shrink-0 shadow-sm flex items-center justify-center">
                {audioMeta.coverUrl ? (
                  <img
                    src={audioMeta.coverUrl}
                    alt={audioMeta.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Music2 className="w-8 h-8 text-white" />
                )}
                <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center">
                  <Disc3 className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <h2 className="text-[19px] font-extrabold text-[#050505] leading-tight truncate">
                  {audioMeta.title}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile(audioMeta.creatorId);
                  }}
                  className="flex items-center gap-1.5 min-w-0 max-w-full cursor-pointer hover:opacity-85"
                >
                  <Avatar
                    src={audioMeta.creatorAvatar}
                    name={audioMeta.creatorName}
                    size="xs"
                  />
                  <span className="text-[13.5px] font-semibold text-[#050505] truncate">
                    {audioMeta.creatorName}
                  </span>
                  <BadgeCheck className="w-4 h-4 text-[#1877F2] fill-[#1877F2]/15 shrink-0" />
                </button>
                <p className="text-[12.5px] text-[#65676B] tabular-nums">
                  {audioMeta.reelsList.length}{' '}
                  {audioMeta.reelsList.length === 1 ? 'reel' : 'reels'} · {audioMeta.duration}
                </p>
              </div>
            </div>

            {/* Action Buttons: Use Audio + Save audio */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onUseAudio(audioMeta.audioLabel, sourceReel?.mediaURL)}
                className="h-11 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-[14px] font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors"
              >
                <Music2 className="w-4 h-4" />
                Use Audio
              </button>
              <button
                type="button"
                onClick={() =>
                  onToggleSave({
                    key: audioMeta.key,
                    title: audioMeta.title,
                    creatorName: audioMeta.creatorName,
                    audioLabel: audioMeta.audioLabel,
                  })
                }
                className={`h-11 rounded-xl text-[14px] font-bold flex items-center justify-center gap-2 border cursor-pointer transition-colors ${
                  isSaved
                    ? 'bg-[#EAF2FE] border-[#1877F2] text-[#1877F2]'
                    : 'bg-[#F0F2F5] border-transparent hover:bg-[#E4E6EB] text-[#050505]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#1877F2]' : ''}`} />
                {isSaved ? 'Saved' : 'Save audio'}
              </button>
            </div>
          </div>

          {/* Reels using this audio */}
          <div className="border-t border-[#E4E6EB]">
            <div className="px-4 py-2.5 flex items-center justify-between">
              <p className="text-[12.5px] font-bold text-[#65676B] uppercase tracking-wider">
                Reels using this audio
              </p>
              <span className="text-[12px] font-semibold text-[#65676B] tabular-nums">
                {audioMeta.reelsList.length}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-[2px] pb-6">
              {audioMeta.reelsList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectReel(item.id);
                    onClose();
                  }}
                  className="relative aspect-[9/16] bg-black overflow-hidden group cursor-pointer"
                >
                  {item.thumbnailURL || item.mediaType === 'image' ? (
                    <img
                      src={item.thumbnailURL || item.mediaURL}
                      alt={item.caption || item.authorName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <video
                      src={item.mediaURL}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent" />
                  <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-white tabular-nums drop-shadow-sm">
                    <Play className="w-3 h-3 fill-white" />
                    {formatCompactCount(item.likesCount || 0)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
