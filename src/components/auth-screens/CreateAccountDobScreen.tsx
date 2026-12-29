import { type FormEvent, useState } from 'react';
import { OnboardingStepShell } from './OnboardingStepShell';

interface CreateAccountDobScreenProps {
  dateOfBirth: string;
  nextLabel: string;
  alreadyHaveAccountLabel: string;
  onChange: (dob: string) => void;
  onNext: () => void;
  onUseAge: () => void;
  onBack: () => void;
  onOpenLogin: () => void;
}

function getAgeFromIsoDate(isoDate: string): number | null {
  if (!isoDate) return null;
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - parsed.getFullYear();
  const monthDiff = now.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age;
}

export function CreateAccountDobScreen({
  dateOfBirth,
  nextLabel,
  alreadyHaveAccountLabel,
  onChange,
  onNext,
  onUseAge,
  onBack,
  onOpenLogin,
}: CreateAccountDobScreenProps) {
  const [error, setError] = useState<string | null>(null);
  const age = getAgeFromIsoDate(dateOfBirth);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!dateOfBirth) {
      setError('Please choose your date of birth.');
      return;
    }
    if (age === null || age < 13 || age > 120) {
      setError('You must be at least 13 years old to create an account.');
      return;
    }
    setError(null);
    onNext();
  }

  return (
    <OnboardingStepShell
      step={2}
      totalSteps={7}
      title="What's your date of birth?"
      subtitle="Choose your date of birth. You can always make this private later."
      onBack={onBack}
      onOpenLogin={onOpenLogin}
      alreadyHaveAccountLabel={alreadyHaveAccountLabel}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="sx-dob" className="block text-[13px] font-medium text-[#52627A] mb-1.5">
            Date of birth{age !== null && age >= 0 && age <= 120 ? ` (${age} years old)` : ''}
          </label>
          <input
            id="sx-dob"
            type="date"
            value={dateOfBirth}
            max={new Date().toISOString().split('T')[0]}
            onChange={(e) => {
              onChange(e.target.value);
              if (error) setError(null);
            }}
            className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505]"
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
          onClick={onUseAge}
          className="w-full h-11 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505] text-[15px] font-semibold transition-colors cursor-pointer"
        >
          Use age instead
        </button>
      </form>
    </OnboardingStepShell>
  );
}
