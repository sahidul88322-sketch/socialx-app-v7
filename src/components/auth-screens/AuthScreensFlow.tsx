import { useCallback, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { ensureUserProfiles, updateUserProfile } from '../../lib/socialxService';
import { DEFAULT_COVER_URL } from '../../data/showcase';
import {
  AUTH_COPY,
  type AuthLanguage,
  type AuthScreenId,
  formatAuthActionError,
  pushAuthScreenRoute,
  resolveAuthScreenFromPath,
} from '../../lib/authRoutes';
import {
  APP_AUTH_CONFIG,
  SAVED_ACCOUNT_STORAGE_KEY,
  clearStoredLocalSession,
  storeLocalSession,
} from '../../lib/appAuthConfig';
import type { PublicUser } from '../../types/socialx';
import { LogoutConfirmScreen } from './LogoutConfirmScreen';
import { LoginScreen } from './LoginScreen';
import { FindAccountMobileScreen } from './FindAccountMobileScreen';
import { FindAccountEmailScreen } from './FindAccountEmailScreen';
import { ConfirmAccountResetScreen } from './ConfirmAccountResetScreen';
import { ResetPasswordScreen } from './ResetPasswordScreen';
import { SaveLoginInfoScreen } from './SaveLoginInfoScreen';
import { CreateAccountNameScreen } from './CreateAccountNameScreen';
import { CreateAccountDobScreen } from './CreateAccountDobScreen';
import { CreateAccountAgeScreen } from './CreateAccountAgeScreen';
import {
  CreateAccountGenderScreen,
  type GenderOption,
} from './CreateAccountGenderScreen';
import { CreateAccountContactScreen } from './CreateAccountContactScreen';
import { CreateAccountPasswordScreen } from './CreateAccountPasswordScreen';
import { CreateAccountVerifyScreen } from './CreateAccountVerifyScreen';
import { CreateAccountPictureScreen } from './CreateAccountPictureScreen';

interface AuthScreensFlowProps {
  initialScreen: AuthScreenId;
  currentUser: PublicUser | null;
  externalError?: string | null;
  onAuthenticated: (profile: PublicUser) => void;
  onGoogleSignIn: () => Promise<boolean>;
  onConfirmSignOut: () => Promise<void>;
  onOpenProfile?: () => void;
  onOpenHome?: () => void;
  onExit: () => void;
  onNotify: (msg: string) => void;
}

function buildFallbackProfile(uid: string, displayName: string, email: string, photoURL = ''): PublicUser {
  const emailPrefix = (email.split('@')[0] || 'creator').toLowerCase().replace(/[^a-z0-9_.]/g, '');
  const username = `${emailPrefix || 'creator'}_${uid.slice(0, 4).toLowerCase()}`.slice(0, 30);
  return {
    uid,
    displayName: displayName.slice(0, 60) || 'SocialX Creator',
    username,
    bio: 'Sharing short moments on SocialX.',
    photoURL,
    coverURL: DEFAULT_COVER_URL,
    visibility: 'public',
    followersCount: 0,
    followingCount: 0,
    reelsCount: 0,
    postsCount: 0,
  };
}

export function AuthScreensFlow({
  initialScreen,
  currentUser,
  externalError = null,
  onAuthenticated,
  onGoogleSignIn,
  onConfirmSignOut,
  onOpenProfile,
  onOpenHome,
  onExit,
  onNotify,
}: AuthScreensFlowProps) {
  const [screen, setScreen] = useState<AuthScreenId>(initialScreen);
  const [language, setLanguage] = useState<AuthLanguage>('en-GB');
  const [identifier, setIdentifier] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      const saved = localStorage.getItem('socialx_saved_account');
      if (saved) {
        const parsed = JSON.parse(saved) as { email?: string };
        return parsed.email || '';
      }
    } catch {
      // ignore storage errors
    }
    return '';
  });
  const [mobileDraft, setMobileDraft] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [resetOobCode, setResetOobCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'resetPassword' ? params.get('oobCode') : null;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [sentToEmail, setSentToEmail] = useState<string | null>(null);

  // Multi-screen Create Account state
  const [firstName, setFirstName] = useState('');
  const [surname, setSurname] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [ageValue, setAgeValue] = useState('');
  const [usedAgeScreen, setUsedAgeScreen] = useState(false);
  const [gender, setGender] = useState<GenderOption>('');
  const [customGender, setCustomGender] = useState('');
  const [signupMobile, setSignupMobile] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [pendingProfile, setPendingProfile] = useState<PublicUser | null>(null);

  useEffect(() => {
    if (externalError) {
      setError(externalError);
    }
  }, [externalError]);

  const navigate = useCallback((next: AuthScreenId, replace = false) => {
    setError(null);
    setStatusMessage(null);
    setSentToEmail(null);
    setScreen(next);
    pushAuthScreenRoute(next, replace);
  }, []);

  useEffect(() => {
    pushAuthScreenRoute(initialScreen, true);
  }, [initialScreen]);

  useEffect(() => {
    const onPopState = () => {
      const resolved = resolveAuthScreenFromPath(window.location.pathname);
      if (resolved) {
        setError(null);
        setStatusMessage(null);
        setSentToEmail(null);
        setScreen(resolved);
      } else {
        onExit();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [onExit]);

  const copy = AUTH_COPY[language];
  const fullName = `${firstName.trim()} ${surname.trim()}`.trim();

  async function handleConfirmLogout() {
    setLoading(true);
    try {
      await onConfirmSignOut();
      navigate('LoginScreen', true);
    } catch (err) {
      onNotify(formatAuthActionError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailLogin(email: string, password: string) {
    setLoading(true);
    setError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      let profile: PublicUser;
      try {
        profile = await ensureUserProfiles(cred.user);
      } catch {
        profile = buildFallbackProfile(
          cred.user.uid,
          cred.user.displayName || email.split('@')[0] || 'SocialX Creator',
          cred.user.email || email,
          cred.user.photoURL || ''
        );
      }
      setPendingProfile(profile);
      setEmailDraft(cred.user.email || email);
      onAuthenticated(profile);
      navigate('SaveLoginInfoScreen', true);
    } catch (err) {
      setError(formatAuthActionError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setLoading(true);
    setError(null);
    try {
      const ok = await onGoogleSignIn();
      if (ok) {
        pushAuthScreenRoute(null, true);
        onExit();
      }
    } catch (err) {
      setError(formatAuthActionError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateAccountFromSteps() {
    const cleanEmail = signupEmail.trim();
    const displayName = fullName || cleanEmail.split('@')[0] || 'SocialX Creator';
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, signupPassword);
      await updateProfile(cred.user, { displayName });

      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Non-fatal; user can resend on the verification screen
      }

      let profile: PublicUser;
      try {
        profile = await ensureUserProfiles(cred.user);
      } catch {
        profile = buildFallbackProfile(cred.user.uid, displayName, cleanEmail);
      }

      setPendingProfile(profile);
      setEmailVerified(cred.user.emailVerified);
      onAuthenticated(profile);
      navigate('CreateAccountVerifyScreen');
    } catch (err) {
      setError(formatAuthActionError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckEmailVerified() {
    const user = auth.currentUser;
    if (!user) {
      setError('Session expired. Please log in again.');
      return;
    }
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      await user.reload();
      if (user.emailVerified) {
        setEmailVerified(true);
        try {
          const synced = await ensureUserProfiles(user);
          setPendingProfile(synced);
          onAuthenticated(synced);
        } catch {
          // Will retry on next app open
        }
        setStatusMessage('Email confirmed successfully!');
      } else {
        setError('Your email is not verified yet. Open your inbox, tap the verification link, then try again.');
      }
    } catch (err) {
      setError(formatAuthActionError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerificationEmail() {
    const user = auth.currentUser;
    if (!user) {
      setError('Session expired. Please log in again.');
      return;
    }
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      await sendEmailVerification(user);
      setStatusMessage(`Verification email sent again to ${user.email || signupEmail}.`);
    } catch (err) {
      setError(formatAuthActionError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveProfilePicture(photoURL: string) {
    const user = auth.currentUser;
    const activeProfile =
      pendingProfile ??
      currentUser ??
      (user
        ? buildFallbackProfile(user.uid, fullName || user.displayName || '', user.email || signupEmail, photoURL)
        : null);

    if (user) {
      await updateProfile(user, { photoURL });
      if (activeProfile) {
        try {
          await updateUserProfile(user.uid, {
            displayName: activeProfile.displayName,
            username: activeProfile.username,
            bio: activeProfile.bio,
            photoURL,
            coverURL: activeProfile.coverURL || DEFAULT_COVER_URL,
          });
        } catch {
          // If email is not verified yet, Firestore publicUsers update awaits verification
        }
      }
    }

    if (activeProfile) {
      onAuthenticated({ ...activeProfile, photoURL });
    }
    onNotify('Profile picture updated!');
    handleFinishToProfile();
  }

  async function handleSendResetEmail(email: string, navigateToConfirm = true) {
    const cleanEmail = email.trim();
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setEmailDraft(cleanEmail);
      setSentToEmail(cleanEmail);
      setStatusMessage(`Password reset link sent to ${cleanEmail}.`);
      onNotify('Password reset email sent.');
      if (navigateToConfirm) {
        navigate('FindAccountConfirmScreen');
      }
    } catch (err) {
      setError(formatAuthActionError(err));
    } finally {
      setLoading(false);
    }
  }

  function handleSaveLoginInfo() {
    const firebaseUser = auth.currentUser;
    if (firebaseUser) {
      const profile = pendingProfile ?? currentUser;
      const savedEmail = emailDraft || firebaseUser.email || identifier.trim();
      clearStoredLocalSession();
      try {
        localStorage.setItem(
          SAVED_ACCOUNT_STORAGE_KEY,
          JSON.stringify({
            uid: profile?.uid || firebaseUser.uid || '',
            displayName: profile?.displayName || firebaseUser.displayName || '',
            email: savedEmail,
            photoURL: profile?.photoURL || firebaseUser.photoURL || '',
          })
        );
      } catch {
        // ignore storage errors
      }
      onNotify('Login info saved for faster sign-in.');
      handleFinishToProfile();
      return;
    }

    const localProfile = storeLocalSession({
      displayName: APP_AUTH_CONFIG.defaultAccount.name,
      email: APP_AUTH_CONFIG.defaultAccount.email,
    });
    onAuthenticated(localProfile);
    onNotify(`Saved session for ${localProfile.displayName}.`);
    handleFinishToProfile();
  }

  function handleSkipSaveLoginInfo() {
    clearStoredLocalSession();
    try {
      localStorage.removeItem(SAVED_ACCOUNT_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    pushAuthScreenRoute(null, true);
    onOpenHome?.();
    onExit();
  }

  function handleExitToApp() {
    pushAuthScreenRoute(null, true);
    onExit();
  }

  function handleFinishToProfile() {
    pushAuthScreenRoute(null, true);
    onOpenProfile?.();
    onExit();
  }

  if (screen === 'LogoutConfirmScreen') {
    return (
      <LogoutConfirmScreen
        currentUser={currentUser}
        copy={copy}
        loading={loading}
        onConfirmLogout={() => void handleConfirmLogout()}
        onCancel={handleExitToApp}
      />
    );
  }

  if (screen === 'FindAccountMobileScreen') {
    return (
      <FindAccountMobileScreen
        copy={copy}
        initialMobile={mobileDraft}
        onMobileChange={setMobileDraft}
        onBack={() => navigate('LoginScreen')}
        onSwitchToEmail={() => navigate('FindAccountEmailScreen')}
      />
    );
  }

  if (screen === 'FindAccountEmailScreen') {
    return (
      <FindAccountEmailScreen
        copy={copy}
        initialEmail={emailDraft || (identifier.includes('@') ? identifier : '')}
        loading={loading}
        error={error}
        onBack={() => navigate('FindAccountMobileScreen')}
        onSwitchToMobile={() => navigate('FindAccountMobileScreen')}
        onEmailChange={setEmailDraft}
        onSendResetEmail={(email) => void handleSendResetEmail(email, true)}
        onClearFeedback={() => {
          setError(null);
          setSentToEmail(null);
        }}
      />
    );
  }

  if (screen === 'FindAccountConfirmScreen') {
    return (
      <ConfirmAccountResetScreen
        email={sentToEmail || emailDraft || identifier}
        loading={loading}
        error={error}
        statusMessage={statusMessage}
        onResendEmail={() =>
          void handleSendResetEmail(sentToEmail || emailDraft || identifier, false)
        }
        onBackToLogin={() => {
          const emailToFill = (sentToEmail || emailDraft || '').trim();
          if (emailToFill) setIdentifier(emailToFill);
          navigate('LoginScreen');
        }}
        onTryAnotherWay={() => navigate('FindAccountEmailScreen')}
        onBack={() => navigate('FindAccountEmailScreen')}
      />
    );
  }

  if (screen === 'ResetPasswordScreen') {
    return (
      <ResetPasswordScreen
        oobCode={resetOobCode}
        onSuccessToLogin={(email, message) => {
          setResetOobCode(null);
          if (typeof window !== 'undefined' && window.location.search) {
            window.history.replaceState({}, '', '/login');
          }
          if (email) setIdentifier(email);
          onNotify(message);
          navigate('LoginScreen', true);
        }}
        onRequestNewLink={() => {
          setResetOobCode(null);
          navigate('FindAccountEmailScreen');
        }}
        onBack={() => navigate('LoginScreen')}
      />
    );
  }

  if (screen === 'SaveLoginInfoScreen') {
    const firebaseUser = auth.currentUser;
    const profile = firebaseUser ? (pendingProfile ?? currentUser) : null;
    const displayName = firebaseUser
      ? profile?.displayName || firebaseUser.displayName || APP_AUTH_CONFIG.defaultAccount.name
      : APP_AUTH_CONFIG.defaultAccount.name;
    const email = firebaseUser
      ? emailDraft || firebaseUser.email || identifier || APP_AUTH_CONFIG.defaultAccount.email
      : APP_AUTH_CONFIG.defaultAccount.email;
    const photoURL = firebaseUser ? profile?.photoURL || firebaseUser.photoURL || '' : '';
    return (
      <SaveLoginInfoScreen
        displayName={displayName}
        email={email}
        photoURL={photoURL}
        onSave={handleSaveLoginInfo}
        onNotNow={handleSkipSaveLoginInfo}
        onUseAnotherAccount={() => {
          setIdentifier('');
          navigate('LoginScreen');
        }}
      />
    );
  }

  if (screen === 'CreateAccountScreen' || screen === 'CreateAccountNameScreen') {
    return (
      <CreateAccountNameScreen
        firstName={firstName}
        surname={surname}
        nextLabel={copy.nextButton}
        alreadyHaveAccountLabel={copy.alreadyHaveAccount}
        onChange={(f, s) => {
          setFirstName(f);
          setSurname(s);
        }}
        onNext={() => navigate('CreateAccountDobScreen')}
        onBack={() => navigate('LoginScreen')}
        onOpenLogin={() => navigate('LoginScreen')}
      />
    );
  }

  if (screen === 'CreateAccountDobScreen') {
    return (
      <CreateAccountDobScreen
        dateOfBirth={dateOfBirth}
        nextLabel={copy.nextButton}
        alreadyHaveAccountLabel={copy.alreadyHaveAccount}
        onChange={setDateOfBirth}
        onNext={() => {
          setUsedAgeScreen(false);
          navigate('CreateAccountGenderScreen');
        }}
        onUseAge={() => {
          setUsedAgeScreen(true);
          navigate('CreateAccountAgeScreen');
        }}
        onBack={() => navigate('CreateAccountNameScreen')}
        onOpenLogin={() => navigate('LoginScreen')}
      />
    );
  }

  if (screen === 'CreateAccountAgeScreen') {
    return (
      <CreateAccountAgeScreen
        ageValue={ageValue}
        nextLabel={copy.nextButton}
        alreadyHaveAccountLabel={copy.alreadyHaveAccount}
        onChange={setAgeValue}
        onNext={() => {
          setUsedAgeScreen(true);
          navigate('CreateAccountGenderScreen');
        }}
        onUseDateOfBirth={() => {
          setUsedAgeScreen(false);
          navigate('CreateAccountDobScreen');
        }}
        onBack={() => navigate('CreateAccountDobScreen')}
        onOpenLogin={() => navigate('LoginScreen')}
      />
    );
  }

  if (screen === 'CreateAccountGenderScreen') {
    return (
      <CreateAccountGenderScreen
        gender={gender}
        customGender={customGender}
        nextLabel={copy.nextButton}
        alreadyHaveAccountLabel={copy.alreadyHaveAccount}
        onChange={(g, c) => {
          setGender(g);
          setCustomGender(c);
        }}
        onNext={() => navigate('CreateAccountContactScreen')}
        onBack={() =>
          navigate(usedAgeScreen ? 'CreateAccountAgeScreen' : 'CreateAccountDobScreen')
        }
        onOpenLogin={() => navigate('LoginScreen')}
      />
    );
  }

  if (screen === 'CreateAccountContactScreen') {
    return (
      <CreateAccountContactScreen
        mobileNumber={signupMobile}
        email={signupEmail}
        nextLabel={copy.nextButton}
        alreadyHaveAccountLabel={copy.alreadyHaveAccount}
        onChangeMobile={setSignupMobile}
        onChangeEmail={setSignupEmail}
        onNext={() => navigate('CreateAccountPasswordScreen')}
        onBack={() => navigate('CreateAccountGenderScreen')}
        onOpenLogin={() => navigate('LoginScreen')}
      />
    );
  }

  if (screen === 'CreateAccountPasswordScreen') {
    return (
      <CreateAccountPasswordScreen
        email={signupEmail.trim()}
        password={signupPassword}
        loading={loading}
        error={error}
        nextLabel={copy.nextButton}
        alreadyHaveAccountLabel={copy.alreadyHaveAccount}
        onChange={setSignupPassword}
        onLocalError={setError}
        onSubmitCreateAccount={() => void handleCreateAccountFromSteps()}
        onUseExistingEmail={() => {
          setIdentifier(signupEmail.trim());
          navigate('LoginScreen');
        }}
        onChangeEmail={() => navigate('CreateAccountContactScreen')}
        onBack={() => navigate('CreateAccountContactScreen')}
        onOpenLogin={() => navigate('LoginScreen')}
      />
    );
  }

  if (screen === 'CreateAccountVerifyScreen') {
    return (
      <CreateAccountVerifyScreen
        email={signupEmail || auth.currentUser?.email || ''}
        verified={emailVerified}
        loading={loading}
        error={error}
        statusMessage={statusMessage}
        nextLabel={copy.nextButton}
        skipLabel={copy.skipButton}
        onCheckVerified={() => void handleCheckEmailVerified()}
        onResendEmail={() => void handleResendVerificationEmail()}
        onContinue={() => navigate('CreateAccountPictureScreen')}
        onBack={() => navigate('CreateAccountPasswordScreen')}
      />
    );
  }

  if (screen === 'CreateAccountPictureScreen') {
    return (
      <CreateAccountPictureScreen
        displayName={fullName || pendingProfile?.displayName || currentUser?.displayName || ''}
        currentPhotoURL={pendingProfile?.photoURL || currentUser?.photoURL || ''}
        skipLabel={copy.skipButton}
        onSavePicture={handleSaveProfilePicture}
        onSkip={handleFinishToProfile}
        onBack={() => navigate('CreateAccountVerifyScreen')}
      />
    );
  }

  return (
    <LoginScreen
      language={language}
      copy={copy}
      identifier={identifier}
      loading={loading}
      error={error}
      enableGoogleSignIn={APP_AUTH_CONFIG.enableGoogleSignIn}
      onLanguageChange={setLanguage}
      onIdentifierChange={setIdentifier}
      onSubmitEmailLogin={(email, pw) => void handleEmailLogin(email, pw)}
      onGoogleSignIn={() => void handleGoogle()}
      onOpenForgotPassword={() => navigate('FindAccountMobileScreen')}
      onOpenCreateAccount={() => navigate('CreateAccountNameScreen')}
      onBack={handleExitToApp}
      onLocalError={setError}
    />
  );
}
