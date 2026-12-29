import { ArrowRight, Building2, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface BankTransferScreenProps {
  onContinue: () => void;
  onBack: () => void;
}

export function BankTransferScreen({ onContinue, onBack }: BankTransferScreenProps) {
  return (
    <PaymentScreenShell
      title="Bank Transfer Only"
      stepBadge="Screen 02 · Setup Step 1 of 8"
      subtitle="SocialX sends creator earnings directly to your verified bank account."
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
            onClick={onContinue}
            className="flex-[1.5] h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            Continue
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      }
    >
      <BlueGoldCard className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#0B4FD6] text-white flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold mb-1">
              Bank Transfer Only
            </span>
            <h2 className="text-base font-bold text-[#0F172A]">Direct Bank Payout</h2>
          </div>
        </div>

        <p className="text-sm text-[#334155] leading-relaxed">
          All payouts on SocialX are sent securely via standard bank transfer. Alternative wallet methods are not supported.
        </p>

        <div className="bg-white rounded-xl border border-[#DCE6F5] p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5 text-xs text-[#334155]">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>Direct deposit into your own bank account matching your legal name</span>
          </div>
          <div className="flex items-start gap-2.5 text-xs text-[#334155]">
            <Clock className="w-4 h-4 text-[#0B4FD6] shrink-0 mt-0.5" />
            <span>Processing time: 5–7 business days after payout review</span>
          </div>
          <div className="flex items-start gap-2.5 text-xs text-[#334155]">
            <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>Account numbers are always masked when displayed on your dashboard</span>
          </div>
        </div>
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
