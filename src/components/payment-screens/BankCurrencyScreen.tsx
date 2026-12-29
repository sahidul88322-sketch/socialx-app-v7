import { useState } from 'react';
import { ArrowRight, Banknote, Check } from 'lucide-react';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

const CURRENCY_OPTIONS = [
  { code: 'INR', label: 'Indian Rupee' },
  { code: 'USD', label: 'US Dollar' },
  { code: 'BDT', label: 'Bangladeshi Taka' },
  { code: 'GBP', label: 'British Pound' },
  { code: 'EUR', label: 'Euro' },
  { code: 'CAD', label: 'Canadian Dollar' },
  { code: 'AUD', label: 'Australian Dollar' },
  { code: 'AED', label: 'UAE Dirham' },
  { code: 'SAR', label: 'Saudi Riyal' },
  { code: 'SGD', label: 'Singapore Dollar' },
  { code: 'MYR', label: 'Malaysian Ringgit' },
  { code: 'PKR', label: 'Pakistani Rupee' },
];

interface BankCurrencyScreenProps {
  value: string;
  countryName: string;
  onChange: (currency: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function BankCurrencyScreen({
  value,
  countryName,
  onChange,
  onNext,
  onBack,
}: BankCurrencyScreenProps) {
  const [error, setError] = useState<string | null>(null);

  function handleNext() {
    if (!value.trim()) {
      setError('Please select a payout currency.');
      return;
    }
    setError(null);
    onNext();
  }

  return (
    <PaymentScreenShell
      title="Bank Currency"
      stepBadge="Screen 09 · Setup Step 8 of 8"
      subtitle={
        countryName
          ? `Select the settlement currency for your bank account in ${countryName}.`
          : 'Select the settlement currency for your bank account.'
      }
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
      <BlueGoldCard className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#0B4FD6] text-white flex items-center justify-center shrink-0">
            <Banknote className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">Select Bank Currency</h2>
            <p className="text-xs text-[#64748B]">Match your bank account currency</p>
          </div>
        </div>

        {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

        <div className="rounded-xl bg-white border border-[#DCE6F5] divide-y divide-[#F1F5F9] overflow-hidden">
          {CURRENCY_OPTIONS.map((curr) => {
            const selected = value.toUpperCase() === curr.code;
            return (
              <button
                key={curr.code}
                type="button"
                onClick={() => {
                  onChange(curr.code);
                  setError(null);
                }}
                className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  selected ? 'bg-[#EAF2FE]' : 'hover:bg-[#F8FAFC]'
                }`}
              >
                <div>
                  <span className="text-sm font-bold text-[#0F172A]">{curr.code}</span>
                  <span className="text-xs text-[#64748B] ml-2">{curr.label}</span>
                </div>
                {selected && <Check className="w-4 h-4 text-[#0B4FD6] shrink-0" />}
              </button>
            );
          })}
        </div>
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
