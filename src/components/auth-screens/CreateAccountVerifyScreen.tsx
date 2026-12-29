import { useEffect, useState } from 'react';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { OnboardingStepShell } from './OnboardingStepShell';

interface CreateAccountVerifyScreenProps {
  email: string;
  verified: boolean;
  loading: boolean;
  error: string | null;
  statusMessage: string | null;
  nextLabel: string;
  skipLabel: string;
  onCheckVerified: () => void;
  onResendEmail: () => void;
  onContinue: () => void;
  onBack: () => void;
}

export function CreateAccountVerifyScreen({
  email,
  verified,
  loading,
  error,
  statusMessage,
  nextLabel,
  skipLabel,
  onCheckVerified,
  onResendEmail,
  onContinue,
  onBack,
}: CreateAccountVerifyScreenProps) {
  const [cooldown, setCooldown] = useState(30);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  function handleResend() {
    if (cooldown > 0 || loading) return;
    setCooldown(30);
    onResendEmail();
  }

  return (
    <OnboardingStepShell
      step={6}
      totalSteps={7}
      title={verified ? 'Email confirmed' : 'Confirm your email'}
      subtitle={
        verified
          ? `Your email (${email}) is verified. You can now add a profile picture.`
          : `We sent a verification link to ${email || 'your email'}. Open the email and tap the link to confirm your account.`
      }
      onBack={onBack}
    >
      <div className="space-y-4">
        <div className="flex justify-center py-4">
          <div
            className={`w-20 h-20 rounded-full flex items-center justify-center ${
              verified ? 'bg-emerald-50 text-emerald-600' : 'bg-[#E7F3FF] text-[#1877F2]'
            }`}
          >
            {verified ? (
              <CheckCircle2 className="w-10 h-10" />
            ) : (
              <MailCheck className="w-10 h-10" />
            )}
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-[13px] text-emerald-800 leading-relaxed"
          >
            {statusMessage}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[13px] text-red-700 leading-relaxed"
          >
            {error}
          </div>
        )}

        {verified ? (
          <button
            type="button"
            onClick={onContinue}
            className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] text-white text-[16px] font-semibold transition-colors cursor-pointer"
          >
            {nextLabel}
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={onCheckVerified}
              className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] disabled:opacity-60 text-white text-[16px] font-semibold transition-colors cursor-pointer"
            >
              {loading ? 'Checking...' : "I've verified my email"}
            </button>

            <button
              type="button"
              disabled={cooldown > 0 || loading}
              onClick={handleResend}
              className="w-full h-11 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] disabled:opacity-60 text-[#050505] text-[15px] font-semibold transition-colors cursor-pointer"
            >
              {cooldown > 0 ? `Resend email (${cooldown}s)` : "I didn't receive the email"}
            </button>

            <button
              type="button"
              onClick={onContinue}
              className="w-full h-11 rounded-full border border-[#CCD0D5] hover:bg-[#F7F8FA] text-[#52627A] text-[15px] font-semibold transition-colors cursor-pointer"
            >
              {skipLabel} for now
            </button>
          </>
        )}
      </div>
    </OnboardingStepShell>
  );
}
