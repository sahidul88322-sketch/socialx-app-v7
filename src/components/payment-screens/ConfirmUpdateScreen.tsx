import { CheckCircle2, Loader2 } from 'lucide-react';
import type { PaymentAccount } from '../../types/socialx';
import {
  maskBankAccountStrict,
  type BankDraftState,
} from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface ConfirmUpdateScreenProps {
  existingAccount: PaymentAccount | null;
  draft: BankDraftState;
  saving: boolean;
  error?: string | null;
  onConfirmUpdate: () => void;
  onCancel: () => void;
}

export function ConfirmUpdateScreen({
  existingAccount,
  draft,
  saving,
  error,
  onConfirmUpdate,
  onCancel,
}: ConfirmUpdateScreenProps) {
  const prevMasked = existingAccount
    ? maskBankAccountStrict(existingAccount.bankAccountDetails || existingAccount.paymentDetails)
    : 'Not set';
  const nextMasked =
    draft.bankAccountNumber.trim().length >= 4
      ? maskBankAccountStrict(draft.bankAccountNumber)
      : draft.existingAccountMasked || prevMasked;

  const diffs = [
    {
      label: 'Account Holder Name',
      prev: existingAccount?.accountHolderName || 'Not set',
      next: draft.accountHolderName || 'Not set',
    },
    {
      label: 'Bank Name',
      prev: existingAccount?.bankName || 'Not set',
      next: draft.bankName || 'Not set',
    },
    {
      label: 'Bank Account Number',
      prev: prevMasked,
      next: nextMasked,
    },
    {
      label: 'IFSC Code',
      prev: existingAccount?.bankIfscCode || 'Not set',
      next: draft.ifscCode || 'Not set',
    },
    {
      label: 'Bank Country',
      prev: existingAccount?.bankCountry || 'Not set',
      next: draft.bankCountry || 'Not set',
    },
    {
      label: 'Bank Currency',
      prev: existingAccount?.bankCurrency || 'Not set',
      next: draft.bankCurrency || 'Not set',
    },
  ];

  return (
    <PaymentScreenShell
      title="Confirm Update"
      stepBadge="Screen 14"
      subtitle="Review your updated information before saving. Canceling preserves your existing details."
      onBack={onCancel}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onConfirmUpdate}
            className="flex-[1.5] h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4.5 h-4.5" />
            )}
            Confirm Update
          </button>
        </div>
      }
    >
      <BlueGoldCard className="space-y-3">
        <div className="rounded-xl bg-white border border-[#DCE6F5] divide-y divide-[#F1F5F9] overflow-hidden">
          {diffs.map((row) => {
            const changed = row.prev !== row.next;
            return (
              <div key={row.label} className="px-4 py-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[#64748B]">{row.label}</span>
                  {changed && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                      Updated
                    </span>
                  )}
                </div>
                {changed ? (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#94A3B8] line-through truncate">{row.prev}</span>
                    <span className="font-bold text-[#0F172A] truncate tabular-nums">
                      {row.next}
                    </span>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-[#0F172A] truncate tabular-nums">
                    {row.next}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-xs text-[#475569] leading-relaxed">
          Earnings balance, payout history, and weeklyTargets remain completely untouched.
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
