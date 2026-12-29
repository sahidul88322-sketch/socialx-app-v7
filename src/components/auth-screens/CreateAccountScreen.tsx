import { type FormEvent, useState } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import type { AuthScreenCopy } from '../../lib/authRoutes';

interface CreateAccountScreenProps {
  copy: AuthScreenCopy;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onOpenLogin: () => void;
  onCreateAccount: (fullName: string, email: string, password: string) => void;
  onGoogleSignIn: () => void;
  onLocalError: (msg: string | null) => void;
}

export function CreateAccountScreen({
  copy,
  loading,
  error,
  onBack,
  onOpenLogin,
  onCreateAccount,
  onGoogleSignIn,
  onLocalError,
}: CreateAccountScreenProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    if (!cleanName || cleanName.length < 2) {
      onLocalError('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      onLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      onLocalError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      onLocalError('Passwords do not match.');
      return;
    }
    onLocalError(null);
    onCreateAccount(cleanName, cleanEmail, password);
  }

  return (
    <div className="min-h-screen bg-white text-[#050505] flex flex-col">
      {/* Top Bar */}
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

      {/* Main Content */}
      <main className="flex-1 flex flex-col px-5 pt-2 max-w-[440px] w-full mx-auto">
        <h1 className="text-[28px] font-bold tracking-tight text-[#050505] leading-tight">
          {copy.createTitle}
        </h1>
        <p className="mt-2 text-[15.5px] text-[#52627A]">
          {copy.createSubtitle}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
          <input
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (error) onLocalError(null);
            }}
            placeholder={copy.fullNamePlaceholder}
            aria-label={copy.fullNamePlaceholder}
            className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
          />

          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) onLocalError(null);
            }}
            placeholder={copy.emailPlaceholder}
            aria-label={copy.emailPlaceholder}
            className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
          />

          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) onLocalError(null);
              }}
              placeholder={copy.passwordPlaceholder}
              aria-label={copy.passwordPlaceholder}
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

          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (error) onLocalError(null);
            }}
            placeholder={copy.confirmPasswordPlaceholder}
            aria-label={copy.confirmPasswordPlaceholder}
            className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B]"
          />

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[13px] text-red-700 break-words leading-relaxed"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] disabled:opacity-60 text-white text-[16px] font-semibold transition-colors cursor-pointer"
          >
            {loading ? 'Creating account...' : copy.createAccountButton}
          </button>
        </form>

        <div className="mt-5 flex items-center gap-3 text-[11px] font-semibold tracking-wider text-[#65676B]">
          <span className="flex-1 h-px bg-[#E4E6EB]" />
          <span>{copy.orLabel}</span>
          <span className="flex-1 h-px bg-[#E4E6EB]" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={onGoogleSignIn}
          className="mt-4 w-full h-12 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] disabled:opacity-60 text-[#050505] text-[15px] font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          {copy.continueWithGoogle}
        </button>

        <div className="flex-1 min-h-[28px]" />
      </main>

      <footer className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 text-center">
        <button
          type="button"
          onClick={onOpenLogin}
          className="text-[14.5px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
        >
          {copy.alreadyHaveAccount}
        </button>
      </footer>
    </div>
  );
}
