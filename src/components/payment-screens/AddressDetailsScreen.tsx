import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Loader2,
  MapPin,
} from 'lucide-react';
import { BANK_PAYOUT_COUNTRIES } from '../../lib/bankPayoutCountries';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

export interface AddressDetailsFormValues {
  addressHouseFlat: string;
  addressStreetLocality: string;
  addressCity: string;
  addressDistrict: string;
  addressState: string;
  addressPinCode: string;
  addressCountry: string;
}

interface AddressDetailsScreenProps {
  values: AddressDetailsFormValues;
  saving: boolean;
  externalError?: string | null;
  onChange: (patch: Partial<AddressDetailsFormValues>) => void;
  onBack: () => void;
  onSaveAndNext: (finalValues: AddressDetailsFormValues) => Promise<void> | void;
}

export function AddressDetailsScreen({
  values,
  saving,
  externalError,
  onChange,
  onBack,
  onSaveAndNext,
}: AddressDetailsScreenProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSaveClick() {
    setLocalError(null);
    const cleaned: AddressDetailsFormValues = {
      addressHouseFlat: values.addressHouseFlat.trim(),
      addressStreetLocality: values.addressStreetLocality.trim(),
      addressCity: values.addressCity.trim(),
      addressDistrict: values.addressDistrict.trim(),
      addressState: values.addressState.trim(),
      addressPinCode: values.addressPinCode.trim(),
      addressCountry: values.addressCountry.trim(),
    };

    if (!cleaned.addressHouseFlat) {
      setLocalError('Please enter your House / Flat Number.');
      return;
    }
    if (!cleaned.addressStreetLocality) {
      setLocalError('Please enter your Street / Locality.');
      return;
    }
    if (!cleaned.addressCity) {
      setLocalError('Please enter your Village / City.');
      return;
    }
    if (!cleaned.addressDistrict) {
      setLocalError('Please enter your District.');
      return;
    }
    if (!cleaned.addressState) {
      setLocalError('Please enter your State.');
      return;
    }
    if (cleaned.addressPinCode.length < 3) {
      setLocalError('Please enter a valid PIN / Postal Code.');
      return;
    }
    if (!cleaned.addressCountry) {
      setLocalError('Please select your Country.');
      return;
    }

    await onSaveAndNext(cleaned);
  }

  const displayError = localError || externalError;

  return (
    <PaymentScreenShell
      title="Address Details"
      stepBadge="Screen 15"
      subtitle="Enter your permanent residential or business address matching your official documents."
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
          <MapPin className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#0F172A]">Residential Address</p>
          <p className="text-xs text-[#475569]">
            Stored strictly in your private owner-only account record.
          </p>
        </div>
      </BlueGoldCard>

      <div className="bg-white rounded-2xl border border-[#DCE6F5] p-4 space-y-4 shadow-xs">
        <div className="space-y-1.5">
          <label
            htmlFor="addr-house-flat"
            className="block text-xs font-bold text-[#0F172A]"
          >
            House / Flat Number
          </label>
          <input
            id="addr-house-flat"
            type="text"
            maxLength={120}
            value={values.addressHouseFlat}
            onChange={(e) => {
              setLocalError(null);
              onChange({ addressHouseFlat: e.target.value });
            }}
            placeholder="e.g., Flat 4B, House 12"
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm text-[#0F172A] bg-white"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="addr-street-locality"
            className="block text-xs font-bold text-[#0F172A]"
          >
            Street / Locality
          </label>
          <input
            id="addr-street-locality"
            type="text"
            maxLength={180}
            value={values.addressStreetLocality}
            onChange={(e) => {
              setLocalError(null);
              onChange({ addressStreetLocality: e.target.value });
            }}
            placeholder="e.g., MG Road, Near Central Park"
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm text-[#0F172A] bg-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="addr-city"
              className="block text-xs font-bold text-[#0F172A]"
            >
              Village / City
            </label>
            <input
              id="addr-city"
              type="text"
              maxLength={80}
              value={values.addressCity}
              onChange={(e) => {
                setLocalError(null);
                onChange({ addressCity: e.target.value });
              }}
              placeholder="Village or City"
              className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm text-[#0F172A] bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="addr-district"
              className="block text-xs font-bold text-[#0F172A]"
            >
              District
            </label>
            <input
              id="addr-district"
              type="text"
              maxLength={80}
              value={values.addressDistrict}
              onChange={(e) => {
                setLocalError(null);
                onChange({ addressDistrict: e.target.value });
              }}
              placeholder="District"
              className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm text-[#0F172A] bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="addr-state"
              className="block text-xs font-bold text-[#0F172A]"
            >
              State
            </label>
            <input
              id="addr-state"
              type="text"
              maxLength={80}
              value={values.addressState}
              onChange={(e) => {
                setLocalError(null);
                onChange({ addressState: e.target.value });
              }}
              placeholder="State / Province"
              className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm text-[#0F172A] bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="addr-pin"
              className="block text-xs font-bold text-[#0F172A]"
            >
              PIN Code
            </label>
            <input
              id="addr-pin"
              type="text"
              inputMode="text"
              maxLength={20}
              value={values.addressPinCode}
              onChange={(e) => {
                setLocalError(null);
                onChange({ addressPinCode: e.target.value });
              }}
              placeholder="PIN / Postal Code"
              className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm font-semibold text-[#0F172A] bg-white"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="addr-country"
            className="block text-xs font-bold text-[#0F172A]"
          >
            Country
          </label>
          <select
            id="addr-country"
            value={values.addressCountry}
            onChange={(e) => {
              setLocalError(null);
              onChange({ addressCountry: e.target.value });
            }}
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm text-[#0F172A] bg-white"
          >
            <option value="">Select Country</option>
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
