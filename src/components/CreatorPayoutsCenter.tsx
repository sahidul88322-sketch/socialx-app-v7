import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  BarChart3,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  CreditCard,
  FileText,
  IdCard,
  Landmark,
  Loader2,
  Lock,
  Megaphone,
  PieChart,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  UserRoundSearch,
  Users,
  X,
} from 'lucide-react';
import type { PublicUser } from '../types/socialx';
import { auth } from '../lib/firebase';
import { fetchPublicUsers } from '../lib/socialxService';
import {
  BANK_PAYOUT_COUNTRIES,
  getSettlementCurrencyForCountry,
} from '../lib/bankPayoutCountries';
import { Avatar } from './Avatar';
import { CreatorCalendarView } from './CreatorCalendarView';
import {
  PayoutAccountSetupWizard,
  readPayoutSetupRecord,
  type PayoutAdminEntry,
  type PayoutMethodType,
  type PayoutSetupRecord,
} from './PayoutAccountSetupWizard';
import {
  TaxInformationSetupWizard,
  maskTinValue,
  readTaxSetupRecord,
  readTaxSetupSummary,
  type TaxSetupSummary,
} from './TaxInformationSetupWizard';

type CenterView =
  | 'other_tools'
  | 'payouts'
  | 'payout_settings'
  | 'payout_account_info'
  | 'account_owner_info'
  | 'payout_admins'
  | 'payout_method'
  | 'payout_method_info'
  | 'tax_info'
  | 'page_type';

export type DashboardPageType = 'creator' | 'business';

type PayoutsTab = 'overview' | 'transactions' | 'tax_forms' | 'sources';

function getDashboardTypeKey(uid: string): string {
  return `socialx_dashboard_type_${uid}`;
}

export function readDashboardType(uid: string): DashboardPageType {
  try {
    return localStorage.getItem(getDashboardTypeKey(uid)) === 'business'
      ? 'business'
      : 'creator';
  } catch {
    return 'creator';
  }
}

function writeDashboardType(uid: string, val: DashboardPageType): void {
  try {
    localStorage.setItem(getDashboardTypeKey(uid), val);
  } catch {
    // Ignore storage quota errors
  }
}

function getPaperlessKey(uid: string): string {
  return `socialx_paperless_tax_${uid}`;
}

