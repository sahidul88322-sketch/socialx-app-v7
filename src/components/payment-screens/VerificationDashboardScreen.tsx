import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CreditCard,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { PaymentAccount, TaxVerificationStatus } from '../../types/socialx';
import { maskPanStrict, maskTaxIdStrict } from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

function getVerificationBadge(status?: TaxVerificationStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'verified':
      return {
        label: 'Verified',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'pending_review':
      return {
        label: 'Pending review',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    default:
      return {
        label: 'Not provided',
        className: 'bg-[#EEF2F7] text-[#475569] border-[#CBD5E1]',
      };
  }
}

interface VerificationDashboardScreenProps {
  account: PaymentAccount | null;
  refreshing: boolean;
  lastRefreshedLabel?: string | null;
  onRefreshStatus: () => Promise<void> | void;
  onEditPan: () => void;
  onEditTax: () => void;
  onEditAddress: () => void;
  onOpenDob: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export function VerificationDashboardScreen({
  account,
  refreshing,
  lastRefreshedLabel,
  onRefreshStatus,
  onEditPan,
  onEditTax,
  onEditAddress,
  onOpenDob,
  onBack,
  onContinue,
}: VerificationDashboardScreenProps) {
  const panStatus: TaxVerificationStatus =
    account?.panVerificationStatus ||
    (account?.panNumber ? 'pending_review' : 'not_provided');
  const taxStatus: TaxVerificationStatus =
    account?.taxStatus || (account?.tinNumber ? 'pending_review' : 'not_provided');
  const addressStatus: TaxVerificationStatus =
    account?.addressVerificationStatus ||
    (account?.addressPinCode ? 'pending_review' : 'not_provided');

  const panBadge = getVerificationBadge(panStatus);
  const taxBadge = getVerificationBadge(taxStatus);
  const addressBadge = getVerificationBadge(addressStatus);

  return (
    <PaymentScreenShell
      title="Verification Dashboard"
      stepBadge="Screen 17"
      subtitle="Track the live status of your PAN, tax, and address verification checks."
      onBack={onBack}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="flex-[1.5] h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            Continue
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      }
    >
      <BlueGoldCard className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0B4FD6] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#0F172A]">Verification Status</h2>
              <p className="text-[11px] text-[#475569]">
                {lastRefreshedLabel
                  ? `Last checked ${lastRefreshedLabel}`
                  : 'Private to your SocialX account'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void onRefreshStatus()}
            className="h-9 px-3 rounded-xl bg-white hover:bg-[#EAF2FE] border border-[#C9DDFB] text-[#0B4FD6] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {refreshing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Refresh Status
          </button>
        </div>
      </BlueGoldCard>

      {/* PAN Verification Status */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] p-4 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <CreditCard className="w-4.5 h-4.5 text-[#0B4FD6]" />
            PAN Verification Status
          </span>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${panBadge.className}`}
          >
            {panBadge.label}
          </span>
        </div>
        <p className="text-xs text-[#64748B]">
          PAN: <span className="font-semibold text-[#0F172A]">{maskPanStrict(account?.panNumber)}</span>
          {account?.panCardImageURL ? ' · Document attached' : ' · No document uploaded'}
        </p>
        <div className="pt-1">
          <button
            type="button"
            onClick={onEditPan}
            className="text-xs font-semibold text-[#0B4FD6] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            Update PAN details
          </button>
        </div>
      </div>

      {/* Tax Verification Status */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] p-4 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <FileText className="w-4.5 h-4.5 text-[#0B4FD6]" />
            Tax Verification Status
          </span>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${taxBadge.className}`}
          >
            {taxBadge.label}
          </span>
        </div>
        <p className="text-xs text-[#64748B]">
          {account?.taxIdType || account?.taxFormType || 'Tax ID'}:{' '}
          <span className="font-semibold text-[#0F172A]">
            {maskTaxIdStrict(account?.tinNumber)}
          </span>
          {account?.taxCountry ? ` · ${account.taxCountry}` : ''}
        </p>
        <div className="pt-1">
          <button
            type="button"
            onClick={onEditTax}
            className="text-xs font-semibold text-[#0B4FD6] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            Update tax information
          </button>
        </div>
      </div>

      {/* Address Verification Status */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] p-4 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <MapPin className="w-4.5 h-4.5 text-[#0B4FD6]" />
            Address Verification Status
          </span>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${addressBadge.className}`}
          >
            {addressBadge.label}
          </span>
        </div>
        <p className="text-xs text-[#64748B]">
          {account?.addressCity || account?.addressState || account?.addressCountry ? (
            <>
              {[account.addressCity, account.addressState, account.addressCountry]
                .filter(Boolean)
                .join(', ')}
            </>
          ) : (
            'No address saved yet'
          )}
        </p>
        <div className="pt-1">
          <button
            type="button"
            onClick={onEditAddress}
            className="text-xs font-semibold text-[#0B4FD6] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            Update address details
          </button>
        </div>
      </div>

      {/* Date of Birth Quick Link */}
      <button
        type="button"
        onClick={onOpenDob}
        className="w-full bg-white hover:bg-[#F8FAFC] rounded-2xl border border-[#DCE6F5] px-4 py-3.5 flex items-center justify-between gap-3 text-left shadow-xs cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Calendar className="w-4.5 h-4.5 text-[#0B4FD6] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F172A]">Date of Birth</p>
            <p className="text-[11px] text-[#64748B]">
              {account?.ownerDob
                ? `${account.ownerDob}${account.dobConfirmed ? ' · Confirmed' : ''}`
                : 'Tap Continue to set and confirm (DD/MM/YYYY)'}
            </p>
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
      </button>
    </PaymentScreenShell>
  );
}
