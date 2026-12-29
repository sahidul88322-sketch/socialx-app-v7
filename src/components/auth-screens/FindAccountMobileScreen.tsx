import { type FormEvent, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import type { AuthScreenCopy } from '../../lib/authRoutes';

interface FindAccountMobileScreenProps {
  copy: AuthScreenCopy;
  initialMobile?: string;
  onBack: () => void;
  onSwitchToEmail: () => void;
  onMobileChange: (val: string) => void;
}

export function FindAccountMobileScreen({
  copy,
  initialMobile = '',
  onBack,
  onSwitchToEmail,
  onMobileChange,
}: FindAccountMobileScreenProps) {
  const [mobile, setMobile] = useState(initialMobile);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const digits = mobile.replace(/\D/g, '');
    if (digits.length < 7) {
      setNotice('Please enter a valid mobile number (at least 7 digits).');
      return;
    }
    setChecking(true);
    setNotice(null);
    window.setTimeout(() => {
      setChecking(false);
      setNotice(
        'SMS recovery is not enabled on SocialX yet. Tap "Search by email address" below to send a real password reset link to your email.'
      );
    }, 350);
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
          {copy.findTitle}
        </h1>
        <p className="mt-1.5 text-[15.5px] text-[#050505]">
          {copy.findMobileSubtitle}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
          <div className="rounded-2xl bg-[#F0F2F5] border border-[#CCD0D5] focus-within:border-[#1877F2] focus-within:bg-white px-4 py-2.5 transition-colors">
            <label
              htmlFor="sx-find-mobile"
              className="block text-[12px] font-medium text-[#65676B] leading-none mb-1"
            >
              {copy.mobilePlaceholder}
            </label>
            <input
              id="sx-find-mobile"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={mobile}
              onChange={(e) => {
                setMobile(e.target.value);
                onMobileChange(e.target.value);
                if (notice) setNotice(null);
              }}
              placeholder="01XXXXXXXXX"
              className="w-full bg-transparent text-[16px] text-[#050505] placeholder:text-[#8D949E] focus:outline-none"
            />
          </div>

          {notice && (
            <div
              role="status"
              className="rounded-xl bg-[#EAF2FE] border border-[#CBE2FF] px-3.5 py-2.5 text-[13px] text-[#0B4A99] break-words leading-relaxed"
            >
              {notice}
            </div>
          )}

          <button
            type="submit"
            disabled={checking}
            className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] disabled:opacity-70 text-white text-[16px] font-semibold flex items-center justify-center transition-colors cursor-pointer"
          >
            {checking ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-label="Searching" />
            ) : (
              copy.continueButton
            )}
          </button>

          <button
            type="button"
            onClick={onSwitchToEmail}
            className="w-full h-12 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] active:bg-[#D8DADF] text-[#050505] text-[15.5px] font-semibold transition-colors cursor-pointer"
          >
            {copy.searchByEmail}
          </button>
        </form>
      </main>
    </div>
  );
}
