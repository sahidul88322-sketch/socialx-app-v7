import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import {
  maskBankAccountStrict,
  type BankDraftState,
} from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface ConfirmSaveScreenProps {
  draft: BankDraftState;
  saving: boolean;
  error?: string | null;
  onConfirmSave: () => void;
  onCancel: () => void;
  onBack: () => void;
}

export function ConfirmSaveScreen({
  draft,
  saving,
  error,
  onConfirmSave,
  onCancel,
  onBack,
}: ConfirmSaveScreenProps) {
  return (
    <PaymentScreenShell
      title="Confirm & Save"
      stepBadge="Screen 11"
      subtitle="Save your bank transfer payout account privately to your SocialX UID."
      onBack={onBack}
      footer={
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onConfirmSave}
            className="w-full h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4.5 h-4.5" />
            )}
            Confirm &amp; Save
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={onBack}
              className="h-11 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="h-11 rounded-2xl bg-white hover:bg-rose-50 border border-[#CBD5E1] text-rose-700 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      }
    >
      <BlueGoldCard className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#0B4FD6] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5.5 h-5.5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Ready to save</h2>
            <p className="text-xs text-[#475569]">Bank Transfer Only · Owner-only access</p>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#DCE6F5] p-4 space-y-2.5 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-[#64748B]">Account Holder</span>
            <span className="font-bold text-[#0F172A] text-right truncate">
              {draft.accountHolderName}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[#64748B]">Bank</span>
            <span className="font-bold text-[#0F172A] text-right truncate">
              {draft.bankName}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[#64748B]">Account Number</span>
            <span className="font-bold text-[#0F172A] tabular-nums">
              {maskBankAccountStrict(draft.bankAccountNumber)}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[#64748B]">IFSC Code</span>
            <span className="font-bold text-[#0F172A]">{draft.ifscCode}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[#64748B]">Country / Currency</span>
            <span className="font-bold text-[#0F172A]">
              {draft.bankCountry} · {draft.bankCurrency}
            </span>
          </div>
        </div>

        <p className="text-xs text-[#475569] leading-relaxed">
          Saving sets your payout account status to{' '}
          <strong className="text-[#0F172A]">Pending verification</strong>. Your earnings
          balance, payout history, and weeklyTargets remain unchanged. Next, complete
          your PAN, Tax, Address &amp; Date of Birth verification (Screens 13–18).
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700 break-words overflow-hidden leading-relaxed"
          >
            {error}
          </p>
        )}
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
