import {
  ArrowRight,
  Calendar,
  Clock,
  CreditCard,
  FileText,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  PaymentAccount,
  TaxVerificationStatus,
  WithdrawalRequest,
  WithdrawalStatus,
} from '../../types/socialx';
import { maskBankAccountStrict, maskPanStrict } from '../../lib/paymentRoutes';
import { formatRelativeTime } from '../../lib/validation';
import {
  BlueGoldCard,
  getPaymentStatusBadge,
  PaymentScreenShell,
} from './PaymentScreenShell';

function getWithdrawalBadge(status: WithdrawalStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'paid':
      return { label: 'Paid', className: 'bg-emerald-50 text-emerald-700' };
    case 'processing':
      return { label: 'Processing', className: 'bg-[#EAF2FE] text-[#0B4FD6]' };
    case 'rejected':
    case 'failed':
      return { label: status === 'rejected' ? 'Rejected' : 'Failed', className: 'bg-rose-50 text-rose-700' };
    default:
      return { label: 'Pending', className: 'bg-amber-50 text-amber-800' };
  }
}

function getStepStatusPill(status?: TaxVerificationStatus): {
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
        label: 'Pending',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    default:
      return {
        label: 'Not set',
        className: 'bg-[#EEF2F7] text-[#475569] border-[#CBD5E1]',
      };
  }
}

interface PaymentAccountDashboardProps {
  account: PaymentAccount | null;
  withdrawals: WithdrawalRequest[];
  onBack: () => void;
  onUpdatePayoutMethod: () => void;
  onResetPayoutDetails: () => void;
  onOpenVerification?: () => void;
  onOpenPan?: () => void;
  onOpenTax?: () => void;
  onOpenAddress?: () => void;
  onOpenReviewVerify?: () => void;
  onOpenDob?: () => void;
}

