import { type FormEvent, useState } from 'react';
import { OnboardingStepShell } from './OnboardingStepShell';

interface CreateAccountContactScreenProps {
  mobileNumber: string;
  email: string;
  nextLabel: string;
  alreadyHaveAccountLabel: string;
  onChangeMobile: (val: string) => void;
  onChangeEmail: (val: string) => void;
  onNext: () => void;
  onBack: () => void;
  onOpenLogin: () => void;
}

export function CreateAccountContactScreen({
  mobileNumber,
  email,
  nextLabel,
  alreadyHaveAccountLabel,
  onChangeMobile,
  onChangeEmail,
  onNext,
  onBack,
  onOpenLogin,
}: CreateAccountContactScreenProps) {
  const [mode, setMode] = useState<'email' | 'mobile'>('email');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setMode('email');
      setError('Please enter a valid email address to create your SocialX account.');
      return;
    }
    setError(null);
    onNext();
  }

  return (
    <OnboardingStepShell
      step={4}
      totalSteps={7}
      title={mode === 'mobile' ? "What's your mobile number?" : "What's your email address?"}
      subtitle={
        mode === 'mobile'
          ? 'Enter the mobile number on which you can be contacted. No one will see this on your profile.'
          : 'Enter the email address on which you can be contacted. No one will see this on your profile.'
      }
      onBack={onBack}
      onOpenLogin={onOpenLogin}
      alreadyHaveAccountLabel={alreadyHaveAccountLabel}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'mobile' ? (
          <div>
            <label htmlFor="sx-mobile" className="block text-[13px] font-medium text-[#52627A] mb-1.5">
              Mobile number (optional)
            </label>
            <input
              id="sx-mobile"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={mobileNumber}
              onChange={(e) => {
                onChangeMobile(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Mobile number"
              className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
            />
            <p className="mt-2 text-[13px] text-[#65676B] leading-snug">
              Phone SMS login is not enabled yet. Please enter your email address below to finish signing up.
            </p>
          </div>
        ) : (
          <div>
            <label htmlFor="sx-signup-email" className="block text-[13px] font-medium text-[#52627A] mb-1.5">
              Email address
            </label>
            <input
              id="sx-signup-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                onChangeEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter your email"
              className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
            />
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

        <button
          type="submit"
          className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] text-white text-[16px] font-semibold transition-colors cursor-pointer"
        >
          {nextLabel}
        </button>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setMode((prev) => (prev === 'email' ? 'mobile' : 'email'));
          }}
          className="w-full h-11 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505] text-[15px] font-semibold transition-colors cursor-pointer"
        >
          {mode === 'email' ? 'Add mobile number' : 'Sign up with email address'}
        </button>
      </form>
    </OnboardingStepShell>
  );
}
