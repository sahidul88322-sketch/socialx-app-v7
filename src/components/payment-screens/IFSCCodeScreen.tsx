import { useState } from 'react';
import { ArrowRight, Hash } from 'lucide-react';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface IFSCCodeScreenProps {
  value: string;
  onChange: (value: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function IFSCCodeScreen({
  value,
  onChange,
  onNext,
  onBack,
}: IFSCCodeScreenProps) {
  const [error, setError] = useState<string | null>(null);

  function handleNext() {
    const clean = value.replace(/\s+/g, '').toUpperCase();
    if (clean.length < 4 || clean.length > 20) {
      setError('Please enter a valid IFSC, routing, or SWIFT code (4–20 characters).');
      return;
    }
    if (!/^[A-Z0-9]+$/.test(clean)) {
      setError('IFSC code must contain only letters and numbers.');
      return;
    }
    setError(null);
    onChange(clean);
    onNext();
  }

  return (
    <PaymentScreenShell
      title="IFSC Code"
      stepBadge="Screen 07 · Setup Step 6 of 8"
      subtitle="Enter your bank branch IFSC code (or routing / SWIFT code for international banks)."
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
          <Hash className="w-5.5 h-5.5" />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="pa-ifsc-code"
            className="block text-sm font-bold text-[#0F172A]"
          >
            IFSC Code
          </label>
          <input
            id="pa-ifsc-code"
            type="text"
            maxLength={20}
            value={value}
            autoFocus
            onChange={(e) => {
              onChange(e.target.value.toUpperCase());
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleNext();
            }}
            placeholder="e.g. SBIN0001234"
            className="w-full h-12 rounded-xl bg-white border border-[#CBD5E1] px-4 text-[15px] font-semibold tracking-wider uppercase text-[#0F172A] placeholder:text-[#94A3B8] placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30 focus:border-[#0B4FD6]"
          />
          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
        </div>
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
