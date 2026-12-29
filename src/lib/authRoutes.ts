export type AuthScreenId =
  | 'LogoutConfirmScreen'
  | 'LoginScreen'
  | 'FindAccountMobileScreen'
  | 'FindAccountEmailScreen'
  | 'FindAccountConfirmScreen'
  | 'ResetPasswordScreen'
  | 'SaveLoginInfoScreen'
  | 'CreateAccountScreen'
  | 'CreateAccountNameScreen'
  | 'CreateAccountDobScreen'
  | 'CreateAccountAgeScreen'
  | 'CreateAccountGenderScreen'
  | 'CreateAccountContactScreen'
  | 'CreateAccountPasswordScreen'
  | 'CreateAccountVerifyScreen'
  | 'CreateAccountPictureScreen';

export type AuthLanguage = 'en-GB' | 'en-US' | 'bn';

export const AUTH_SCREEN_PATHS: Record<AuthScreenId, string> = {
  LogoutConfirmScreen: '/logout',
  LoginScreen: '/login',
  FindAccountMobileScreen: '/find-account/mobile',
  FindAccountEmailScreen: '/find-account/email',
  FindAccountConfirmScreen: '/find-account/confirm',
  ResetPasswordScreen: '/reset-password',
  SaveLoginInfoScreen: '/save-login-info',
  CreateAccountScreen: '/create-account',
  CreateAccountNameScreen: '/create-account/name',
  CreateAccountDobScreen: '/create-account/dob',
  CreateAccountAgeScreen: '/create-account/age',
  CreateAccountGenderScreen: '/create-account/gender',
  CreateAccountContactScreen: '/create-account/contact',
  CreateAccountPasswordScreen: '/create-account/password',
  CreateAccountVerifyScreen: '/create-account/verify',
  CreateAccountPictureScreen: '/create-account/picture',
};

const PATH_TO_AUTH_SCREEN: Record<string, AuthScreenId> = Object.entries(
  AUTH_SCREEN_PATHS
).reduce(
  (acc, [screenId, path]) => {
    acc[path] = screenId as AuthScreenId;
    return acc;
  },
  {} as Record<string, AuthScreenId>
);

export function resolveAuthScreenFromPath(pathname: string): AuthScreenId | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_AUTH_SCREEN[clean] ?? null;
}

export function isAuthScreenPath(pathname: string): boolean {
  return resolveAuthScreenFromPath(pathname) !== null;
}

export function pushAuthScreenRoute(screen: AuthScreenId | null, replace = false): void {
  if (typeof window === 'undefined') return;
  const target = screen ? AUTH_SCREEN_PATHS[screen] : '/';
  if (window.location.pathname === target) return;
  if (replace) {
    window.history.replaceState({ authScreen: screen }, '', target);
  } else {
    window.history.pushState({ authScreen: screen }, '', target);
  }
}

