import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  PaymentAccount,
  PublicUser,
  WithdrawalRequest,
} from '../../types/socialx';
import {
  clearLocalPayoutDraftCache,
  fetchPaymentAccountOnce,
  resetPaymentAccountPayoutDetails,
  saveAddressDetails,
  saveDateOfBirth,
  savePanCardDetails,
  savePaymentAccount,
  saveTaxInformation,
  submitVerificationReview,
  subscribePaymentAccount,
  subscribeWithdrawals,
} from '../../lib/socialxService';
import { getSettlementCurrencyForCountry } from '../../lib/bankPayoutCountries';
import { sanitizePlaceholderPayoutField } from '../../lib/validation';
import {
  EMPTY_BANK_DRAFT,
  formatPaymentActionError,
  maskBankAccountStrict,
  pushPaymentScreenRoute,
  resolvePaymentScreenFromPath,
  type BankDraftState,
  type PaymentScreenId,
} from '../../lib/paymentRoutes';
import { PaymentAccountScreen } from './PaymentAccountScreen';
import { BankTransferScreen } from './BankTransferScreen';
import { AccountHolderScreen } from './AccountHolderScreen';
import { BankNameScreen } from './BankNameScreen';
import { BankAccountNumberScreen } from './BankAccountNumberScreen';
import { ConfirmBankAccountScreen } from './ConfirmBankAccountScreen';
import { IFSCCodeScreen } from './IFSCCodeScreen';
import { BankCountryScreen } from './BankCountryScreen';
import { BankCurrencyScreen } from './BankCurrencyScreen';
import { ReviewBankDetailsScreen } from './ReviewBankDetailsScreen';
import { ConfirmSaveScreen } from './ConfirmSaveScreen';
import { PaymentAccountDashboard } from './PaymentAccountDashboard';
import { UpdateBankDetailsScreen } from './UpdateBankDetailsScreen';
import { ConfirmUpdateScreen } from './ConfirmUpdateScreen';
import { ResetConfirmationScreen } from './ResetConfirmationScreen';
import { UpdateSuccessScreen } from './UpdateSuccessScreen';
import {
  PanCardDetailsScreen,
  type PanCardFormValues,
} from './PanCardDetailsScreen';
import {
  TaxInformationScreen,
  type TaxInfoFormValues,
} from './TaxInformationScreen';
import {
  AddressDetailsScreen,
  type AddressDetailsFormValues,
} from './AddressDetailsScreen';
import { ReviewVerifyScreen } from './ReviewVerifyScreen';
import { VerificationDashboardScreen } from './VerificationDashboardScreen';
import { DateOfBirthScreen } from './DateOfBirthScreen';
import { PaymentScreenShell } from './PaymentScreenShell';

interface PaymentAccountFlowProps {
  currentUser: PublicUser | null;
  authReady: boolean;
  initialScreen?: PaymentScreenId;
  onExit: () => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export function PaymentAccountFlow({
  currentUser,
  authReady,
  initialScreen = 'PaymentAccountScreen',
  onExit,
  onRequireAuth,
  onNotify,
}: PaymentAccountFlowProps) {
  const [screen, setScreen] = useState<PaymentScreenId>(() => {
    if (typeof window !== 'undefined') {
      return resolvePaymentScreenFromPath(window.location.pathname) ?? initialScreen;
    }
    return initialScreen;
  });
  const [account, setAccount] = useState<PaymentAccount | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<BankDraftState>(EMPTY_BANK_DRAFT);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editReturnToReview, setEditReturnToReview] = useState(false);
  const [lastUpdatedSummary, setLastUpdatedSummary] = useState<{
    bankName: string;
    accountNumber: string;
  } | null>(null);

  const [panDraft, setPanDraft] = useState<PanCardFormValues>({
    panHolderName: '',
    panNumber: '',
    confirmPanNumber: '',
    panCardImageURL: '',
    panCardFileName: '',
  });
  const [taxDraft, setTaxDraft] = useState<TaxInfoFormValues>({
    taxIdType: '',
    tinNumber: '',
    taxCountry: '',
  });
  const [addressDraft, setAddressDraft] = useState<AddressDetailsFormValues>({
    addressHouseFlat: '',
    addressStreetLocality: '',
    addressCity: '',
    addressDistrict: '',
    addressState: '',
    addressPinCode: '',
    addressCountry: '',
  });
  const [verifyReturnScreen, setVerifyReturnScreen] = useState<PaymentScreenId | null>(null);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [lastRefreshedLabel, setLastRefreshedLabel] = useState<string | null>(null);

