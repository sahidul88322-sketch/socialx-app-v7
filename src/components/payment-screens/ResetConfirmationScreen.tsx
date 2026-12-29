import { useState } from 'react';
import { AlertTriangle, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { PaymentScreenShell } from './PaymentScreenShell';

interface ResetConfirmationScreenProps {
  resetting: boolean;
  error?: string | null;
  onConfirmReset: () => void;
  onCancel: () => void;
}

export function ResetConfirmationScreen({
  resetting,
  error,
  onConfirmReset,
  onCancel,
}: ResetConfirmationScreenProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <PaymentScreenShell
      title="Reset Confirmation"
      stepBadge="Screen 15"
      subtitle="Explicit confirmation is required before clearing your saved payout method."
      onBack={onCancel}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={resetting}
            onClick={onCancel}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={resetting || !acknowledged}
            onClick={onConfirmReset}
            className="flex-[1.5] h-12 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {resetting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            Confirm Reset
          </button>
        </div>
      }
    >
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5.5 h-5.5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-rose-950">
              Reset &amp; Clear Payout Details?
            </h2>
            <p className="text-xs text-rose-800">Account status will return to Not set</p>
          </div>
        </div>
        <p className="text-xs text-rose-900 leading-relaxed">
          This removes your saved account holder name, bank name, bank account number, IFSC code, country, and currency from your payout profile.
        </p>
      </div>

      <div className="rounded-2xl border border-[#C9DDFB] bg-gradient-to-br from-[#EAF2FF] via-[#FFFFFF] to-[#FFF7DF] p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0B4FD6]">
          <ShieldCheck className="w-4 h-4" />
          Always Preserved
        </div>
        <ul className="text-xs text-[#334155] space-y-1.5 list-disc pl-5">
          <li>Earnings balance &amp; available balance</li>
          <li>All previous payout &amp; withdrawal history</li>
          <li>Creator dashboard weeklyTargets</li>
        </ul>
      </div>

      <label className="flex items-start gap-3 bg-white rounded-2xl border border-[#DCE6F5] p-4 cursor-pointer">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(e) => setAcknowledged(e.target.checked)}
          className="mt-0.5 w-4.5 h-4.5 accent-rose-600 rounded"
        />
        <span className="text-xs font-medium text-[#0F172A] leading-relaxed">
          I understand this will clear my saved bank details and reset my payment account status to <strong>Not set</strong>.
        </span>
      </label>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700 break-words overflow-hidden leading-relaxed"
        >
          {error}
        </p>
      )}
    </PaymentScreenShell>
  );
}
