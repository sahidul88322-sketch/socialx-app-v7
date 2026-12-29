import { type FormEvent, useState } from 'react';
import { OnboardingStepShell } from './OnboardingStepShell';

export type GenderOption = 'Female' | 'Male' | 'Custom' | '';

interface CreateAccountGenderScreenProps {
  gender: GenderOption;
  customGender: string;
  nextLabel: string;
  alreadyHaveAccountLabel: string;
  onChange: (gender: GenderOption, customGender: string) => void;
  onNext: () => void;
  onBack: () => void;
  onOpenLogin: () => void;
}

export function CreateAccountGenderScreen({
  gender,
  customGender,
  nextLabel,
  alreadyHaveAccountLabel,
  onChange,
  onNext,
  onBack,
  onOpenLogin,
}: CreateAccountGenderScreenProps) {
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!gender) {
      setError('Please select a gender option to continue.');
      return;
    }
    setError(null);
    onNext();
  }

  const options: Array<{ id: GenderOption; label: string; hint?: string }> = [
    { id: 'Female', label: 'Female' },
    { id: 'Male', label: 'Male' },
    {
      id: 'Custom',
      label: 'More options',
      hint: 'Select if you prefer another option or not to say.',
    },
  ];

  return (
    <OnboardingStepShell
      step={3}
      totalSteps={7}
      title="What's your gender?"
      subtitle="You can change who sees your gender on your profile later."
      onBack={onBack}
      onOpenLogin={onOpenLogin}
      alreadyHaveAccountLabel={alreadyHaveAccountLabel}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-2xl border border-[#CCD0D5] divide-y divide-[#E4E6EB] overflow-hidden bg-white">
          {options.map((opt) => {
            const selected = gender === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChange(opt.id, customGender);
                  if (error) setError(null);
                }}
                className="w-full px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-[16px] font-semibold text-[#050505]">{opt.label}</div>
                  {opt.hint && (
                    <div className="mt-0.5 text-[13px] text-[#65676B] leading-snug">
                      {opt.hint}
                    </div>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                    selected ? 'border-[#1877F2]' : 'border-[#8D949E]'
                  }`}
                >
                  {selected && <span className="w-2.5 h-2.5 rounded-full bg-[#1877F2]" />}
                </span>
              </button>
            );
          })}
        </div>

        {gender === 'Custom' && (
          <input
            type="text"
            value={customGender}
            onChange={(e) => onChange(gender, e.target.value)}
            placeholder="Optional: enter how you identify"
            aria-label="Custom gender"
            className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
          />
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
      </form>
    </OnboardingStepShell>
  );
}