  const resetReturnScreenRef = useRef<PaymentScreenId>('PaymentAccountScreen');
  const hydratedUidRef = useRef<string | null>(null);

  const navigate = useCallback((next: PaymentScreenId, replace = false) => {
    setActionError(null);
    setScreen(next);
    pushPaymentScreenRoute(next, replace);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Ensure initial URL matches the active independent screen
  useEffect(() => {
    const fromUrl = resolvePaymentScreenFromPath(window.location.pathname);
    if (!fromUrl) {
      pushPaymentScreenRoute(screen, false);
    }
  }, []);

  // Handle Android hardware / browser Back & Forward navigation
  useEffect(() => {
    function handlePopState() {
      const matched = resolvePaymentScreenFromPath(window.location.pathname);
      if (matched) {
        setActionError(null);
        setScreen(matched);
      } else {
        onExit();
      }
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [onExit]);

  // Load authenticated user's private payment account from Firestore
  useEffect(() => {
    if (!authReady) return;
    if (!currentUser?.uid) {
      setAccount(null);
      setWithdrawals([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    clearLocalPayoutDraftCache(currentUser.uid);
    const unsub = subscribePaymentAccount(
      currentUser.uid,
      (data) => {
        setAccount(data);
        setLoading(false);
        if (data && hydratedUidRef.current !== currentUser.uid) {
          hydratedUidRef.current = currentUser.uid;
          setPanDraft({
            panHolderName: data.panHolderName || '',
            panNumber: data.panNumber || '',
            confirmPanNumber: data.panNumber || '',
            panCardImageURL: data.panCardImageURL || '',
            panCardFileName: data.panCardFileName || '',
          });
          setTaxDraft({
            taxIdType: data.taxIdType || data.taxFormType || '',
            tinNumber: data.tinNumber || '',
            taxCountry: data.taxCountry || data.country || '',
          });
          setAddressDraft({
            addressHouseFlat: data.addressHouseFlat || '',
            addressStreetLocality: data.addressStreetLocality || '',
            addressCity: data.addressCity || '',
            addressDistrict: data.addressDistrict || '',
            addressState: data.addressState || '',
            addressPinCode: data.addressPinCode || '',
            addressCountry: data.addressCountry || data.country || '',
          });
        }
      },
      () => {
        setLoading(false);
        setActionError('Unable to load payment account right now.');
      }
    );
    return unsub;
  }, [authReady, currentUser?.uid]);

  useEffect(() => {
    if (!currentUser?.uid || !account) {
      setWithdrawals([]);
      return;
    }
    const unsub = subscribeWithdrawals(currentUser.uid, setWithdrawals, () => {});
    return unsub;
  }, [currentUser?.uid, Boolean(account)]);

  function loadAccountIntoDraft(existing: PaymentAccount | null): BankDraftState {
    if (!existing || existing.status === 'not_configured') {
      return { ...EMPTY_BANK_DRAFT };
    }
    const bankCountry = existing.bankCountry || '';
    const existingRaw = sanitizePlaceholderPayoutField(
      existing.bankAccountDetails || existing.paymentDetails
    );
    return {
      accountHolderName: existing.accountHolderName || '',
      bankName: existing.bankName || '',
      bankAccountNumber: '',
      confirmBankAccountNumber: '',
      ifscCode: existing.bankIfscCode || '',
      bankCountry,
      bankCurrency:
        existing.bankCurrency || getSettlementCurrencyForCountry(bankCountry),
      keepExistingAccountNumber: Boolean(existingRaw),
      existingAccountMasked: existingRaw ? maskBankAccountStrict(existingRaw) : '',
    };
  }

  function handleExitToApp() {
    setDraft(EMPTY_BANK_DRAFT);
    if (window.location.pathname.startsWith('/payment-account')) {
      window.history.pushState({}, '', '/');
    }
    onExit();
  }

  async function handleConfirmSave() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await savePaymentAccount(currentUser.uid, {
        accountHolderName: draft.accountHolderName.trim(),
        paymentMethod: 'Bank Transfer',
        bankName: draft.bankName.trim(),
        bankAccountDetails: draft.bankAccountNumber.replace(/\s+/g, '').trim(),
        bankIfscCode: draft.ifscCode.trim().toUpperCase(),
        bankCountry: draft.bankCountry.trim(),
        bankCurrency: draft.bankCurrency.trim().toUpperCase(),
        upiId: '',
      });
      setLastUpdatedSummary({
        bankName: draft.bankName.trim(),
        accountNumber: draft.bankAccountNumber,
      });
      setDraft(EMPTY_BANK_DRAFT);
      setEditReturnToReview(false);
      const verificationComplete = Boolean(
        account?.panNumber && account?.tinNumber && account?.addressPinCode && account?.dobConfirmed
      );
      if (!verificationComplete) {
        syncVerificationDraftsFromAccount(account);
        setVerifyReturnScreen(null);
        onNotify('Bank account saved. Next: complete PAN, Tax & ID verification.');
        navigate('PanCardDetailsScreen', true);
      } else {
        onNotify('Payment account saved privately.');
        navigate('PaymentAccountDashboard', true);
      }
    } catch (err) {
      setActionError(
        formatPaymentActionError(
          err,
          'Could not save bank details. Please try again.'
        )
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmUpdate() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      const existingRaw = sanitizePlaceholderPayoutField(
        account?.bankAccountDetails || account?.paymentDetails || ''
      );
      const nextAccountRaw =
        draft.bankAccountNumber.replace(/\s+/g, '').trim() || existingRaw;

      await savePaymentAccount(currentUser.uid, {
        accountHolderName: draft.accountHolderName.trim(),
        paymentMethod: 'Bank Transfer',
        bankName: draft.bankName.trim(),
        bankAccountDetails: nextAccountRaw,
        bankIfscCode: draft.ifscCode.trim().toUpperCase(),
        bankCountry: draft.bankCountry.trim(),
        bankCurrency: draft.bankCurrency.trim().toUpperCase(),
        upiId: '',
      });
      setLastUpdatedSummary({
        bankName: draft.bankName.trim(),
        accountNumber: nextAccountRaw,
      });
      setDraft(EMPTY_BANK_DRAFT);
      onNotify('Bank details updated successfully.');
      navigate('UpdateSuccessScreen', true);
    } catch (err) {
      setActionError(
        formatPaymentActionError(
          err,
          'Could not update bank details. Please try again.'
        )
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmReset() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setResetting(true);
    setActionError(null);
    try {
      await resetPaymentAccountPayoutDetails(currentUser.uid);
      setDraft(EMPTY_BANK_DRAFT);
      onNotify('Payout details cleared. Status reset to Not set.');
      navigate('PaymentAccountScreen', true);
    } catch (err) {
      setActionError(
        formatPaymentActionError(
          err,
          'Could not reset payout details. Please try again.'
        )
      );
    } finally {
      setResetting(false);
    }
  }

  function syncVerificationDraftsFromAccount(data: PaymentAccount | null) {
    if (!data) return;
    setPanDraft({
      panHolderName: data.panHolderName || '',
      panNumber: data.panNumber || '',
      confirmPanNumber: data.panNumber || '',
      panCardImageURL: data.panCardImageURL || '',
      panCardFileName: data.panCardFileName || '',
    });
    setTaxDraft({
      taxIdType: data.taxIdType || data.taxFormType || '',
      tinNumber: data.tinNumber || '',
      taxCountry: data.taxCountry || data.country || '',
    });
    setAddressDraft({
      addressHouseFlat: data.addressHouseFlat || '',
      addressStreetLocality: data.addressStreetLocality || '',
      addressCity: data.addressCity || '',
      addressDistrict: data.addressDistrict || '',
      addressState: data.addressState || '',
      addressPinCode: data.addressPinCode || '',
      addressCountry: data.addressCountry || data.country || '',
    });
  }

  async function handleSavePan(values: PanCardFormValues) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await savePanCardDetails(currentUser.uid, {
        panHolderName: values.panHolderName,
        panNumber: values.panNumber,
        panCardImageURL: values.panCardImageURL,
        panCardFileName: values.panCardFileName,
      });
      setPanDraft(values);
      onNotify('PAN card details saved.');
      if (verifyReturnScreen) {
        const target = verifyReturnScreen;
        setVerifyReturnScreen(null);
        navigate(target);
      } else {
        navigate('TaxInformationScreen');
      }
    } catch (err) {
      setActionError(
        formatPaymentActionError(err, 'Could not save PAN card details.')
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTax(values: TaxInfoFormValues) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await saveTaxInformation(currentUser.uid, values);
      setTaxDraft(values);
      onNotify('Tax information saved.');
      if (verifyReturnScreen) {
        const target = verifyReturnScreen;
        setVerifyReturnScreen(null);
        navigate(target);
      } else {
        navigate('AddressDetailsScreen');
      }
    } catch (err) {
      setActionError(
        formatPaymentActionError(err, 'Could not save tax information.')
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAddress(values: AddressDetailsFormValues) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await saveAddressDetails(currentUser.uid, values);
      setAddressDraft(values);
      onNotify('Address details saved.');
      if (verifyReturnScreen) {
        const target = verifyReturnScreen;
        setVerifyReturnScreen(null);
        navigate(target);
      } else {
        navigate('ReviewVerifyScreen');
      }
    } catch (err) {
      setActionError(
        formatPaymentActionError(err, 'Could not save address details.')
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmSubmitVerification() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await submitVerificationReview(currentUser.uid);
      onNotify('Verification details submitted for review.');
      navigate('VerificationDashboardScreen');
    } catch (err) {
      setActionError(
        formatPaymentActionError(err, 'Could not submit verification details.')
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRefreshVerificationStatus() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setRefreshingStatus(true);
    setActionError(null);
    try {
      const fresh = await fetchPaymentAccountOnce(currentUser.uid);
      if (fresh) {
        setAccount(fresh);
      }
      setLastRefreshedLabel(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
      onNotify('Verification status refreshed.');
    } catch (err) {
      setActionError(
        formatPaymentActionError(err, 'Unable to refresh verification status.')
      );
    } finally {
      setRefreshingStatus(false);
    }
  }

  async function handleConfirmDob(formattedDDMMYYYY: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await saveDateOfBirth(currentUser.uid, formattedDDMMYYYY);
      onNotify('Date of birth confirmed and saved.');
    } catch (err) {
      setActionError(
        formatPaymentActionError(err, 'Could not confirm date of birth.')
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading && currentUser) {
    return (
      <PaymentScreenShell title="Payment Account" onBack={handleExitToApp}>
        <div className="bg-white rounded-2xl border border-[#DCE6F5] py-16 flex flex-col items-center gap-2.5 text-[#475569]">
          <Loader2 className="w-6 h-6 animate-spin text-[#0B4FD6]" />
          <p className="text-sm font-medium">Loading your private payment account...</p>
        </div>
      </PaymentScreenShell>
    );
  }

  const isConfigured = Boolean(account && account.status !== 'not_configured');

  // If signed out, always guard sub-screens back to Screen 01 sign-in UI
  if (!currentUser && screen !== 'PaymentAccountScreen') {
    return (
      <PaymentAccountScreen
        account={null}
        signedIn={false}
        onRequireAuth={onRequireAuth}
        onBack={handleExitToApp}
        onAddBankAccount={onRequireAuth}
        onUpdatePayoutMethod={onRequireAuth}
        onResetPayoutDetails={onRequireAuth}
        onOpenDashboard={onRequireAuth}
      />
    );
  }

  switch (screen) {
    case 'PaymentAccountScreen':
      return (
        <PaymentAccountScreen
          account={account}
          signedIn={Boolean(currentUser)}
          onRequireAuth={onRequireAuth}
          onBack={handleExitToApp}
          onAddBankAccount={() => {
            setDraft({ ...EMPTY_BANK_DRAFT });
            setEditReturnToReview(false);
            navigate('BankTransferScreen');
          }}
          onUpdatePayoutMethod={() => {
            if (isConfigured) {
              setDraft(loadAccountIntoDraft(account));
              navigate('UpdateBankDetailsScreen');
            } else {
              setDraft({ ...EMPTY_BANK_DRAFT });
              setEditReturnToReview(false);
              navigate('BankTransferScreen');
            }
          }}
          onResetPayoutDetails={() => {
            resetReturnScreenRef.current = 'PaymentAccountScreen';
            navigate('ResetConfirmationScreen');
          }}
          onOpenDashboard={() => navigate('PaymentAccountDashboard')}
          onOpenVerification={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen(null);
            navigate('PanCardDetailsScreen');
          }}
        />
      );

    case 'BankTransferScreen':
      return (
        <BankTransferScreen
          onContinue={() => navigate('AccountHolderScreen')}
          onBack={() => navigate('PaymentAccountScreen')}
        />
      );

    case 'AccountHolderScreen':
      return (
        <AccountHolderScreen
          value={draft.accountHolderName}
          onChange={(accountHolderName) =>
            setDraft((prev) => ({ ...prev, accountHolderName }))
          }
          onNext={() => {
            if (editReturnToReview) {
              setEditReturnToReview(false);
              navigate('ReviewBankDetailsScreen');
            } else {
              navigate('BankNameScreen');
            }
          }}
          onBack={() =>
            navigate(editReturnToReview ? 'ReviewBankDetailsScreen' : 'BankTransferScreen')
          }
        />
      );

    case 'BankNameScreen':
      return (
        <BankNameScreen
          value={draft.bankName}
          onChange={(bankName) => setDraft((prev) => ({ ...prev, bankName }))}
          onNext={() => {
            if (editReturnToReview) {
              setEditReturnToReview(false);
              navigate('ReviewBankDetailsScreen');
            } else {
              navigate('BankAccountNumberScreen');
            }
          }}
          onBack={() =>
            navigate(editReturnToReview ? 'ReviewBankDetailsScreen' : 'AccountHolderScreen')
          }
        />
      );

    case 'BankAccountNumberScreen':
      return (
        <BankAccountNumberScreen
          value={draft.bankAccountNumber}
          onChange={(bankAccountNumber) =>
            setDraft((prev) => ({ ...prev, bankAccountNumber }))
          }
          onNext={() => navigate('ConfirmBankAccountScreen')}
          onBack={() =>
            navigate(editReturnToReview ? 'ReviewBankDetailsScreen' : 'BankNameScreen')
          }
        />
      );

    case 'ConfirmBankAccountScreen':
      return (
        <ConfirmBankAccountScreen
          originalValue={draft.bankAccountNumber}
          value={draft.confirmBankAccountNumber}
          onChange={(confirmBankAccountNumber) =>
            setDraft((prev) => ({ ...prev, confirmBankAccountNumber }))
          }
          onNext={() => {
            if (editReturnToReview) {
              setEditReturnToReview(false);
              navigate('ReviewBankDetailsScreen');
            } else {
              navigate('IFSCCodeScreen');
            }
          }}
          onBack={() => navigate('BankAccountNumberScreen')}
        />
      );

    case 'IFSCCodeScreen':
      return (
        <IFSCCodeScreen
          value={draft.ifscCode}
          onChange={(ifscCode) => setDraft((prev) => ({ ...prev, ifscCode }))}
          onNext={() => {
            if (editReturnToReview) {
              setEditReturnToReview(false);
              navigate('ReviewBankDetailsScreen');
            } else {
              navigate('BankCountryScreen');
            }
          }}
          onBack={() =>
            navigate(
              editReturnToReview ? 'ReviewBankDetailsScreen' : 'ConfirmBankAccountScreen'
            )
          }
        />
      );

    case 'BankCountryScreen':
      return (
        <BankCountryScreen
          value={draft.bankCountry}
          onSelect={(bankCountry, suggestedCurrency) =>
            setDraft((prev) => ({
              ...prev,
              bankCountry,
              bankCurrency: suggestedCurrency || prev.bankCurrency,
            }))
          }
          onNext={() => {
            if (editReturnToReview) {
              setEditReturnToReview(false);
              navigate('ReviewBankDetailsScreen');
            } else {
              navigate('BankCurrencyScreen');
            }
          }}
          onBack={() =>
            navigate(editReturnToReview ? 'ReviewBankDetailsScreen' : 'IFSCCodeScreen')
          }
        />
      );

    case 'BankCurrencyScreen':
      return (
        <BankCurrencyScreen
          value={draft.bankCurrency}
          countryName={draft.bankCountry}
          onChange={(bankCurrency) => setDraft((prev) => ({ ...prev, bankCurrency }))}
          onNext={() => {
            setEditReturnToReview(false);
            navigate('ReviewBankDetailsScreen');
          }}
          onBack={() =>
            navigate(editReturnToReview ? 'ReviewBankDetailsScreen' : 'BankCountryScreen')
          }
        />
      );

    case 'ReviewBankDetailsScreen':
      return (
        <ReviewBankDetailsScreen
          draft={draft}
          onEditScreen={(targetScreen) => {
            setEditReturnToReview(true);
            navigate(targetScreen);
          }}
          onNext={() => navigate('ConfirmSaveScreen')}
          onBack={() => navigate('BankCurrencyScreen')}
        />
      );

    case 'ConfirmSaveScreen':
      return (
        <ConfirmSaveScreen
          draft={draft}
          saving={saving}
          error={actionError}
          onConfirmSave={() => void handleConfirmSave()}
          onCancel={() => {
            setDraft(EMPTY_BANK_DRAFT);
            setEditReturnToReview(false);
            navigate('PaymentAccountScreen', true);
          }}
          onBack={() => navigate('ReviewBankDetailsScreen')}
        />
      );

    case 'PaymentAccountDashboard':
      return (
        <PaymentAccountDashboard
          account={account}
          withdrawals={withdrawals}
          onBack={() => navigate('PaymentAccountScreen')}
          onUpdatePayoutMethod={() => {
            setDraft(loadAccountIntoDraft(account));
            navigate('UpdateBankDetailsScreen');
          }}
          onResetPayoutDetails={() => {
            resetReturnScreenRef.current = 'PaymentAccountDashboard';
            navigate('ResetConfirmationScreen');
          }}
          onOpenVerification={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen(null);
            navigate('VerificationDashboardScreen');
          }}
          onOpenPan={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen('PaymentAccountDashboard');
            navigate('PanCardDetailsScreen');
          }}
          onOpenTax={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen('PaymentAccountDashboard');
            navigate('TaxInformationScreen');
          }}
          onOpenAddress={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen('PaymentAccountDashboard');
            navigate('AddressDetailsScreen');
          }}
          onOpenReviewVerify={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen(null);
            navigate('ReviewVerifyScreen');
          }}
          onOpenDob={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen(null);
            navigate('DateOfBirthScreen');
          }}
        />
      );

    case 'UpdateBankDetailsScreen':
      return (
        <UpdateBankDetailsScreen
          draft={draft}
          onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onSaveChanges={() => navigate('ConfirmUpdateScreen')}
          onCancel={() => {
            setDraft(EMPTY_BANK_DRAFT);
            navigate(isConfigured ? 'PaymentAccountDashboard' : 'PaymentAccountScreen');
          }}
        />
      );

    case 'ConfirmUpdateScreen':
      return (
        <ConfirmUpdateScreen
          existingAccount={account}
          draft={draft}
          saving={saving}
          error={actionError}
          onConfirmUpdate={() => void handleConfirmUpdate()}
          onCancel={() => {
            setDraft(EMPTY_BANK_DRAFT);
            navigate(isConfigured ? 'PaymentAccountDashboard' : 'PaymentAccountScreen');
          }}
        />
      );

    case 'ResetConfirmationScreen':
      return (
        <ResetConfirmationScreen
          resetting={resetting}
          error={actionError}
          onConfirmReset={() => void handleConfirmReset()}
          onCancel={() => navigate(resetReturnScreenRef.current)}
        />
      );

    case 'UpdateSuccessScreen':
      return (
        <UpdateSuccessScreen
          bankName={lastUpdatedSummary?.bankName || account?.bankName}
          accountNumber={
            lastUpdatedSummary?.accountNumber ||
            account?.bankAccountDetails ||
            account?.paymentDetails
          }
          onReturnToPaymentAccount={() =>
            navigate(isConfigured ? 'PaymentAccountDashboard' : 'PaymentAccountScreen', true)
          }
        />
      );

    case 'PanCardDetailsScreen':
      return (
        <PanCardDetailsScreen
          values={panDraft}
          saving={saving}
          externalError={actionError}
          onChange={(patch) => setPanDraft((prev) => ({ ...prev, ...patch }))}
          onBack={() => {
            if (verifyReturnScreen) {
              const target = verifyReturnScreen;
              setVerifyReturnScreen(null);
              navigate(target);
            } else {
              navigate(isConfigured ? 'PaymentAccountDashboard' : 'PaymentAccountScreen');
            }
          }}
          onSaveAndNext={(finalValues) => handleSavePan(finalValues)}
        />
      );

    case 'TaxInformationScreen':
      return (
        <TaxInformationScreen
          values={taxDraft}
          saving={saving}
          externalError={actionError}
          onChange={(patch) => setTaxDraft((prev) => ({ ...prev, ...patch }))}
          onBack={() => {
            if (verifyReturnScreen) {
              const target = verifyReturnScreen;
              setVerifyReturnScreen(null);
              navigate(target);
            } else {
              navigate('PanCardDetailsScreen');
            }
          }}
          onSaveAndNext={(finalValues) => handleSaveTax(finalValues)}
        />
      );

    case 'AddressDetailsScreen':
      return (
        <AddressDetailsScreen
          values={addressDraft}
          saving={saving}
          externalError={actionError}
          onChange={(patch) => setAddressDraft((prev) => ({ ...prev, ...patch }))}
          onBack={() => {
            if (verifyReturnScreen) {
              const target = verifyReturnScreen;
              setVerifyReturnScreen(null);
              navigate(target);
            } else {
              navigate('TaxInformationScreen');
            }
          }}
          onSaveAndNext={(finalValues) => handleSaveAddress(finalValues)}
        />
      );

    case 'ReviewVerifyScreen':
      return (
        <ReviewVerifyScreen
          account={account}
          submitting={saving}
          externalError={actionError}
          onEditPan={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen('ReviewVerifyScreen');
            navigate('PanCardDetailsScreen');
          }}
          onEditTax={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen('ReviewVerifyScreen');
            navigate('TaxInformationScreen');
          }}
          onEditAddress={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen('ReviewVerifyScreen');
            navigate('AddressDetailsScreen');
          }}
          onBack={() => navigate('AddressDetailsScreen')}
          onConfirmSubmit={() => handleConfirmSubmitVerification()}
        />
      );

    case 'VerificationDashboardScreen':
      return (
        <VerificationDashboardScreen
          account={account}
          refreshing={refreshingStatus}
          lastRefreshedLabel={lastRefreshedLabel}
          onRefreshStatus={() => handleRefreshVerificationStatus()}
          onEditPan={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen('VerificationDashboardScreen');
            navigate('PanCardDetailsScreen');
          }}
          onEditTax={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen('VerificationDashboardScreen');
            navigate('TaxInformationScreen');
          }}
          onEditAddress={() => {
            syncVerificationDraftsFromAccount(account);
            setVerifyReturnScreen('VerificationDashboardScreen');
            navigate('AddressDetailsScreen');
          }}
          onOpenDob={() => navigate('DateOfBirthScreen')}
          onBack={() => navigate('ReviewVerifyScreen')}
          onContinue={() => navigate('DateOfBirthScreen')}
        />
      );

    case 'DateOfBirthScreen':
      return (
        <DateOfBirthScreen
          savedDob={account?.ownerDob}
          savedConfirmed={account?.dobConfirmed}
          saving={saving}
          externalError={actionError}
          onConfirmDob={(formatted) => handleConfirmDob(formatted)}
          onBack={() => navigate('VerificationDashboardScreen')}
          onNext={() =>
            navigate(isConfigured ? 'PaymentAccountDashboard' : 'PaymentAccountScreen')
          }
        />
      );
  }
}