function readPaperless(uid: string): boolean {
  try {
    const raw = localStorage.getItem(getPaperlessKey(uid));
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function writePaperless(uid: string, val: boolean): void {
  try {
    localStorage.setItem(getPaperlessKey(uid), String(val));
  } catch {
    // Ignore storage quota errors
  }
}

function savePayoutPatch(
  uid: string,
  user: PublicUser | null,
  patch: Partial<PayoutSetupRecord>
): PayoutSetupRecord {
  const existing = readPayoutSetupRecord(uid, user);
  const parts = (user?.displayName || '').trim().split(/\s+/).filter(Boolean);
  const base: PayoutSetupRecord = existing ?? {
    status: 'in_progress',
    currentStep: 'method',
    legalFirstName: parts[0] || '',
    legalMiddleName: '',
    legalLastName: parts.slice(1).join(' '),
    dateOfBirth: '',
    country: 'India',
    businessType: 'Individual',
    addressLine: '',
    city: '',
    stateProvince: '',
    postalCode: '',
    phone: '',
    email: auth.currentUser?.email || '',
    payoutMethod: 'bank',
    bankCountry: 'India',
    bankCurrency: 'INR',
    ifscCode: '',
    bankAccountNumber: '',
    paypalEmail: '',
    completedAt: null,
  };
  const merged: PayoutSetupRecord = { ...base, ...patch };
  try {
    localStorage.setItem(`socialx_payout_setup_${uid}`, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
  return merged;
}

interface CreatorPayoutsCenterProps {
  open: boolean;
  initialView?: 'other_tools' | 'payouts';
  currentUser: PublicUser | null;
  earningsBalance: number;
  onClose: () => void;
  onOpenSearch?: () => void;
  onOpenAnalytics?: () => void;
  onOpenUpload?: () => void;
  onNotify?: (msg: string) => void;
}

export function CreatorPayoutsCenter({
  open,
  initialView = 'other_tools',
  currentUser,
  earningsBalance,
  onClose,
  onOpenSearch,
  onOpenAnalytics,
  onOpenUpload,
  onNotify,
}: CreatorPayoutsCenterProps) {
  const uid = currentUser?.uid || 'guest';
  const displayName = (currentUser?.displayName || '').trim() || 'Creator';
  const authEmail = auth.currentUser?.email || '';

  const [view, setView] = useState<CenterView>(initialView);
  const [tab, setTab] = useState<PayoutsTab>('overview');
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [txFilter, setTxFilter] = useState('All');
  const [taxYear, setTaxYear] = useState('2026');
  const [paperlessOn, setPaperlessOn] = useState(true);

  const [payoutRec, setPayoutRec] = useState<PayoutSetupRecord | null>(null);
  const [taxSummary, setTaxSummary] = useState<TaxSetupSummary>(() =>
    readTaxSetupSummary(uid)
  );
  const [taxFullTin, setTaxFullTin] = useState('');

  // Payout method edit state
  const [methodChoice, setMethodChoice] = useState<PayoutMethodType>('bank');
  const [ifscInput, setIfscInput] = useState('');
  const [acctInput, setAcctInput] = useState('');
  const [paypalInput, setPaypalInput] = useState('');
  const [methodError, setMethodError] = useState('');

  // Payout account info (business info) edit state
  const [bizCountry, setBizCountry] = useState('India');
  const [bizType, setBizType] = useState('Individual');
  const [bizPhone, setBizPhone] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizPan, setBizPan] = useState('');
  const [bizVatGst, setBizVatGst] = useState('');
  const [unlockBizMeta, setUnlockBizMeta] = useState(false);
  const [unlockBizPan, setUnlockBizPan] = useState(false);
  const [showPanInfo, setShowPanInfo] = useState(false);
  const [bizError, setBizError] = useState('');

  // Account owner info edit state
  const [ownFirst, setOwnFirst] = useState('');
  const [ownMiddle, setOwnMiddle] = useState('');
  const [ownLast, setOwnLast] = useState('');
  const [ownDob, setOwnDob] = useState('');
  const [ownAddr1, setOwnAddr1] = useState('');
  const [ownAddr2, setOwnAddr2] = useState('');
  const [ownCity, setOwnCity] = useState('');
  const [ownRegion, setOwnRegion] = useState('');
  const [ownPostcode, setOwnPostcode] = useState('');
  const [ownCountry, setOwnCountry] = useState('India');
  const [unlockOwnFirst, setUnlockOwnFirst] = useState(false);
  const [unlockOwnMiddle, setUnlockOwnMiddle] = useState(false);
  const [unlockOwnLast, setUnlockOwnLast] = useState(false);
  const [unlockOwnDob, setUnlockOwnDob] = useState(false);
  const [ownError, setOwnError] = useState('');

  // Payout account admins edit state
  const [adminDraft, setAdminDraft] = useState<PayoutAdminEntry[]>([]);
  const [adminQuery, setAdminQuery] = useState('');
  const [adminSaving, setAdminSaving] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [availableUsers, setAvailableUsers] = useState<PublicUser[]>([]);

  // Dashboards / Page type state
  const [pageType, setPageType] = useState<DashboardPageType>(() =>
    readDashboardType(uid)
  );
  const [pageTypeDraft, setPageTypeDraft] =
    useState<DashboardPageType>('creator');
  const [showDashboardsSheet, setShowDashboardsSheet] = useState(false);
  const [learnMorePageType, setLearnMorePageType] =
    useState<DashboardPageType | null>(null);

  // Nested wizards & tools
  const [showCalendar, setShowCalendar] = useState(false);
  const [showPayoutWizard, setShowPayoutWizard] = useState(false);
  const [showTaxWizard, setShowTaxWizard] = useState(false);

  const refreshData = () => {
    const rec = readPayoutSetupRecord(uid, currentUser);
    setPayoutRec(rec);
    const ts = readTaxSetupSummary(uid);
    setTaxSummary(ts);
    const tRec = readTaxSetupRecord(uid, displayName);
    const loadedTin =
      tRec?.taxResidenceTin || tRec?.nonUsTinNumber || tRec?.usTinNumber || '';
    setTaxFullTin(loadedTin);
    setPaperlessOn(readPaperless(uid));
    const savedType = readDashboardType(uid);
    setPageType(savedType);
    setPageTypeDraft(savedType);
    if (rec) {
      setMethodChoice(rec.payoutMethod || 'bank');
      setIfscInput(rec.ifscCode || '');
      setAcctInput(rec.bankAccountNumber || '');
      setPaypalInput(rec.paypalEmail || '');
      setBizCountry(rec.country || 'India');
      setBizType(rec.businessType || 'Individual');
      setBizPhone(rec.phone || '');
      setBizEmail(rec.email || authEmail || '');
      setBizVatGst(rec.vatGstNumber || '');
    } else {
      setBizCountry('India');
      setBizType('Individual');
      setBizPhone('');
      setBizEmail(authEmail || '');
      setBizVatGst('');
    }
    setBizPan(loadedTin);
  };

  useEffect(() => {
    if (!open) return;
    setView(initialView);
    setTab('overview');
    setPromoDismissed(false);
    setMethodError('');
    setShowDashboardsSheet(false);
    setLearnMorePageType(null);
    setShowCalendar(false);
    setShowPayoutWizard(false);
    setShowTaxWizard(false);
    refreshData();
  }, [open, initialView, uid]);

  if (!open) return null;

  const ownerFullName =
    [
      payoutRec?.legalFirstName,
      payoutRec?.legalMiddleName,
      payoutRec?.legalLastName,
    ]
      .filter(Boolean)
      .join(' ') || displayName;

  const effectiveAdmins: PayoutAdminEntry[] =
    payoutRec?.admins && payoutRec.admins.length > 0
      ? payoutRec.admins
      : [
          {
            id: uid,
            name: displayName,
            photoURL: currentUser?.photoURL || undefined,
          },
        ];

  const contactEmail = payoutRec?.email || authEmail || '';
  const bankCountry = payoutRec?.bankCountry || payoutRec?.country || 'India';
  const bankCurrency =
    payoutRec?.bankCurrency || getSettlementCurrencyForCountry(bankCountry) || 'INR';

  const accountSuffix =
    payoutRec?.bankAccountNumber && payoutRec.bankAccountNumber.length >= 4
      ? `•••${payoutRec.bankAccountNumber.slice(-4)}`
      : '';

  const methodHeadline =
    payoutRec?.payoutMethod === 'paypal'
      ? payoutRec.paypalEmail || 'PayPal account'
      : payoutRec?.payoutMethod === 'wire'
        ? `Wire transfer ${accountSuffix}`.trim()
        : accountSuffix
          ? `Bank transfer ${accountSuffix}`
          : 'No payout method linked';

  const formattedAddress = [
    payoutRec?.addressLine,
    payoutRec?.addressLine2,
    [payoutRec?.city, payoutRec?.stateProvince, payoutRec?.postalCode]
      .filter(Boolean)
      .join(', '),
    payoutRec?.country,
  ]
    .filter(Boolean)
    .join('\n');

  const updatedDateLabel = taxSummary.submittedAt
    ? new Date(taxSummary.submittedAt).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Not submitted yet';

  function handleBack() {
    setMethodError('');
    setBizError('');
    setOwnError('');
    setAdminError('');
    setAdminQuery('');
    if (view === 'payout_method_info') {
      setView('payout_method');
      return;
    }
    if (
      view === 'payout_method' ||
      view === 'tax_info' ||
      view === 'payout_account_info' ||
      view === 'account_owner_info' ||
      view === 'payout_admins'
    ) {
      setView('payout_settings');
      return;
    }
    if (view === 'payout_settings') {
      setView('payouts');
      return;
    }
    if (view === 'page_type') {
      setLearnMorePageType(null);
      setView('other_tools');
      return;
    }
    if (view === 'payouts' && initialView === 'other_tools') {
      setView('other_tools');
      return;
    }
    onClose();
  }

  function handleSavePayoutMethod() {
    setMethodError('');
    if (methodChoice === 'paypal') {
      if (!paypalInput.trim() || !paypalInput.includes('@')) {
        setMethodError('Please enter a valid PayPal email address.');
        return;
      }
      const saved = savePayoutPatch(uid, currentUser, {
        payoutMethod: 'paypal',
        paypalEmail: paypalInput.trim(),
        status: 'in_progress',
      });
      setPayoutRec(saved);
      onNotify?.('PayPal payout method connected');
      setView('payout_method');
      return;
    }

    if (!acctInput.trim()) {
      setMethodError('Please enter your bank account number.');
      return;
    }
    if (bankCountry === 'India' && !ifscInput.trim()) {
      setMethodError('Please enter your IFSC code.');
      return;
    }
    const saved = savePayoutPatch(uid, currentUser, {
      payoutMethod: methodChoice,
      ifscCode: ifscInput.trim().toUpperCase(),
      bankAccountNumber: acctInput.replace(/\s+/g, ''),
      bankCountry,
      bankCurrency,
      status: 'in_progress',
    });
    setPayoutRec(saved);
    onNotify?.('Payout method connected');
    setView('payout_method');
  }

  function openPayoutAccountInfoEditor() {
    setBizError('');
    setShowPanInfo(false);
    setUnlockBizMeta(false);
    setUnlockBizPan(false);
    setBizCountry(payoutRec?.country || 'India');
    setBizType(payoutRec?.businessType || 'Individual');
    setBizPhone(payoutRec?.phone || '');
    setBizEmail(payoutRec?.email || authEmail || '');
    setBizPan(taxFullTin || '');
    setBizVatGst(payoutRec?.vatGstNumber || '');
    setView('payout_account_info');
  }

  function handleSavePayoutAccountInfo() {
    setBizError('');
    if (bizEmail.trim() && !bizEmail.includes('@')) {
      setBizError('Please enter a valid email address.');
      return;
    }
    const saved = savePayoutPatch(uid, currentUser, {
      country: bizCountry,
      businessType: bizType,
      phone: bizPhone.trim(),
      email: bizEmail.trim(),
      vatGstNumber: bizVatGst.trim().toUpperCase(),
      status: payoutRec?.status || 'in_progress',
    });
    setPayoutRec(saved);

    const cleanPan = bizPan.trim().toUpperCase();
    if (unlockBizPan && cleanPan) {
      const existingTax = readTaxSetupRecord(uid, displayName);
      if (existingTax) {
        try {
          localStorage.setItem(
            `socialx_tax_setup_${uid}`,
            JSON.stringify({
              ...existingTax,
              nonUsTinNumber: cleanPan,
              taxResidenceTin: cleanPan,
              taxCountry: bizCountry,
              taxResidenceCountry: bizCountry,
            })
          );
        } catch {
          // Ignore storage quota errors
        }
      }
      setTaxFullTin(cleanPan);
      setTaxSummary(readTaxSetupSummary(uid));
    }
    onNotify?.('Payout account info updated');
    setView('payout_settings');
  }

  function openAccountOwnerInfoEditor() {
    setOwnError('');
    setUnlockOwnFirst(false);
    setUnlockOwnMiddle(false);
    setUnlockOwnLast(false);
    setUnlockOwnDob(false);
    const parts = displayName.split(/\s+/).filter(Boolean);
    setOwnFirst(payoutRec?.legalFirstName || parts[0] || '');
    setOwnMiddle(payoutRec?.legalMiddleName || '');
    setOwnLast(payoutRec?.legalLastName || parts.slice(1).join(' ') || '');
    setOwnDob(payoutRec?.dateOfBirth || '');
    setOwnAddr1(payoutRec?.addressLine || '');
    setOwnAddr2(payoutRec?.addressLine2 || '');
    setOwnCity(payoutRec?.city || '');
    setOwnRegion(payoutRec?.stateProvince || '');
    setOwnPostcode(payoutRec?.postalCode || '');
    setOwnCountry(payoutRec?.country || 'India');
    setView('account_owner_info');
  }

  function handleSaveAccountOwnerInfo() {
    setOwnError('');
    if (!ownFirst.trim() || !ownLast.trim()) {
      setOwnError('Legal first name and surname are required.');
      return;
    }
    const saved = savePayoutPatch(uid, currentUser, {
      legalFirstName: ownFirst.trim(),
      legalMiddleName: ownMiddle.trim(),
      legalLastName: ownLast.trim(),
      dateOfBirth: ownDob.trim(),
      addressLine: ownAddr1.trim(),
      addressLine2: ownAddr2.trim(),
      city: ownCity.trim(),
      stateProvince: ownRegion.trim(),
      postalCode: ownPostcode.trim(),
      country: ownCountry,
      status: payoutRec?.status || 'in_progress',
    });
    setPayoutRec(saved);
    onNotify?.('Account owner info updated');
    setView('payout_settings');
  }

  function openPayoutAdminsEditor() {
    setAdminError('');
    setAdminQuery('');
    setAdminSaving(false);
    setAdminDraft(effectiveAdmins.map((a) => ({ ...a })));
    setView('payout_admins');
    if (availableUsers.length === 0) {
      fetchPublicUsers(40)
        .then((users) => {
          setAvailableUsers(users);
        })
        .catch(() => {
          // Ignore network/offline errors; user can still add admins by name
        });
    }
  }

  function handleAddAdmin(entry: PayoutAdminEntry) {
    const cleanName = entry.name.trim();
    if (!cleanName) return;
    setAdminError('');
    setAdminDraft((prev) => {
      const exists = prev.some(
        (item) =>
          item.id === entry.id ||
          item.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (exists) return prev;
      return [
        ...prev,
        {
          id: entry.id,
          name: cleanName,
          photoURL: entry.photoURL,
        },
      ];
    });
    setAdminQuery('');
  }

  function handleRemoveAdmin(id: string) {
    setAdminDraft((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item.id !== id);
    });
  }

  function handleSavePayoutAdmins() {
    setAdminError('');
    if (adminDraft.length === 0) {
      setAdminError('At least one payout account admin is required.');
      return;
    }
    setAdminSaving(true);
    window.setTimeout(() => {
      const saved = savePayoutPatch(uid, currentUser, {
        admins: adminDraft,
        status: payoutRec?.status || 'in_progress',
      });
      setPayoutRec(saved);
      setAdminSaving(false);
      onNotify?.('Payout account admins updated');
      setView('payout_settings');
    }, 350);
  }

  const trimmedAdminQuery = adminQuery.trim().toLowerCase();
  const adminSuggestions = trimmedAdminQuery
    ? availableUsers
        .filter((u) => {
          const nm = (u.displayName || '').trim();
          if (!nm) return false;
          if (!nm.toLowerCase().includes(trimmedAdminQuery)) return false;
          return !adminDraft.some(
            (a) =>
              a.id === u.uid || a.name.toLowerCase() === nm.toLowerCase()
          );
        })
        .slice(0, 5)
    : [];
  const canAddCustomAdmin =
    trimmedAdminQuery.length > 0 &&
    !adminDraft.some((a) => a.name.toLowerCase() === trimmedAdminQuery) &&
    !adminSuggestions.some(
      (u) => (u.displayName || '').trim().toLowerCase() === trimmedAdminQuery
    );

  function handleOpenPageType() {
    setShowDashboardsSheet(false);
    setLearnMorePageType(null);
    setPageTypeDraft(pageType);
    setView('page_type');
  }

  function handleConfirmPageType() {
    if (pageTypeDraft === pageType) return;
    writeDashboardType(uid, pageTypeDraft);
    setPageType(pageTypeDraft);
    setLearnMorePageType(null);
    onNotify?.(
      pageTypeDraft === 'business'
        ? 'Switched to Business Dashboard'
        : 'Switched to Creator Dashboard'
    );
    setView('other_tools');
  }

  const headerTitle =
    view === 'other_tools'
      ? pageType === 'business'
        ? 'Business Dashboard'
        : 'Creator Dashboard'
      : view === 'page_type'
        ? ''
        : view === 'payouts'
          ? 'Payouts'
          : view === 'payout_settings'
            ? 'Payout settings'
            : view === 'payout_account_info'
              ? 'Payout account info'
              : view === 'account_owner_info'
                ? 'Account owner info'
                : view === 'payout_admins'
                  ? 'Update payout account'
                  : view === 'payout_method'
                    ? 'Payout method'
                    : view === 'payout_method_info'
                      ? 'Payout method info'
                      : 'Tax information';

  const PromoCard = !promoDismissed ? (
    <div className="rounded-2xl border border-[#E4E6EB] bg-white p-4 shadow-[0_1px_4px_rgba(0,0,0,0.05)] space-y-3">
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF7A18] via-[#E1306C] to-[#1877F2] text-white flex items-center justify-center shrink-0">
          <Sparkles className="w-4.5 h-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15.5px] font-bold text-[#050505] leading-snug">
            Grow your audience with tools
          </p>
          <p className="text-[13px] text-[#65676B] leading-snug mt-0.5">
            Create reels and build your creator community on SocialX.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPromoDismissed(true)}
          aria-label="Dismiss"
          className="w-8 h-8 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          if (onOpenUpload) {
            onClose();
            onOpenUpload();
          } else {
            onNotify?.('Creator promotion tools ready');
          }
        }}
        className="w-full h-10 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-[14.5px] font-semibold cursor-pointer transition-colors"
      >
        Try it now
      </button>
    </div>
  ) : null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={headerTitle}
    >
      {/* Top Bar */}
      <header
        className={`bg-white shrink-0 ${
          view === 'page_type' ? '' : 'border-b border-[#F0F2F5]'
        }`}
      >
        <div className="max-w-2xl mx-auto h-14 px-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <div className="min-w-0 flex-1 text-center">
            {headerTitle && (
              <h1 className="text-[18px] font-bold text-[#050505] tracking-tight truncate leading-tight">
                {headerTitle}
              </h1>
            )}
            {view === 'other_tools' && (
              <p className="text-[12px] text-[#65676B] leading-none mt-0.5">
                Other tools
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {view === 'payouts' && (
              <button
                type="button"
                onClick={() => setView('payout_settings')}
                aria-label="Payout settings"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
              >
                <Settings className="w-5.5 h-5.5" />
              </button>
            )}
            {view !== 'other_tools' && view !== 'page_type' ? (
              <div className="relative">
                <Avatar
                  src={currentUser?.photoURL}
                  name={displayName}
                  size="sm"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white border border-[#E4E6EB] flex items-center justify-center text-[#050505]">
                  <ChevronDown className="w-2.5 h-2.5 stroke-[2.5]" />
                </span>
              </div>
            ) : (
              <div className="w-9" />
            )}
          </div>
        </div>

        {/* Payouts Sub-Navigation Tabs */}
        {view === 'payouts' && (
          <div className="max-w-2xl mx-auto px-3 pb-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {[
              { key: 'overview' as PayoutsTab, label: 'Overview' },
              { key: 'transactions' as PayoutsTab, label: 'Transactions' },
              { key: 'tax_forms' as PayoutsTab, label: 'Tax forms' },
              { key: 'sources' as PayoutsTab, label: 'Earnings sources' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`h-8.5 px-4 rounded-full text-[13.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  tab === item.key
                    ? 'bg-[#E7F3FF] text-[#0866FF]'
                    : 'bg-transparent hover:bg-[#F0F2F5] text-[#050505]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Scrollable Body */}
      <main className="flex-1 overflow-y-auto bg-white">
        <div className="max-w-2xl mx-auto px-4 py-4 pb-12 space-y-4">
          {/* ==================== OTHER TOOLS MENU ==================== */}
          {view === 'other_tools' && (
            <div className="divide-y divide-[#F0F2F5]">
              {[
                {
                  id: 'dashboards',
                  icon: BarChart3,
                  title: 'Dashboards',
                  subtitle: 'Choose which dashboard version is best for your needs.',
                  onClick: () => setShowDashboardsSheet(true),
                },
                {
                  id: 'audience-manager',
                  icon: Users,
                  title: 'Audience Manager',
                  subtitle:
                    'Learn more about your audience and create a sign-up list for messaging and rewards.',
                  onClick: () => onNotify?.('Audience Manager summary coming soon'),
                },
                {
                  id: 'audience-explorer',
                  icon: UserRoundSearch,
                  title: 'Audience explorer',
                  subtitle:
                    "Explore your wider audience's interests, including topics, content and creators.",
                  onClick: () => {
                    if (onOpenSearch) {
                      onClose();
                      onOpenSearch();
                    } else {
                      onNotify?.('Audience explorer ready');
                    }
                  },
                },
                {
                  id: 'business-suite',
                  icon: PieChart,
                  title: 'Business Suite',
                  subtitle: 'Manage your SocialX creator presence in one place.',
                  onClick: () => onClose(),
                },
                {
                  id: 'support-home',
                  icon: ShieldCheck,
                  title: 'Business Support Home',
                  subtitle:
                    'Update your payment information, manage ads and find help for your business.',
                  onClick: () => setView('payout_settings'),
                },
                {
                  id: 'ad-centre',
                  icon: Megaphone,
                  title: 'Ad Centre',
                  subtitle: 'Create ads and manage campaigns.',
                  onClick: () => onNotify?.('Ad Centre is not active yet'),
                },
                {
                  id: 'payouts',
                  icon: Landmark,
                  title: 'Payouts',
                  subtitle: 'Get an overview of your earnings and transactions.',
                  onClick: () => setView('payouts'),
                },
                {
                  id: 'calendar',
                  icon: Calendar,
                  title: 'Calendar',
                  subtitle:
                    'See all of your posts, sorted by the date that they were posted or are scheduled.',
                  onClick: () => setShowCalendar(true),
                },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={row.onClick}
                    className="w-full py-3.5 px-1 flex items-center gap-3.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    <Icon className="w-6 h-6 text-[#050505] stroke-[1.85] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[16px] font-semibold text-[#050505] leading-snug">
                        {row.title}
                      </p>
                      <p className="text-[13.5px] text-[#65676B] leading-snug mt-0.5">
                        {row.subtitle}
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
                  </button>
                );
              })}
            </div>
          )}

          {/* ==================== PAYOUTS -> OVERVIEW ==================== */}
          {view === 'payouts' && tab === 'overview' && (
            <div className="space-y-4">
              {PromoCard}

              <div className="rounded-2xl border border-[#E4E6EB] bg-white p-4 shadow-[0_1px_4px_rgba(0,0,0,0.04)] space-y-2">
                <div className="flex items-center gap-1.5">
                  <p className="text-[17px] font-bold text-[#050505]">On the way</p>
                  <AlertCircle className="w-4 h-4 text-[#050505]" />
                </div>
                <p className="text-[28px] font-extrabold text-[#050505] leading-tight tabular-nums">
                  {earningsBalance > 0
                    ? `$${earningsBalance.toFixed(2)}`
                    : '$--.--'}
                </p>
                <p className="text-[13.5px] text-[#65676B]">
                  Minimum earnings $25.00 is required.
                </p>
              </div>
            </div>
          )}

          {/* ==================== PAYOUTS -> TRANSACTIONS ==================== */}
          {view === 'payouts' && tab === 'transactions' && (
            <div className="space-y-4">
              {PromoCard}

              <div className="relative inline-block">
                <select
                  value={txFilter}
                  onChange={(e) => setTxFilter(e.target.value)}
                  className="appearance-none bg-transparent pr-6 py-1 text-[16px] font-bold text-[#050505] cursor-pointer focus:outline-none"
                >
                  <option value="All">All</option>
                  <option value="Payouts">Payouts</option>
                  <option value="Earnings">Earnings</option>
                  <option value="Holds">Holds</option>
                </select>
                <ChevronDown className="w-4 h-4 text-[#050505] absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="py-12 flex flex-col items-center text-center space-y-3">
                <div className="relative w-20 h-14 rounded-xl bg-gradient-to-br from-[#60A5FA] to-[#2563EB] flex items-center justify-center shadow-sm">
                  <Banknote className="w-9 h-9 text-white/95" />
                  <span className="absolute w-24 h-0.5 bg-[#050505] -rotate-45 rounded-full" />
                </div>
                <p className="text-[19px] font-bold text-[#050505]">
                  No transactions yet
                </p>
                <p className="text-[14px] text-[#65676B] max-w-[280px] leading-snug">
                  Your payouts and earnings will appear here once you start getting
                  paid.
                </p>
              </div>
            </div>
          )}

          {/* ==================== PAYOUTS -> TAX FORMS ==================== */}
          {view === 'payouts' && tab === 'tax_forms' && (
            <div className="space-y-5">
              <div className="relative inline-block">
                <select
                  value={taxYear}
                  onChange={(e) => setTaxYear(e.target.value)}
                  className="appearance-none bg-transparent pr-6 py-1 text-[19px] font-bold text-[#050505] cursor-pointer focus:outline-none"
                >
                  <option value="2026">2026</option>
                  <option value="2025">2025</option>
                  <option value="2024">2024</option>
                </select>
                <ChevronDown className="w-4.5 h-4.5 text-[#050505] absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {taxSummary.status === 'submitted' && taxYear === '2026' ? (
                <button
                  type="button"
                  onClick={() => setView('tax_info')}
                  className="w-full rounded-2xl border border-[#E4E6EB] bg-white p-3.5 flex items-center gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-full bg-[#F0F2F5] flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5 text-[#050505]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15.5px] font-semibold text-[#050505]">
                      W8 for services
                    </p>
                    <p className="text-[13px] text-emerald-700 font-medium">
                      Submitted · {updatedDateLabel}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#65676B]" />
                </button>
              ) : (
                <p className="text-[15px] text-[#050505] pb-2 border-b border-[#E4E6EB]">
                  No forms available.
                </p>
              )}

              <div className="space-y-2.5 pt-1">
                <h2 className="text-[19px] font-bold text-[#050505]">
                  Paperless setting
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    const next = !paperlessOn;
                    setPaperlessOn(next);
                    writePaperless(uid, next);
                    onNotify?.(
                      next ? 'Paperless delivery turned on' : 'Paperless delivery turned off'
                    );
                  }}
                  className="w-full flex items-start justify-between gap-3 text-left py-2 cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-[16px] font-semibold text-[#050505]">
                      Paperless delivery
                    </p>
                    <p className="text-[13.5px] text-[#65676B] leading-snug">
                      If you choose paperless delivery, we&apos;ll send an email to{' '}
                      <span className="font-semibold text-[#050505]">
                        {contactEmail || 'your registered email'}
                      </span>{' '}
                      when your tax forms are available.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[14.5px] font-medium text-[#65676B] shrink-0 pt-0.5">
                    <span>{paperlessOn ? 'On' : 'Off'}</span>
                    <ChevronRight className="w-4.5 h-4.5" />
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ==================== PAYOUTS -> EARNINGS SOURCES ==================== */}
          {view === 'payouts' && tab === 'sources' && (
            <div className="space-y-3 pt-1">
              <h2 className="text-[18px] font-bold text-[#050505]">
                Linked earning sources
              </h2>
              <div className="py-3 flex items-center gap-3 border-b border-[#F0F2F5]">
                <Star className="w-6.5 h-6.5 text-[#050505] stroke-[1.7] shrink-0" />
                <div>
                  <p className="text-[15.5px] font-semibold text-[#050505]">
                    {displayName}
                  </p>
                  <p className="text-[13.5px] text-[#65676B]">
                    SocialX Stars (web)
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ==================== PAYOUT SETTINGS ==================== */}
          {view === 'payout_settings' && (
            <div className="space-y-5">
              {PromoCard}

              {/* Payout method row */}
              <section className="space-y-2">
                <h2 className="text-[18px] font-bold text-[#050505]">
                  Payout method
                </h2>
                <button
                  type="button"
                  onClick={() => setView('payout_method')}
                  className="w-full py-2 flex items-center gap-3 text-left hover:bg-[#F8FAFC] rounded-xl cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-full bg-[#F0F2F5] flex items-center justify-center shrink-0">
                    <Landmark className="w-5.5 h-5.5 text-[#050505]" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[16px] font-semibold text-[#050505] truncate">
                      {ownerFullName}
                    </p>
                    <p className="text-[13.5px] text-[#65676B] truncate">
                      {methodHeadline}
                    </p>
                    <p className="text-[13px] text-[#65676B]">1 earning source</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
                </button>
              </section>

              {/* Tax info row */}
              <section className="space-y-2 pt-3 border-t border-[#E4E6EB]">
                <h2 className="text-[18px] font-bold text-[#050505]">Tax info</h2>
                <button
                  type="button"
                  onClick={() => setView('tax_info')}
                  className="w-full py-2 flex items-center gap-3 text-left hover:bg-[#F8FAFC] rounded-xl cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-full bg-[#F0F2F5] flex items-center justify-center shrink-0">
                    <FileText className="w-5.5 h-5.5 text-[#050505]" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[16px] font-semibold text-[#050505]">
                      W8 for services
                    </p>
                    <p className="text-[13.5px] text-[#65676B]">
                      <span
                        className={
                          taxSummary.status === 'submitted'
                            ? 'text-emerald-600 font-semibold'
                            : 'text-amber-600 font-semibold'
                        }
                      >
                        {taxSummary.status === 'submitted'
                          ? 'Verified'
                          : taxSummary.status === 'draft'
                            ? 'In progress'
                            : 'Not started'}
                      </span>{' '}
                      · Updated on {updatedDateLabel}
                    </p>
                    <p className="text-[13px] text-[#65676B]">1 earning source</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#65676B] shrink-0" />
                </button>
              </section>

              {/* Payout account info */}
              <section className="space-y-3 pt-3 border-t border-[#E4E6EB]">
                <h2 className="text-[18px] font-bold text-[#050505]">
                  Payout account info
                </h2>
                <div className="space-y-3 text-[15px]">
                  <div>
                    <p className="font-semibold text-[#050505]">Country</p>
                    <p className="text-[#65676B]">{payoutRec?.country || 'Not provided'}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#050505]">Business type</p>
                    <p className="text-[#65676B]">
                      {payoutRec?.businessType || 'Individual'}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#050505]">
                      Business phone number
                    </p>
                    <p className="text-[#65676B]">
                      {payoutRec?.phone || 'Not provided'}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#050505]">Email address</p>
                    <p className="text-[#65676B]">
                      {contactEmail || 'Not provided'}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#050505]">
                      Tax identification number (TIN)
                    </p>
                    <p className="text-[#65676B] font-mono">
                      {taxFullTin ? maskTinValue(taxFullTin) : 'Not provided'}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#050505]">
                      VAT/GST registration number
                    </p>
                    <p className="text-[#65676B]">
                      {payoutRec?.vatGstNumber || 'Not provided'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openPayoutAccountInfoEditor}
                  className="w-full h-11 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-[15px] font-semibold cursor-pointer transition-colors"
                >
                  Update
                </button>
              </section>

              {/* Payout account owner */}
              <section className="space-y-3 pt-3 border-t border-[#E4E6EB]">
                <h2 className="text-[18px] font-bold text-[#050505]">
                  Payout account owner
                </h2>
                <div className="space-y-3 text-[15px]">
                  <div>
                    <p className="font-semibold text-[#050505]">Full name</p>
                    <p className="text-[#65676B]">{ownerFullName}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#050505]">
                      Owner date of birth
                    </p>
                    <p className="text-[#65676B]">
                      {payoutRec?.dateOfBirth || 'Not provided'}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#050505]">Address</p>
                    <p className="text-[#65676B] whitespace-pre-line">
                      {formattedAddress || 'Not provided'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openAccountOwnerInfoEditor}
                  className="w-full h-11 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-[15px] font-semibold cursor-pointer transition-colors"
                >
                  Update
                </button>
              </section>

              {/* Payout account admins */}
              <section className="space-y-3 pt-3 border-t border-[#E4E6EB]">
                <h2 className="text-[18px] font-bold text-[#050505]">
                  Payout account admins
                </h2>
                <div className="space-y-2.5 py-1">
                  {effectiveAdmins.map((admin) => (
                    <div key={admin.id} className="flex items-center gap-3">
                      <Avatar
                        src={admin.photoURL}
                        name={admin.name}
                        size="sm"
                      />
                      <span className="text-[15.5px] font-semibold text-[#050505]">
                        {admin.name}
                      </span>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={openPayoutAdminsEditor}
                  className="w-full h-11 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-[15px] font-semibold cursor-pointer transition-colors"
                >
                  Update
                </button>
              </section>
            </div>
          )}

          {/* ==================== PAYOUT METHOD ==================== */}
          {view === 'payout_method' && (
            <div className="space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-[#E4E6EB]">
                <span className="w-11 h-11 rounded-full bg-[#F0F2F5] flex items-center justify-center shrink-0">
                  <Landmark className="w-5.5 h-5.5 text-[#050505]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-semibold text-[#050505] truncate">
                    {ownerFullName}
                  </p>
                  <p className="text-[13.5px] text-[#65676B] truncate">
                    {methodHeadline}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('payout_method_info')}
                  className="h-9 px-4 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[14px] font-semibold text-[#050505] cursor-pointer shrink-0"
                >
                  Update
                </button>
              </div>

              <div className="space-y-3">
                <h2 className="text-[18px] font-bold text-[#050505]">
                  Linked earning sources
                </h2>
                <div className="flex items-center gap-3">
                  <Star className="w-6.5 h-6.5 text-[#050505] stroke-[1.7] shrink-0" />
                  <div>
                    <p className="text-[15.5px] font-semibold text-[#050505]">
                      {displayName}
                    </p>
                    <p className="text-[13.5px] text-[#65676B]">
                      SocialX Stars (web)
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== PAYOUT ACCOUNT INFO (BUSINESS INFO) ==================== */}
          {view === 'payout_account_info' && (
            <div className="space-y-4">
              <div className="text-center space-y-2 pb-1">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#0866FF] text-white flex items-center justify-center">
                  <IdCard className="w-7 h-7" />
                </div>
                <h2 className="text-[22px] font-bold text-[#050505] leading-tight">
                  Enter your business info
                </h2>
                <p className="text-[13px] text-[#65676B] leading-relaxed">
                  Tell us about your business. This info will be used to set up your
                  profile and report your taxes. When info can&apos;t be updated here
                  and you need to make changes,{' '}
                  <button
                    type="button"
                    onClick={() =>
                      onNotify?.('Payout support is available in Help & Support')
                    }
                    className="text-[#0866FF] font-medium hover:underline cursor-pointer"
                  >
                    contact payout support
                  </button>
                  .
                </p>
              </div>

              <div className="space-y-3">
                {/* Country (locked until Edit) */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Country
                  </label>
                  <select
                    value={bizCountry}
                    disabled={!unlockBizMeta}
                    onChange={(e) => setBizCountry(e.target.value)}
                    className={`w-full h-12 rounded-xl border px-3.5 text-[15px] focus:outline-none ${
                      unlockBizMeta
                        ? 'border-[#CED0D4] bg-white text-[#050505] focus:border-[#0866FF]'
                        : 'border-[#E4E6EB] bg-[#F5F6F7] text-[#8A8D91] cursor-not-allowed'
                    }`}
                  >
                    {Array.from(
                      new Set(['India', ...BANK_PAYOUT_COUNTRIES.map((c) => c.name)])
                    )
                      .sort((a, b) => a.localeCompare(b))
                      .map((country) => (
                        <option key={country} value={country}>
                          {country}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Business type (locked until Edit) */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Business type
                  </label>
                  <select
                    value={bizType}
                    disabled={!unlockBizMeta}
                    onChange={(e) => setBizType(e.target.value)}
                    className={`w-full h-12 rounded-xl border px-3.5 text-[15px] focus:outline-none ${
                      unlockBizMeta
                        ? 'border-[#CED0D4] bg-white text-[#050505] focus:border-[#0866FF]'
                        : 'border-[#E4E6EB] bg-[#F5F6F7] text-[#8A8D91] cursor-not-allowed'
                    }`}
                  >
                    <option value="Individual">
                      Individual/sole proprietor/single-member
                    </option>
                    <option value="Sole proprietorship">Sole proprietorship</option>
                    <option value="Partnership">Partnership</option>
                    <option value="LLC / Private Limited">LLC / Private Limited</option>
                    <option value="Non profit">Non profit</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setUnlockBizMeta((v) => !v)}
                    className="mt-1 text-[13px] font-semibold text-[#0866FF] hover:underline cursor-pointer"
                  >
                    {unlockBizMeta ? 'Lock' : 'Edit'}
                  </button>
                </div>

                {/* Phone number */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Phone number
                  </label>
                  <input
                    type="tel"
                    value={bizPhone}
                    onChange={(e) => setBizPhone(e.target.value)}
                    placeholder="Enter phone number"
                    className="w-full h-12 rounded-xl border border-[#CED0D4] px-3.5 text-[15px] text-[#050505] focus:outline-none focus:border-[#0866FF]"
                  />
                </div>

                {/* Email address */}
                <div>
                  <label className="text-[12px] text-[#0866FF] font-medium block mb-1">
                    Email address
                  </label>
                  <input
                    type="email"
                    value={bizEmail}
                    onChange={(e) => setBizEmail(e.target.value)}
                    placeholder="Enter email address"
                    className="w-full h-12 rounded-xl border-2 border-[#0866FF] px-3.5 text-[15px] text-[#050505] focus:outline-none"
                  />
                  <p className="text-[12px] text-[#65676B] mt-1">
                    Your payout notifications will be sent here.
                  </p>
                </div>

                {/* Permanent account number (PAN) */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Permanent account number (PAN)
                  </label>
                  <input
                    type="text"
                    value={
                      unlockBizPan
                        ? bizPan
                        : bizPan
                          ? maskTinValue(bizPan)
                          : 'Not provided'
                    }
                    disabled={!unlockBizPan}
                    onChange={(e) => setBizPan(e.target.value.toUpperCase())}
                    placeholder="e.g. ABCDE1234F"
                    className={`w-full h-12 rounded-xl border px-3.5 text-[15px] font-mono uppercase focus:outline-none ${
                      unlockBizPan
                        ? 'border-[#CED0D4] bg-white text-[#050505] focus:border-[#0866FF]'
                        : 'border-[#E4E6EB] bg-[#F5F6F7] text-[#8A8D91] cursor-not-allowed'
                    }`}
                  />
                  <p className="text-[12px] text-[#65676B] mt-1.5 leading-snug">
                    <button
                      type="button"
                      onClick={() => setUnlockBizPan((v) => !v)}
                      className="text-[#0866FF] font-semibold hover:underline cursor-pointer mr-1"
                    >
                      {unlockBizPan ? 'Lock' : 'Edit'}
                    </button>
                    · Please provide the PAN that you use for reporting income.{' '}
                    <button
                      type="button"
                      onClick={() => setShowPanInfo((v) => !v)}
                      className="text-[#0866FF] font-medium hover:underline cursor-pointer"
                    >
                      Learn more about why you need to provide a PAN.
                    </button>
                  </p>
                  {showPanInfo && (
                    <div className="mt-2 rounded-xl border border-[#DCE7F7] bg-[#F5F9FF] px-3 py-2 text-[12px] text-[#334155] leading-relaxed">
                      Your Permanent Account Number (PAN) verifies your tax identity
                      for creator payouts and ensures accurate tax reporting.
                    </div>
                  )}
                </div>

                {/* VAT/GST registration number */}
                <div>
                  <label className="text-[12px] text-[#0866FF] font-medium block mb-1">
                    VAT/GST registration number (if applicable)
                  </label>
                  <input
                    type="text"
                    value={bizVatGst}
                    onChange={(e) => setBizVatGst(e.target.value.toUpperCase())}
                    placeholder="Optional"
                    className="w-full h-12 rounded-xl border-2 border-[#0866FF] px-3.5 text-[15px] uppercase text-[#050505] focus:outline-none"
                  />
                  <p className="text-[12px] text-[#65676B] mt-1.5 leading-snug">
                    If you&apos;re registered for VAT/GST, please enter your VAT/GST
                    number. If you aren&apos;t registered for VAT/GST, leave this
                    field blank.
                  </p>
                </div>
              </div>

              {bizError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                  {bizError}
                </div>
              )}
            </div>
          )}

          {/* ==================== ACCOUNT OWNER INFO ==================== */}
          {view === 'account_owner_info' && (
            <div className="space-y-4">
              <div className="text-center space-y-2 pb-1">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#0866FF] text-white flex items-center justify-center">
                  <IdCard className="w-7 h-7" />
                </div>
                <h2 className="text-[22px] font-bold text-[#050505] leading-tight">
                  Enter your info
                </h2>
                <p className="text-[13px] text-[#65676B] leading-relaxed">
                  Tell us about yourself. This info will be used to set up your
                  profile and to report your taxes. When info can&apos;t be updated
                  here and you need to make changes,{' '}
                  <button
                    type="button"
                    onClick={() =>
                      onNotify?.('Payout support is available in Help & Support')
                    }
                    className="text-[#0866FF] font-medium hover:underline cursor-pointer"
                  >
                    contact payout support
                  </button>
                  .
                </p>
              </div>

              <div className="space-y-3">
                {/* Legal first name */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Legal first name
                  </label>
                  <input
                    type="text"
                    value={ownFirst}
                    disabled={!unlockOwnFirst}
                    onChange={(e) => setOwnFirst(e.target.value)}
                    placeholder="Enter legal first name"
                    className={`w-full h-12 rounded-xl border px-3.5 text-[15px] focus:outline-none ${
                      unlockOwnFirst
                        ? 'border-[#CED0D4] bg-white text-[#050505] focus:border-[#0866FF]'
                        : 'border-[#E4E6EB] bg-[#F5F6F7] text-[#8A8D91] cursor-not-allowed'
                    }`}
                  />
                  <div className="mt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => setUnlockOwnFirst((v) => !v)}
                      className="text-[13px] font-semibold text-[#0866FF] hover:underline cursor-pointer"
                    >
                      {unlockOwnFirst ? 'Lock' : 'Edit'}
                    </button>
                    <p className="text-[12px] text-[#65676B] leading-snug">
                      Type the legal name as it appears on the tax documents. Only
                      use Roman letters (a-z, A-Z) and special characters.
                    </p>
                  </div>
                </div>

                {/* Legal middle name (if applicable) */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Legal middle name (if applicable)
                  </label>
                  <input
                    type="text"
                    value={ownMiddle}
                    disabled={!unlockOwnMiddle}
                    onChange={(e) => setOwnMiddle(e.target.value)}
                    placeholder={unlockOwnMiddle ? 'Optional' : ''}
                    className={`w-full h-12 rounded-xl border px-3.5 text-[15px] focus:outline-none ${
                      unlockOwnMiddle
                        ? 'border-[#CED0D4] bg-white text-[#050505] focus:border-[#0866FF]'
                        : 'border-[#E4E6EB] bg-[#F5F6F7] text-[#8A8D91] cursor-not-allowed'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setUnlockOwnMiddle((v) => !v)}
                    className="mt-1 text-[13px] font-semibold text-[#0866FF] hover:underline cursor-pointer"
                  >
                    {unlockOwnMiddle ? 'Lock' : 'Edit'}
                  </button>
                </div>

                {/* Legal surname */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Legal surname
                  </label>
                  <input
                    type="text"
                    value={ownLast}
                    disabled={!unlockOwnLast}
                    onChange={(e) => setOwnLast(e.target.value)}
                    placeholder="Enter legal surname"
                    className={`w-full h-12 rounded-xl border px-3.5 text-[15px] focus:outline-none ${
                      unlockOwnLast
                        ? 'border-[#CED0D4] bg-white text-[#050505] focus:border-[#0866FF]'
                        : 'border-[#E4E6EB] bg-[#F5F6F7] text-[#8A8D91] cursor-not-allowed'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setUnlockOwnLast((v) => !v)}
                    className="mt-1 text-[13px] font-semibold text-[#0866FF] hover:underline cursor-pointer"
                  >
                    {unlockOwnLast ? 'Lock' : 'Edit'}
                  </button>
                </div>

                {/* Date of birth */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Date of birth
                  </label>
                  <input
                    type="date"
                    value={ownDob}
                    disabled={!unlockOwnDob}
                    onChange={(e) => setOwnDob(e.target.value)}
                    className={`w-full h-12 rounded-xl border px-3.5 text-[15px] focus:outline-none ${
                      unlockOwnDob
                        ? 'border-[#CED0D4] bg-white text-[#050505] focus:border-[#0866FF]'
                        : 'border-[#E4E6EB] bg-[#F5F6F7] text-[#8A8D91] cursor-not-allowed'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setUnlockOwnDob((v) => !v)}
                    className="mt-1 text-[13px] font-semibold text-[#0866FF] hover:underline cursor-pointer"
                  >
                    {unlockOwnDob ? 'Lock' : 'Edit'}
                  </button>
                </div>

                {/* Primary address */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Primary address
                  </label>
                  <input
                    type="text"
                    value={ownAddr1}
                    onChange={(e) => setOwnAddr1(e.target.value)}
                    placeholder="Street address"
                    className="w-full h-12 rounded-xl border border-[#CED0D4] bg-white px-3.5 text-[15px] text-[#050505] focus:outline-none focus:border-[#0866FF]"
                  />
                  <p className="text-[12px] text-[#65676B] mt-1 leading-snug">
                    We will send tax documents to this address. Only use Roman
                    letters (a-z, A-Z), numbers (0-9) and special characters.
                  </p>
                </div>

                {/* Home address street 2 */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Home address street 2
                  </label>
                  <input
                    type="text"
                    value={ownAddr2}
                    onChange={(e) => setOwnAddr2(e.target.value)}
                    placeholder="Optional"
                    className="w-full h-12 rounded-xl border border-[#CED0D4] bg-white px-3.5 text-[15px] text-[#050505] focus:outline-none focus:border-[#0866FF]"
                  />
                </div>

                {/* Town/city */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Town/city
                  </label>
                  <input
                    type="text"
                    value={ownCity}
                    onChange={(e) => setOwnCity(e.target.value)}
                    placeholder="Enter town or city"
                    className="w-full h-12 rounded-xl border border-[#CED0D4] bg-white px-3.5 text-[15px] text-[#050505] focus:outline-none focus:border-[#0866FF]"
                  />
                </div>

                {/* County/region */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    County/region
                  </label>
                  <input
                    type="text"
                    value={ownRegion}
                    onChange={(e) => setOwnRegion(e.target.value)}
                    placeholder="Enter state, county or region"
                    className="w-full h-12 rounded-xl border border-[#CED0D4] bg-white px-3.5 text-[15px] text-[#050505] focus:outline-none focus:border-[#0866FF]"
                  />
                </div>

                {/* Postcode */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Postcode
                  </label>
                  <input
                    type="text"
                    value={ownPostcode}
                    onChange={(e) => setOwnPostcode(e.target.value)}
                    placeholder="Enter postcode"
                    className="w-full h-12 rounded-xl border border-[#CED0D4] bg-white px-3.5 text-[15px] text-[#050505] focus:outline-none focus:border-[#0866FF]"
                  />
                </div>

                {/* Country (locked) */}
                <div>
                  <label className="text-[12px] text-[#65676B] block mb-1">
                    Country
                  </label>
                  <select
                    value={ownCountry}
                    disabled
                    onChange={(e) => setOwnCountry(e.target.value)}
                    className="w-full h-12 rounded-xl border border-[#E4E6EB] bg-[#F5F6F7] px-3.5 text-[15px] text-[#8A8D91] cursor-not-allowed focus:outline-none"
                  >
                    {Array.from(
                      new Set(['India', ...BANK_PAYOUT_COUNTRIES.map((c) => c.name)])
                    )
                      .sort((a, b) => a.localeCompare(b))
                      .map((country) => (
                        <option key={country} value={country}>
                          {country}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {ownError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                  {ownError}
                </div>
              )}
            </div>
          )}

          {/* ==================== UPDATE ADMINS ==================== */}
          {view === 'payout_admins' && (
            <div className="space-y-4">
              <div className="text-center space-y-2 pb-1">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#0866FF] text-white flex items-center justify-center">
                  <FileText className="w-7 h-7" />
                </div>
                <h2 className="text-[22px] font-bold text-[#050505] leading-tight">
                  Update admins
                </h2>
              </div>

              <div className="space-y-1.5">
                <p className="text-[16px] font-medium text-[#050505]">
                  Update admins
                </p>
                <p className="text-[14px] text-[#050505] leading-snug">
                  Admins have permission to view and edit your payout account.
                  They can also add and remove other admins.
                </p>
              </div>

              <div className="space-y-2">
                <div className="rounded-xl border border-[#CED0D4] bg-white px-3.5 py-3 space-y-2.5 focus-within:border-[#0866FF]">
                  <p className="text-[13px] font-medium text-[#050505]">
                    Admin
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {adminDraft.map((admin) => (
                      <span
                        key={admin.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E7F3FF] px-3 py-1.5 text-[15px] font-medium text-[#050505]"
                      >
                        <span>{admin.name}</span>
                        {adminDraft.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remove ${admin.name}`}
                            onClick={() => handleRemoveAdmin(admin.id)}
                            className="text-[#0866FF] hover:text-[#0657D8] cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={adminQuery}
                    onChange={(e) => setAdminQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && adminQuery.trim()) {
                        e.preventDefault();
                        const exact = adminSuggestions.find(
                          (u) =>
                            (u.displayName || '').trim().toLowerCase() ===
                            trimmedAdminQuery
                        );
                        if (exact) {
                          handleAddAdmin({
                            id: exact.uid,
                            name: (exact.displayName || '').trim(),
                            photoURL: exact.photoURL || undefined,
                          });
                        } else if (canAddCustomAdmin) {
                          handleAddAdmin({
                            id: `admin_${Date.now()}`,
                            name: adminQuery.trim(),
                          });
                        }
                      }
                    }}
                    placeholder="Enter names"
                    className="w-full h-9 text-[15px] text-[#050505] placeholder:text-[#65676B] bg-transparent focus:outline-none"
                  />
                </div>

                {(adminSuggestions.length > 0 || canAddCustomAdmin) && (
                  <div className="rounded-xl border border-[#E4E6EB] bg-white shadow-[0_4px_12px_rgba(0,0,0,0.08)] overflow-hidden divide-y divide-[#F0F2F5]">
                    {adminSuggestions.map((user) => {
                      const nm = (user.displayName || '').trim();
                      return (
                        <button
                          key={user.uid}
                          type="button"
                          onClick={() =>
                            handleAddAdmin({
                              id: user.uid,
                              name: nm,
                              photoURL: user.photoURL || undefined,
                            })
                          }
                          className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#F2F3F5] cursor-pointer"
                        >
                          <Avatar
                            src={user.photoURL}
                            name={nm}
                            size="sm"
                          />
                          <span className="text-[15px] font-medium text-[#050505] truncate">
                            {nm}
                          </span>
                        </button>
                      );
                    })}
                    {canAddCustomAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          handleAddAdmin({
                            id: `admin_${Date.now()}`,
                            name: adminQuery.trim(),
                          })
                        }
                        className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#F2F3F5] cursor-pointer"
                      >
                        <Avatar name={adminQuery.trim()} size="sm" />
                        <span className="text-[15px] text-[#050505] truncate">
                          Add{' '}
                          <span className="font-semibold">
                            {adminQuery.trim()}
                          </span>
                        </span>
                      </button>
                    )}
                  </div>
                )}

                <p className="text-[14px] text-[#050505] leading-snug pt-0.5">
                  This won&apos;t make them an admin of your Page.
                </p>
              </div>

              {adminError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                  {adminError}
                </div>
              )}
            </div>
          )}

          {/* ==================== PAYOUT METHOD INFO ==================== */}
          {view === 'payout_method_info' && (
            <div className="space-y-4">
              <div className="text-center space-y-2 pb-1">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#0866FF] text-white flex items-center justify-center">
                  <CreditCard className="w-7 h-7" />
                </div>
                <h2 className="text-[22px] font-bold text-[#050505] leading-tight">
                  Choose how you&apos;d like to get paid
                </h2>
                <p className="text-[13.5px] text-[#65676B] leading-relaxed">
                  Payments will be sent to this payout method. You can change your
                  payout method at any time in Settings.
                </p>
              </div>

              <div className="rounded-2xl bg-[#F0F2F5] p-3.5 flex items-start gap-2.5 text-[13.5px] text-[#050505]">
                <AlertCircle className="w-5 h-5 text-[#0866FF] shrink-0 mt-0.5" />
                <p className="leading-snug">
                  To protect your account, a five-day hold will be placed if you
                  update your payout method. Scheduled payouts may be delayed.
                </p>
              </div>

              {/* Bank transfer option */}
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMethodChoice('bank');
                    setMethodError('');
                  }}
                  className="w-full flex items-start gap-3 text-left cursor-pointer"
                >
                  <span
                    className={`w-5.5 h-5.5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      methodChoice === 'bank'
                        ? 'border-[#0866FF]'
                        : 'border-[#65676B]'
                    }`}
                  >
                    {methodChoice === 'bank' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0866FF]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[16px] font-semibold text-[#050505]">
                        Bank transfer (2-3 days)
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#E7F3FF] text-[#0866FF] text-[11px] font-semibold">
                        Local currency
                      </span>
                    </div>
                    <p className="text-[13px] text-[#65676B] leading-snug mt-0.5">
                      Earn at least USD 25 to get paid in your local currency.
                    </p>
                  </div>
                </button>

                {methodChoice === 'bank' && (
                  <div className="pl-8 space-y-2.5">
                    <input
                      type="text"
                      value={ifscInput}
                      onChange={(e) => setIfscInput(e.target.value.toUpperCase())}
                      placeholder={
                        bankCountry === 'India' ? 'IFSC' : 'SWIFT / Routing code'
                      }
                      className="w-full h-12 rounded-xl border border-[#CED0D4] px-3.5 text-[15px] font-mono uppercase focus:outline-none focus:border-[#0866FF]"
                    />
                    <input
                      type="text"
                      value={acctInput}
                      onChange={(e) =>
                        setAcctInput(e.target.value.replace(/\s+/g, ''))
                      }
                      placeholder="Bank account number"
                      className="w-full h-12 rounded-xl border border-[#CED0D4] px-3.5 text-[15px] font-mono focus:outline-none focus:border-[#0866FF]"
                    />
                    <div className="rounded-xl bg-[#F0F2F5] p-3.5 space-y-2.5 text-[14px]">
                      <div className="border-b border-[#E4E6EB] pb-2">
                        <p className="text-[11.5px] text-[#65676B]">
                          Bank account holder
                        </p>
                        <p className="font-semibold text-[#050505]">
                          {ownerFullName}
                        </p>
                      </div>
                      <div className="border-b border-[#E4E6EB] pb-2">
                        <p className="text-[11.5px] text-[#65676B]">Bank country</p>
                        <p className="font-semibold text-[#050505]">{bankCountry}</p>
                      </div>
                      <div>
                        <p className="text-[11.5px] text-[#65676B]">
                          Bank account currency
                        </p>
                        <p className="font-semibold text-[#050505]">
                          {bankCurrency}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Wire transfer option */}
                <button
                  type="button"
                  onClick={() => {
                    setMethodChoice('wire');
                    setMethodError('');
                  }}
                  className="w-full flex items-start gap-3 text-left pt-2 cursor-pointer"
                >
                  <span
                    className={`w-5.5 h-5.5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      methodChoice === 'wire'
                        ? 'border-[#0866FF]'
                        : 'border-[#65676B]'
                    }`}
                  >
                    {methodChoice === 'wire' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0866FF]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[16px] font-semibold text-[#050505]">
                      Wire transfer (7-10 days)
                    </p>
                    <p className="text-[13px] text-[#65676B] leading-snug mt-0.5">
                      Earn at least USD 100 to get paid. Wire transfers are in USD
                      and may have higher fees.
                    </p>
                  </div>
                </button>

                {/* PayPal option */}
                <button
                  type="button"
                  onClick={() => {
                    setMethodChoice('paypal');
                    setMethodError('');
                  }}
                  className="w-full flex items-start gap-3 text-left pt-2 cursor-pointer"
                >
                  <span
                    className={`w-5.5 h-5.5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      methodChoice === 'paypal'
                        ? 'border-[#0866FF]'
                        : 'border-[#65676B]'
                    }`}
                  >
                    {methodChoice === 'paypal' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0866FF]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[16px] font-semibold text-[#050505]">
                      PayPal account
                    </p>
                    <p className="text-[13px] text-[#65676B] leading-snug mt-0.5">
                      Earn at least $25 to get paid.
                    </p>
                  </div>
                </button>

                {methodChoice === 'paypal' && (
                  <div className="pl-8">
                    <input
                      type="email"
                      value={paypalInput}
                      onChange={(e) => setPaypalInput(e.target.value)}
                      placeholder="PayPal email address"
                      className="w-full h-12 rounded-xl border border-[#CED0D4] px-3.5 text-[15px] focus:outline-none focus:border-[#0866FF]"
                    />
                  </div>
                )}
              </div>

              {methodError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                  {methodError}
                </div>
              )}
            </div>
          )}

          {/* ==================== TAX INFORMATION ==================== */}
          {view === 'tax_info' && (
            <div className="space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-[#E4E6EB]">
                <span className="w-11 h-11 rounded-full bg-[#F0F2F5] flex items-center justify-center shrink-0">
                  <FileText className="w-5.5 h-5.5 text-[#050505]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-semibold text-[#050505]">
                    W8 for services
                  </p>
                  <p className="text-[13.5px] text-[#65676B]">
                    <span
                      className={
                        taxSummary.status === 'submitted'
                          ? 'text-emerald-600 font-semibold'
                          : 'text-amber-600 font-semibold'
                      }
                    >
                      {taxSummary.status === 'submitted'
                        ? 'Verified'
                        : taxSummary.status === 'draft'
                          ? 'In progress'
                          : 'Not started'}
                    </span>{' '}
                    · Updated on {updatedDateLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTaxWizard(true)}
                  className="h-9 px-3.5 rounded-xl bg-[#E7F3FF] text-[#0866FF] text-[13px] font-semibold cursor-pointer shrink-0"
                >
                  {taxSummary.status === 'submitted' ? 'View / Edit' : 'Start'}
                </button>
              </div>

              <div className="space-y-3">
                <h2 className="text-[18px] font-bold text-[#050505]">
                  Linked earning sources
                </h2>
                <div className="flex items-center gap-3">
                  <Star className="w-6.5 h-6.5 text-[#050505] stroke-[1.7] shrink-0" />
                  <div>
                    <p className="text-[15.5px] font-semibold text-[#050505]">
                      {displayName}
                    </p>
                    <p className="text-[13.5px] text-[#65676B]">
                      SocialX Stars (web)
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
          {/* ==================== PAGE TYPE SELECTOR ==================== */}
          {view === 'page_type' && (
            <div className="space-y-5 pt-1">
              <div className="space-y-2">
                <h2 className="text-[24px] font-bold text-[#050505] leading-tight">
                  Page type
                </h2>
                <p className="text-[16px] text-[#65676B] leading-snug">
                  Select the primary use for your Page
                </p>
                <p className="text-[15px] text-[#65676B] leading-relaxed pt-1">
                  Get customised features as they become available and be
                  recommended to the right audience.
                </p>
              </div>

              <div className="space-y-5 pt-1">
                {/* Creator */}
                <div>
                  <button
                    type="button"
                    onClick={() => setPageTypeDraft('creator')}
                    className="w-full flex items-start gap-3.5 text-left cursor-pointer"
                  >
                    <CircleUserRound className="w-6.5 h-6.5 text-[#050505] stroke-[1.8] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-[16.5px] font-semibold text-[#050505] leading-tight">
                        Creator
                      </p>
                      <p className="text-[14.5px] text-[#65676B] leading-snug">
                        Best for content creators, public figures and other
                        businesses who seek to monetise original content.{' '}
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            setLearnMorePageType((prev) =>
                              prev === 'creator' ? null : 'creator'
                            );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.stopPropagation();
                              e.preventDefault();
                              setLearnMorePageType((prev) =>
                                prev === 'creator' ? null : 'creator'
                              );
                            }
                          }}
                          className="text-[#0866FF] font-semibold hover:underline cursor-pointer"
                        >
                          Learn more
                        </span>
                      </p>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        pageTypeDraft === 'creator'
                          ? 'border-[#0866FF]'
                          : 'border-[#65676B]'
                      }`}
                    >
                      {pageTypeDraft === 'creator' && (
                        <span className="w-3.5 h-3.5 rounded-full bg-[#0866FF]" />
                      )}
                    </span>
                  </button>
                  {learnMorePageType === 'creator' && (
                    <div className="mt-2 ml-10 rounded-xl border border-[#DCE7F7] bg-[#F5F9FF] px-3.5 py-2.5 text-[13px] text-[#334155] leading-relaxed">
                      Creator mode focuses on publishing reels, growing
                      followers, Stars, audience insights and monetising
                      original content on SocialX.
                    </div>
                  )}
                </div>

                {/* Business */}
                <div>
                  <button
                    type="button"
                    onClick={() => setPageTypeDraft('business')}
                    className="w-full flex items-start gap-3.5 text-left cursor-pointer"
                  >
                    <Briefcase className="w-6.5 h-6.5 text-[#050505] stroke-[1.8] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-[16.5px] font-semibold text-[#050505] leading-tight">
                        Business
                      </p>
                      <p className="text-[14.5px] text-[#65676B] leading-snug">
                        Best for businesses that sell products or services,
                        non-profits and other organisations.{' '}
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            setLearnMorePageType((prev) =>
                              prev === 'business' ? null : 'business'
                            );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.stopPropagation();
                              e.preventDefault();
                              setLearnMorePageType((prev) =>
                                prev === 'business' ? null : 'business'
                              );
                            }
                          }}
                          className="text-[#0866FF] font-semibold hover:underline cursor-pointer"
                        >
                          Learn more
                        </span>
                      </p>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        pageTypeDraft === 'business'
                          ? 'border-[#0866FF]'
                          : 'border-[#65676B]'
                      }`}
                    >
                      {pageTypeDraft === 'business' && (
                        <span className="w-3.5 h-3.5 rounded-full bg-[#0866FF]" />
                      )}
                    </span>
                  </button>
                  {learnMorePageType === 'business' && (
                    <div className="mt-2 ml-10 rounded-xl border border-[#DCE7F7] bg-[#F5F9FF] px-3.5 py-2.5 text-[13px] text-[#334155] leading-relaxed">
                      Business mode gives access to brand management, ad tools,
                      and customer engagement features tailored for stores,
                      services, and organisations on SocialX.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Sticky Footer for Payout account info */}
      {view === 'payout_account_info' && (
        <footer className="px-4 py-3 bg-white border-t border-[#E4E6EB] shrink-0">
          <div className="max-w-2xl mx-auto">
            <button
              type="button"
              onClick={handleSavePayoutAccountInfo}
              className="w-full h-11 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-[15px] font-semibold cursor-pointer transition-colors"
            >
              Update
            </button>
          </div>
        </footer>
      )}

      {/* Sticky Footer for Account owner info */}
      {view === 'account_owner_info' && (
        <footer className="px-4 py-3 bg-white border-t border-[#E4E6EB] shrink-0">
          <div className="max-w-2xl mx-auto">
            <button
              type="button"
              onClick={handleSaveAccountOwnerInfo}
              className="w-full h-11 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-[15px] font-semibold cursor-pointer transition-colors"
            >
              Update
            </button>
          </div>
        </footer>
      )}

      {/* Sticky Footer for Update admins */}
      {view === 'payout_admins' && (
        <footer className="px-4 py-3 bg-white border-t border-[#E4E6EB] shrink-0">
          <div className="max-w-2xl mx-auto">
            <button
              type="button"
              disabled={adminSaving}
              onClick={handleSavePayoutAdmins}
              className={`w-full h-11 rounded-xl text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors ${
                adminSaving
                  ? 'bg-[#E4E6EB] text-[#65676B] cursor-not-allowed'
                  : 'bg-[#0866FF] hover:bg-[#0657D8] text-white cursor-pointer'
              }`}
            >
              {adminSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Update</span>
            </button>
          </div>
        </footer>
      )}

      {/* Sticky Footer for Payout method info */}
      {view === 'payout_method_info' && (
        <footer className="px-4 py-3 bg-white border-t border-[#E4E6EB] shrink-0">
          <div className="max-w-2xl mx-auto space-y-2">
            <button
              type="button"
              onClick={handleSavePayoutMethod}
              className="w-full h-11 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Lock className="w-4 h-4" />
              <span>Connect payout method</span>
            </button>
            <p className="text-[11px] text-[#65676B] leading-snug text-center">
              By tapping Connect payout method, you agree to let SocialX store your
              payout info and process direct deposits in accordance with our Terms and
              Privacy Policy.
            </p>
          </div>
        </footer>
      )}

      {/* Sticky Footer for Page type */}
      {view === 'page_type' && (
        <footer className="px-4 py-3 bg-white shrink-0">
          <div className="max-w-2xl mx-auto">
            <button
              type="button"
              disabled={pageTypeDraft === pageType}
              onClick={handleConfirmPageType}
              className={`w-full h-11 rounded-xl text-[15px] font-semibold transition-colors ${
                pageTypeDraft === pageType
                  ? 'bg-[#E4E6EB] text-[#A8ABAF] cursor-not-allowed'
                  : 'bg-[#0866FF] hover:bg-[#0657D8] text-white cursor-pointer'
              }`}
            >
              Confirm
            </button>
          </div>
        </footer>
      )}

      {/* Dashboards Bottom Sheet */}
      {showDashboardsSheet && (
        <div
          className="fixed inset-0 z-[85] bg-black/45 flex items-end justify-center"
          onClick={() => setShowDashboardsSheet(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Dashboards"
        >
          <div
            className="w-full max-w-2xl rounded-t-3xl bg-white px-4 pt-2.5 pb-6 space-y-4 shadow-[0_-6px_28px_rgba(0,0,0,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#CED0D4] mx-auto" />
            <h2 className="text-[19px] font-bold text-[#050505] text-center">
              Dashboards
            </h2>
            <p className="text-[15px] text-[#65676B] leading-relaxed">
              {pageType === 'business'
                ? "You're currently using Business Dashboard. If you'd like to switch to Creator Dashboard, you'll need to change your Page type. Other experiences on SocialX will also be tailored for creators."
                : "You're currently using Creator Dashboard. If you'd like to switch to Business Dashboard, you'll need to change your Page type. Other experiences on SocialX will also be tailored for business."}
            </p>

            <div className="rounded-2xl border border-[#F0F2F5] bg-[#FFFFFF] shadow-[0_1px_6px_rgba(0,0,0,0.06)] p-4 space-y-5">
              {/* For creators */}
              <button
                type="button"
                onClick={handleOpenPageType}
                className="w-full flex items-start gap-3.5 text-left cursor-pointer"
              >
                <CircleUserRound className="w-6.5 h-6.5 text-[#050505] stroke-[1.8] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[16.5px] font-semibold text-[#050505] leading-tight">
                    For creators
                  </p>
                  <p className="text-[14.5px] text-[#65676B] leading-snug">
                    Streamlined features to help you publish content, track
                    performance and grow your following efficiently.
                  </p>
                </div>
                {pageType === 'creator' && (
                  <Check className="w-5.5 h-5.5 text-[#0866FF] stroke-[2.5] shrink-0 mt-1" />
                )}
              </button>

              {/* For businesses */}
              <button
                type="button"
                onClick={handleOpenPageType}
                className="w-full flex items-start gap-3.5 text-left cursor-pointer"
              >
                <Briefcase className="w-6.5 h-6.5 text-[#050505] stroke-[1.8] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[16.5px] font-semibold text-[#050505] leading-tight">
                    For businesses
                  </p>
                  <p className="text-[14.5px] text-[#65676B] leading-snug">
                    Get access to robust tools to help you manage your brand,
                    advertise and engage with customers.
                  </p>
                </div>
                {pageType === 'business' && (
                  <Check className="w-5.5 h-5.5 text-[#0866FF] stroke-[2.5] shrink-0 mt-1" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenPageType}
              className="w-full h-11 rounded-xl bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-[15px] font-semibold cursor-pointer transition-colors"
            >
              Change Page type
            </button>
          </div>
        </div>
      )}

      {/* Nested Wizards */}
      <PayoutAccountSetupWizard
        open={showPayoutWizard}
        currentUser={currentUser}
        onClose={() => {
          setShowPayoutWizard(false);
          refreshData();
        }}
        onCompleted={refreshData}
        onNotify={onNotify}
      />

      <TaxInformationSetupWizard
        open={showTaxWizard}
        currentUser={currentUser}
        onClose={() => {
          setShowTaxWizard(false);
          refreshData();
        }}
        onSubmitted={refreshData}
        onNotify={onNotify}
      />

      {showCalendar && (
        <CreatorCalendarView
          currentUser={currentUser}
          dashboardLabel={
            pageType === 'business' ? 'Business Dashboard' : 'Creator Dashboard'
          }
          onBack={() => setShowCalendar(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
