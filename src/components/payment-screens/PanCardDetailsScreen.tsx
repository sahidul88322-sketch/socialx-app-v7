import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { uploadImageToCloudinary } from '../../lib/cloudinary';
import { PAN_REGEX } from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

const MAX_PAN_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface PanCardFormValues {
  panHolderName: string;
  panNumber: string;
  confirmPanNumber: string;
  panCardImageURL: string;
  panCardFileName: string;
}

interface PanCardDetailsScreenProps {
  values: PanCardFormValues;
  saving: boolean;
  externalError?: string | null;
  onChange: (patch: Partial<PanCardFormValues>) => void;
  onBack: () => void;
  onSaveAndNext: (finalValues: PanCardFormValues) => Promise<void> | void;
}

export function PanCardDetailsScreen({
  values,
  saving,
  externalError,
  onChange,
  onBack,
  onSaveAndNext,
}: PanCardDetailsScreenProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const normalizedPan = values.panNumber.replace(/\s+/g, '').toUpperCase();
  const normalizedConfirm = values.confirmPanNumber.replace(/\s+/g, '').toUpperCase();
  const panFormatValid = PAN_REGEX.test(normalizedPan);
  const panMatches = normalizedPan.length > 0 && normalizedPan === normalizedConfirm;
  const isBusy = saving || uploading;

  async function handleFileSelected(file: File | null) {
    if (!file) return;
    setLocalError(null);
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setLocalError('Please select a JPG, PNG, or WebP image of your PAN card.');
      return;
    }
    if (file.size > MAX_PAN_IMAGE_BYTES) {
      setLocalError('PAN card image must be 5 MB or smaller.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const result = await uploadImageToCloudinary(file, (pct) => {
        setUploadProgress(pct);
      });
      onChange({
        panCardImageURL: result.secure_url,
        panCardFileName: file.name.slice(0, 120),
      });
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Could not upload PAN card image. Please try again.'
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  async function handleSaveClick() {
    setLocalError(null);
    const holder = values.panHolderName.trim();
    if (holder.length < 2) {
      setLocalError('Please enter the full name printed on your PAN card.');
      return;
    }
    if (!panFormatValid) {
      setLocalError('Enter a valid 10-character PAN number (format: ABCDE1234F).');
      return;
    }
    if (!panMatches) {
      setLocalError('PAN Card Number and Confirm PAN Number do not match.');
      return;
    }
    if (!values.panCardImageURL) {
      setLocalError('Please upload a clear image of your PAN card.');
      return;
    }
    await onSaveAndNext({
      ...values,
      panHolderName: holder,
      panNumber: normalizedPan,
      confirmPanNumber: normalizedConfirm,
    });
  }

  const displayError = localError || externalError;

  return (
    <PaymentScreenShell
      title="PAN Card Details"
      stepBadge="Screen 13"
      subtitle="Enter your PAN card details exactly as printed on your official card. Full PAN numbers are masked on review and dashboard screens."
      onBack={onBack}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={onBack}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] disabled:opacity-60 text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <button
            type="button"
            disabled={isBusy}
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
          <CreditCard className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#0F172A]">Identity Tax Verification</p>
          <p className="text-xs text-[#475569]">
            Your bank details, earnings, and payout history remain untouched.
          </p>
        </div>
      </BlueGoldCard>

      <div className="bg-white rounded-2xl border border-[#DCE6F5] p-4 space-y-4 shadow-xs">
        <div className="space-y-1.5">
          <label
            htmlFor="pan-holder-name"
            className="block text-xs font-bold text-[#0F172A]"
          >
            PAN Card Holder Name
          </label>
          <input
            id="pan-holder-name"
            type="text"
            maxLength={80}
            autoComplete="name"
            value={values.panHolderName}
            onChange={(e) => {
              setLocalError(null);
              onChange({ panHolderName: e.target.value });
            }}
            placeholder="Full name as printed on PAN card"
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm text-[#0F172A] bg-white"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="pan-card-number"
            className="block text-xs font-bold text-[#0F172A]"
          >
            PAN Card Number
          </label>
          <input
            id="pan-card-number"
            type="text"
            maxLength={10}
            autoCapitalize="characters"
            spellCheck={false}
            value={values.panNumber}
            onChange={(e) => {
              setLocalError(null);
              onChange({
                panNumber: e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10),
              });
            }}
            placeholder="ABCDE1234F"
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm font-semibold tracking-wider text-[#0F172A] bg-white uppercase"
          />
          <p className="text-[11px] text-[#64748B]">
            5 uppercase letters, 4 digits, 1 uppercase letter (e.g., ABCDE1234F).
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="confirm-pan-number"
            className="block text-xs font-bold text-[#0F172A]"
          >
            Confirm PAN Number
          </label>
          <input
            id="confirm-pan-number"
            type="text"
            maxLength={10}
            autoCapitalize="characters"
            spellCheck={false}
            value={values.confirmPanNumber}
            onChange={(e) => {
              setLocalError(null);
              onChange({
                confirmPanNumber: e.target.value
                  .replace(/[^a-zA-Z0-9]/g, '')
                  .toUpperCase()
                  .slice(0, 10),
              });
            }}
            placeholder="Re-enter PAN number"
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm font-semibold tracking-wider text-[#0F172A] bg-white uppercase"
          />
          {normalizedConfirm.length > 0 && (
            <p
              className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                panMatches ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {panMatches ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  PAN numbers match
                </>
              ) : (
                <>
                  <AlertCircle className="w-3.5 h-3.5" />
                  PAN numbers do not match
                </>
              )}
            </p>
          )}
        </div>
      </div>

      {/* Upload PAN Card */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold text-[#0F172A]">Upload PAN Card</h2>
            <p className="text-[11px] text-[#64748B]">JPG, PNG, or WebP · Max 5 MB</p>
          </div>
          {values.panCardImageURL && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="w-3 h-3" />
              Uploaded
            </span>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
        />

        {values.panCardImageURL ? (
          <div className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFC] p-3 space-y-2.5">
            <div className="flex items-center gap-3">
              <img
                src={values.panCardImageURL}
                alt="Uploaded PAN card preview"
                className="w-16 h-11 rounded-lg object-cover border border-[#CBD5E1] bg-white shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-[#0F172A] truncate">
                  {values.panCardFileName || 'PAN card image'}
                </p>
                <p className="text-[11px] text-[#64748B]">Ready for verification review</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 h-9 rounded-xl bg-[#EAF2FE] hover:bg-[#D8E7FE] text-[#0B4FD6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Replace Image
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onChange({ panCardImageURL: '', panCardFileName: '' })}
                className="h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-6 px-4 rounded-xl border-2 border-dashed border-[#B7CCF2] bg-[#F5F9FF] hover:bg-[#EAF2FE] disabled:opacity-60 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="w-6 h-6 text-[#0B4FD6] animate-spin" />
                <p className="text-xs font-semibold text-[#0B4FD6]">
                  Uploading PAN card... {uploadProgress}%
                </p>
                <div className="w-40 h-1.5 rounded-full bg-[#DCE6F5] overflow-hidden">
                  <div
                    className="h-full bg-[#0B4FD6] transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="w-10 h-10 rounded-full bg-[#0B4FD6]/10 text-[#0B4FD6] flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-[#0F172A]">Tap to upload PAN card photo</p>
                <p className="text-[11px] text-[#64748B]">
                  Ensure all text and corners are clearly readable
                </p>
              </>
            )}
          </button>
        )}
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
