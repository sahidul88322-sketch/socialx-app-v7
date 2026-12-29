import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  FileText,
  HelpCircle,
  Lock,
  UserRound,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import {
  BANK_PAYOUT_COUNTRIES,
  getSettlementCurrencyForCountry,
} from '../lib/bankPayoutCountries';
import {
  TaxInformationSetupWizard,
  maskTinValue,
  readTaxSetupSummary,
  type TaxSetupSummary,
} from './TaxInformationSetupWizard';

export type PayoutSetupStep =
  | 'basics'
  | 'business'
  | 'personal'
  | 'address'
  | 'method'
  | 'bank_details'
  | 'tax_intro'
  | 'complete';

export type PayoutMethodType = 'bank' | 'wire' | 'paypal';

export interface PayoutAdminEntry {
  id: string;
  name: string;
  photoURL?: string;
}

export interface PayoutSetupRecord {
  status: 'not_started' | 'in_progress' | 'completed';
  currentStep: PayoutSetupStep;
  legalFirstName: string;
  legalMiddleName: string;
  legalLastName: string;
  dateOfBirth: string;
  country: string;
  businessType: string;
  addressLine: string;
  addressLine2?: string;
  city: string;
  stateProvince: string;
  postalCode: string;
  phone: string;
  email: string;
  payoutMethod: PayoutMethodType;
  bankCountry: string;
  bankCurrency: string;
  ifscCode: string;
  bankAccountNumber: string;
  paypalEmail: string;
  vatGstNumber?: string;
  admins?: PayoutAdminEntry[];
  completedAt: string | null;
}

export interface PayoutSetupSummary {
  status: 'not_started' | 'in_progress' | 'completed';
  stepsCompleted: number;
  totalSteps: number;
  methodLabel: string;
  maskedAccount: string;
  country: string;
  fullName: string;
}

const BUSINESS_TYPES = [
  'Individual',
  'Sole proprietorship',
  'Partnership',
  'LLC / Private Limited',
  'Non profit',
];

const EXTRA_COUNTRIES = [
  'Azerbaijan',
  'Bahamas',
  'Bahrain',
  'Baker Islands',
  'Bangladesh',
  'Barbados',
  'Belarus',
  'Belgium',
  'India',
];

const ALL_PAYOUT_COUNTRIES: string[] = Array.from(
  new Set([
    ...EXTRA_COUNTRIES,
    ...BANK_PAYOUT_COUNTRIES.map((c) => c.name),
  ])
).sort((a, b) => a.localeCompare(b));

const STEP_SEQUENCE: PayoutSetupStep[] = [
  'basics',
  'business',
  'personal',
  'address',
  'method',
  'tax_intro',
];

function getStorageKey(uid: string): string {
  return `socialx_payout_setup_${uid}`;
}

