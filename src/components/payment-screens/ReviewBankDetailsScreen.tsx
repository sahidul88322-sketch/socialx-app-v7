import { ArrowRight, Edit3, ShieldCheck } from 'lucide-react';
import {
  maskBankAccountStrict,
  type BankDraftState,
  type PaymentScreenId,
} from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface ReviewBankDetailsScreenProps {
  draft: BankDraftState;
  onEditScreen: (screen: PaymentScreenId) => void;
  onNext: () => void;
  onBack: () => void;
}

export function ReviewBankDetailsScreen({
  draft,
  onEditScreen,
  onNext,
  onBack,
}: ReviewBankDetailsScreenProps) {
  const rows: { label: string; value: string; screen: PaymentScreenId }[] = [
    {
      label: 'Account Holder Name',
      value: draft.accountHolderName || 'Not set',
      screen: 'AccountHolderScreen',
    },
    {
      label: 'Bank Name',
      value: draft.bankName || 'Not set',
      screen: 'BankNameScreen',
    },
    {
      label: 'Bank Account Number',
      value: maskBankAccountStrict(draft.bankAccountNumber),
      screen: 'BankAccountNumberScreen',
    },
    {
      label: 'IFSC Code',
      value: draft.ifscCode || 'Not set',
      screen: 'IFSCCodeScreen',
    },
    {
      label: 'Bank Country',
      value: draft.bankCountry || 'Not set',
      screen: 'BankCountryScreen',
    },
    {
      label: 'Bank Currency',
      value: draft.bankCurrency || 'Not set',
      screen: 'BankCurrencyScreen',
    },
  ];

  return (
    <PaymentScreenShell
      title="Review Bank Details"
      stepBadge="Screen 10"
      subtitle="Check every detail carefully before saving. Account numbers are always masked for safety."
      onBack={onBack}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onEditScreen('AccountHolderScreen')}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            Edit
          </button>
          <button
            type="button"
            onClick={onNext}
            className="flex-[1.5] h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            Next
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      }
    >
      <BlueGoldCard className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wide text-[#0B4FD6]">
            Bank Transfer Summary
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            <ShieldCheck className="w-3 h-3" />
            Masked
          </span>
        </div>

        <div className="rounded-xl bg-white border border-[#DCE6F5] divide-y divide-[#F1F5F9] overflow-hidden">
          {rows.map((row) => (
            <div
              key={row.label}
              className="px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-[11.5px] font-medium text-[#64748B]">{row.label}</p>
                <p className="text-sm font-bold text-[#0F172A] truncate tabular-nums">
                  {row.value}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEditScreen(row.screen)}
                className="text-xs font-semibold text-[#0B4FD6] hover:underline shrink-0 cursor-pointer"
              >
                Edit
              </button>
            </div>
          ))}
        </div>
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
