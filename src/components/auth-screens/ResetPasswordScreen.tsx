import { type FormEvent, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import {
  confirmPasswordReset,
  updatePassword,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { formatAuthActionError } from '../../lib/authRoutes';

interface ResetPasswordScreenProps {
  oobCode: string | null;
  onSuccessToLogin: (email: string, message: string) => void;
  onRequestNewLink: () => void;
  onBack: () => void;
}

function getPasswordStrength(password: string): {
  label: string;
  barWidth: string;
  barColor: string;
  textColor: string;
} {
  if (!password) {
    return { label: '', barWidth: 'w-0', barColor: 'bg-[#E4E6EB]', textColor: 'text-[#65676B]' };
  }
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) {
    return {
      label: 'Weak',
      barWidth: 'w-1/3',
      barColor: 'bg-[#E41E3F]',
      textColor: 'text-[#E41E3F]',
    };
  }
  if (score <= 2) {
    return {
      label: 'Fair',
      barWidth: 'w-2/3',
      barColor: 'bg-amber-500',
      textColor: 'text-amber-700',
    };
  }
  return {
    label: 'Strong',
    barWidth: 'w-full',
    barColor: 'bg-emerald-600',
    textColor: 'text-emerald-700',
  };
}

export function ResetPasswordScreen({
  oobCode,
  onSuccessToLogin,
  onRequestNewLink,
  onBack,
}: ResetPasswordScreenProps) {
  const [verifyingCode, setVerifyingCode] = useState(Boolean(oobCode));
  const [targetEmail, setTargetEmail] = useState(auth.currentUser?.email || '');
  const [codeValid, setCodeValid] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const signedInMode = !oobCode && Boolean(auth.currentUser);
  const strength = getPasswordStrength(newPassword);

  useEffect(() => {
    if (!oobCode) {
      setVerifyingCode(false);
      return;
    }
    let cancelled = false;
    setVerifyingCode(true);
    setError(null);
    verifyPasswordResetCode(auth, oobCode)
      .then((email) => {
        if (cancelled) return;
        setTargetEmail(email);
        setCodeValid(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setCodeValid(false);
        setError(formatAuthActionError(err));
      })
      .finally(() => {
        if (!cancelled) setVerifyingCode(false);
      });

    return () => {
      cancelled = true;
    };
  }, [oobCode]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please enter the same password twice.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (oobCode) {
        await confirmPasswordReset(auth, oobCode, newPassword);
      } else if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPassword);
      } else {
        setError('Please open the password reset link sent to your email first.');
        setSaving(false);
        return;
      }
      setDone(true);
      const emailToUse = targetEmail || auth.currentUser?.email || '';
      window.setTimeout(() => {
        onSuccessToLogin(
          emailToUse,
          'Your new password has been saved. Log in with your new password.'
        );
      }, 900);
    } catch (err) {
      setError(formatAuthActionError(err));
    } finally {
      setSaving(false);
    }
  }

  const canEnterPassword = !verifyingCode && (codeValid || signedInMode);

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
        <div className="w-12 h-12 rounded-2xl bg-[#EEF5FF] text-[#1877F2] flex items-center justify-center mb-4">
          {done ? <CheckCircle2 className="w-6 h-6 text-emerald-600" /> : <KeyRound className="w-6 h-6" />}
        </div>

        <h1 className="text-[26px] font-bold tracking-tight text-[#050505] leading-tight">
          {done ? 'Password updated' : 'Create a new password'}
        </h1>
        <p className="mt-1.5 text-[15px] text-[#52627A] leading-relaxed">
          {targetEmail ? (
            <>
              Set a strong new password for{' '}
              <span className="font-semibold text-[#050505] break-all">{targetEmail}</span>.
            </>
          ) : (
            'Create a password with at least 6 characters that others cannot guess.'
          )}
        </p>

        {verifyingCode && (
          <div className="mt-8 flex flex-col items-center justify-center gap-3 text-[#52627A]">
            <Loader2 className="w-7 h-7 animate-spin text-[#1877F2]" />
            <p className="text-[14px] font-medium">Verifying your reset link...</p>
          </div>
        )}

        {!verifyingCode && !canEnterPassword && (
          <div className="mt-6 space-y-4">
            <div
              role="alert"
              className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-[13.5px] text-amber-900 leading-relaxed"
            >
              {error ||
                'To safely reset your password, request a reset link from Find your account and open the link from your email.'}
            </div>
            <button
              type="button"
              onClick={onRequestNewLink}
              className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] text-white text-[16px] font-semibold transition-colors cursor-pointer"
            >
              Send reset link to email
            </button>
          </div>
        )}

        {canEnterPassword && !done && (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            <div>
              <div className="relative rounded-2xl bg-[#F0F2F5] border border-[#CCD0D5] focus-within:border-[#1877F2] focus-within:bg-white px-4 py-2.5 pr-12 transition-colors">
                <label
                  htmlFor="sx-new-password"
                  className="block text-[12px] font-medium text-[#65676B] leading-none mb-1"
                >
                  New password
                </label>
                <input
                  id="sx-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter new password"
                  className="w-full bg-transparent text-[16px] text-[#050505] placeholder:text-[#8D949E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full hover:bg-black/5 flex items-center justify-center text-[#65676B] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              {newPassword && (
                <div className="mt-2 space-y-1">
                  <div className="h-1 w-full rounded-full bg-[#E4E6EB] overflow-hidden">
                    <div className={`h-full transition-all duration-200 ${strength.barWidth} ${strength.barColor}`} />
                  </div>
                  <p className={`text-[12px] font-semibold ${strength.textColor}`}>
                    Password strength: {strength.label}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#F0F2F5] border border-[#CCD0D5] focus-within:border-[#1877F2] focus-within:bg-white px-4 py-2.5 transition-colors">
              <label
                htmlFor="sx-confirm-new-password"
                className="block text-[12px] font-medium text-[#65676B] leading-none mb-1"
              >
                Confirm new password
              </label>
              <input
                id="sx-confirm-new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Re-enter new password"
                className="w-full bg-transparent text-[16px] text-[#050505] placeholder:text-[#8D949E] focus:outline-none"
              />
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
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[13px] text-red-700 leading-relaxed"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] disabled:opacity-70 text-white text-[16px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {saving && <Loader2 className="w-5 h-5 animate-spin" />}
              <span>{saving ? 'Saving...' : 'Save new password'}</span>
            </button>
          </form>
        )}

        {done && (
          <div className="mt-6 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-[13.5px] text-emerald-800 leading-relaxed">
            Redirecting you to Log in...
          </div>
        )}
      </main>
    </div>
  );
}