function splitName(displayName?: string | null): { first: string; last: string } {
  const parts = (displayName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

function createDefaultPayoutRecord(user: PublicUser | null): PayoutSetupRecord {
  const { first, last } = splitName(user?.displayName);
  return {
    status: 'not_started',
    currentStep: 'basics',
    legalFirstName: first,
    legalMiddleName: '',
    legalLastName: last,
    dateOfBirth: '',
    country: 'India',
    businessType: 'Individual',
    addressLine: '',
    city: '',
    stateProvince: '',
    postalCode: '',
    phone: '',
    email: '',
    payoutMethod: 'bank',
    bankCountry: 'India',
    bankCurrency: 'INR',
    ifscCode: '',
    bankAccountNumber: '',
    paypalEmail: '',
    completedAt: null,
  };
}

export function readPayoutSetupRecord(
  uid: string,
  user: PublicUser | null = null
): PayoutSetupRecord | null {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PayoutSetupRecord>;
    return {
      ...createDefaultPayoutRecord(user),
      ...parsed,
    };
  } catch {
    return null;
  }
}

export function readPayoutSetupSummary(uid?: string | null): PayoutSetupSummary {
  const tax = readTaxSetupSummary(uid);
  if (!uid) {
    return {
      status: 'not_started',
      stepsCompleted: 0,
      totalSteps: 6,
      methodLabel: 'Not linked',
      maskedAccount: '',
      country: '',
      fullName: '',
    };
  }
  const rec = readPayoutSetupRecord(uid);
  if (!rec) {
    return {
      status: tax.status === 'submitted' ? 'in_progress' : 'not_started',
      stepsCompleted: tax.status === 'submitted' ? 1 : 0,
      totalSteps: 6,
      methodLabel: 'Not linked',
      maskedAccount: '',
      country: tax.taxCountry || '',
      fullName: '',
    };
  }
  let completed = 0;
  if (rec.legalFirstName && rec.dateOfBirth && rec.country) completed += 1;
  if (rec.businessType) completed += 1;
  if (rec.legalFirstName) completed += 1;
  if (rec.city && rec.postalCode && rec.email) completed += 1;
  if (
    (rec.payoutMethod === 'bank' && rec.bankAccountNumber) ||
    (rec.payoutMethod === 'wire' && rec.bankAccountNumber) ||
    (rec.payoutMethod === 'paypal' && rec.paypalEmail)
  ) {
    completed += 1;
  }
  if (tax.status === 'submitted') completed += 1;

  const maskedAccount =
    rec.payoutMethod === 'paypal'
      ? rec.paypalEmail
      : rec.bankAccountNumber
        ? maskTinValue(rec.bankAccountNumber)
        : '';

  const methodLabel =
    rec.payoutMethod === 'bank'
      ? 'Bank transfer'
      : rec.payoutMethod === 'wire'
        ? 'Wire transfer'
        : 'PayPal';

  return {
    status: completed >= 6 ? 'completed' : completed > 0 ? 'in_progress' : 'not_started',
    stepsCompleted: completed,
    totalSteps: 6,
    methodLabel,
    maskedAccount,
    country: rec.country,
    fullName: [rec.legalFirstName, rec.legalMiddleName, rec.legalLastName]
      .filter(Boolean)
      .join(' '),
  };
}

function writePayoutSetupRecord(uid: string, rec: PayoutSetupRecord): void {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(rec));
  } catch {
    // Ignore storage quota errors
  }
}

interface PayoutAccountSetupWizardProps {
  open: boolean;
  startAtTax?: boolean;
  currentUser: PublicUser | null;
  onClose: () => void;
  onCompleted?: () => void;
  onNotify?: (msg: string) => void;
}

