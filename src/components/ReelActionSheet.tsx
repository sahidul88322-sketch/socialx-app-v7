import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Bookmark,
  ChevronRight,
  Download,
  Globe,
  Pencil,
  Pin,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { Reel } from '../types/socialx';
import type { ReelUserPrefs } from '../lib/reelActionsService';

interface ReelActionSheetProps {
  open: boolean;
  reel: Reel | null;
  isOwner: boolean;
  isSaved: boolean;
  prefs: ReelUserPrefs;
  pinnedCount: number;
  onClose: () => void;
  onToggleSave: () => void;
  onUpdatePrefs: (patch: Partial<ReelUserPrefs>, toastMessage: string) => void;
  onDownload: () => void;
  onConfirmDelete: (reel: Reel) => Promise<void> | void;
  onNotify: (msg: string) => void;
}

type ActiveEditor = null | 'edit' | 'audio' | 'report';

const AUDIO_LANGUAGES = [
  'Original audio',
  'English',
  'Bangla (বাংলা)',
  'Hindi',
  'Auto-detect',
];

export function ReelActionSheet({
  open,
  reel,
  isOwner,
  isSaved,
  prefs,
  pinnedCount,
  onClose,
  onToggleSave,
  onUpdatePrefs,
  onDownload,
  onConfirmDelete,
  onNotify,
}: ReelActionSheetProps) {
  const [editor, setEditor] = useState<ActiveEditor>(null);
  const [draftCaption, setDraftCaption] = useState('');
  const [draftReport, setDraftReport] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) {
      setEditor(null);
      setDeleteDialogOpen(false);
      setDeleting(false);
      return;
    }
    setDraftCaption(prefs.editedCaption ?? reel?.caption ?? '');
    setDraftReport('');
    setDeleteDialogOpen(false);
    setDeleting(false);
  }, [open, reel?.id, reel?.caption, prefs.editedCaption]);

  if (!open || !reel) return null;

  const isPinned = Boolean(prefs.pinned);
  const isHighlighted = Boolean(prefs.highlighted);
  const isArchived = Boolean(prefs.archived);
  const audioLabel = prefs.audioLanguage || reel.audioTrack || 'Original audio';

  function handlePinToggle() {
    if (!isPinned && pinnedCount >= 3) {
      onNotify('You can pin up to 3 reels.');
      return;
    }
    onUpdatePrefs(
      { pinned: !isPinned },
      !isPinned ? 'Pinned to your reels.' : 'Unpinned from your reels.'
    );
  }

  async function handleDeleteConfirmed() {
    if (!reel || !isOwner || deleting) return;
    setDeleting(true);
    try {
      await onConfirmDelete(reel);
      setDeleteDialogOpen(false);
      onClose();
    } catch {
      setDeleting(false);
      onNotify('Could not delete reel. Please try again.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-[1px] flex items-end justify-center"
      onClick={() => {
        if (!deleting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Reel options"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] max-h-[86dvh] bg-[#F0F2F5] rounded-t-3xl flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Drag Handle + Close Button */}
        <div className="pt-2.5 pb-2 px-4 flex items-center justify-between shrink-0">
          <div className="w-8" />
          <div className="w-10 h-1.5 rounded-full bg-[#CBD5E1]" />
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            aria-label="Close menu"
            className="w-8 h-8 rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF] disabled:opacity-50 flex items-center justify-center text-[#050505] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable 3-Card Grouped Menu */}
        <div className="flex-1 overflow-y-auto px-3 pb-6 space-y-3">
          {/* Card 1: Save, Highlight, Pin, Edit */}
          <div className="bg-white rounded-2xl overflow-hidden shadow-xs divide-y divide-[#F0F2F5]">
            <button
              type="button"
              onClick={onToggleSave}
              className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer transition-colors"
            >
              <Bookmark
                className={`w-5.5 h-5.5 shrink-0 ${
                  isSaved ? 'fill-[#1877F2] text-[#1877F2]' : 'text-[#050505]'
                }`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#050505] leading-snug">
                  {isSaved ? 'Saved to list' : 'Save to list'}
                </p>
                <p className="text-[12.5px] text-[#65676B] leading-snug">
                  {isSaved ? 'Saved to your list. Tap to remove.' : 'Save this video to your list.'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdatePrefs(
                  { highlighted: !isHighlighted },
                  !isHighlighted ? 'Added to highlight.' : 'Removed from highlight.'
                )
              }
              className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer transition-colors"
            >
              <Star
                className={`w-5.5 h-5.5 shrink-0 ${
                  isHighlighted ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#050505]'
                }`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#050505] leading-snug">
                  Add to highlight
                </p>
                <p className="text-[12.5px] text-[#65676B] leading-snug">
                  Add a reel directly to a highlight
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handlePinToggle}
              className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer transition-colors"
            >
              <Pin
                className={`w-5.5 h-5.5 shrink-0 ${
                  isPinned ? 'fill-[#1877F2] text-[#1877F2]' : 'text-[#050505]'
                }`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#050505] leading-snug">
                  Pin to your reels
                </p>
                <p className="text-[12.5px] text-[#65676B] leading-snug">
                  You can pin up to 3 reels.
                </p>
              </div>
            </button>

            <div>
              <button
                type="button"
                onClick={() => setEditor(editor === 'edit' ? null : 'edit')}
                className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer transition-colors"
              >
                <Pencil className="w-5.5 h-5.5 shrink-0 text-[#050505]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[#050505] leading-snug">
                    Edit reel
                  </p>
                  <p className="text-[12.5px] text-[#65676B] leading-snug">
                    Edit caption, tags, cover photo, and more.
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#65676B] shrink-0" />
              </button>
              {editor === 'edit' && (
                <div className="px-4 pb-3 space-y-2 bg-[#F8FAFC]">
                  <textarea
                    rows={3}
                    value={draftCaption}
                    onChange={(e) => setDraftCaption(e.target.value)}
                    placeholder="Edit reel caption or tags..."
                    className="w-full rounded-xl border border-[#DCE5F2] bg-white px-3 py-2 text-sm text-[#050505] focus:outline-none focus:border-[#1877F2]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditor(null)}
                      className="h-8 px-3 rounded-lg bg-[#E4E6EB] text-xs font-semibold text-[#050505] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdatePrefs({ editedCaption: draftCaption.trim() }, 'Reel updated.');
                        setEditor(null);
                      }}
                      className="h-8 px-3 rounded-lg bg-[#1877F2] text-xs font-semibold text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Download reel, Audio and language */}
          <div className="bg-white rounded-2xl overflow-hidden shadow-xs divide-y divide-[#F0F2F5]">
            <button
              type="button"
              onClick={onDownload}
              className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer transition-colors"
            >
              <Download className="w-5.5 h-5.5 shrink-0 text-[#050505]" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#050505] leading-snug">
                  Download reel
                </p>
                <p className="text-[12.5px] text-[#65676B] leading-snug">
                  Save this reel to your device.
                </p>
              </div>
            </button>

            <div>
              <button
                type="button"
                onClick={() => setEditor(editor === 'audio' ? null : 'audio')}
                className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer transition-colors"
              >
                <Globe className="w-5.5 h-5.5 shrink-0 text-[#050505]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[#050505] leading-snug">
                    Audio and language
                  </p>
                  <p className="text-[12.5px] text-[#65676B] leading-snug truncate">
                    View or adjust original audio settings.
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#65676B] shrink-0" />
              </button>
              {editor === 'audio' && (
                <div className="px-4 pb-3 flex flex-wrap gap-1.5 bg-[#F8FAFC]">
                  {AUDIO_LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => {
                        onUpdatePrefs({ audioLanguage: lang }, `Audio set to ${lang}.`);
                        setEditor(null);
                      }}
                      className={`h-8 px-3 rounded-full text-xs font-semibold cursor-pointer ${
                        audioLabel === lang
                          ? 'bg-[#1877F2] text-white'
                          : 'bg-white border border-[#DCE5F2] text-[#050505]'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Archive/Delete (owner only) & Something went wrong */}
          <div className="bg-white rounded-2xl overflow-hidden shadow-xs divide-y divide-[#F0F2F5]">
            {isOwner && (
              <button
                type="button"
                onClick={() =>
                  onUpdatePrefs(
                    { archived: !isArchived },
                    !isArchived ? 'Video moved to archive.' : 'Video restored from archive.'
                  )
                }
                className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer transition-colors"
              >
                <Archive className="w-5.5 h-5.5 shrink-0 text-[#050505]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[#050505] leading-snug">
                    {isArchived ? 'Unarchive video' : 'Archive video'}
                  </p>
                  <p className="text-[12.5px] text-[#65676B] leading-snug">
                    {isArchived
                      ? 'Restore this video to your active list.'
                      : 'Move this video or story clip to archive.'}
                  </p>
                </div>
              </button>
            )}

            {isOwner && (
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(true)}
                className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-red-50/70 cursor-pointer transition-colors"
              >
                <Trash2 className="w-5.5 h-5.5 shrink-0 text-[#E41E3F]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[#E41E3F] leading-snug">
                    Delete
                  </p>
                  <p className="text-[12.5px] text-[#65676B] leading-snug">
                    Permanently delete this reel from your profile.
                  </p>
                </div>
              </button>
            )}

            <div>
              <button
                type="button"
                onClick={() => setEditor(editor === 'report' ? null : 'report')}
                className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#F7F8FA] cursor-pointer transition-colors"
              >
                <AlertCircle className="w-5.5 h-5.5 shrink-0 text-[#050505]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[#050505] leading-snug">
                    Something went wrong
                  </p>
                  <p className="text-[12.5px] text-[#65676B] leading-snug">
                    Report a technical issue with this video.
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#65676B] shrink-0" />
              </button>
              {editor === 'report' && (
                <div className="px-4 pb-3 space-y-2 bg-[#F8FAFC]">
                  <textarea
                    rows={2}
                    value={draftReport}
                    onChange={(e) => setDraftReport(e.target.value)}
                    placeholder="Describe the issue..."
                    className="w-full rounded-xl border border-[#DCE5F2] bg-white px-3 py-2 text-sm text-[#050505] focus:outline-none focus:border-[#1877F2]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditor(null)}
                      className="h-8 px-3 rounded-lg bg-[#E4E6EB] text-xs font-semibold text-[#050505] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNotify('Thanks! Your report has been recorded.');
                        setDraftReport('');
                        setEditor(null);
                      }}
                      className="h-8 px-3 rounded-lg bg-[#1877F2] text-xs font-semibold text-white cursor-pointer"
                    >
                      Submit
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Dialog ("Delete reel?" -> Cancel / Delete) */}
      {deleteDialogOpen && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (!deleting) setDeleteDialogOpen(false);
          }}
          className="fixed inset-0 z-[90] bg-black/60 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-reel-title"
          aria-describedby="delete-reel-desc"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-2xl bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="space-y-1.5">
              <h2
                id="delete-reel-title"
                className="text-[18px] font-bold text-[#050505]"
              >
                Delete reel?
              </h2>
              <p
                id="delete-reel-desc"
                className="text-[13.5px] text-[#65676B] leading-snug"
              >
                This will permanently remove this reel from your profile.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteDialogOpen(false)}
                className="h-9 px-4 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] disabled:opacity-50 text-[13.5px] font-semibold text-[#050505] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteConfirmed()}
                className="h-9 px-4 rounded-xl bg-[#E41E3F] hover:bg-[#C91A37] disabled:opacity-60 text-[13.5px] font-semibold text-white cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
