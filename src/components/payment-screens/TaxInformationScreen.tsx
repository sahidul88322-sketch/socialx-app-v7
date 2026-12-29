import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  FileText,
  Loader2,
} from 'lucide-react';
import { BANK_PAYOUT_COUNTRIES } from '../../lib/bankPayoutCountries';
import { TAX_ID_TYPES } from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

export interface TaxInfoFormValues {
  taxIdType: string;
  tinNumber: string;
  taxCountry: string;
}

interface TaxInformationScreenProps {
  values: TaxInfoFormValues;
  saving: boolean;
  externalError?: string | null;
  onChange: (patch: Partial<TaxInfoFormValues>) => void;
  onBack: () => void;
  onSaveAndNext: (finalValues: TaxInfoFormValues) => Promise<void> | void;
}

export function TaxInformationScreen({
  values,
  saving,
  externalError,
  onChange,
  onBack,
  onSaveAndNext,
}: TaxInformationScreenProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSaveClick() {
    setLocalError(null);
    const cleanType = values.taxIdType.trim();
    const cleanTin = values.tinNumber.trim().toUpperCase();
    const cleanCountry = values.taxCountry.trim();

    if (!cleanType) {
      setLocalError('Please select a Tax ID Type.');
      return;
    }
    if (cleanTin.length < 4) {
      setLocalError('Please enter a valid Tax Identification Number (at least 4 characters).');
      return;
    }
    if (!cleanCountry) {
      setLocalError('Please select your Tax Country.');
      return;
    }

    await onSaveAndNext({
      taxIdType: cleanType,
      tinNumber: cleanTin,
      taxCountry: cleanCountry,
    });
  }

  const displayError = localError || externalError;

  return (
    <PaymentScreenShell
      title="Tax Information"
      stepBadge="Screen 14"
      subtitle="Provide your tax residency details for payout compliance. Saved securely to your private payment account."
      onBack={onBack}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={onBack}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] disabled:opacity-60 text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveClick()}
            className="flex-[1.5] h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                Save &amp; Next
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      }
    >
      <BlueGoldCard className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#0B4FD6] text-white flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#0F172A]">Tax Compliance Details</p>
          <p className="text-xs text-[#475569]">
            Used strictly for payout reporting and tax verification.
          </p>
        </div>
      </BlueGoldCard>

      <div className="bg-white rounded-2xl border border-[#DCE6F5] p-4 space-y-4 shadow-xs">
        <div className="space-y-1.5">
          <label
            htmlFor="tax-id-type"
            className="block text-xs font-bold text-[#0F172A]"
          >
            Tax ID Type
          </label>
          <select
            id="tax-id-type"
            value={values.taxIdType}
            onChange={(e) => {
              setLocalError(null);
              onChange({ taxIdType: e.target.value });
            }}
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm text-[#0F172A] bg-white"
          >
            <option value="">Select Tax ID Type</option>
            {TAX_ID_TYPES.map((typeOption) => (
              <option key={typeOption} value={typeOption}>
                {typeOption}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="tax-id-number"
            className="block text-xs font-bold text-[#0F172A]"
          >
            Tax Identification Number
          </label>
          <input
            id="tax-id-number"
            type="text"
            maxLength={40}
            autoCapitalize="characters"
            spellCheck={false}
            value={values.tinNumber}
            onChange={(e) => {
              setLocalError(null);
              onChange({ tinNumber: e.target.value.toUpperCase() });
            }}
            placeholder="Enter your tax identification number"
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm font-semibold tracking-wide text-[#0F172A] bg-white uppercase"
          />
          <p className="text-[11px] text-[#64748B]">
            Masked automatically on Review and Verification Dashboard screens.
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="tax-country"
            className="block text-xs font-bold text-[#0F172A]"
          >
            Tax Country
          </label>
          <select
            id="tax-country"
            value={values.taxCountry}
            onChange={(e) => {
              setLocalError(null);
              onChange({ taxCountry: e.target.value });
            }}
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm text-[#0F172A] bg-white"
          >
            <option value="">Select Tax Country</option>
            {BANK_PAYOUT_COUNTRIES.map((country) => (
              <option key={country.code} value={country.name}>
                {country.flag} {country.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {displayError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{displayError}</span>
        </div>
      )}
    </PaymentScreenShell>
  );
}
