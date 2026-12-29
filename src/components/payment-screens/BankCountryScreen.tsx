import { useState } from 'react';
import { ArrowRight, Check, Globe } from 'lucide-react';
import { BANK_PAYOUT_COUNTRIES } from '../../lib/bankPayoutCountries';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface BankCountryScreenProps {
  value: string;
  onSelect: (countryName: string, suggestedCurrency: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function BankCountryScreen({
  value,
  onSelect,
  onNext,
  onBack,
}: BankCountryScreenProps) {
  const [error, setError] = useState<string | null>(null);

  function handleNext() {
    if (!value.trim()) {
      setError('Please select the country where your bank account is held.');
      return;
    }
    setError(null);
    onNext();
  }

  return (
    <PaymentScreenShell
      title="Bank Country"
      stepBadge="Screen 08 · Setup Step 7 of 8"
      subtitle="Choose the country where your bank account is registered."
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
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">Select Bank Country</h2>
            <p className="text-xs text-[#64748B]">Sets recommended payout currency</p>
          </div>
        </div>

        {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

        <div className="max-h-[54vh] overflow-y-auto rounded-xl bg-white border border-[#DCE6F5] divide-y divide-[#F1F5F9]">
          {BANK_PAYOUT_COUNTRIES.map((country) => {
            const selected = value === country.name;
            return (
              <button
                key={country.code}
                type="button"
                onClick={() => {
                  onSelect(country.name, country.currency);
                  setError(null);
                }}
                className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  selected ? 'bg-[#EAF2FE]' : 'hover:bg-[#F8FAFC]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="text-lg leading-none">{country.flag}</span>
                  <span className="text-sm font-semibold text-[#0F172A] truncate">
                    {country.name}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-[#64748B]">{country.currency}</span>
                  {selected && <Check className="w-4 h-4 text-[#0B4FD6]" />}
                </span>
              </button>
            );
          })}
        </div>
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
