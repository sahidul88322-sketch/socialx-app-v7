import { type FormEvent, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { OnboardingStepShell } from './OnboardingStepShell';

interface CreateAccountPasswordScreenProps {
  email: string;
  password: string;
  loading: boolean;
  error: string | null;
  nextLabel: string;
  alreadyHaveAccountLabel: string;
  onChange: (val: string) => void;
  onLocalError: (msg: string | null) => void;
  onSubmitCreateAccount: () => void;
  onUseExistingEmail?: () => void;
  onChangeEmail?: () => void;
  onBack: () => void;
  onOpenLogin: () => void;
}

export function CreateAccountPasswordScreen({
  email,
  password,
  loading,
  error,
  nextLabel,
  alreadyHaveAccountLabel,
  onChange,
  onLocalError,
  onSubmitCreateAccount,
  onUseExistingEmail,
  onChangeEmail,
  onBack,
  onOpenLogin,
}: CreateAccountPasswordScreenProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isEmailExistsError = Boolean(error && error.toLowerCase().includes('already exists'));

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      onLocalError('Password must be at least 6 characters long.');
      return;
    }
    onLocalError(null);
    onSubmitCreateAccount();
  }

  return (
    <OnboardingStepShell
      step={5}
      totalSteps={7}
      title="Create a password"
      subtitle="Create a password with at least 6 letters or numbers. It should be something others can't guess."
      onBack={onBack}
      onOpenLogin={onOpenLogin}
      alreadyHaveAccountLabel={alreadyHaveAccountLabel}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              onChange(e.target.value);
              if (error) onLocalError(null);
            }}
            placeholder="Password"
            aria-label="Password"
            className="w-full h-14 pl-4 pr-12 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] cursor-pointer"
          >
            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>

        <label className="inline-flex items-center gap-2.5 text-[14.5px] font-medium text-[#050505] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(e) => setShowPassword(e.target.checked)}
            className="w-4 h-4 rounded accent-[#1877F2] cursor-pointer"
          />
          <span>Show password</span>
        </label>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-[13px] text-red-700 break-words leading-relaxed space-y-2.5"
          >
            <p>
              {isEmailExistsError
                ? `Your password is fine, but "${email}" already has an account. Please log in or use a different email.`
                : error}
            </p>
            {isEmailExistsError && (
              <div className="flex flex-wrap gap-2">
                {onUseExistingEmail && (
                  <button
                    type="button"
                    onClick={onUseExistingEmail}
                    className="px-3.5 py-1.5 rounded-full bg-[#1877F2] hover:bg-[#1463CC] text-white text-[12.5px] font-semibold cursor-pointer"
                  >
                    Log in with this email
                  </button>
                )}
                {onChangeEmail && (
                  <button
                    type="button"
                    onClick={onChangeEmail}
                    className="px-3.5 py-1.5 rounded-full bg-white border border-[#CCD0D5] hover:bg-[#F0F2F5] text-[#050505] text-[12.5px] font-semibold cursor-pointer"
                  >
                    Use different email
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] disabled:opacity-60 text-white text-[16px] font-semibold transition-colors cursor-pointer"
        >
          {loading ? 'Creating account...' : nextLabel}
        </button>
      </form>
    </OnboardingStepShell>
  );
}
