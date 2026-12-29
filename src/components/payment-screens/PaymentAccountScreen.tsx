import {
  ArrowRight,
  Building2,
  CreditCard,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { PaymentAccount } from '../../types/socialx';
import { maskBankAccountStrict } from '../../lib/paymentRoutes';
import {
  BlueGoldCard,
  getPaymentStatusBadge,
  PaymentScreenShell,
} from './PaymentScreenShell';

interface PaymentAccountScreenProps {
  account: PaymentAccount | null;
  signedIn: boolean;
  onRequireAuth: () => void;
  onBack: () => void;
  onAddBankAccount: () => void;
  onUpdatePayoutMethod: () => void;
  onResetPayoutDetails: () => void;
  onOpenDashboard: () => void;
  onOpenVerification?: () => void;
}

export function PaymentAccountScreen({
  account,
  signedIn,
  onRequireAuth,
  onBack,
  onAddBankAccount,
  onUpdatePayoutMethod,
  onResetPayoutDetails,
  onOpenDashboard,
  onOpenVerification,
}: PaymentAccountScreenProps) {
  const status = account?.status ?? 'not_configured';
  const badge = getPaymentStatusBadge(status);
  const isConfigured = Boolean(account && status !== 'not_configured');
  const maskedAccount = isConfigured
    ? maskBankAccountStrict(account?.bankAccountDetails || account?.paymentDetails)
    : '';

  return (
    <PaymentScreenShell
      title="Payment Account"
      stepBadge="Screen 01"
      subtitle="Manage your private bank transfer payout account linked to your SocialX profile."
      onBack={onBack}
      backLabel="Return to SocialX"
    >
      {!signedIn ? (
        <BlueGoldCard className="text-center space-y-4 py-8">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0B4FD6] text-white flex items-center justify-center shadow-sm">
            <Wallet className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#0F172A]">Sign in required</h2>
            <p className="text-xs text-[#475569] leading-relaxed">
              Firebase Authentication is required to view or manage your private payout account.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="w-full h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold cursor-pointer"
          >
            Sign in with Google
          </button>
        </BlueGoldCard>
      ) : (
        <>
          <BlueGoldCard className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#0B4FD6] text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Payment Account</h2>
                  <p className="text-xs text-[#475569]">Bank Transfer Only</p>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${badge.className}`}
              >
                {badge.label}
              </span>
            </div>

            <div className="rounded-xl bg-white border border-[#DCE6F5] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Account Status</span>
                <span className="font-bold text-[#0F172A]">{badge.label}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Payout Method</span>
                <span className="font-semibold text-[#0F172A]">Bank Transfer</span>
              </div>
              {isConfigured && (
                <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                  <span className="text-[#64748B]">Account Number</span>
                  <span className="font-bold text-[#0F172A] tabular-nums">{maskedAccount}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11.5px] text-[#0B4FD6] font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Protected for your account UID only. Full numbers are never displayed.</span>
            </div>
          </BlueGoldCard>

          <div className="bg-white rounded-2xl border border-[#DCE6F5] p-4 space-y-3 shadow-xs">
            <button
              type="button"
              onClick={onAddBankAccount}
              className="w-full h-12 px-4 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-between transition-all cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <CreditCard className="w-4.5 h-4.5" />
                Add Bank Account
              </span>
              <ArrowRight className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={onUpdatePayoutMethod}
              className="w-full h-12 px-4 rounded-2xl bg-[#EAF2FE] hover:bg-[#D8E7FE] text-[#0B4FD6] text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <RefreshCw className="w-4.5 h-4.5" />
                Update Payout Method
              </span>
              <ArrowRight className="w-4.5 h-4.5" />
            </button>

            {isConfigured && (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="w-full h-12 px-4 rounded-2xl bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <LayoutDashboard className="w-4.5 h-4.5 text-[#0B4FD6]" />
                  View Account Dashboard
                </span>
                <ArrowRight className="w-4.5 h-4.5 text-[#64748B]" />
              </button>
            )}

            {onOpenVerification && (
              <button
                type="button"
                onClick={onOpenVerification}
                className="w-full h-12 px-4 rounded-2xl bg-gradient-to-r from-[#EAF2FF] to-[#FFF7DF] hover:from-[#DCEBFF] hover:to-[#FFF1C4] border border-[#C9DDFB] text-[#0F172A] text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4.5 h-4.5 text-[#0B4FD6]" />
                  PAN, Tax &amp; Identity Verification
                </span>
                <ArrowRight className="w-4.5 h-4.5 text-[#0B4FD6]" />
              </button>
            )}

            <button
              type="button"
              onClick={onResetPayoutDetails}
              className="w-full h-12 px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Trash2 className="w-4.5 h-4.5" />
                Reset &amp; Clear Payout Details
              </span>
              <ArrowRight className="w-4.5 h-4.5" />
            </button>
          </div>
        </>
      )}
    </PaymentScreenShell>
  );
}
