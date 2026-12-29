import { type FormEvent, useState } from 'react';
import { OnboardingStepShell } from './OnboardingStepShell';

interface CreateAccountAgeScreenProps {
  ageValue: string;
  nextLabel: string;
  alreadyHaveAccountLabel: string;
  onChange: (age: string) => void;
  onNext: () => void;
  onUseDateOfBirth: () => void;
  onBack: () => void;
  onOpenLogin: () => void;
}

export function CreateAccountAgeScreen({
  ageValue,
  nextLabel,
  alreadyHaveAccountLabel,
  onChange,
  onNext,
  onUseDateOfBirth,
  onBack,
  onOpenLogin,
}: CreateAccountAgeScreenProps) {
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const numericAge = Number.parseInt(ageValue.trim(), 10);
    if (!ageValue.trim() || Number.isNaN(numericAge)) {
      setError('Please enter your age.');
      return;
    }
    if (numericAge < 13 || numericAge > 120) {
      setError('Please enter a valid age (13 or older).');
      return;
    }
    setError(null);
    onNext();
  }

  return (
    <OnboardingStepShell
      step={2}
      totalSteps={7}
      title="How old are you?"
      subtitle="Enter your age so we can keep your account experience appropriate."
      onBack={onBack}
      onOpenLogin={onOpenLogin}
      alreadyHaveAccountLabel={alreadyHaveAccountLabel}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="sx-age" className="block text-[13px] font-medium text-[#52627A] mb-1.5">
            Age
          </label>
          <input
            id="sx-age"
            type="number"
            inputMode="numeric"
            min={13}
            max={120}
            value={ageValue}
            onChange={(e) => {
              onChange(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Enter your age"
            className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
          />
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

        <button
          type="button"
          onClick={onUseDateOfBirth}
          className="w-full h-11 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505] text-[15px] font-semibold transition-colors cursor-pointer"
        >
          Use date of birth
        </button>
      </form>
    </OnboardingStepShell>
  );
}
