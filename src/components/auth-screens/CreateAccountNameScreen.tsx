import { type FormEvent, useState } from 'react';
import { OnboardingStepShell } from './OnboardingStepShell';

interface CreateAccountNameScreenProps {
  firstName: string;
  surname: string;
  nextLabel: string;
  alreadyHaveAccountLabel: string;
  onChange: (firstName: string, surname: string) => void;
  onNext: () => void;
  onBack: () => void;
  onOpenLogin: () => void;
}

export function CreateAccountNameScreen({
  firstName,
  surname,
  nextLabel,
  alreadyHaveAccountLabel,
  onChange,
  onNext,
  onBack,
  onOpenLogin,
}: CreateAccountNameScreenProps) {
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const f = firstName.trim();
    const s = surname.trim();
    if (!f) {
      setError('Please enter your first name.');
      return;
    }
    if (!s) {
      setError('Please enter your surname.');
      return;
    }
    if (`${f} ${s}`.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    setError(null);
    onNext();
  }

  return (
    <OnboardingStepShell
      step={1}
      totalSteps={7}
      title="What's your name?"
      subtitle="Enter the name you use in real life."
      onBack={onBack}
      onOpenLogin={onOpenLogin}
      alreadyHaveAccountLabel={alreadyHaveAccountLabel}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="sx-first-name" className="block text-[13px] font-medium text-[#52627A] mb-1.5">
              First name
            </label>
            <input
              id="sx-first-name"
              type="text"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => {
                onChange(e.target.value, surname);
                if (error) setError(null);
              }}
              placeholder="First name"
              className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
            />
          </div>
          <div>
            <label htmlFor="sx-surname" className="block text-[13px] font-medium text-[#52627A] mb-1.5">
              Surname
            </label>
            <input
              id="sx-surname"
              type="text"
              autoComplete="family-name"
              value={surname}
              onChange={(e) => {
                onChange(firstName, e.target.value);
                if (error) setError(null);
              }}
              placeholder="Surname"
              className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
            />
          </div>
        </div>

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
      </form>
    </OnboardingStepShell>
  );
}
