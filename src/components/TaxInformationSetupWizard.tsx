import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Lock,
  RefreshCw,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import { BANK_PAYOUT_COUNTRIES } from '../lib/bankPayoutCountries';

export type TaxClassification = 'Individual' | 'Business';
export type UsResidencyAnswer = 'Yes' | 'No' | 'NotSure';
export type YesNoAnswer = 'Yes' | 'No';
export type ServiceLocationOption =
  | '0% inside the United States / 100% outside the United States'
  | 'Partly inside and partly outside the United States'
  | '100% inside the United States';

export type TaxWizardStep =
  | 'screen11'
  | 'screen12'
  | 'screen13'
  | 'screen14'
  | 'screen15'
  | 'form1'
  | 'form2'
  | 'form3'
  | 'form4'
  | 'form5'
  | 'form6'
  | 'form7'
  | 'form8'
  | 'done';

export interface TaxSetupRecord {
  status: 'draft' | 'submitted';
  currentStep: TaxWizardStep;
  permissionAccepted: boolean;
  taxClassification: TaxClassification;
  usResidentStatus: UsResidencyAnswer;
  isIntermediary: YesNoAnswer;
  fullName: string;
  countryOfCitizenship: string;
  taxCountry: string;
  hasNonUsTin: boolean;
  nonUsTinType: string;
  nonUsTinNumber: string;
  hasUsTin: boolean;
  usTinNumber: string;
  serviceLocation: ServiceLocationOption;
  taxResidenceCountry: string;
  taxResidenceTin: string;
  certifyTrue: boolean;
  consentElectronicSignature: boolean;
  agreeCertificationTerms: boolean;
  signatureName: string;
  submissionDate: string;
  submittedAt: string | null;
  referenceId: string | null;
}

export interface TaxSetupSummary {
  status: 'not_started' | 'draft' | 'submitted';
  taxCountry: string;
  maskedTin: string;
  submittedAt: string | null;
  referenceId: string | null;
}

const STEP_ORDER: TaxWizardStep[] = [
  'screen11',
  'screen12',
  'screen13',
  'screen14',
  'screen15',
  'form1',
  'form2',
  'form3',
  'form4',
  'form5',
  'form6',
  'form7',
  'form8',
];

const STEP_LABELS: Record<TaxWizardStep, { badge: string; title: string }> = {
  screen11: { badge: 'Screen 11', title: 'Tax permission' },
  screen12: { badge: 'Screen 12', title: 'Tax information' },
  screen13: { badge: 'Screen 13', title: 'Resident & intermediary' },
  screen14: { badge: 'Screen 14', title: 'Taxpayer ID (TIN)' },
  screen15: { badge: 'Screen 15', title: 'Enter name and TIN' },
  form1: { badge: 'Form 1', title: 'Tax information' },
  form2: { badge: 'Form 2', title: 'Additional details' },
  form3: { badge: 'Form 3', title: 'Tax residency' },
  form4: { badge: 'Form 4', title: 'Tax certification' },
  form5: { badge: 'Form 5', title: 'Electronic signature' },
  form6: { badge: 'Form 6', title: 'Signature' },
  form7: { badge: 'Form 7', title: 'Tax profile review' },
  form8: { badge: 'Form 8', title: 'Submission' },
  done: { badge: 'Submitted', title: 'Tax info submitted' },
};

