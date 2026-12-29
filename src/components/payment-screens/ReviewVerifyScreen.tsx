import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  ShieldCheck,
} from 'lucide-react';
import type { PaymentAccount } from '../../types/socialx';
import { maskPanStrict, maskTaxIdStrict } from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface ReviewVerifyScreenProps {
  account: PaymentAccount | null;
  submitting: boolean;
  externalError?: string | null;
  onEditPan: () => void;
  onEditTax: () => void;
  onEditAddress: () => void;
  onBack: () => void;
  onConfirmSubmit: () => Promise<void> | void;
}

export function ReviewVerifyScreen({
  account,
  submitting,
  externalError,
  onEditPan,
  onEditTax,
  onEditAddress,
  onBack,
  onConfirmSubmit,
}: ReviewVerifyScreenProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const panComplete = Boolean(account?.panHolderName && account?.panNumber);
  const taxComplete = Boolean(
    (account?.taxIdType || account?.taxFormType) &&
      account?.tinNumber &&
      (account?.taxCountry || account?.country)
  );
  const addressComplete = Boolean(
    (account?.addressHouseFlat || account?.ownerAddress) &&
      account?.addressCity &&
      account?.addressState &&
      account?.addressPinCode
  );
  const allComplete = panComplete && taxComplete && addressComplete;

  async function handleSubmitClick() {
    setLocalError(null);
    if (!allComplete) {
      setLocalError(
        'Please complete PAN, Tax, and Address details using the Edit buttons before submitting.'
      );
      return;
    }
    if (!confirmed) {
      setLocalError('Please check the confirmation box before submitting for verification.');
      return;
    }
    await onConfirmSubmit();
  }

  const displayError = localError || externalError;

  return (
    <PaymentScreenShell
      title="Review & Verify"
      stepBadge="Screen 16"
      subtitle="Review every detail carefully before submitting. Use individual Edit buttons to update any section on its own screen."
      onBack={onBack}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onBack}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] disabled:opacity-60 text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <button
            type="button"
            disabled={submitting || !confirmed || !allComplete}
            onClick={() => void handleSubmitClick()}
            className="flex-[1.6] h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                Confirm &amp; Submit
              </>
            )}
          </button>
        </div>
      }
    >
      <BlueGoldCard className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#0B4FD6] text-white flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#0F172A]">Masked Verification Summary</p>
          <p className="text-xs text-[#475569]">
            Sensitive ID numbers are masked to protect your privacy.
          </p>
        </div>
      </BlueGoldCard>

      {/* Review PAN Details */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <CreditCard className="w-4 h-4 text-[#0B4FD6]" />
            PAN Details
          </span>
          <button
            type="button"
            onClick={onEditPan}
            className="px-3 py-1.5 rounded-xl bg-[#EAF2FE] hover:bg-[#D8E7FE] text-[#0B4FD6] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            Edit
          </button>
        </div>
        <div className="divide-y divide-[#F1F5F9] text-xs">
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">Holder Name</span>
            <span className="font-semibold text-[#0F172A] text-right">
              {account?.panHolderName || 'Not provided'}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">PAN Number</span>
            <span className="font-bold text-[#0F172A] tabular-nums">
              {maskPanStrict(account?.panNumber)}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3 items-center">
            <span className="text-[#64748B]">PAN Card Upload</span>
            {account?.panCardImageURL ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 truncate max-w-[180px]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {account.panCardFileName || 'Uploaded'}
              </span>
            ) : (
              <span className="font-semibold text-amber-700">Not uploaded</span>
            )}
          </div>
        </div>
      </div>

      {/* Review Tax Details */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <FileText className="w-4 h-4 text-[#0B4FD6]" />
            Tax Details
          </span>
          <button
            type="button"
            onClick={onEditTax}
            className="px-3 py-1.5 rounded-xl bg-[#EAF2FE] hover:bg-[#D8E7FE] text-[#0B4FD6] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            Edit
          </button>
        </div>
        <div className="divide-y divide-[#F1F5F9] text-xs">
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">Tax ID Type</span>
            <span className="font-semibold text-[#0F172A] text-right">
              {account?.taxIdType || account?.taxFormType || 'Not provided'}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">Tax ID Number</span>
            <span className="font-bold text-[#0F172A] tabular-nums">
              {maskTaxIdStrict(account?.tinNumber)}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">Tax Country</span>
            <span className="font-semibold text-[#0F172A]">
              {account?.taxCountry || account?.country || 'Not provided'}
            </span>
          </div>
        </div>
      </div>

      {/* Review Address */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <MapPin className="w-4 h-4 text-[#0B4FD6]" />
            Address Details
          </span>
          <button
            type="button"
            onClick={onEditAddress}
            className="px-3 py-1.5 rounded-xl bg-[#EAF2FE] hover:bg-[#D8E7FE] text-[#0B4FD6] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            Edit
          </button>
        </div>
        <div className="divide-y divide-[#F1F5F9] text-xs">
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">House / Flat</span>
            <span className="font-semibold text-[#0F172A] text-right">
              {account?.addressHouseFlat || account?.ownerAddress || 'Not provided'}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">Street / Locality</span>
            <span className="font-semibold text-[#0F172A] text-right">
              {account?.addressStreetLocality || 'Not provided'}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">Village / City</span>
            <span className="font-semibold text-[#0F172A] text-right">
              {account?.addressCity || 'Not provided'}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">District</span>
            <span className="font-semibold text-[#0F172A] text-right">
              {account?.addressDistrict || 'Not provided'}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">State / PIN Code</span>
            <span className="font-semibold text-[#0F172A] text-right">
              {account?.addressState || '—'} · {account?.addressPinCode || '—'}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-[#64748B]">Country</span>
            <span className="font-semibold text-[#0F172A] text-right">
              {account?.addressCountry || account?.country || 'Not provided'}
            </span>
          </div>
        </div>
      </div>

      {/* Explicit Confirmation Checkbox */}
      <label className="flex items-start gap-3 rounded-2xl border border-[#C9DDFB] bg-[#F5F9FF] p-4 cursor-pointer">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => {
            setLocalError(null);
            setConfirmed(e.target.checked);
          }}
          className="mt-0.5 w-4.5 h-4.5 rounded accent-[#0B4FD6] shrink-0 cursor-pointer"
        />
        <span className="text-xs leading-relaxed text-[#0F172A] font-medium">
          I confirm that my PAN details, tax information, and address above are accurate,
          belong to me, and may be submitted for verification review.
        </span>
      </label>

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
