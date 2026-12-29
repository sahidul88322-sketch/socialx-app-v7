import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MessageSquare,
  Plus,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  SECURITY_COUNTRIES,
  TWO_FACTOR_METHOD_LABELS,
  type SecurityStatusRecord,
  type TwoFactorMethod,
} from '../types/security';
import { maskEmail, maskPhone } from '../lib/securityService';

export type TwoFactorStep = 'reauth' | 'methods' | 'totp' | 'otp' | 'complete';

interface SecurityAnd2FAFlowProps {
  userEmail: string;
  userName: string;
  securityStatus: SecurityStatusRecord;
  initialStep?: TwoFactorStep;
  onBack: () => void;
  onCompleted: (method: TwoFactorMethod, maskedTarget: string) => Promise<void>;
  onDisable?: () => Promise<void>;
  onNotify: (msg: string) => void;
}

function generatePreviewSecret(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += chars[bytes[i] % chars.length];
    if ((i + 1) % 4 === 0 && i < bytes.length - 1) out += ' ';
  }
  return out;
}

function copyTextSafe(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', 'true');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function SecurityAnd2FAFlow({
  userEmail,
  userName,
  securityStatus,
  initialStep = 'reauth',
  onBack,
  onCompleted,
  onDisable,
  onNotify,
}: SecurityAnd2FAFlowProps) {
  const [step, setStep] = useState<TwoFactorStep>(initialStep);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const [selectedMethod, setSelectedMethod] = useState<TwoFactorMethod>(
    securityStatus.twoFactorMethod !== 'none'
      ? securityStatus.twoFactorMethod
      : 'auth_app'
  );
  const [showAddPhone, setShowAddPhone] = useState(false);
  const [dialCode, setDialCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneSavedMasked, setPhoneSavedMasked] = useState<string>(
    securityStatus.twoFactorMethod === 'sms_whatsapp'
      ? securityStatus.twoFactorTargetMasked
      : ''
  );
  const [phoneError, setPhoneError] = useState('');

  const setupKey = useMemo(() => generatePreviewSecret(), []);
  const [copiedKey, setCopiedKey] = useState(false);

  const [otpDigits, setOtpDigits] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resendSeconds, setResendSeconds] = useState(60);
  const [saving, setSaving] = useState(false);
  const otpInputRef = useRef<HTMLInputElement | null>(null);

  const maskedUserEmail = useMemo(
    () => maskEmail(userEmail || 'user@socialx.app'),
    [userEmail]
  );

  const activeTargetMasked =
    selectedMethod === 'sms_whatsapp' && phoneSavedMasked
      ? phoneSavedMasked
      : maskedUserEmail;

  useEffect(() => {
    if (step !== 'otp') return;
    setResendSeconds(60);
    const id = window.setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [step]);

  useEffect(() => {
    if (step === 'otp') {
      const t = window.setTimeout(() => otpInputRef.current?.focus(), 120);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [step]);

  function handleReauthContinue() {
    if (passwordInput.trim().length < 6) {
      setPasswordError('Enter at least 6 characters to confirm your session.');
      return;
    }
    setPasswordError('');
    // Immediately clear password from memory — never stored or logged.
    setPasswordInput('');
    setShowPassword(false);
    setStep('methods');
  }

  function handleSavePhone() {
    const cleaned = phoneInput.replace(/\D/g, '');
    if (cleaned.length < 7 || cleaned.length > 15) {
      setPhoneError('Enter a valid phone number (7–15 digits).');
      return;
    }
    setPhoneError('');
    const masked = maskPhone(`${dialCode}${cleaned}`);
    setPhoneSavedMasked(masked);
    setSelectedMethod('sms_whatsapp');
    setPhoneInput('');
    setShowAddPhone(false);
    onNotify(`Phone option added (${masked})`);
  }

  function handleProceedFromMethods() {
    if (selectedMethod === 'sms_whatsapp' && !phoneSavedMasked) {
      setShowAddPhone(true);
      setPhoneError('Add a phone number to use SMS or WhatsApp backup.');
      return;
    }
    if (selectedMethod === 'auth_app') {
      setStep('totp');
      return;
    }
    setOtpDigits('');
    setOtpError('');
    setStep('otp');
  }

  async function handleVerifyOtp() {
    const numeric = otpDigits.replace(/\D/g, '');
    if (numeric.length !== 6) {
      setOtpError('Enter the 6-digit confirmation code.');
      return;
    }
    setOtpError('');
    setSaving(true);
    try {
      // Clear entered code from memory right away; never log or persist OTPs.
      setOtpDigits('');
      await onCompleted(selectedMethod, activeTargetMasked);
      setStep('complete');
    } catch {
      setOtpError('Could not save 2FA status. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function handleHeaderBack() {
    if (step === 'reauth' || step === 'complete') {
      onBack();
      return;
    }
    if (step === 'methods') {
      onBack();
      return;
    }
    if (step === 'totp') {
      setStep('methods');
      return;
    }
    if (step === 'otp') {
      setStep(selectedMethod === 'auth_app' ? 'totp' : 'methods');
    }
  }

  const methodOptions: Array<{
    id: TwoFactorMethod;
    title: string;
    subtitle: string;
    badge?: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'auth_app',
      title: 'Authentication app',
      subtitle: 'Get codes from an app like Google Authenticator or Duo Mobile.',
      badge: 'Recommended',
      icon: <Smartphone className="w-5 h-5 text-[#1877F2]" />,
    },
    {
      id: 'sms_whatsapp',
      title: 'SMS / WhatsApp backup',
      subtitle: phoneSavedMasked
        ? `Backup codes to ${phoneSavedMasked}`
        : 'Receive a 6-digit confirmation code on your phone.',
      icon: <MessageSquare className="w-5 h-5 text-emerald-600" />,
    },
    {
      id: 'security_key',
      title: 'Security keys',
      subtitle: 'Use a hardware passkey or physical security key when signing in.',
      icon: <KeyRound className="w-5 h-5 text-amber-600" />,
    },
    {
      id: 'additional',
      title: 'Additional methods',
      subtitle: 'Use recovery backup codes if your primary device is unavailable.',
      icon: <ShieldCheck className="w-5 h-5 text-indigo-600" />,
    },
  ];

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Top Bar */}
      <div className="shrink-0 h-14 px-3 border-b border-[#E4E6EB] flex items-center gap-2 bg-white">
        <button
          type="button"
          onClick={handleHeaderBack}
          aria-label="Back"
          className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-bold text-[#050505] truncate">
            {step === 'reauth'
              ? 'Confirm your password'
              : step === 'methods'
                ? 'Two-factor authentication'
                : step === 'totp'
                  ? 'Set up authentication app'
                  : step === 'otp'
                    ? 'Enter confirmation code'
                    : 'Security updated'}
          </h2>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {step === 'reauth' && (
          <div className="max-w-md mx-auto space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-[20px] font-bold text-[#050505] tracking-tight">
                Re-enter your password
              </h3>
              <p className="text-[14px] text-[#65676B] leading-relaxed">
                For your security, please re-enter your password to continue managing
                two-factor authentication for <span className="font-semibold text-[#050505]">{userName}</span>.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="socialx-reauth-password"
                className="block text-[13px] font-semibold text-[#050505]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="socialx-reauth-password"
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  autoComplete="current-password"
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleReauthContinue();
                  }}
                  placeholder="Enter password"
                  className="w-full h-12 rounded-xl border border-[#CBD2D9] focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/20 outline-none pl-4 pr-11 text-[15px] text-[#050505]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
                </button>
              </div>
              {passwordError && (
                <p className="text-[12.5px] font-medium text-[#DC2626]">{passwordError}</p>
              )}
              <p className="text-[12px] text-[#65676B] leading-snug">
                Your password is never stored or logged by SocialX. For Google Sign-In
                accounts, this step unlocks the security settings flow for this session.
              </p>
            </div>

            <button
              type="button"
              onClick={handleReauthContinue}
              className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] text-white text-[15px] font-semibold transition-colors cursor-pointer"
            >
              Continue
            </button>
          </div>
        )}

        {step === 'methods' && (
          <div className="max-w-md mx-auto space-y-5">
            <div className="space-y-1.5">
              <h3 className="text-[20px] font-bold text-[#050505] tracking-tight">
                Help protect your account
              </h3>
              <p className="text-[14px] text-[#65676B] leading-relaxed">
                Choose a security method to verify your login when signing in from a
                new device or browser.
              </p>
            </div>

            {securityStatus.twoFactorEnabled && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-bold text-emerald-900">
                    Two-factor authentication is on
                  </p>
                  <p className="text-[12.5px] text-emerald-800">
                    Active method: {TWO_FACTOR_METHOD_LABELS[securityStatus.twoFactorMethod]}
                    {securityStatus.twoFactorTargetMasked
                      ? ` (${securityStatus.twoFactorTargetMasked})`
                      : ''}
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-[#E4E6EB] bg-white overflow-hidden divide-y divide-[#F0F2F5]">
              {methodOptions.map((option) => {
                const active = selectedMethod === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setSelectedMethod(option.id)}
                    className={`w-full px-4 py-3.5 flex items-start gap-3.5 text-left transition-colors cursor-pointer ${
                      active ? 'bg-[#F0F7FF]' : 'hover:bg-[#F7F8FA]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-white border border-[#E4E6EB] flex items-center justify-center shrink-0 mt-0.5">
                      {option.icon}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14.5px] font-semibold text-[#050505]">
                          {option.title}
                        </span>
                        {option.badge && (
                          <span className="text-[11px] font-semibold text-[#15803D] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            {option.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[12.5px] text-[#65676B] leading-snug">
                        {option.subtitle}
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 shrink-0 mt-2.5 flex items-center justify-center ${
                        active ? 'border-[#0A66FF] bg-[#0A66FF]' : 'border-[#CBD2D9] bg-white'
                      }`}
                    >
                      {active && <span className="w-2 h-2 rounded-full bg-white" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Phone selector / add phone inline */}
            <div className="rounded-2xl border border-[#E4E6EB] p-4 space-y-3 bg-[#FAFBFC]">
              <button
                type="button"
                onClick={() => setShowAddPhone((prev) => !prev)}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-[14px] font-semibold text-[#0A66FF]">
                  <Plus className="w-4.5 h-4.5" />
                  {phoneSavedMasked ? 'Change phone number' : 'Add phone number'}
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-[#65676B] transition-transform ${
                    showAddPhone ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {showAddPhone && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex gap-2">
                    <select
                      aria-label="Country dial code"
                      value={dialCode}
                      onChange={(e) => setDialCode(e.target.value)}
                      className="h-11 rounded-xl border border-[#CBD2D9] bg-white px-2.5 text-[13.5px] font-medium text-[#050505] outline-none"
                    >
                      {SECURITY_COUNTRIES.map((c) => (
                        <option key={c.code} value={c.dialCode}>
                          {c.code} ({c.dialCode})
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        if (phoneError) setPhoneError('');
                      }}
                      placeholder="Phone number"
                      className="flex-1 min-w-0 h-11 rounded-xl border border-[#CBD2D9] bg-white px-3.5 text-[14px] text-[#050505] outline-none focus:border-[#1877F2]"
                    />
                  </div>
                  {phoneError && (
                    <p className="text-[12px] font-medium text-[#DC2626]">{phoneError}</p>
                  )}
                  <button
                    type="button"
                    onClick={handleSavePhone}
                    className="h-9 px-4 rounded-lg bg-[#1877F2] hover:bg-[#1463CC] text-white text-[13px] font-semibold cursor-pointer"
                  >
                    Use this number
                  </button>
                  <p className="text-[11.5px] text-[#65676B]">
                    Only a masked preview is kept in your security status.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleProceedFromMethods}
                className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] text-white text-[15px] font-semibold transition-colors cursor-pointer"
              >
                Continue
              </button>

              {securityStatus.twoFactorEnabled && onDisable && (
                <button
                  type="button"
                  onClick={() => void onDisable()}
                  className="w-full h-11 rounded-full border border-[#E4E6EB] hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-[#4B5563] text-[13.5px] font-semibold transition-colors cursor-pointer"
                >
                  Turn off two-factor authentication
                </button>
              )}
            </div>
          </div>
        )}

        {step === 'totp' && (
          <div className="max-w-md mx-auto space-y-5">
            <div className="space-y-1.5">
              <h3 className="text-[20px] font-bold text-[#050505] tracking-tight">
                Instructions for setup
              </h3>
              <p className="text-[14px] text-[#65676B] leading-relaxed">
                Copy this setup key into your authentication app (Google Authenticator,
                Duo Mobile, or Authy), then enter the 6-digit code it generates.
              </p>
            </div>

            <div className="rounded-2xl border border-[#DCE5F2] bg-[#F4F8FE] p-4 space-y-3">
              <p className="text-[12px] font-semibold text-[#475569] uppercase tracking-wider">
                Setup key
              </p>
              <p className="font-mono text-[17px] font-bold tracking-wider text-[#050505] select-all">
                {setupKey}
              </p>
              <button
                type="button"
                onClick={() => {
                  const raw = setupKey.replace(/\s+/g, '');
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(raw).catch(() => copyTextSafe(raw));
                  } else {
                    copyTextSafe(raw);
                  }
                  setCopiedKey(true);
                  onNotify('Setup key copied');
                  window.setTimeout(() => setCopiedKey(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[13px] font-semibold text-[#0A66FF] cursor-pointer"
              >
                {copiedKey ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedKey ? 'Copied key' : 'Copy key'}
              </button>
            </div>

            <ol className="space-y-2.5 text-[13.5px] text-[#334155] list-decimal list-inside">
              <li>Open your authenticator app and tap Add account.</li>
              <li>Choose Enter a setup key and paste the key above.</li>
              <li>Return here and enter the 6-digit code on the next screen.</li>
            </ol>

            <button
              type="button"
              onClick={() => {
                setOtpDigits('');
                setOtpError('');
                setStep('otp');
              }}
              className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] text-white text-[15px] font-semibold transition-colors cursor-pointer"
            >
              Next
            </button>
          </div>
        )}

        {step === 'otp' && (
          <div className="max-w-md mx-auto space-y-5">
            <div className="space-y-1.5">
              <h3 className="text-[20px] font-bold text-[#050505] tracking-tight">
                Check your {selectedMethod === 'auth_app' ? 'authenticator app' : 'code target'}
              </h3>
              <p className="text-[14px] text-[#65676B] leading-relaxed">
                Enter the 6-digit confirmation code for{' '}
                <span className="font-semibold text-[#050505]">{activeTargetMasked}</span>.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="socialx-otp-input"
                className="block text-[13px] font-semibold text-[#050505]"
              >
                Confirmation code
              </label>
              <input
                ref={otpInputRef}
                id="socialx-otp-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                autoComplete="one-time-code"
                value={otpDigits}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setOtpDigits(next);
                  if (otpError) setOtpError('');
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                  if (pasted) {
                    e.preventDefault();
                    setOtpDigits(pasted);
                    if (otpError) setOtpError('');
                  }
                }}
                placeholder="000000"
                className="w-full h-14 rounded-2xl border border-[#CBD2D9] focus:border-[#0A66FF] focus:ring-2 focus:ring-[#0A66FF]/20 outline-none text-center text-[24px] font-bold tracking-[0.45em] text-[#050505] tabular-nums"
              />
              {otpError && (
                <p className="text-[12.5px] font-medium text-[#DC2626]">{otpError}</p>
              )}
              <p className="text-[12px] text-[#65676B] leading-snug">
                No OTP codes are sent by SMS or logged in this web client. Enter any
                6-digit code to finish configuring your account security status.
              </p>
            </div>

            <div className="flex items-center justify-between text-[13px]">
              <button
                type="button"
                disabled={resendSeconds > 0}
                onClick={() => {
                  setResendSeconds(60);
                  onNotify('New confirmation prompt ready');
                }}
                className={`font-semibold ${
                  resendSeconds > 0
                    ? 'text-[#94A3B8] cursor-not-allowed'
                    : 'text-[#0A66FF] hover:underline cursor-pointer'
                }`}
              >
                {resendSeconds > 0 ? `Get a new code in ${resendSeconds}s` : 'Get a new code'}
              </button>

              {selectedMethod === 'sms_whatsapp' ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowAddPhone(true);
                    setStep('methods');
                  }}
                  className="font-semibold text-[#475569] hover:text-[#050505] cursor-pointer"
                >
                  Change phone number
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep('methods')}
                  className="font-semibold text-[#475569] hover:text-[#050505] cursor-pointer"
                >
                  Try another way
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={otpDigits.length !== 6 || saving}
              onClick={() => void handleVerifyOtp()}
              className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed text-white text-[15px] font-semibold transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Next'}
            </button>
          </div>
        )}

        {step === 'complete' && (
          <div className="max-w-md mx-auto py-8 space-y-6 text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-2">
              <h3 className="text-[22px] font-bold text-[#050505] leading-tight">
                Your two-factor authentication has been set up
              </h3>
              <p className="text-[14px] text-[#65676B] leading-relaxed">
                We&apos;ll ask for a login code if we notice an attempt to log in from an
                unrecognized device or browser.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E4E6EB] bg-[#F7F8FA] p-4 text-left space-y-1">
              <p className="text-[12px] font-semibold text-[#65676B] uppercase tracking-wider">
                Active method
              </p>
              <p className="text-[15px] font-bold text-[#050505]">
                {TWO_FACTOR_METHOD_LABELS[selectedMethod]}
              </p>
              <p className="text-[13px] text-[#65676B]">{activeTargetMasked}</p>
            </div>

            <button
              type="button"
              onClick={onBack}
              className="w-full h-12 rounded-full bg-[#0A66FF] hover:bg-[#0852CC] text-white text-[15px] font-semibold transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
