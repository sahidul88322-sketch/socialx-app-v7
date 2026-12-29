import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { maskBankAccountStrict } from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface UpdateSuccessScreenProps {
  bankName?: string;
  accountNumber?: string;
  onReturnToPaymentAccount: () => void;
}

export function UpdateSuccessScreen({
  bankName,
  accountNumber,
  onReturnToPaymentAccount,
}: UpdateSuccessScreenProps) {
  return (
    <PaymentScreenShell
      title="Update Successful"
      stepBadge="Screen 16"
      onBack={onReturnToPaymentAccount}
      backLabel="Return to Payment Account"
      footer={
        <button
          type="button"
          onClick={onReturnToPaymentAccount}
          className="w-full h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold cursor-pointer"
        >
          Return to Payment Account
        </button>
      }
    >
      <div className="flex-1 flex flex-col items-center justify-center py-6">
        <BlueGoldCard className="w-full text-center space-y-4 py-8">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 border border-emerald-200 text-emerald-600 flex items-center justify-center shadow-xs">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-[#0F172A]">
              Bank details updated successfully
            </h2>
            <p className="text-sm text-[#475569] max-w-xs mx-auto leading-relaxed">
              Your private bank transfer account has been updated under your SocialX UID.
            </p>
          </div>

          {(bankName || accountNumber) && (
            <div className="mx-auto max-w-xs rounded-xl bg-white border border-[#DCE6F5] p-3.5 text-xs space-y-1.5 text-left">
              {bankName && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Bank</span>
                  <span className="font-bold text-[#0F172A] truncate">{bankName}</span>
                </div>
              )}
              {accountNumber && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Account</span>
                  <span className="font-bold text-[#0F172A] tabular-nums">
                    {maskBankAccountStrict(accountNumber)}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#0B4FD6]">
            <ShieldCheck className="w-4 h-4" />
            Earnings balance &amp; history preserved
          </div>
        </BlueGoldCard>
      </div>
    </PaymentScreenShell>
  );
}
