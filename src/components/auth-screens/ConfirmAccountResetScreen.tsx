import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, MailCheck, ShieldCheck } from 'lucide-react';

interface ConfirmAccountResetScreenProps {
  email: string;
  loading: boolean;
  error: string | null;
  statusMessage: string | null;
  onResendEmail: () => void;
  onBackToLogin: () => void;
  onTryAnotherWay: () => void;
  onBack: () => void;
}

export function ConfirmAccountResetScreen({
  email,
  loading,
  error,
  statusMessage,
  onResendEmail,
  onBackToLogin,
  onTryAnotherWay,
  onBack,
}: ConfirmAccountResetScreenProps) {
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
    <div className="min-h-screen bg-white text-[#050505] flex flex-col">
      <header className="pt-safe shrink-0 bg-white">
        <div className="h-14 px-2 flex items-center">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-11 h-11 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
        </div>
      </header>

      <main className="flex-1 px-5 pt-2 max-w-[440px] w-full mx-auto">
        <h1 className="text-[26px] font-bold tracking-tight text-[#050505] leading-tight">
          Confirm your account
        </h1>
        <p className="mt-2 text-[15px] text-[#52627A] leading-relaxed">
          We sent a password reset link to{' '}
          <span className="font-semibold text-[#050505] break-all">
            {email || 'your email address'}
          </span>
          . Open the email and tap the link to set your new password.
        </p>

        {/* Clean visual card */}
        <div className="mt-6 rounded-2xl bg-[#EEF5FF] border border-[#D4E6FF] px-6 py-8 flex flex-col items-center justify-center gap-3">
          <div className="relative">
            <div className="w-16 h-16 rounded-2xl bg-[#1877F2] text-white flex items-center justify-center shadow-sm">
              <MailCheck className="w-8 h-8" />
            </div>
            <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-white border border-[#D4E6FF] flex items-center justify-center text-emerald-600 shadow-xs">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <p className="text-[13px] font-medium text-[#1E3A8A] text-center">
            Check your inbox or spam folder for the reset link
          </p>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-[13px] text-emerald-800 leading-relaxed"
          >
            {statusMessage}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[13px] text-red-700 leading-relaxed"
          >
            {error}
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={onBackToLogin}
            className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] text-white text-[16px] font-semibold transition-colors cursor-pointer"
          >
            Back to Log in
          </button>

          <button
            type="button"
            disabled={cooldown > 0 || loading}
            onClick={handleResend}
            className="w-full h-12 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] disabled:opacity-60 text-[#050505] text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {cooldown > 0 ? `Resend reset email (${cooldown}s)` : 'Resend reset email'}
            </span>
          </button>

          <button
            type="button"
            onClick={onTryAnotherWay}
            className="w-full h-11 rounded-full text-[#52627A] hover:bg-[#F0F2F5] text-[15px] font-semibold transition-colors cursor-pointer"
          >
            Try another way
          </button>
        </div>
      </main>
    </div>
  );
}