export function PaymentAccountDashboard({
  account,
  withdrawals,
  onBack,
  onUpdatePayoutMethod,
  onResetPayoutDetails,
  onOpenVerification,
  onOpenPan,
  onOpenTax,
  onOpenAddress,
  onOpenReviewVerify,
  onOpenDob,
}: PaymentAccountDashboardProps) {
  const status = account?.status ?? 'not_configured';
  const badge = getPaymentStatusBadge(status);
  const availableBalance = Number(account?.availableBalance ?? account?.earningsBalance ?? 0);
  const totalEarnings = Number(account?.totalEarnings ?? account?.earningsBalance ?? 0);
  const maskedAccount =
    account && status !== 'not_configured'
      ? maskBankAccountStrict(account.bankAccountDetails || account.paymentDetails)
      : 'Not set';

  return (
    <PaymentScreenShell
      title="Payment Dashboard"
      stepBadge="Screen 12"
      subtitle="Your private payout account status, masked bank details, and read-only earnings summary."
      onBack={onBack}
    >
      {/* Blue-Gold Earnings Summary (Read-Only) */}
      <BlueGoldCard className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
            <TrendingUp className="w-4.5 h-4.5 text-[#0B4FD6]" />
            Earnings Overview
          </span>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${badge.className}`}
          >
            {badge.label}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white border border-[#DCE6F5] p-3">
            <p className="text-[11px] font-medium text-[#64748B]">Total Earnings</p>
            <p className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
              ${totalEarnings.toFixed(2)}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-[#DCE6F5] p-3">
            <p className="text-[11px] font-medium text-[#64748B]">Available Balance</p>
            <p className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
              ${availableBalance.toFixed(2)}
            </p>
          </div>
        </div>
      </BlueGoldCard>

      {/* Account Information (Masked) */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F172A]">Account Information</h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B4FD6]">
            <ShieldCheck className="w-3.5 h-3.5" />
            Owner only
          </span>
        </div>
        <div className="divide-y divide-[#F1F5F9] text-sm">
          <div className="px-4 py-3 flex justify-between gap-3">
            <span className="text-[#64748B]">Account Status</span>
            <span className="font-bold text-[#0F172A]">{badge.label}</span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-3">
            <span className="text-[#64748B]">Payout Method</span>
            <span className="font-semibold text-[#0F172A]">Bank Transfer Only</span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-3">
            <span className="text-[#64748B]">Account Holder</span>
            <span className="font-semibold text-[#0F172A] truncate text-right">
              {account?.accountHolderName || 'Not set'}
            </span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-3">
            <span className="text-[#64748B]">Bank Name</span>
            <span className="font-semibold text-[#0F172A] truncate text-right">
              {account?.bankName || 'Not set'}
            </span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-3">
            <span className="text-[#64748B]">Account Number</span>
            <span className="font-bold text-[#0F172A] tabular-nums">{maskedAccount}</span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-3">
            <span className="text-[#64748B]">IFSC Code</span>
            <span className="font-semibold text-[#0F172A]">
              {account?.bankIfscCode || 'Not set'}
            </span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-3">
            <span className="text-[#64748B]">Country / Currency</span>
            <span className="font-semibold text-[#0F172A]">
              {account?.bankCountry || '—'} · {account?.bankCurrency || '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Identity & Tax Verification Section (Screens 13–18) */}
      {(onOpenVerification || onOpenPan || onOpenTax || onOpenAddress || onOpenReviewVerify || onOpenDob) && (
        <div className="bg-white rounded-2xl border border-[#DCE6F5] overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0F172A] inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0B4FD6]" />
              Identity &amp; Tax Verification
            </h2>
            <span className="text-[11px] font-medium text-[#64748B]">Screens 13–18</span>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {onOpenPan && (
              <button
                type="button"
                onClick={onOpenPan}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <CreditCard className="w-4 h-4 text-[#0B4FD6] shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-[#0F172A]">
                      PAN Card Details
                    </span>
                    <span className="block text-[11px] text-[#64748B] truncate">
                      {account?.panNumber ? maskPanStrict(account.panNumber) : 'Screen 13'}
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                      getStepStatusPill(
                        account?.panVerificationStatus ||
                          (account?.panNumber ? 'pending_review' : 'not_provided')
                      ).className
                    }`}
                  >
                    {
                      getStepStatusPill(
                        account?.panVerificationStatus ||
                          (account?.panNumber ? 'pending_review' : 'not_provided')
                      ).label
                    }
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                </span>
              </button>
            )}

            {onOpenTax && (
              <button
                type="button"
                onClick={onOpenTax}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#0B4FD6] shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-[#0F172A]">
                      Tax Information
                    </span>
                    <span className="block text-[11px] text-[#64748B] truncate">
                      {account?.taxCountry || 'Screen 14'}
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                      getStepStatusPill(
                        account?.taxStatus ||
                          (account?.tinNumber ? 'pending_review' : 'not_provided')
                      ).className
                    }`}
                  >
                    {
                      getStepStatusPill(
                        account?.taxStatus ||
                          (account?.tinNumber ? 'pending_review' : 'not_provided')
                      ).label
                    }
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                </span>
              </button>
            )}

            {onOpenAddress && (
              <button
                type="button"
                onClick={onOpenAddress}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <MapPin className="w-4 h-4 text-[#0B4FD6] shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-[#0F172A]">
                      Address Details
                    </span>
                    <span className="block text-[11px] text-[#64748B] truncate">
                      {account?.addressCity || 'Screen 15'}
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                      getStepStatusPill(
                        account?.addressVerificationStatus ||
                          (account?.addressPinCode ? 'pending_review' : 'not_provided')
                      ).className
                    }`}
                  >
                    {
                      getStepStatusPill(
                        account?.addressVerificationStatus ||
                          (account?.addressPinCode ? 'pending_review' : 'not_provided')
                      ).label
                    }
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                </span>
              </button>
            )}

            {onOpenReviewVerify && (
              <button
                type="button"
                onClick={onOpenReviewVerify}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-[#0B4FD6] shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-[#0F172A]">
                      Review &amp; Verify
                    </span>
                    <span className="block text-[11px] text-[#64748B]">Screen 16</span>
                  </span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              </button>
            )}

            {onOpenDob && (
              <button
                type="button"
                onClick={onOpenDob}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Calendar className="w-4 h-4 text-[#0B4FD6] shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-[#0F172A]">
                      Date of Birth
                    </span>
                    <span className="block text-[11px] text-[#64748B]">
                      {account?.ownerDob || 'Screen 18 · DD/MM/YYYY'}
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                      account?.dobConfirmed
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-[#EEF2F7] text-[#475569] border-[#CBD5E1]'
                    }`}
                  >
                    {account?.dobConfirmed ? 'Confirmed' : 'Not set'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary Actions */}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={onUpdatePayoutMethod}
          className="w-full h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          Update Payout Method
        </button>

        {onOpenVerification && (
          <button
            type="button"
            onClick={onOpenVerification}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#EAF2FF] to-[#FFF7DF] hover:from-[#DCEBFF] hover:to-[#FFF1C4] border border-[#C9DDFB] text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-[#0B4FD6]" />
            Verification Dashboard (Screen 17)
          </button>
        )}

        <button
          type="button"
          onClick={onResetPayoutDetails}
          className="w-full h-12 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          Reset &amp; Clear Payout Details
        </button>
      </div>

      {/* Read-Only Payout History */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F172A]">Payout History</h2>
          <span className="text-[11px] font-medium text-[#64748B]">Read-only</span>
        </div>
        {withdrawals.length === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <Clock className="w-7 h-7 text-[#94A3B8] mx-auto" />
            <p className="text-xs font-semibold text-[#334155]">No withdrawals yet</p>
            <p className="text-[11px] text-[#64748B]">
              Payout history is preserved even if you update or reset bank details.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {withdrawals.slice(0, 10).map((w) => {
              const wb = getWithdrawalBadge(w.status);
              return (
                <div
                  key={w.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] tabular-nums">
                      ${Number(w.amount).toFixed(2)}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">
                      Bank Transfer · {w.accountMasked}
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {formatRelativeTime(w.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${wb.className}`}
                  >
                    {wb.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </PaymentScreenShell>
  );
}
