import { useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface ConfirmBankAccountScreenProps {
  originalValue: string;
  value: string;
  onChange: (value: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function ConfirmBankAccountScreen({
  originalValue,
  value,
  onChange,
  onNext,
  onBack,
}: ConfirmBankAccountScreenProps) {
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanOriginal = originalValue.replace(/\s+/g, '').trim();
  const cleanConfirm = value.replace(/\s+/g, '').trim();
  const matches = Boolean(cleanOriginal && cleanConfirm === cleanOriginal);

  function handleNext() {
    if (!cleanConfirm) {
      setError('Please re-enter your bank account number to confirm.');
      return;
    }
    if (!matches) {
      setError('Account numbers do not match. Please double-check and try again.');
      return;
    }
    setError(null);
    onChange(cleanConfirm);
    onNext();
  }

  return (
    <PaymentScreenShell
      title="Confirm Bank Account"
      stepBadge="Screen 06 · Setup Step 5 of 8"
      subtitle="Re-enter your bank account number to prevent payout errors."
      onBack={onBack}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="flex-[1.5] h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            Next
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      }
    >
      <BlueGoldCard className="space-y-4">
        <div className="w-11 h-11 rounded-2xl bg-[#0B4FD6] text-white flex items-center justify-center">
          <CheckCircle2 className="w-5.5 h-5.5" />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="pa-confirm-account-number"
            className="block text-sm font-bold text-[#0F172A]"
          >
            Confirm Bank Account Number
          </label>
          <div className="relative">
            <input
              id="pa-confirm-account-number"
              type={show ? 'text' : 'password'}
              autoComplete="off"
              maxLength={34}
              value={value}
              autoFocus
              onChange={(e) => {
                onChange(e.target.value);
                if (error) setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleNext();
              }}
              placeholder="Re-enter account number"
              className="w-full h-12 rounded-xl bg-white border border-[#CBD5E1] pl-4 pr-12 text-[15px] tracking-wider text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30 focus:border-[#0B4FD6]"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Hide confirmation number' : 'Show confirmation number'}
              className="w-10 h-10 rounded-full hover:bg-[#F1F5F9] text-[#475569] flex items-center justify-center absolute right-1 top-1 cursor-pointer"
            >
              {show ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
            </button>
          </div>
          {matches && (
            <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Account numbers match
            </p>
          )}
          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
        </div>
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