const EXTRA_REQUESTED_COUNTRIES = [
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

const ALL_TAX_COUNTRIES: string[] = Array.from(
  new Set([
    ...EXTRA_REQUESTED_COUNTRIES,
    ...BANK_PAYOUT_COUNTRIES.map((c) => c.name),
  ])
).sort((a, b) => a.localeCompare(b));

const NON_US_TIN_TYPES = [
  'PAN',
  'TIN',
  'National Tax ID',
  'Passport / Foreign Tax ID',
  'Other',
];

const SERVICE_LOCATION_OPTIONS: ServiceLocationOption[] = [
  '0% inside the United States / 100% outside the United States',
  'Partly inside and partly outside the United States',
  '100% inside the United States',
];

function getStorageKey(uid: string): string {
  return `socialx_tax_setup_${uid}`;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createDefaultRecord(defaultName: string): TaxSetupRecord {
  return {
    status: 'draft',
    currentStep: 'screen11',
    permissionAccepted: false,
    taxClassification: 'Individual',
    usResidentStatus: 'No',
    isIntermediary: 'No',
    fullName: defaultName,
    countryOfCitizenship: '',
    taxCountry: 'India',
    hasNonUsTin: true,
    nonUsTinType: 'PAN',
    nonUsTinNumber: '',
    hasUsTin: false,
    usTinNumber: '',
    serviceLocation: '0% inside the United States / 100% outside the United States',
    taxResidenceCountry: 'India',
    taxResidenceTin: '',
    certifyTrue: false,
    consentElectronicSignature: false,
    agreeCertificationTerms: false,
    signatureName: defaultName,
    submissionDate: getTodayIsoDate(),
    submittedAt: null,
    referenceId: null,
  };
}

export function maskTinValue(raw: string): string {
  const clean = raw.trim();
  if (!clean) return 'Not provided';
  if (clean.length <= 4) return '•'.repeat(Math.max(clean.length, 4));
  const prefix = clean.slice(0, 2);
  const suffix = clean.slice(-2);
  const middle = '•'.repeat(Math.min(Math.max(clean.length - 4, 4), 8));
  return `${prefix}${middle}${suffix}`;
}

export function readTaxSetupRecord(uid: string, defaultName = ''): TaxSetupRecord | null {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TaxSetupRecord>;
    const base = createDefaultRecord(defaultName);
    return {
      ...base,
      ...parsed,
      submissionDate:
        typeof parsed.submissionDate === 'string' && parsed.submissionDate
          ? parsed.submissionDate
          : getTodayIsoDate(),
    };
  } catch {
    return null;
  }
}

export function readTaxSetupSummary(uid?: string | null): TaxSetupSummary {
  if (!uid) {
    return {
      status: 'not_started',
      taxCountry: '',
      maskedTin: '',
      submittedAt: null,
      referenceId: null,
    };
  }
  const record = readTaxSetupRecord(uid);
  if (!record) {
    return {
      status: 'not_started',
      taxCountry: '',
      maskedTin: '',
      submittedAt: null,
      referenceId: null,
    };
  }
  const primaryTin =
    record.taxResidenceTin || record.nonUsTinNumber || record.usTinNumber || '';
  return {
    status: record.status === 'submitted' ? 'submitted' : 'draft',
    taxCountry: record.taxResidenceCountry || record.taxCountry || record.countryOfCitizenship || '',
    maskedTin: primaryTin ? maskTinValue(primaryTin) : '',
    submittedAt: record.submittedAt,
    referenceId: record.referenceId,
  };
}

function writeTaxSetupRecord(uid: string, record: TaxSetupRecord): void {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

interface HelpToggleProps {
  id: string;
  label: string;
  body: string;
  openId: string | null;
  onToggle: (id: string) => void;
}

function HelpToggle({ id, label, body, openId, onToggle }: HelpToggleProps) {
  const isOpen = openId === id;
  return (
    <div className="pt-1">
      <button
        type="button"
        onClick={() => onToggle(id)}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1877F2] hover:underline cursor-pointer text-left"
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
        {isOpen ? (
          <ChevronUp className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        )}
      </button>
      {isOpen && (
        <div className="mt-2 rounded-xl border border-[#DCE7F7] bg-[#F5F9FF] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#334155]">
          {body}
        </div>
      )}
    </div>
  );
}

interface TaxInformationSetupWizardProps {
  open: boolean;
  currentUser: PublicUser | null;
  onClose: () => void;
  onSubmitted?: (summary: TaxSetupSummary) => void;
  onNotify?: (msg: string) => void;
}

export function TaxInformationSetupWizard({
  open,
  currentUser,
  onClose,
  onSubmitted,
  onNotify,
}: TaxInformationSetupWizardProps) {
  const uid = currentUser?.uid || 'guest';
  const displayName = (currentUser?.displayName || '').trim() || 'Creator';

  const [record, setRecord] = useState<TaxSetupRecord>(() =>
    createDefaultRecord(displayName)
  );
  const [step, setStep] = useState<TaxWizardStep>('screen11');
  const [openHelpId, setOpenHelpId] = useState<string | null>(null);
  const [showAccessDetails, setShowAccessDetails] = useState(false);
  const [showTin, setShowTin] = useState(false);
  const [finalConfirmChecked, setFinalConfirmChecked] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setOpenHelpId(null);
    setShowAccessDetails(false);
    setShowTin(false);
    setErrorMsg('');
    const saved = readTaxSetupRecord(uid, displayName);
    if (saved) {
      const normalized: TaxSetupRecord = {
        ...saved,
        fullName: saved.fullName || displayName,
        signatureName: saved.signatureName || saved.fullName || displayName,
        submissionDate: saved.submissionDate || getTodayIsoDate(),
      };
      setRecord(normalized);
      if (normalized.status === 'submitted') {
        setStep('done');
        setFinalConfirmChecked(true);
      } else {
        setStep(normalized.currentStep || 'screen11');
        setFinalConfirmChecked(false);
      }
    } else {
      const fresh = createDefaultRecord(displayName);
      setRecord(fresh);
      setStep('screen11');
      setFinalConfirmChecked(false);
    }
  }, [open, uid, displayName]);

  const stepIndex = useMemo(() => {
    const idx = STEP_ORDER.indexOf(step);
    return idx === -1 ? STEP_ORDER.length : idx;
  }, [step]);

  const progressPct =
    step === 'done'
      ? 100
      : Math.round(((stepIndex + 1) / STEP_ORDER.length) * 100);

  if (!open) return null;

  function updateRecord(patch: Partial<TaxSetupRecord>, nextStep?: TaxWizardStep) {
    setErrorMsg('');
    setRecord((prev) => {
      const merged: TaxSetupRecord = {
        ...prev,
        ...patch,
        currentStep: nextStep ?? prev.currentStep,
      };
      writeTaxSetupRecord(uid, merged);
      return merged;
    });
  }

  function goToStep(next: TaxWizardStep, patch?: Partial<TaxSetupRecord>) {
    setOpenHelpId(null);
    setErrorMsg('');
    if (patch) {
      updateRecord(patch, next);
    } else {
      updateRecord({}, next);
    }
    setStep(next);
  }

  function toggleHelp(id: string) {
    setOpenHelpId((prev) => (prev === id ? null : id));
  }

  function handleBack() {
    if (step === 'done') {
      goToStep('form7');
      return;
    }
    if (stepIndex <= 0) {
      onClose();
      return;
    }
    goToStep(STEP_ORDER[stepIndex - 1]);
  }

  function handleNextFromScreen11() {
    goToStep('screen12', { permissionAccepted: true });
  }

  function handleNextFromScreen12() {
    goToStep('screen13');
  }

  function handleNextFromScreen13() {
    goToStep('screen14');
  }

  function handleNextFromScreen14() {
    if (!record.countryOfCitizenship) {
      setErrorMsg('Please select your Country of citizenship.');
      return;
    }
    if (!record.hasNonUsTin && !record.hasUsTin) {
      setErrorMsg('Please select at least one TIN option (Non-US TIN or U.S. TIN).');
      return;
    }
    const nextTaxCountry =
      record.taxCountry || record.countryOfCitizenship || 'India';
    const nextTinType =
      nextTaxCountry === 'India' ? 'PAN' : record.nonUsTinType || 'TIN';
    goToStep('screen15', {
      taxCountry: nextTaxCountry,
      taxResidenceCountry: record.taxResidenceCountry || nextTaxCountry,
      nonUsTinType: nextTinType,
    });
  }

  function handleNextFromScreen15() {
    if (!record.fullName.trim()) {
      setErrorMsg('Please enter your full legal name.');
      return;
    }
    if (!record.countryOfCitizenship) {
      setErrorMsg('Please select your Country of citizenship.');
      return;
    }
    if (!record.taxCountry) {
      setErrorMsg('Please select your Tax country.');
      return;
    }
    if (record.hasNonUsTin && !record.nonUsTinNumber.trim()) {
      setErrorMsg(
        `Please enter your Non-US TIN (${record.nonUsTinType || 'PAN / TIN'}).`
      );
      return;
    }
    if (record.hasUsTin && !record.usTinNumber.trim()) {
      setErrorMsg('Please enter your U.S. TIN.');
      return;
    }
    goToStep('form1', {
      fullName: record.fullName.trim(),
      nonUsTinNumber: record.nonUsTinNumber.trim().toUpperCase(),
      usTinNumber: record.usTinNumber.trim().toUpperCase(),
      taxResidenceCountry: record.taxCountry,
      taxResidenceTin: (
        record.nonUsTinNumber.trim() || record.usTinNumber.trim()
      ).toUpperCase(),
    });
  }

  function handleNextFromForm1() {
    if (!record.fullName.trim()) {
      setErrorMsg('Full Name is required.');
      return;
    }
    if (!record.countryOfCitizenship) {
      setErrorMsg('Country of Citizenship is required.');
      return;
    }
    if (!record.taxCountry) {
      setErrorMsg('Tax Country is required.');
      return;
    }
    if (record.hasNonUsTin && !record.nonUsTinNumber.trim()) {
      setErrorMsg(`Please enter your ${record.nonUsTinType || 'TIN'} number.`);
      return;
    }
    goToStep('form2', {
      fullName: record.fullName.trim(),
      nonUsTinNumber: record.nonUsTinNumber.trim().toUpperCase(),
      taxResidenceCountry: record.taxCountry,
      taxResidenceTin: (
        record.nonUsTinNumber.trim() || record.usTinNumber.trim()
      ).toUpperCase(),
    });
  }

  function handleNextFromForm2() {
    goToStep('form3', {
      taxResidenceCountry: record.taxResidenceCountry || record.taxCountry || 'India',
      taxResidenceTin:
        record.taxResidenceTin ||
        record.nonUsTinNumber ||
        record.usTinNumber ||
        '',
    });
  }

  function handleNextFromForm3() {
    if (!record.taxResidenceCountry.trim()) {
      setErrorMsg('Country of Tax Residence is required.');
      return;
    }
    if (!record.taxResidenceTin.trim()) {
      setErrorMsg('Tax Identification Number is required.');
      return;
    }
    goToStep('form4', {
      taxResidenceCountry: record.taxResidenceCountry.trim(),
      taxResidenceTin: record.taxResidenceTin.trim().toUpperCase(),
    });
  }

  function handleNextFromForm4() {
    if (!record.certifyTrue) {
      setErrorMsg('Please confirm the tax certification statement to continue.');
      return;
    }
    goToStep('form5');
  }

  function handleNextFromForm5() {
    if (!record.consentElectronicSignature || !record.agreeCertificationTerms) {
      setErrorMsg('Please accept both electronic signature consents to continue.');
      return;
    }
    goToStep('form6', {
      signatureName: record.signatureName.trim() || record.fullName.trim() || displayName,
      submissionDate: record.submissionDate || getTodayIsoDate(),
    });
  }

  function handleNextFromForm6() {
    if (!record.signatureName.trim()) {
      setErrorMsg('Please type your full legal name to sign.');
      return;
    }
    if (!record.submissionDate.trim()) {
      setErrorMsg('Date of submission is required.');
      return;
    }
    goToStep('form7', {
      signatureName: record.signatureName.trim(),
    });
  }

  function handleSubmitFinal() {
    if (!finalConfirmChecked) {
      setErrorMsg('Please check the confirmation box before submitting.');
      return;
    }
    const nowIso = new Date().toISOString();
    const refId = `SX-TAX-${Math.floor(100000 + Math.random() * 900000)}`;
    const submittedRecord: TaxSetupRecord = {
      ...record,
      status: 'submitted',
      currentStep: 'done',
      submittedAt: nowIso,
      referenceId: refId,
    };
    setRecord(submittedRecord);
    writeTaxSetupRecord(uid, submittedRecord);
    setStep('done');
    setErrorMsg('');
    const summary: TaxSetupSummary = {
      status: 'submitted',
      taxCountry: submittedRecord.taxResidenceCountry || submittedRecord.taxCountry,
      maskedTin: maskTinValue(
        submittedRecord.taxResidenceTin ||
          submittedRecord.nonUsTinNumber ||
          submittedRecord.usTinNumber
      ),
      submittedAt: nowIso,
      referenceId: refId,
    };
    onSubmitted?.(summary);
    onNotify?.('Tax information submitted');
  }

  const effectiveTin =
    record.taxResidenceTin || record.nonUsTinNumber || record.usTinNumber || '';
  const displayedTin = showTin ? effectiveTin || 'Not provided' : maskTinValue(effectiveTin);
  const stepMeta = STEP_LABELS[step];

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/45 sm:flex sm:items-center sm:justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Tax Information Setup"
    >
      <div className="relative h-full w-full sm:h-auto sm:max-h-[92vh] sm:max-w-[460px] bg-white sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="px-3 py-2.5 min-h-[58px] bg-white border-b border-[#E9EDF2] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#1877F2] leading-none">
              SocialX Payouts · {stepMeta.badge}
            </p>
            <h2 className="text-[17px] font-bold text-[#050505] leading-tight truncate mt-0.5">
              {stepMeta.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Progress Bar */}
        <div className="px-4 pt-3 pb-2 bg-[#FAFBFC] border-b border-[#F0F2F5] shrink-0">
          <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#65676B] mb-1.5">
            <span>
              {step === 'done'
                ? 'All steps completed'
                : `Step ${stepIndex + 1} of ${STEP_ORDER.length}`}
            </span>
            <span className="tabular-nums text-[#1877F2]">{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#E4E6EB] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1877F2] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
          {/* SCREEN 11 — TAX PERMISSION */}
          {step === 'screen11' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-1">
                <span className="w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center font-extrabold text-[15px]">
                  S
                </span>
                <RefreshCw className="w-4 h-4 text-[#65676B]" />
                <span className="w-9 h-9 rounded-full bg-[#E4E6EB] text-[#050505] flex items-center justify-center">
                  <Settings className="w-5 h-5" />
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-[20px] font-bold text-[#050505] tracking-tight">
                  Tax is requesting access to:
                </h3>
                <p className="text-[14px] text-[#4B5563] leading-relaxed">
                  You&apos;ve chosen not to give Tax additional permissions.
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E6EB] bg-[#F8FAFC] p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowAccessDetails((v) => !v)}
                  className="w-full flex items-center justify-between text-[14px] font-semibold text-[#1877F2] cursor-pointer"
                >
                  <span>View access</span>
                  {showAccessDetails ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {showAccessDetails && (
                  <ul className="space-y-2 pt-2 border-t border-[#E4E6EB] text-[13px] text-[#374151]">
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                      <span>Basic profile name ({displayName}) for prefilling forms</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                      <span>Payout tax profile status stored only for your account</span>
                    </li>
                  </ul>
                )}
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleNextFromScreen11}
                  className="w-full h-12 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[15px] font-semibold cursor-pointer transition-colors"
                >
                  Continue as {displayName}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full h-11 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505] text-[14.5px] font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
              </div>

              <div className="rounded-xl bg-[#F8FAFC] border border-[#EDF0F5] p-3 text-[12px] leading-relaxed text-[#65676B] space-y-1.5">
                <p>
                  By continuing, Tax will receive ongoing access to the information that
                  you share and SocialX will record when Tax accesses it.
                </p>
                <p>
                  Learn more about this sharing and the settings that you have in
                  SocialX&apos;s Tax Privacy Policy.
                </p>
              </div>
            </div>
          )}

          {/* SCREEN 12 — TAX INFORMATION: GET STARTED */}
          {step === 'screen12' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-[20px] font-bold text-[#050505]">Tax information</h3>
                <p className="text-[15px] font-semibold text-[#1877F2] mt-0.5">
                  Get started
                </p>
                <p className="text-[13.5px] text-[#65676B] leading-relaxed mt-1.5">
                  Answer the questions below to determine what tax information we need
                  from you. If you need assistance, get help.
                </p>
              </div>

              <div className="space-y-2.5">
                <p className="text-[14.5px] font-semibold text-[#050505]">
                  What is your tax classification?
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Individual', 'Business'] as TaxClassification[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => updateRecord({ taxClassification: opt })}
                      className={`h-12 rounded-xl border text-[14.5px] font-semibold cursor-pointer transition-colors ${
                        record.taxClassification === opt
                          ? 'border-[#1877F2] bg-[#EBF3FF] text-[#1877F2]'
                          : 'border-[#D8DCE3] bg-white text-[#050505] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <p className="text-[12px] text-[#65676B] leading-snug">
                  This field is prefilled with the information provided in an earlier
                  step. If you need to update it, go to Business Owner info section.
                </p>
                <HelpToggle
                  id="s12-class"
                  label="How do I determine my tax classification?"
                  body="Select Individual if you receive creator payouts in your personal legal name. Select Business if payouts go to a registered company, LLC, or partnership."
                  openId={openHelpId}
                  onToggle={toggleHelp}
                />
              </div>

              <div className="space-y-2.5">
                <p className="text-[14.5px] font-semibold text-[#050505]">
                  Are you a U.S. citizen, U.S. permanent resident (green card holder)
                  or other U.S. resident alien?
                </p>
                <div className="space-y-2">
                  {[
                    { value: 'Yes' as UsResidencyAnswer, label: 'Yes' },
                    { value: 'No' as UsResidencyAnswer, label: 'No' },
                    {
                      value: 'NotSure' as UsResidencyAnswer,
                      label: "I'm not sure if I'm a U.S. resident alien",
                    },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateRecord({ usResidentStatus: opt.value })}
                      className={`w-full px-3.5 py-3 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                        record.usResidentStatus === opt.value
                          ? 'border-[#1877F2] bg-[#EBF3FF]'
                          : 'border-[#D8DCE3] bg-white hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span
                        className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          record.usResidentStatus === opt.value
                            ? 'border-[#1877F2]'
                            : 'border-[#9CA3AF]'
                        }`}
                      >
                        {record.usResidentStatus === opt.value && (
                          <span className="w-2.5 h-2.5 rounded-full bg-[#1877F2]" />
                        )}
                      </span>
                      <span className="text-[14px] font-medium text-[#050505]">
                        {opt.label}
                      </span>
                    </button>
                  ))}
                </div>
                <HelpToggle
                  id="s12-us"
                  label="How do I determine if I'm a U.S. resident alien?"
                  body="You are generally considered a U.S. resident alien if you hold a U.S. green card or meet the substantial presence test based on days physically spent in the United States."
                  openId={openHelpId}
                  onToggle={toggleHelp}
                />
              </div>
            </div>
          )}

          {/* SCREEN 13 — RESIDENT AND INTERMEDIARY */}
          {step === 'screen13' && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <p className="text-[14.5px] font-semibold text-[#050505]">
                  What is your tax classification?
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Individual', 'Business'] as TaxClassification[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => updateRecord({ taxClassification: opt })}
                      className={`h-11 rounded-xl border text-[14px] font-semibold cursor-pointer ${
                        record.taxClassification === opt
                          ? 'border-[#1877F2] bg-[#EBF3FF] text-[#1877F2]'
                          : 'border-[#D8DCE3] bg-white text-[#050505]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[14.5px] font-semibold text-[#050505]">
                  Are you a U.S. citizen, U.S. permanent resident (green card holder)
                  or other U.S. resident alien?
                </p>
                <div className="space-y-2">
                  {[
                    { value: 'Yes' as UsResidencyAnswer, label: 'Yes' },
                    { value: 'No' as UsResidencyAnswer, label: 'No' },
                    {
                      value: 'NotSure' as UsResidencyAnswer,
                      label: "I'm not sure if I'm a U.S. resident alien",
                    },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateRecord({ usResidentStatus: opt.value })}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-3 cursor-pointer ${
                        record.usResidentStatus === opt.value
                          ? 'border-[#1877F2] bg-[#EBF3FF]'
                          : 'border-[#D8DCE3] bg-white'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          record.usResidentStatus === opt.value
                            ? 'border-[#1877F2]'
                            : 'border-[#9CA3AF]'
                        }`}
                      >
                        {record.usResidentStatus === opt.value && (
                          <span className="w-2 h-2 rounded-full bg-[#1877F2]" />
                        )}
                      </span>
                      <span className="text-[13.5px] font-medium text-[#050505]">
                        {opt.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-1 border-t border-[#F0F2F5]">
                <p className="text-[14.5px] font-semibold text-[#050505] pt-2">
                  Are you acting as an intermediary agent, or other person receiving
                  payment on behalf of another person or as a flow-through entity?
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Yes', 'No'] as YesNoAnswer[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => updateRecord({ isIntermediary: opt })}
                      className={`h-11 rounded-xl border text-[14.5px] font-semibold cursor-pointer ${
                        record.isIntermediary === opt
                          ? 'border-[#1877F2] bg-[#EBF3FF] text-[#1877F2]'
                          : 'border-[#D8DCE3] bg-white text-[#050505]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <HelpToggle
                  id="s13-intermediary"
                  label="How do I determine if I'm an intermediary?"
                  body="Select No if you are the beneficial owner receiving payouts for your own content. Select Yes only if you receive funds solely on behalf of another person, client, or flow-through entity."
                  openId={openHelpId}
                  onToggle={toggleHelp}
                />
              </div>
            </div>
          )}

          {/* SCREEN 14 — TAXPAYER IDENTIFICATION NUMBER (TIN) */}
          {step === 'screen14' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[#050505] block">
                  Full name
                </label>
                <input
                  type="text"
                  value={record.fullName}
                  onChange={(e) => updateRecord({ fullName: e.target.value })}
                  placeholder="Enter your full legal name"
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] text-[#050505] focus:outline-none focus:border-[#1877F2]"
                />
                <p className="text-[12px] text-[#65676B]">
                  This field is prefilled with the information provided in an earlier
                  step. If you need to update it, go to Business Owner info section.
                </p>
                <HelpToggle
                  id="s14-name"
                  label="What name should I enter?"
                  body="Enter the full legal name that appears on your official tax return, government ID, or PAN card."
                  openId={openHelpId}
                  onToggle={toggleHelp}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[#050505] block">
                  Country of citizenship
                </label>
                <select
                  value={record.countryOfCitizenship}
                  onChange={(e) =>
                    updateRecord({
                      countryOfCitizenship: e.target.value,
                      taxCountry: e.target.value || record.taxCountry,
                      taxResidenceCountry: e.target.value || record.taxResidenceCountry,
                    })
                  }
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] text-[#050505] bg-white focus:outline-none focus:border-[#1877F2] cursor-pointer"
                >
                  <option value="">Select One</option>
                  {ALL_TAX_COUNTRIES.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
                <HelpToggle
                  id="s14-country"
                  label="What country should I enter?"
                  body="Choose the country where you hold legal citizenship. If you have dual citizenship, select the country tied to your tax residency."
                  openId={openHelpId}
                  onToggle={toggleHelp}
                />
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#F0F2F5]">
                <p className="text-[14.5px] font-semibold text-[#050505]">
                  Taxpayer Identification Number (TIN)
                </p>
                <label className="flex items-start gap-3 p-3 rounded-xl border border-[#D8DCE3] bg-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={record.hasNonUsTin}
                    onChange={(e) => updateRecord({ hasNonUsTin: e.target.checked })}
                    className="w-4.5 h-4.5 mt-0.5 accent-[#1877F2]"
                  />
                  <div>
                    <p className="text-[14px] font-semibold text-[#050505]">
                      I have a Non-US TIN
                    </p>
                    <p className="text-[12px] text-[#65676B]">
                      For example: PAN in India, TIN in Bangladesh, or local tax ID.
                    </p>
                  </div>
                </label>
                <HelpToggle
                  id="s14-non-us-tin"
                  label="Which Non-U.S. (foreign) TIN should I use?"
                  body="Enter the tax identification number issued by your country of tax residence (for example, your 10-character PAN in India or TIN in Bangladesh)."
                  openId={openHelpId}
                  onToggle={toggleHelp}
                />

                <p className="text-[13.5px] font-semibold text-[#050505] pt-1">
                  Your U.S. TIN
                </p>
                <label className="flex items-start gap-3 p-3 rounded-xl border border-[#D8DCE3] bg-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={record.hasUsTin}
                    onChange={(e) => updateRecord({ hasUsTin: e.target.checked })}
                    className="w-4.5 h-4.5 mt-0.5 accent-[#1877F2]"
                  />
                  <div>
                    <p className="text-[14px] font-semibold text-[#050505]">
                      I have a U.S. TIN
                    </p>
                    <p className="text-[12px] text-[#65676B]">
                      For example: SSN, ITIN, or EIN issued in the United States.
                    </p>
                  </div>
                </label>
                <HelpToggle
                  id="s14-us-tin"
                  label="Which U.S. TIN should I use?"
                  body="Individuals use an SSN or ITIN issued by the IRS/SSA; businesses use an EIN. Leave this unchecked if you do not have a U.S. tax number."
                  openId={openHelpId}
                  onToggle={toggleHelp}
                />
              </div>
            </div>
          )}

          {/* SCREEN 15 — ENTER NAME AND TIN */}
          {step === 'screen15' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-[19px] font-bold text-[#050505] leading-snug">
                  Enter name and Taxpayer Identification Number (TIN)
                </h3>
                <p className="text-[13px] text-[#65676B] leading-relaxed">
                  To complete your tax form, enter the name and TIN of the individual
                  or business associated with your payment or payout method.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[#050505] block">
                  Full name
                </label>
                <input
                  type="text"
                  value={record.fullName}
                  onChange={(e) => updateRecord({ fullName: e.target.value })}
                  placeholder="Enter your full legal name"
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] text-[#050505] focus:outline-none focus:border-[#1877F2]"
                />
                <p className="text-[12px] text-[#65676B]">
                  This field is prefilled with the information provided in an earlier
                  step. If you need to update it, go to Business Owner info section.
                </p>
                <HelpToggle
                  id="s15-name"
                  label="What name should I enter?"
                  body="Enter the full legal name that appears on your official tax return, government ID, or PAN card."
                  openId={openHelpId}
                  onToggle={toggleHelp}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[#050505] block">
                  Country of citizenship
                </label>
                <select
                  value={record.countryOfCitizenship}
                  onChange={(e) =>
                    updateRecord({ countryOfCitizenship: e.target.value })
                  }
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] text-[#050505] bg-white focus:outline-none focus:border-[#1877F2] cursor-pointer"
                >
                  <option value="">Select One</option>
                  {ALL_TAX_COUNTRIES.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[#050505] block">
                  Tax Country
                </label>
                <select
                  value={record.taxCountry}
                  onChange={(e) =>
                    updateRecord({
                      taxCountry: e.target.value,
                      taxResidenceCountry: e.target.value,
                      nonUsTinType:
                        e.target.value === 'India' ? 'PAN' : record.nonUsTinType,
                    })
                  }
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] text-[#050505] bg-white focus:outline-none focus:border-[#1877F2] cursor-pointer"
                >
                  {ALL_TAX_COUNTRIES.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>

              {record.hasNonUsTin && (
                <div className="rounded-2xl border border-[#E4E6EB] bg-[#F8FAFC] p-3.5 space-y-3">
                  <div className="space-y-1">
                    <label className="text-[13px] font-semibold text-[#050505] block">
                      Non-US TIN Type
                    </label>
                    <select
                      value={record.nonUsTinType}
                      onChange={(e) => updateRecord({ nonUsTinType: e.target.value })}
                      className="w-full h-10 rounded-xl border border-[#D8DCE3] px-3 text-[14px] text-[#050505] bg-white focus:outline-none focus:border-[#1877F2]"
                    >
                      {NON_US_TIN_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[13px] font-semibold text-[#050505] block">
                      Non-US TIN Number ({record.nonUsTinType || 'PAN'})
                    </label>
                    <input
                      type="text"
                      value={record.nonUsTinNumber}
                      onChange={(e) =>
                        updateRecord({
                          nonUsTinNumber: e.target.value.toUpperCase(),
                          taxResidenceTin: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder={
                        record.nonUsTinType === 'PAN'
                          ? 'e.g. ABCDE1234F'
                          : 'Enter your Non-US TIN'
                      }
                      className="w-full h-11 rounded-xl border border-[#D8DCE3] bg-white px-3.5 text-[14.5px] font-mono uppercase text-[#050505] focus:outline-none focus:border-[#1877F2]"
                    />
                  </div>
                </div>
              )}

              {record.hasUsTin && (
                <div className="rounded-2xl border border-[#E4E6EB] bg-[#F8FAFC] p-3.5 space-y-1.5">
                  <label className="text-[13px] font-semibold text-[#050505] block">
                    U.S. TIN Number (SSN / ITIN / EIN)
                  </label>
                  <input
                    type="text"
                    value={record.usTinNumber}
                    onChange={(e) =>
                      updateRecord({ usTinNumber: e.target.value.toUpperCase() })
                    }
                    placeholder="Enter U.S. TIN"
                    className="w-full h-11 rounded-xl border border-[#D8DCE3] bg-white px-3.5 text-[14.5px] font-mono uppercase text-[#050505] focus:outline-none focus:border-[#1877F2]"
                  />
                </div>
              )}
            </div>
          )}

          {/* FORM 1 — TAX INFORMATION */}
          {step === 'form1' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#050505] block">
                  Full Name
                </label>
                <input
                  type="text"
                  value={record.fullName}
                  onChange={(e) => updateRecord({ fullName: e.target.value })}
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] text-[#050505] focus:outline-none focus:border-[#1877F2]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#050505] block">
                  Country of Citizenship
                </label>
                <select
                  value={record.countryOfCitizenship}
                  onChange={(e) =>
                    updateRecord({ countryOfCitizenship: e.target.value })
                  }
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] bg-white focus:outline-none focus:border-[#1877F2]"
                >
                  <option value="">Select One</option>
                  {ALL_TAX_COUNTRIES.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#050505] block">
                  Tax Country
                </label>
                <select
                  value={record.taxCountry}
                  onChange={(e) =>
                    updateRecord({
                      taxCountry: e.target.value,
                      taxResidenceCountry: e.target.value,
                    })
                  }
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] bg-white focus:outline-none focus:border-[#1877F2]"
                >
                  {ALL_TAX_COUNTRIES.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <p className="text-[13px] font-semibold text-[#050505]">Non-US TIN</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { val: true, label: 'Yes' },
                    { val: false, label: 'No' },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => updateRecord({ hasNonUsTin: opt.val })}
                      className={`h-10 rounded-xl border text-[14px] font-semibold cursor-pointer ${
                        record.hasNonUsTin === opt.val
                          ? 'border-[#1877F2] bg-[#EBF3FF] text-[#1877F2]'
                          : 'border-[#D8DCE3] bg-white text-[#050505]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {record.hasNonUsTin && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-[13px] font-semibold text-[#050505] block">
                      Non-US TIN Type
                    </label>
                    <select
                      value={record.nonUsTinType}
                      onChange={(e) => updateRecord({ nonUsTinType: e.target.value })}
                      className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] bg-white focus:outline-none focus:border-[#1877F2]"
                    >
                      {NON_US_TIN_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[13px] font-semibold text-[#050505] block">
                      Non-US TIN Number
                    </label>
                    <input
                      type="text"
                      value={record.nonUsTinNumber}
                      onChange={(e) =>
                        updateRecord({
                          nonUsTinNumber: e.target.value.toUpperCase(),
                          taxResidenceTin: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="Enter PAN / TIN number"
                      className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] font-mono uppercase text-[#050505] focus:outline-none focus:border-[#1877F2]"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* FORM 2 — ADDITIONAL DETAILS */}
          {step === 'form2' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-[12.5px] font-semibold text-[#1877F2]">
                  Tax information
                </p>
                <h3 className="text-[19px] font-bold text-[#050505] leading-snug">
                  Provide additional details relating to your services
                </h3>
                <p className="text-[12.5px] text-[#65676B] leading-relaxed">
                  The information provided will be used to determine the income that
                  constitutes U.S. source income subject to U.S. taxation.
                </p>
              </div>
              <p className="text-[13.5px] font-semibold text-[#050505]">
                Location of where services are or will be physically performed
              </p>
              <div className="space-y-2.5">
                {SERVICE_LOCATION_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => updateRecord({ serviceLocation: opt })}
                    className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 cursor-pointer transition-colors ${
                      record.serviceLocation === opt
                        ? 'border-[#1877F2] bg-[#EBF3FF]'
                        : 'border-[#D8DCE3] bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span
                      className={`w-4.5 h-4.5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        record.serviceLocation === opt
                          ? 'border-[#1877F2]'
                          : 'border-[#9CA3AF]'
                      }`}
                    >
                      {record.serviceLocation === opt && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#1877F2]" />
                      )}
                    </span>
                    <span className="text-[13.5px] font-medium text-[#050505] leading-snug">
                      {opt}
                    </span>
                  </button>
                ))}
              </div>
              <HelpToggle
                id="f2-location"
                label="What location should I enter?"
                body="If you create content and earn payouts while living outside the United States (e.g., in India or Bangladesh), choose 0% inside the United States / 100% outside the United States."
                openId={openHelpId}
                onToggle={toggleHelp}
              />
            </div>
          )}

          {/* FORM 3 — TAX RESIDENCY */}
          {step === 'form3' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-[18px] font-bold text-[#050505]">Tax Residency</h3>
                <p className="text-[13px] text-[#65676B] mt-1">
                  Verify your country of tax residence and taxpayer identification
                  number.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#050505] block">
                  Country of Tax Residence
                </label>
                <select
                  value={record.taxResidenceCountry}
                  onChange={(e) =>
                    updateRecord({ taxResidenceCountry: e.target.value })
                  }
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3 text-[14.5px] bg-white focus:outline-none focus:border-[#1877F2]"
                >
                  {ALL_TAX_COUNTRIES.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#050505] block">
                  Tax Identification Number
                </label>
                <input
                  type="text"
                  value={record.taxResidenceTin}
                  onChange={(e) =>
                    updateRecord({ taxResidenceTin: e.target.value.toUpperCase() })
                  }
                  placeholder="Enter PAN / TIN"
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] font-mono uppercase text-[#050505] focus:outline-none focus:border-[#1877F2]"
                />
              </div>
            </div>
          )}

          {/* FORM 4 — TAX CERTIFICATION */}
          {step === 'form4' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DCE7F7] bg-[#F5F9FF] p-4 space-y-2">
                <div className="flex items-center gap-2 text-[#1877F2]">
                  <FileText className="w-5 h-5" />
                  <h3 className="text-[16px] font-bold text-[#050505]">
                    Tax Certification
                  </h3>
                </div>
                <p className="text-[13px] text-[#334155] leading-relaxed">
                  Please review your entered details carefully before certifying your
                  tax profile for creator payouts on SocialX.
                </p>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-xl border border-[#D8DCE3] bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={record.certifyTrue}
                  onChange={(e) => updateRecord({ certifyTrue: e.target.checked })}
                  className="w-5 h-5 mt-0.5 accent-[#1877F2] shrink-0"
                />
                <span className="text-[14px] font-medium text-[#050505] leading-snug">
                  I certify that the information provided is true, correct, and
                  complete.
                </span>
              </label>
            </div>
          )}

          {/* FORM 5 — ELECTRONIC SIGNATURE */}
          {step === 'form5' && (
            <div className="space-y-4">
              <div>
                <p className="text-[12.5px] font-semibold text-[#1877F2]">
                  Tax information
                </p>
                <h3 className="text-[19px] font-bold text-[#050505] mt-0.5">
                  Contact us to continue
                </h3>
                <p className="text-[13px] text-[#65676B] mt-1">
                  Please confirm your consent to provide an electronic signature.
                </p>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-xl border border-[#D8DCE3] bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={record.consentElectronicSignature}
                  onChange={(e) =>
                    updateRecord({ consentElectronicSignature: e.target.checked })
                  }
                  className="w-5 h-5 mt-0.5 accent-[#1877F2] shrink-0"
                />
                <span className="text-[13.5px] font-medium text-[#050505] leading-snug">
                  I consent to provide electronic signature for the information
                  provided as per IRS Form W-8BEN.
                </span>
              </label>

              <HelpToggle
                id="f5-esign"
                label="Why should I consent to sign electronically?"
                body="By providing an electronic signature, you can complete and submit your tax information profile immediately online without mailing paper documents."
                openId={openHelpId}
                onToggle={toggleHelp}
              />

              <div className="rounded-xl border border-[#E4E6EB] bg-[#F8FAFC] p-3.5 text-[12px] text-[#475569] leading-relaxed space-y-1.5">
                <p className="font-semibold text-[#050505]">
                  Certification summary
                </p>
                <p>
                  Under penalties of perjury, I declare that I have examined the
                  information on this form and to the best of my knowledge and belief
                  it is true, correct, and complete, and that I am the beneficial owner
                  receiving payouts for my own account.
                </p>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-xl border border-[#D8DCE3] bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={record.agreeCertificationTerms}
                  onChange={(e) =>
                    updateRecord({ agreeCertificationTerms: e.target.checked })
                  }
                  className="w-5 h-5 mt-0.5 accent-[#1877F2] shrink-0"
                />
                <span className="text-[14px] font-medium text-[#050505] leading-snug">
                  I agree to the applicable certification terms.
                </span>
              </label>
            </div>
          )}

          {/* FORM 6 — SIGNATURE */}
          {step === 'form6' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-[19px] font-bold text-[#050505]">Signature</h3>
                <p className="text-[13px] text-[#65676B] mt-1 leading-relaxed">
                  I certify that I have the capacity to sign for the person identified
                  on line 1 of this form.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#050505] block">
                  Signature (Type your full name)
                </label>
                <input
                  type="text"
                  value={record.signatureName}
                  onChange={(e) => updateRecord({ signatureName: e.target.value })}
                  placeholder="Type your full legal name"
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[15px] italic text-[#050505] focus:outline-none focus:border-[#1877F2]"
                />
                <p className="text-[11.5px] text-[#65676B] leading-snug">
                  By typing my name on the given date, I acknowledge I&apos;m signing
                  the tax form under penalties of perjury.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#050505] block">
                  Date
                </label>
                <input
                  type="date"
                  value={record.submissionDate}
                  onChange={(e) => updateRecord({ submissionDate: e.target.value })}
                  className="w-full h-11 rounded-xl border border-[#D8DCE3] px-3.5 text-[14.5px] text-[#050505] focus:outline-none focus:border-[#1877F2]"
                />
                <p className="text-[11.5px] text-[#65676B]">
                  You can modify the date to a day before or after to fit your timezone.
                </p>
              </div>
            </div>
          )}

          {/* FORM 7 — TAX PROFILE REVIEW */}
          {step === 'form7' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[18px] font-bold text-[#050505]">
                  Tax Profile Review
                </h3>
                <button
                  type="button"
                  onClick={() => setShowTin((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0F2F5] text-[12px] font-semibold text-[#050505] cursor-pointer"
                >
                  {showTin ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Hide TIN
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Show TIN
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-2xl border border-[#E4E6EB] divide-y divide-[#F0F2F5] bg-white overflow-hidden">
                {[
                  {
                    label: 'Full Name',
                    value: record.fullName || displayName,
                    editStep: 'screen15' as TaxWizardStep,
                  },
                  {
                    label: 'Country / Tax Residence',
                    value: `${record.countryOfCitizenship || '—'} / ${record.taxResidenceCountry || record.taxCountry || '—'}`,
                    editStep: 'form3' as TaxWizardStep,
                  },
                  {
                    label: 'Tax Classification',
                    value: record.taxClassification,
                    editStep: 'screen12' as TaxWizardStep,
                  },
                  {
                    label: 'U.S. Residency',
                    value:
                      record.usResidentStatus === 'NotSure'
                        ? "Not sure"
                        : record.usResidentStatus,
                    editStep: 'screen12' as TaxWizardStep,
                  },
                  {
                    label: 'Intermediary Status',
                    value: record.isIntermediary,
                    editStep: 'screen13' as TaxWizardStep,
                  },
                  {
                    label: `TIN / ${record.nonUsTinType || 'PAN'}`,
                    value: displayedTin,
                    editStep: 'form1' as TaxWizardStep,
                    mono: true,
                  },
                  {
                    label: 'Service Location',
                    value: record.serviceLocation,
                    editStep: 'form2' as TaxWizardStep,
                  },
                  {
                    label: 'Signature & Date',
                    value: `${record.signatureName} · ${record.submissionDate}`,
                    editStep: 'form6' as TaxWizardStep,
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="px-3.5 py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-medium text-[#65676B]">
                        {row.label}
                      </p>
                      <p
                        className={`text-[13.5px] font-semibold text-[#050505] break-words mt-0.5 ${
                          row.mono ? 'font-mono tracking-wider' : ''
                        }`}
                      >
                        {row.value}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStep(row.editStep)}
                      className="text-[12px] font-semibold text-[#1877F2] hover:underline shrink-0 cursor-pointer pt-1"
                    >
                      Edit
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* FORM 8 — SUBMISSION */}
          {step === 'form8' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DCE7F7] bg-[#F5F9FF] p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4.5 h-4.5 text-[#1877F2]" />
                  <h3 className="text-[16px] font-bold text-[#050505]">
                    Final Review &amp; Submission
                  </h3>
                </div>
                <p className="text-[13px] text-[#334155] leading-relaxed">
                  Review your masked summary below and confirm to save your Tax
                  Information Setup on SocialX.
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E6EB] bg-white p-3.5 space-y-2 text-[13.5px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Name</span>
                  <span className="font-semibold text-[#050505]">
                    {record.fullName || displayName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Tax Country</span>
                  <span className="font-semibold text-[#050505]">
                    {record.taxResidenceCountry || record.taxCountry}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">TIN / {record.nonUsTinType || 'PAN'}</span>
                  <span className="font-mono font-semibold text-[#050505]">
                    {maskTinValue(effectiveTin)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Signature Date</span>
                  <span className="font-semibold text-[#050505]">
                    {record.submissionDate}
                  </span>
                </div>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-xl border border-[#D8DCE3] bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={finalConfirmChecked}
                  onChange={(e) => {
                    setFinalConfirmChecked(e.target.checked);
                    setErrorMsg('');
                  }}
                  className="w-5 h-5 mt-0.5 accent-[#1877F2] shrink-0"
                />
                <span className="text-[14px] font-semibold text-[#050505]">
                  Confirm that all details are correct.
                </span>
              </label>
            </div>
          )}

          {/* DONE — TAX PROFILE COMPLETE */}
          {step === 'done' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-[22px] font-bold text-[#050505]">Tax Profile</h3>
                <p className="text-[13.5px] text-[#65676B] leading-relaxed">
                  You have successfully submitted your information and your profile is
                  saved for{' '}
                  <span className="font-semibold text-[#050505]">
                    {record.fullName || displayName}
                  </span>
                  .
                </p>
              </div>

              <div className="rounded-xl bg-[#FEFCE8] border border-[#FEF08A] px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-[14px] font-bold text-[#050505]">
                  {record.taxResidenceCountry || record.taxCountry || 'India'}
                </span>
                <span className="text-[12px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" />
                  Submitted ✓
                </span>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1">
                <p className="text-[14.5px] font-bold text-emerald-700">
                  Your tax information is complete.
                </p>
                <p className="text-[12.5px] text-[#334155] leading-snug">
                  Your tax information has been validated and saved locally. No further
                  action is required at this time.
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E6EB] bg-white p-4 space-y-2.5 text-[13.5px]">
                <div className="flex items-center justify-between pb-1 border-b border-[#F0F2F5]">
                  <span className="text-[13px] font-bold text-[#050505]">
                    Your information
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTin((v) => !v)}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1877F2] cursor-pointer"
                  >
                    {showTin ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Show
                      </>
                    )}
                  </button>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Reference ID</span>
                  <span className="font-mono font-bold text-[#1877F2]">
                    {record.referenceId || 'SX-TAX-SAVED'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Full Name</span>
                  <span className="font-semibold text-[#050505]">
                    {record.fullName || displayName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">TIN / {record.nonUsTinType || 'PAN'}</span>
                  <span className="font-mono font-semibold text-[#050505]">
                    {displayedTin}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#65676B]">Submitted Date</span>
                  <span className="font-semibold text-[#050505]">
                    {record.submissionDate}
                  </span>
                </div>
              </div>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => goToStep('form7')}
                  className="text-[13.5px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                >
                  View or edit details
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
        {step !== 'screen11' && (
          <footer className="px-4 py-3 bg-white border-t border-[#E9EDF2] shrink-0">
            {step === 'done' ? (
              <button
                type="button"
                onClick={onClose}
                className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>FINISH</span>
                <Check className="w-4.5 h-4.5 stroke-[2.5]" />
              </button>
            ) : step === 'form8' ? (
              <button
                type="button"
                onClick={handleSubmitFinal}
                className="w-full h-12 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[15px] font-semibold cursor-pointer transition-colors"
              >
                Submit Tax Information
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (step === 'screen12') handleNextFromScreen12();
                  else if (step === 'screen13') handleNextFromScreen13();
                  else if (step === 'screen14') handleNextFromScreen14();
                  else if (step === 'screen15') handleNextFromScreen15();
                  else if (step === 'form1') handleNextFromForm1();
                  else if (step === 'form2') handleNextFromForm2();
                  else if (step === 'form3') handleNextFromForm3();
                  else if (step === 'form4') handleNextFromForm4();
                  else if (step === 'form5') handleNextFromForm5();
                  else if (step === 'form6') handleNextFromForm6();
                  else if (step === 'form7') goToStep('form8');
                }}
                className="w-full h-12 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>{stepIndex >= 5 ? 'NEXT' : 'Next'}</span>
                {stepIndex >= 5 && <ArrowRight className="w-4 h-4" />}
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
