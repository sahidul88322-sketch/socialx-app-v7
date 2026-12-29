import { useState } from 'react';
import { CheckCircle2, Flag, X } from 'lucide-react';
import type { UserReportReason } from '../types/socialx';
import { submitUserReport } from '../lib/callService';

const REASONS: { value: UserReportReason; label: string }[] = [
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'spam', label: 'Spam or unwanted messages' },
  { value: 'impersonation', label: 'Fake account or impersonation' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'scam', label: 'Scam or fraud' },
  { value: 'other', label: 'Other safety concern' },
];

interface ReportUserModalProps {
  open: boolean;
  reporterUid: string;
  reportedUser: { uid: string; name: string };
  conversationId?: string;
  onClose: () => void;
  onReported?: () => void;
}

export function ReportUserModal({
  open,
  reporterUid,
  reportedUser,
  conversationId,
  onClose,
  onReported,
}: ReportUserModalProps) {
  const [reason, setReason] = useState<UserReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await submitUserReport({
        reporterUid,
        reportedUid: reportedUser.uid,
        conversationId,
        reason,
        details: details.trim(),
      });
      setSubmitted(true);
      onReported?.();
    } catch {
      setError('Could not submit report right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleClose() {
    setSubmitted(false);
    setDetails('');
    setReason('harassment');
    setError(null);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl border border-[#E2E9F3] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E9F3] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="w-4.5 h-4.5 text-rose-600" />
            <h3 className="text-base font-bold text-[#0F172A]">Report {reportedUser.name}</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close report dialog"
            className="w-9 h-9 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center text-[#334155] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submitted ? (
          <div className="p-6 text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
            <h4 className="text-lg font-bold text-[#0F172A]">Report submitted</h4>
            <p className="text-sm text-[#52627A]">
              Thank you for helping keep SocialX safe. Your report is private and has been logged for review.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-2 h-10 px-6 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] text-white text-sm font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
            <p className="text-xs text-[#52627A]">
              Choose the reason that best describes the issue. {reportedUser.name} will not be notified that you reported them.
            </p>

            <div className="space-y-1.5">
              {REASONS.map((item) => (
                <label
                  key={item.value}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                    reason === item.value
                      ? 'border-[#1877F2] bg-[#EAF2FE]/60 text-[#0F172A] font-semibold'
                      : 'border-[#E2E9F3] text-[#334155] hover:bg-[#F8FAFD]'
                  }`}
                >
                  <input
                    type="radio"
                    name="reportReason"
                    value={item.value}
                    checked={reason === item.value}
                    onChange={() => setReason(item.value)}
                    className="accent-[#1877F2]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                Additional details (optional)
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share any context that can help review this report..."
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
              />
            </div>

            {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="h-10 px-4 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-sm font-semibold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
