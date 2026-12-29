import { type FormEvent, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import type { AuthScreenCopy } from '../../lib/authRoutes';

interface FindAccountEmailScreenProps {
  copy: AuthScreenCopy;
  initialEmail?: string;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onSwitchToMobile: () => void;
  onEmailChange: (val: string) => void;
  onSendResetEmail: (email: string) => void;
  onClearFeedback: () => void;
}

export function FindAccountEmailScreen({
  copy,
  initialEmail = '',
  loading,
  error,
  onBack,
  onSwitchToMobile,
  onEmailChange,
  onSendResetEmail,
  onClearFeedback,
}: FindAccountEmailScreenProps) {
  const [email, setEmail] = useState(initialEmail);
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    setLocalError(null);
    onSendResetEmail(trimmed);
  }

  const displayedError = localError || error;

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
          {copy.findTitle}
        </h1>
        <p className="mt-1.5 text-[15.5px] text-[#050505]">
          {copy.findEmailSubtitle}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
          <div className="rounded-2xl bg-[#F0F2F5] border border-[#CCD0D5] focus-within:border-[#1877F2] focus-within:bg-white px-4 py-2.5 transition-colors">
            <label
              htmlFor="sx-find-email"
              className="block text-[12px] font-medium text-[#65676B] leading-none mb-1"
            >
              {copy.emailPlaceholder}
            </label>
            <input
              id="sx-find-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                onEmailChange(e.target.value);
                if (localError) setLocalError(null);
                if (error) onClearFeedback();
              }}
              placeholder="you@example.com"
              className="w-full bg-transparent text-[16px] text-[#050505] placeholder:text-[#8D949E] focus:outline-none"
            />
          </div>

          {displayedError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[13px] text-red-700 break-words leading-relaxed"
            >
              {displayedError}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] disabled:opacity-70 text-white text-[16px] font-semibold flex items-center justify-center transition-colors cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-label="Sending" />
            ) : (
              copy.continueButton
            )}
          </button>

          <button
            type="button"
            onClick={onSwitchToMobile}
            className="w-full h-12 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] active:bg-[#D8DADF] text-[#050505] text-[15.5px] font-semibold transition-colors cursor-pointer"
          >
            {copy.searchByMobile}
          </button>
        </form>
      </main>
    </div>
  );
}
