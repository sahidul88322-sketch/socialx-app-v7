import { useState } from 'react';
import { ArrowRight, User } from 'lucide-react';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface AccountHolderScreenProps {
  value: string;
  onChange: (value: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function AccountHolderScreen({
  value,
  onChange,
  onNext,
  onBack,
}: AccountHolderScreenProps) {
  const [error, setError] = useState<string | null>(null);

  function handleNext() {
    const clean = value.trim();
    if (clean.length < 2) {
      setError('Please enter the full account holder name.');
      return;
    }
    setError(null);
    onChange(clean);
    onNext();
  }

  return (
    <PaymentScreenShell
      title="Account Holder Name"
      stepBadge="Screen 03 · Setup Step 2 of 8"
      subtitle="Enter the legal name exactly as it appears on your bank account."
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
          <User className="w-5.5 h-5.5" />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="pa-holder-name"
            className="block text-sm font-bold text-[#0F172A]"
          >
            Account Holder Name
          </label>
          <input
            id="pa-holder-name"
            type="text"
            maxLength={80}
            value={value}
            autoFocus
            onChange={(e) => {
              onChange(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleNext();
            }}
            placeholder="e.g. Sahidul Islam"
            className="w-full h-12 rounded-xl bg-white border border-[#CBD5E1] px-4 text-[15px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30 focus:border-[#0B4FD6]"
          />
          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
        </div>
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