export function PayoutAccountSetupWizard({
  open,
  startAtTax = false,
  currentUser,
  onClose,
  onCompleted,
  onNotify,
}: PayoutAccountSetupWizardProps) {
  const uid = currentUser?.uid || 'guest';
  const [record, setRecord] = useState<PayoutSetupRecord>(() =>
    createDefaultPayoutRecord(currentUser)
  );
  const [step, setStep] = useState<PayoutSetupStep>('basics');
  const [errorMsg, setErrorMsg] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [showTaxWizard, setShowTaxWizard] = useState(false);
  const [taxSummary, setTaxSummary] = useState<TaxSetupSummary>(() =>
    readTaxSetupSummary(uid)
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setShowHelp(false);
    const saved = readPayoutSetupRecord(uid, currentUser);
    const initial = saved ?? createDefaultPayoutRecord(currentUser);
    setRecord(initial);
    const currentTax = readTaxSetupSummary(uid);
    setTaxSummary(currentTax);
    if (startAtTax) {
      setStep('tax_intro');
      setShowTaxWizard(true);
    } else {
      setShowTaxWizard(false);
      setStep(initial.status === 'completed' && currentTax.status === 'submitted' ? 'complete' : initial.currentStep || 'basics');
    }
  }, [open, startAtTax, uid, currentUser]);

  const fullName = useMemo(
    () =>
      [record.legalFirstName, record.legalMiddleName, record.legalLastName]
        .map((s) => s.trim())
        .filter(Boolean)
        .join(' ') ||
      (currentUser?.displayName || '').trim() ||
      'Creator',
    [record.legalFirstName, record.legalMiddleName, record.legalLastName, currentUser?.displayName]
  );

  if (!open) return null;

  function persist(patch: Partial<PayoutSetupRecord>, nextStep?: PayoutSetupStep) {
    setErrorMsg('');
    setRecord((prev) => {
      const merged: PayoutSetupRecord = {
        ...prev,
        ...patch,
        currentStep: nextStep ?? prev.currentStep,
        status: nextStep === 'complete' ? 'completed' : 'in_progress',
      };
      writePayoutSetupRecord(uid, merged);
      return merged;
    });
  }

  function go(next: PayoutSetupStep, patch?: Partial<PayoutSetupRecord>) {
    setShowHelp(false);
    setErrorMsg('');
    persist(patch ?? {}, next);
    setStep(next);
  }

  function handleBack() {
    if (step === 'bank_details') {
      go('method');
      return;
    }
    if (step === 'complete') {
      go('tax_intro');
      return;
    }
    const idx = STEP_SEQUENCE.indexOf(step);
    if (idx <= 0) {
      onClose();
      return;
    }
    go(STEP_SEQUENCE[idx - 1]);
  }

  function handleNextBasics() {
    if (!record.legalFirstName.trim() || !record.legalLastName.trim()) {
      setErrorMsg('Please enter your legal first and last name.');
      return;
    }
    if (!record.dateOfBirth.trim()) {
      setErrorMsg('Please select your date of birth.');
      return;
    }
    if (!record.country) {
      setErrorMsg('Please select your country.');
      return;
    }
    go('business', {
      bankCountry: record.country,
      bankCurrency: getSettlementCurrencyForCountry(record.country) || record.bankCurrency || 'USD',
    });
  }

  function handleNextBusiness() {
    if (!record.country || !record.businessType) {
      setErrorMsg('Please choose your country and business type.');
      return;
    }
    go('personal');
  }

  function handleNextPersonal() {
    if (!record.legalFirstName.trim() || !record.legalLastName.trim()) {
      setErrorMsg('Legal first and last name are required.');
      return;
    }
    if (!record.dateOfBirth.trim()) {
      setErrorMsg('Date of birth is required.');
      return;
    }
    go('address');
  }

  function handleNextAddress() {
    if (!record.city.trim() || !record.stateProvince.trim() || !record.postalCode.trim()) {
      setErrorMsg('Please enter your city, state/province, and ZIP/postal code.');
      return;
    }
    if (!record.email.trim() || !record.email.includes('@')) {
      setErrorMsg('Please enter a valid email for payout notifications.');
      return;
    }
    go('method');
  }

  function handleLinkMethod() {
    if (record.payoutMethod === 'paypal') {
      if (!record.paypalEmail.trim() || !record.paypalEmail.includes('@')) {
        setErrorMsg('Please enter your PayPal email address.');
        return;
      }
      go('tax_intro');
      return;
    }
    if (!record.bankAccountNumber.trim()) {
      setErrorMsg('Please enter your bank account number.');
      return;
    }
    if (record.bankCountry === 'India' && !record.ifscCode.trim()) {
      setErrorMsg('Please enter your bank IFSC code.');
      return;
    }
    go('tax_intro');
  }

  const segIndex =
    step === 'basics'
      ? 1
      : step === 'business'
        ? 2
        : step === 'personal'
          ? 3
          : step === 'address'
            ? 4
            : step === 'method' || step === 'bank_details'
              ? 5
              : 6;

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/45 sm:flex sm:items-center sm:justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Set up payout account"
    >
      <div className="relative h-full w-full sm:h-auto sm:max-h-[92vh] sm:max-w-[460px] bg-white sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="px-3 py-2.5 min-h-[56px] bg-white flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <h2 className="text-[17px] font-bold text-[#050505] truncate text-center flex-1">
            {step === 'tax_intro'
              ? 'Tax Verification'
              : step === 'complete'
                ? 'Tax & Payout Profile'
                : 'Set up payout account'}
          </h2>

          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            aria-label="Help"
            className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
        </header>

        {/* Segmented Progress Bar (matches reference screenshots) */}
        <div className="px-4 pb-2 flex items-center gap-1.5 shrink-0">
          {[1, 2, 3, 4, 5, 6].map((seg) => (
            <div
              key={seg}
              className={`h-1 flex-1 rounded-full transition-colors ${
                seg <= segIndex ? 'bg-[#1877F2]' : 'bg-[#E4E6EB]'
              }`}
            />
          ))}
        </div>

        {/* Optional Help Drawer */}
        {showHelp && (
          <div className="mx-4 mb-2 rounded-xl border border-[#DCE7F7] bg-[#F5F9FF] px-3.5 py-2.5 text-[12.5px] text-[#334155] flex items-start justify-between gap-2">
            <p className="leading-relaxed">
              Use only Roman letters (a-z, A-Z) matching your official tax documents and
              bank account. Your details are saved privately on your device for setup.
            </p>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="text-[#64748B] hover:text-[#050505] cursor-pointer shrink-0"
              aria-label="Close help"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* STEP 1 — LET'S START WITH THE BASICS */}
          {step === 'basics' && (
            <div className="space-y-4">
              <div className="text-center space-y-2 pb-1">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                  <FileText className="w-6 h-6" />
                </div>
                <h3 className="text-[20px] font-bold text-[#050505]">
                  Let&apos;s start with the basics
                </h3>
                <p className="text-[13px] text-[#65676B] leading-relaxed">
                  This account info will be used to set up your profile. Make sure your
                  first and last name are written as they appear on tax documents.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Legal first name
                  </label>
                  <input
                    type="text"
                    value={record.legalFirstName}
                    onChange={(e) => persist({ legalFirstName: e.target.value })}
                    placeholder="First name"
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] text-[#050505] focus:outline-none focus:border-[#1877F2]"
                  />
                  <p className="text-[11.5px] text-[#65676B] mt-1 leading-snug">
                    Type the legal name as it appears on tax documents (Roman letters a-z, A-Z).
                  </p>
                </div>

                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Legal last name
                  </label>
                  <input
                    type="text"
                    value={record.legalLastName}
                    onChange={(e) => persist({ legalLastName: e.target.value })}
                    placeholder="Last name"
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] text-[#050505] focus:outline-none focus:border-[#1877F2]"
                  />
                </div>

                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Date of birth
                  </label>
                  <input
                    type="date"
                    value={record.dateOfBirth}
                    onChange={(e) => persist({ dateOfBirth: e.target.value })}
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] text-[#050505] focus:outline-none focus:border-[#1877F2]"
                  />
                </div>

                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Country
                  </label>
                  <select
                    value={record.country}
                    onChange={(e) =>
                      persist({
                        country: e.target.value,
                        bankCountry: e.target.value,
                        bankCurrency:
                          getSettlementCurrencyForCountry(e.target.value) || 'USD',
                      })
                    }
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] text-[#050505] bg-white focus:outline-none focus:border-[#1877F2]"
                  >
                    {ALL_PAYOUT_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2 — ENTER BUSINESS INFO */}
          {step === 'business' && (
            <div className="space-y-4">
              <div className="text-center space-y-2 pb-1">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                  <Briefcase className="w-6 h-6" />
                </div>
                <h3 className="text-[20px] font-bold text-[#050505]">
                  Enter business info
                </h3>
                <p className="text-[13px] text-[#65676B] leading-relaxed">
                  Tell us about your business. This info will be used to set up your
                  profile and report your taxes.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Country
                  </label>
                  <select
                    value={record.country}
                    onChange={(e) => persist({ country: e.target.value })}
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] bg-white focus:outline-none focus:border-[#1877F2]"
                  >
                    {ALL_PAYOUT_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Business type
                  </label>
                  <select
                    value={record.businessType}
                    onChange={(e) => persist({ businessType: e.target.value })}
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] bg-white focus:outline-none focus:border-[#1877F2]"
                  >
                    {BUSINESS_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3 — ENTER YOUR INFO */}
          {step === 'personal' && (
            <div className="space-y-4">
              <div className="text-center space-y-2 pb-1">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                  <UserRound className="w-6 h-6" />
                </div>
                <h3 className="text-[20px] font-bold text-[#050505]">
                  Enter your info
                </h3>
                <p className="text-[13px] text-[#65676B] leading-relaxed">
                  Tell us about yourself. This info will be used to set up your profile
                  and report your taxes.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Legal first name
                  </label>
                  <input
                    type="text"
                    value={record.legalFirstName}
                    onChange={(e) => persist({ legalFirstName: e.target.value })}
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
                  />
                </div>
                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Legal middle name (if applicable)
                  </label>
                  <input
                    type="text"
                    value={record.legalMiddleName}
                    onChange={(e) => persist({ legalMiddleName: e.target.value })}
                    placeholder="Optional"
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
                  />
                </div>
                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Legal last name
                  </label>
                  <input
                    type="text"
                    value={record.legalLastName}
                    onChange={(e) => persist({ legalLastName: e.target.value })}
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
                  />
                </div>
                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    Date of birth
                  </label>
                  <input
                    type="date"
                    value={record.dateOfBirth}
                    onChange={(e) => persist({ dateOfBirth: e.target.value })}
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 4 — PRIMARY ADDRESS & CONTACT */}
          {step === 'address' && (
            <div className="space-y-3.5">
              <div>
                <h3 className="text-[18px] font-bold text-[#050505]">
                  Primary address
                </h3>
                <p className="text-[12.5px] text-[#65676B] mt-1 leading-relaxed">
                  We will send tax documents to this address. Use only Roman letters
                  (a-z, A-Z) and standard characters.
                </p>
              </div>

              <input
                type="text"
                value={record.addressLine}
                onChange={(e) => persist({ addressLine: e.target.value })}
                placeholder="Street address"
                className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
              />
              <input
                type="text"
                value={record.city}
                onChange={(e) => persist({ city: e.target.value })}
                placeholder="City"
                className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
              />
              <input
                type="text"
                value={record.stateProvince}
                onChange={(e) => persist({ stateProvince: e.target.value })}
                placeholder="State / Province"
                className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
              />
              <input
                type="text"
                value={record.postalCode}
                onChange={(e) => persist({ postalCode: e.target.value })}
                placeholder="ZIP / postal code"
                className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
              />
              <input
                type="tel"
                value={record.phone}
                onChange={(e) => persist({ phone: e.target.value })}
                placeholder="Phone"
                className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
              />
              <div>
                <input
                  type="email"
                  value={record.email}
                  onChange={(e) => persist({ email: e.target.value })}
                  placeholder="Email"
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
                />
                <p className="text-[11.5px] text-[#65676B] mt-1">
                  Your payout notifications will be sent here.
                </p>
              </div>
            </div>
          )}

          {/* STEP 5 — CHOOSE HOW YOU'D LIKE TO GET PAID */}
          {step === 'method' && (
            <div className="space-y-4">
              <div className="text-center space-y-2 pb-1">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                  <CreditCard className="w-6 h-6" />
                </div>
                <h3 className="text-[20px] font-bold text-[#050505]">
                  Choose how you&apos;d like to get paid
                </h3>
                <p className="text-[12.5px] text-[#65676B] leading-relaxed">
                  Payments will be sent to this payout method. You can change your
                  payout method at any time in Settings.
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    id: 'bank' as PayoutMethodType,
                    title: 'Bank transfer',
                    desc: 'Earn a minimum of only $25 USD and get paid in your local currency. Takes 2–3 days.',
                  },
                  {
                    id: 'wire' as PayoutMethodType,
                    title: 'Wire transfer',
                    desc: 'Earn a minimum of $100 USD to get paid. Takes 7–10 days. Wire transfers may have higher fees.',
                  },
                  {
                    id: 'paypal' as PayoutMethodType,
                    title: 'Link your PayPal account',
                    desc: 'Connect an eligible PayPal account email for fast creator payouts.',
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => persist({ payoutMethod: opt.id })}
                    className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 cursor-pointer transition-colors ${
                      record.payoutMethod === opt.id
                        ? 'border-[#1877F2] bg-[#EBF3FF]'
                        : 'border-[#D8DCE3] bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span
                      className={`w-4.5 h-4.5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        record.payoutMethod === opt.id
                          ? 'border-[#1877F2]'
                          : 'border-[#9CA3AF]'
                      }`}
                    >
                      {record.payoutMethod === opt.id && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#1877F2]" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-semibold text-[#050505]">
                        {opt.title}
                      </p>
                      <p className="text-[12px] text-[#65676B] leading-snug mt-0.5">
                        {opt.desc}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => go('bank_details')}
                className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[14.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>Link payout method</span>
              </button>

              <p className="text-[11px] text-[#65676B] leading-relaxed text-center">
                By selecting Link payout method, you agree to SocialX Payout Terms and
                Privacy Policy.
              </p>
            </div>
          )}

          {/* STEP 5B — BANK / PAYPAL DETAILS */}
          {step === 'bank_details' && (
            <div className="space-y-3.5">
              <div className="flex items-center gap-2.5 pb-1">
                <Building2 className="w-5.5 h-5.5 text-[#1877F2]" />
                <h3 className="text-[18px] font-bold text-[#050505]">
                  {record.payoutMethod === 'paypal'
                    ? 'Link PayPal account'
                    : record.payoutMethod === 'wire'
                      ? 'Wire transfer details'
                      : 'Bank transfer details'}
                </h3>
              </div>

              {record.payoutMethod === 'paypal' ? (
                <div>
                  <label className="text-[12.5px] font-medium text-[#65676B] block mb-1">
                    PayPal email
                  </label>
                  <input
                    type="email"
                    value={record.paypalEmail}
                    onChange={(e) => persist({ paypalEmail: e.target.value })}
                    placeholder="you@example.com"
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] focus:outline-none focus:border-[#1877F2]"
                  />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[12px] font-medium text-[#65676B] block mb-1">
                        Bank country
                      </label>
                      <select
                        value={record.bankCountry}
                        onChange={(e) =>
                          persist({
                            bankCountry: e.target.value,
                            bankCurrency:
                              getSettlementCurrencyForCountry(e.target.value) || 'USD',
                          })
                        }
                        className="w-full h-11 rounded-xl border border-[#D8DCE3] px-2.5 text-[14px] bg-white focus:outline-none focus:border-[#1877F2]"
                      >
                        {ALL_PAYOUT_COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[12px] font-medium text-[#65676B] block mb-1">
                        Currency
                      </label>
                      <input
                        type="text"
                        value={record.bankCurrency}
                        onChange={(e) =>
                          persist({ bankCurrency: e.target.value.toUpperCase() })
                        }
                        className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14px] font-semibold uppercase focus:outline-none focus:border-[#1877F2]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[12px] font-medium text-[#65676B] block mb-1">
                      Account holder name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      readOnly
                      className="w-full h-11 rounded-xl border border-[#E4E6EB] bg-[#F8FAFC] px-3.5 text-[14.5px] text-[#374151]"
                    />
                  </div>

                  <div>
                    <label className="text-[12px] font-medium text-[#65676B] block mb-1">
                      {record.bankCountry === 'India' ? 'IFSC' : 'SWIFT / Routing code'}
                    </label>
                    <input
                      type="text"
                      value={record.ifscCode}
                      onChange={(e) =>
                        persist({ ifscCode: e.target.value.toUpperCase() })
                      }
                      placeholder={
                        record.bankCountry === 'India'
                          ? 'e.g. SBIN0001234'
                          : 'Routing / SWIFT code'
                      }
                      className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] font-mono uppercase focus:outline-none focus:border-[#1877F2]"
                    />
                  </div>

                  <div>
                    <label className="text-[12px] font-medium text-[#65676B] block mb-1">
                      Bank account number
                    </label>
                    <input
                      type="text"
                      value={record.bankAccountNumber}
                      onChange={(e) =>
                        persist({ bankAccountNumber: e.target.value.replace(/\s+/g, '') })
                      }
                      placeholder="Enter account number"
                      className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] font-mono focus:outline-none focus:border-[#1877F2]"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* STEP 6 — TAX VERIFICATION ("ADD YOUR TAX INFO") */}
          {step === 'tax_intro' && (
            <div className="py-4 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                <FileText className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-[21px] font-bold text-[#050505]">
                  Add your tax info
                </h3>
                <p className="text-[13.5px] text-[#65676B] leading-relaxed">
                  This info is required for tax reporting and should match your most
                  recent tax return.
                </p>
              </div>

              {taxSummary.status === 'submitted' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-semibold text-emerald-700 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Tax info submitted ({taxSummary.taxCountry}
                    {taxSummary.maskedTin ? ` · ${taxSummary.maskedTin}` : ''})
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowTaxWizard(true)}
                className="w-full h-12 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[15px] font-semibold cursor-pointer transition-colors"
              >
                {taxSummary.status === 'submitted'
                  ? 'View / Edit tax info'
                  : 'Add tax info'}
              </button>

              <p className="text-[11.5px] text-[#65676B] leading-relaxed">
                By tapping Add tax info, you agree that your information will be stored
                for your SocialX payout tax profile according to our Data Policy.
              </p>
            </div>
          )}

          {/* COMPLETE — PAYOUT & TAX PROFILE COMPLETE */}
          {step === 'complete' && (
            <div className="py-3 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[21px] font-bold text-[#050505]">
                  Payout &amp; Tax Profile Complete
                </h3>
                <p className="text-[13.5px] text-[#65676B] leading-relaxed">
                  You have successfully completed your payout account and tax
                  information setup.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E4E6EB] bg-[#F8FAFC] p-4 text-left space-y-2 text-[13.5px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Legal name</span>
                  <span className="font-semibold text-[#050505]">{fullName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Country</span>
                  <span className="font-semibold text-[#050505]">{record.country}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Payout method</span>
                  <span className="font-semibold text-[#050505]">
                    {record.payoutMethod === 'bank'
                      ? `Bank (${maskTinValue(record.bankAccountNumber)})`
                      : record.payoutMethod === 'wire'
                        ? `Wire (${maskTinValue(record.bankAccountNumber)})`
                        : record.paypalEmail || 'PayPal'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Tax status</span>
                  <span className="font-semibold text-emerald-700">
                    {taxSummary.status === 'submitted' ? 'Complete ✓' : 'Pending'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTaxWizard(true)}
                className="text-[13.5px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
              >
                Review Tax Information
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Bottom Sticky Button */}
        {step !== 'method' && step !== 'tax_intro' && (
          <footer className="px-5 py-3 bg-white border-t border-[#E9EDF2] shrink-0">
            {step === 'complete' ? (
              <button
                type="button"
                onClick={onClose}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[15px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Done</span>
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            ) : step === 'bank_details' ? (
              <button
                type="button"
                onClick={handleLinkMethod}
                className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[15px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>Link payout method</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (step === 'basics') handleNextBasics();
                  else if (step === 'business') handleNextBusiness();
                  else if (step === 'personal') handleNextPersonal();
                  else if (step === 'address') handleNextAddress();
                }}
                className="w-full h-11 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[15px] font-semibold cursor-pointer"
              >
                Next
              </button>
            )}
          </footer>
        )}
      </div>

      {/* Seamless Tax Information Wizard (Screens 11–15 + Forms 1–8) */}
      <TaxInformationSetupWizard
        open={showTaxWizard}
        currentUser={currentUser}
        onClose={() => {
          setShowTaxWizard(false);
          const refreshed = readTaxSetupSummary(uid);
          setTaxSummary(refreshed);
          if (refreshed.status === 'submitted') {
            persist({ completedAt: new Date().toISOString(), status: 'completed' }, 'complete');
            setStep('complete');
            onCompleted?.();
          }
        }}
        onSubmitted={(summary) => {
          setTaxSummary(summary);
          persist({ completedAt: new Date().toISOString(), status: 'completed' }, 'complete');
          onCompleted?.();
          onNotify?.('Payout & tax information completed');
        }}
        onNotify={onNotify}
      />
    </div>
  );
}
