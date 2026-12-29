import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock } from 'lucide-react';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface BankAccountNumberScreenProps {
  value: string;
  onChange: (value: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function BankAccountNumberScreen({
  value,
  onChange,
  onNext,
  onBack,
}: BankAccountNumberScreenProps) {
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleNext() {
    const clean = value.replace(/\s+/g, '').trim();
    if (clean.length < 6) {
      setError('Please enter a valid bank account number (at least 6 characters).');
      return;
    }
    if (!/^[a-zA-Z0-9]+$/.test(clean)) {
      setError('Use letters and digits only without special symbols.');
      return;
    }
    setError(null);
    onChange(clean);
    onNext();
  }

  return (
    <PaymentScreenShell
      title="Bank Account Number"
      stepBadge="Screen 05 · Setup Step 4 of 8"
      subtitle="Enter your bank account number. It will be masked everywhere after entry."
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
          <Lock className="w-5.5 h-5.5" />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="pa-account-number"
            className="block text-sm font-bold text-[#0F172A]"
          >
            Bank Account Number
          </label>
          <div className="relative">
            <input
              id="pa-account-number"
              type={show ? 'text' : 'password'}
              inputMode="text"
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
              placeholder="Enter account number"
              className="w-full h-12 rounded-xl bg-white border border-[#CBD5E1] pl-4 pr-12 text-[15px] tracking-wider text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30 focus:border-[#0B4FD6]"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Hide account number' : 'Show account number'}
              className="w-10 h-10 rounded-full hover:bg-[#F1F5F9] text-[#475569] flex items-center justify-center absolute right-1 top-1 cursor-pointer"
            >
              {show ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
            </button>
          </div>
          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
          <p className="text-[11.5px] text-[#64748B]">
            Stored privately under your account UID. Never shown in full on review or dashboard screens.
          </p>
        </div>
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