export function formatAuthActionError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Something went wrong.');
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const combined = `${code} ${raw}`.toLowerCase();

  if (combined.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return host
      ? `This domain (${host}) is not authorized in Firebase Console → Authentication → Settings → Authorized domains.`
      : 'This domain is not authorized in Firebase Authentication settings.';
  }
  if (combined.includes('invalid-credential') || combined.includes('wrong-password')) {
    return 'Incorrect email or password. Please check and try again.';
  }
  if (combined.includes('user-not-found')) {
    return 'No account found with that email address.';
  }
  if (combined.includes('email-already-in-use')) {
    return 'An account with this email address already exists. Try logging in.';
  }
  if (combined.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (combined.includes('weak-password')) {
    return 'Password should be at least 6 characters long.';
  }
  if (combined.includes('operation-not-allowed')) {
    return 'Email/password sign-in is not enabled yet in Firebase Console → Authentication → Sign-in method. You can use Continue with Google instead.';
  }
  if (combined.includes('too-many-requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (combined.includes('popup-closed-by-user')) {
    return 'Sign-in popup was closed before finishing.';
  }
  if (combined.includes('popup-blocked')) {
    return 'Please allow popups for this site to sign in with Google.';
  }
  if (
    combined.includes('missing-initial-state') ||
    combined.includes('missing initial state') ||
    combined.includes('web-storage-unsupported')
  ) {
    return 'Google browser login lost its session storage (common inside Android APK WebView). Please use Email & Password sign-in instead.';
  }
  if (combined.includes('expired-action-code')) {
    return 'This password reset link has expired. Please request a new reset email.';
  }
  if (combined.includes('invalid-action-code')) {
    return 'This password reset link is invalid or has already been used. Request a new link.';
  }
  if (combined.includes('requires-recent-login')) {
    return 'For your security, please log in again or use a password reset link sent to your email.';
  }
  if (combined.includes('network-request-failed')) {
    return 'Network error. Check your internet connection and try again.';
  }
  return raw;
}

export const AUTH_LANGUAGE_LABELS: Record<AuthLanguage, string> = {
  'en-GB': 'English (UK)',
  'en-US': 'English (US)',
  bn: 'বাংলা',
};

export interface AuthScreenCopy {
  identifierPlaceholder: string;
  passwordPlaceholder: string;
  loginButton: string;
  forgotPassword: string;
  createNewAccount: string;
  continueWithGoogle: string;
  orLabel: string;
  nextButton: string;
  skipButton: string;
  findTitle: string;
  findMobileSubtitle: string;
  mobilePlaceholder: string;
  continueButton: string;
  searchByEmail: string;
  findEmailSubtitle: string;
  emailPlaceholder: string;
  searchByMobile: string;
  logoutTitle: string;
  logoutSubtitle: string;
  logoutConfirm: string;
  cancel: string;
  createTitle: string;
  createSubtitle: string;
  fullNamePlaceholder: string;
  confirmPasswordPlaceholder: string;
  createAccountButton: string;
  alreadyHaveAccount: string;
}

export const AUTH_COPY: Record<AuthLanguage, AuthScreenCopy> = {
  'en-GB': {
    identifierPlaceholder: 'Mobile number or email address',
    passwordPlaceholder: 'Password',
    loginButton: 'Log in',
    forgotPassword: 'Forgotten password?',
    createNewAccount: 'Create new account',
    continueWithGoogle: 'Continue with Google',
    orLabel: 'OR',
    nextButton: 'Next',
    skipButton: 'Skip',
    findTitle: 'Find your account',
    findMobileSubtitle: 'Enter your mobile number.',
    mobilePlaceholder: 'Mobile number',
    continueButton: 'Continue',
    searchByEmail: 'Search by email address',
    findEmailSubtitle: 'Enter your email address.',
    emailPlaceholder: 'Email address',
    searchByMobile: 'Search by mobile number',
    logoutTitle: 'Log out of your account?',
    logoutSubtitle: 'You can sign back in anytime using your account details.',
    logoutConfirm: 'Log Out',
    cancel: 'Cancel',
    createTitle: 'Create new account',
    createSubtitle: 'Enter your details to join SocialX.',
    fullNamePlaceholder: 'Full name',
    confirmPasswordPlaceholder: 'Confirm password',
    createAccountButton: 'Create account',
    alreadyHaveAccount: 'Already have an account? Log in',
  },
  'en-US': {
    identifierPlaceholder: 'Mobile number or email',
    passwordPlaceholder: 'Password',
    loginButton: 'Log in',
    forgotPassword: 'Forgot password?',
    createNewAccount: 'Create new account',
    continueWithGoogle: 'Continue with Google',
    orLabel: 'OR',
    nextButton: 'Next',
    skipButton: 'Skip',
    findTitle: 'Find your account',
    findMobileSubtitle: 'Enter your mobile number.',
    mobilePlaceholder: 'Mobile number',
    continueButton: 'Continue',
    searchByEmail: 'Search by email address',
    findEmailSubtitle: 'Enter your email address.',
    emailPlaceholder: 'Email address',
    searchByMobile: 'Search by mobile number',
    logoutTitle: 'Log out of your account?',
    logoutSubtitle: 'You can sign back in anytime using your account info.',
    logoutConfirm: 'Log Out',
    cancel: 'Cancel',
    createTitle: 'Create new account',
    createSubtitle: 'Enter your details to join SocialX.',
    fullNamePlaceholder: 'Full name',
    confirmPasswordPlaceholder: 'Confirm password',
    createAccountButton: 'Create account',
    alreadyHaveAccount: 'Already have an account? Log in',
  },
  bn: {
    identifierPlaceholder: 'মোবাইল নম্বর অথবা ইমেইল ঠিকানা',
    passwordPlaceholder: 'পাসওয়ার্ড',
    loginButton: 'লগ ইন',
    forgotPassword: 'পাসওয়ার্ড ভুলে গেছেন?',
    createNewAccount: 'নতুন অ্যাকাউন্ট তৈরি করুন',
    continueWithGoogle: 'Google দিয়ে চালিয়ে যান',
    orLabel: 'অথবা',
    nextButton: 'পরবর্তী',
    skipButton: 'এড়িয়ে যান',
    findTitle: 'আপনার অ্যাকাউন্ট খুঁজুন',
    findMobileSubtitle: 'আপনার মোবাইল নম্বর লিখুন।',
    mobilePlaceholder: 'মোবাইল নম্বর',
    continueButton: 'এগিয়ে যান',
    searchByEmail: 'ইমেইল ঠিকানা দিয়ে খুঁজুন',
    findEmailSubtitle: 'আপনার ইমেইল ঠিকানা লিখুন।',
    emailPlaceholder: 'ইমেইল ঠিকানা',
    searchByMobile: 'মোবাইল নম্বর দিয়ে খুঁজুন',
    logoutTitle: 'আপনার অ্যাকাউন্ট থেকে লগ আউট করবেন?',
    logoutSubtitle: 'আপনি যেকোনো সময় আবার সাইন ইন করতে পারবেন।',
    logoutConfirm: 'Log Out',
    cancel: 'বাতিল করুন',
    createTitle: 'নতুন অ্যাকাউন্ট তৈরি করুন',
    createSubtitle: 'SocialX-এ যোগ দিতে আপনার তথ্য লিখুন।',
    fullNamePlaceholder: 'পূর্ণ নাম',
    confirmPasswordPlaceholder: 'পাসওয়ার্ড নিশ্চিত করুন',
    createAccountButton: 'অ্যাকাউন্ট তৈরি করুন',
    alreadyHaveAccount: 'আগে থেকেই অ্যাকাউন্ট আছে? লগ ইন করুন',
  },
};
