import { X, ShieldCheck, Video, MessageCircle, Heart, Mail } from 'lucide-react';
import { SocialXLogo } from './SocialXLogo';
import { DEFAULT_COVER_URL } from '../data/showcase';

interface AuthModalProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  enableGoogleSignIn?: boolean;
  onClose: () => void;
  onSignIn: () => void;
  onOpenEmailLogin?: () => void;
  onOpenCreateAccount?: () => void;
}

function isAndroidAppWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (win.Capacitor?.isNativePlatform?.()) return true;
  return window.location.hostname === 'localhost' && window.location.protocol.startsWith('http');
}

export function AuthModal({
  open,
  loading,
  error,
  enableGoogleSignIn = false,
  onClose,
  onSignIn,
  onOpenEmailLogin,
  onOpenCreateAccount,
}: AuthModalProps) {
  if (!open) return null;
  const inNativeApp = isAndroidAppWebView();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="socialx-auth-title"
    >
      <div className="relative w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl border border-[#E2E9F3]">
        <div className="relative h-32 w-full overflow-hidden bg-[#1877F2]">
          <img
            src={DEFAULT_COVER_URL}
            alt="SocialX community"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/80 via-[#1877F2]/35 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/35 hover:bg-black/55 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute bottom-3.5 left-5">
            <SocialXLogo size="md" inverted />
          </div>
        </div>

        <div className="p-6 sm:p-7">
          <h2 id="socialx-auth-title" className="text-xl font-bold text-[#0F172A] mb-1.5">
            Join SocialX
          </h2>
          <p className="text-sm text-[#52627A] leading-relaxed mb-4">
            Sign in to create your profile, upload short videos to Reels, follow creators, and chat across devices.
          </p>

          <div className="space-y-2 mb-5 text-sm text-[#334155]">
            <div className="flex items-center gap-3">
              <Video className="w-4 h-4 text-[#1877F2] shrink-0" />
              <span>Upload and watch shared public Reels</span>
            </div>
            <div className="flex items-center gap-3">
              <Heart className="w-4 h-4 text-[#1877F2] shrink-0" />
              <span>Like, comment, share, and follow creators</span>
            </div>
            <div className="flex items-center gap-3">
              <MessageCircle className="w-4 h-4 text-[#1877F2] shrink-0" />
              <span>Real-time direct messaging and notifications</span>
            </div>
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-[#1877F2] shrink-0" />
              <span>Secured with Firebase Authentication &amp; Rules</span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 break-words leading-relaxed"
            >
              {error}
            </div>
          )}

          {enableGoogleSignIn && inNativeApp && (
            <div className="mb-3.5 rounded-xl bg-[#E7F3FF] border border-[#BFDBFE] px-3.5 py-2.5 text-xs text-[#1E3A8A] leading-relaxed">
              Android অ্যাপে সরাসরি লগইনের জন্য <strong>Email &amp; Password</strong> ব্যবহার করুন। Google পপআপ Chrome-এ খুলে sessionStorage এরর দেখাতে পারে।
            </div>
          )}

          <div className="space-y-2.5">
            {onOpenEmailLogin && (
              <button
                type="button"
                disabled={loading}
                onClick={onOpenEmailLogin}
                className="w-full h-12 rounded-xl bg-[#1877F2] hover:bg-[#1463CC] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <Mail className="w-4 h-4 shrink-0" />
                Sign in with Email &amp; Password
              </button>
            )}

            {onOpenCreateAccount && (
              <button
                type="button"
                disabled={loading}
                onClick={onOpenCreateAccount}
                className="w-full h-11 rounded-xl border border-[#1877F2] hover:bg-[#E7F3FF] disabled:opacity-60 text-[#1877F2] font-semibold text-sm flex items-center justify-center transition-colors cursor-pointer"
              >
                Create new account
              </button>
            )}

            {enableGoogleSignIn && (
              <button
                type="button"
                disabled={loading}
                onClick={onSignIn}
                className={`w-full h-12 rounded-xl font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60 ${
                  onOpenEmailLogin
                    ? 'bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#0F172A]'
                    : 'bg-[#1877F2] hover:bg-[#1463CC] text-white'
                }`}
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5 bg-white rounded-full p-0.5 shrink-0" aria-hidden="true">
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
                {loading ? 'Connecting to Google...' : 'Continue with Google'}
              </button>
            )}
          </div>

          <p className="mt-4 text-center text-xs text-[#64748B]">
            Your private email is isolated and never displayed publicly.
          </p>
        </div>
      </div>
    </div>
  );
}
