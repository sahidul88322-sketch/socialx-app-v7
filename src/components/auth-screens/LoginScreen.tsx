import { type FormEvent, useState } from 'react';
import { ArrowLeft, ChevronDown, Eye, EyeOff } from 'lucide-react';
import {
  AUTH_LANGUAGE_LABELS,
  type AuthLanguage,
  type AuthScreenCopy,
} from '../../lib/authRoutes';

interface LoginScreenProps {
  language: AuthLanguage;
  copy: AuthScreenCopy;
  identifier: string;
  loading: boolean;
  error: string | null;
  enableGoogleSignIn?: boolean;
  onLanguageChange: (lang: AuthLanguage) => void;
  onIdentifierChange: (val: string) => void;
  onSubmitEmailLogin: (email: string, password: string) => void;
  onGoogleSignIn: () => void;
  onOpenForgotPassword: () => void;
  onOpenCreateAccount: () => void;
  onBack: () => void;
  onLocalError: (msg: string | null) => void;
}

export function LoginScreen({
  language,
  copy,
  identifier,
  loading,
  error,
  enableGoogleSignIn = false,
  onLanguageChange,
  onIdentifierChange,
  onSubmitEmailLogin,
  onGoogleSignIn,
  onOpenForgotPassword,
  onOpenCreateAccount,
  onBack,
  onLocalError,
}: LoginScreenProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = identifier.trim();
    if (!trimmed) {
      onLocalError('Please enter your mobile number or email address.');
      return;
    }
    if (!trimmed.includes('@')) {
      onLocalError(
        enableGoogleSignIn
          ? 'Phone-number login is not enabled yet. Please enter your registered email address or use Continue with Google.'
          : 'Phone-number login is not enabled yet. Please enter your registered email address.'
      );
      return;
    }
    if (!password) {
      onLocalError('Please enter your password.');
      return;
    }
    onLocalError(null);
    onSubmitEmailLogin(trimmed, password);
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
      <main className="flex-1 flex flex-col px-5 max-w-[440px] w-full mx-auto">
        {/* Language Picker */}
        <div className="relative flex justify-center mt-1 mb-10">
          <button
            type="button"
            onClick={() => setLangMenuOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[14.5px] font-medium text-[#52627A] hover:bg-[#F0F2F5] transition-colors cursor-pointer"
          >
            <span>{AUTH_LANGUAGE_LABELS[language]}</span>
            <ChevronDown className="w-4 h-4" />
          </button>

          {langMenuOpen && (
            <div className="absolute top-10 z-20 w-44 bg-white border border-[#D8DCE3] rounded-2xl shadow-lg py-1.5 overflow-hidden">
              {(Object.keys(AUTH_LANGUAGE_LABELS) as AuthLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    onLanguageChange(lang);
                    setLangMenuOpen(false);
                  }}
                  className={`w-full px-4 py-2.5 text-left text-[14px] hover:bg-[#F0F2F5] cursor-pointer ${
                    language === lang
                      ? 'font-bold text-[#1877F2]'
                      : 'font-medium text-[#050505]'
                  }`}
                >
                  {AUTH_LANGUAGE_LABELS[lang]}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Circular SocialX Logo */}
        <div className="flex justify-center mb-10">
          <div className="w-24 h-24 rounded-full overflow-hidden bg-black shadow-md ring-2 ring-[#1877F2]/25">
            <img
              src="/assets/aistudio/file_000000005ce4920885e887aad16d973d_7fd1f599.png"
              alt="SocialX"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <input
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => {
                onIdentifierChange(e.target.value);
                if (error) onLocalError(null);
              }}
              placeholder={copy.identifierPlaceholder}
              aria-label={copy.identifierPlaceholder}
              className="w-full h-14 px-4 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B] transition-colors"
            />
          </div>

          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) onLocalError(null);
              }}
              placeholder={copy.passwordPlaceholder}
              aria-label={copy.passwordPlaceholder}
              className="w-full h-14 pl-4 pr-12 rounded-2xl bg-white border border-[#CCD0D5] focus:border-[#1877F2] focus:outline-none text-[16px] text-[#050505] placeholder:text-[#65676B] transition-colors"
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
            {loading ? 'Logging in...' : copy.loginButton}
          </button>
        </form>

        {/* Forgotten Password Link */}
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={onOpenForgotPassword}
            className="px-3 py-2 text-[15px] font-semibold text-[#050505] hover:underline cursor-pointer"
          >
            {copy.forgotPassword}
          </button>
        </div>

        {/* Google Sign-In Option */}
        {enableGoogleSignIn && (
          <>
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
          </>
        )}

        {/* Bottom Spacer */}
        <div className="flex-1 min-h-[36px]" />
      </main>

      {/* Pinned Bottom Actions */}
      <footer className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 max-w-[440px] w-full mx-auto space-y-4">
        <button
          type="button"
          onClick={onOpenCreateAccount}
          className="w-full h-12 rounded-full border border-[#1877F2] hover:bg-[#E7F3FF] text-[#1877F2] text-[15.5px] font-semibold transition-colors cursor-pointer"
        >
          {copy.createNewAccount}
        </button>

        <p className="text-center text-[15px] font-bold tracking-tight text-[#52627A]">
          Social<span className="text-[#1877F2]">X</span>
        </p>
      </footer>
    </div>
  );
}
