import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Check,
  ChevronDown,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  MapPin,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { PaymentAccountStatus } from '../types/socialx';
import {
  BANK_PAYOUT_COUNTRIES,
  getSettlementCurrencyForCountry,
} from '../lib/bankPayoutCountries';
import {
  BANK_DIRECTORY,
  filterBankDirectory,
  type BankDirectoryEntry,
} from '../lib/bankDirectory';

export interface BankPayoutFormValues {
  holderName: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  bankCountry: string;
  bankCurrency: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
}

interface BankPayoutSetupFormProps {
  values: BankPayoutFormValues;
  statusMeta: { label: string; classes: string };
  status: PaymentAccountStatus;
  savedAccountMasked: string;
  hasSavedAccount: boolean;
  saving: boolean;
  resetting: boolean;
  onChange: (patch: Partial<BankPayoutFormValues>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onRequestReset: () => void;
}

const PROCESSING_NOTE =
  'Bank processing: 5–7 business days (direct to your bank account).';

function maskLastFour(raw: string): string {
  const clean = raw.replace(/\s+/g, '');
  if (!clean) return '•••• 0000';
  const last4 = clean.slice(-4);
  return `•••• ${last4}`;
}

export function BankPayoutSetupForm({
  values,
  statusMeta,
  status,
  savedAccountMasked,
  hasSavedAccount,
  saving,
  resetting,
  onChange,
  onSubmit,
  onRequestReset,
}: BankPayoutSetupFormProps) {
  const [editingAccount, setEditingAccount] = useState(false);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [onlySelectedCountry, setOnlySelectedCountry] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const ifscInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!bankPickerOpen) return;
    setBankSearch('');
    setOnlySelectedCountry(Boolean(values.bankCountry.trim()));
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [bankPickerOpen, values.bankCountry]);

  useEffect(() => {
    if (!bankPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBankPickerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bankPickerOpen]);

  const filteredBanks = useMemo(
    () =>
      filterBankDirectory(
        bankSearch,
        onlySelectedCountry ? values.bankCountry : '',
        values.bankCountry
      ),
    [bankSearch, onlySelectedCountry, values.bankCountry]
  );

  const matchedBankEntry = useMemo(
    () =>
      BANK_DIRECTORY.find(
        (b) => b.name.toLowerCase() === values.bankName.trim().toLowerCase()
      ) || null,
    [values.bankName]
  );

  function handleSelectBank(entry: BankDirectoryEntry) {
    const patch: Partial<BankPayoutFormValues> = {
      bankName: entry.name,
      ifscCode: entry.defaultCode.toUpperCase(),
    };
    if (!values.bankCountry.trim()) {
      patch.bankCountry = entry.country;
      patch.bankCurrency = getSettlementCurrencyForCountry(entry.country);
    }
    onChange(patch);
    setBankPickerOpen(false);
    window.setTimeout(() => {
      ifscInputRef.current?.focus();
    }, 60);
  }

  function handleUseCustomBank() {
    const clean = bankSearch.trim().slice(0, 80);
    if (!clean) return;
    onChange({ bankName: clean });
    setBankPickerOpen(false);
  }

  const trimmedQuery = bankSearch.trim();
  const hasExactBankMatch = trimmedQuery
    ? BANK_DIRECTORY.some((b) => b.name.toLowerCase() === trimmedQuery.toLowerCase())
    : true;

  const selectedCountry = BANK_PAYOUT_COUNTRIES.find(
    (c) => c.name.toLowerCase() === values.bankCountry.trim().toLowerCase()
  );

  const isAccountConfigured = status !== 'not_configured';
  const displayMasked =
    isAccountConfigured && values.accountNumber.trim().length > 0
      ? maskLastFour(values.accountNumber)
      : isAccountConfigured && savedAccountMasked
        ? savedAccountMasked
        : '';

  const showPlainInput = editingAccount || !displayMasked;

  const inputClass =
    'w-full h-10 px-3 rounded-xl border border-[#DCE3EE] bg-white text-[14px] text-[#050505] placeholder:text-[#8A8D91] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/20 focus:border-[#0B4FD6]';
  const labelClass = 'text-[12px] font-semibold text-[#4E555F] block mb-1';

  return (
    <form onSubmit={onSubmit} className="space-y-3.5">
      {/* Header Summary: Account Holder, Fixed Method, Status */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F0F2F5]">
          <div className="flex items-center gap-2 min-w-0">
            <CreditCard className="w-4.5 h-4.5 text-[#0B4FD6] shrink-0" />
            <p className="text-[13.5px] font-bold text-[#050505] truncate">
              Bank Payout Setup
            </p>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${statusMeta.classes}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <div>
          <label htmlFor="bp-holder" className={labelClass}>
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#050505]" />
              Account Holder Name
            </span>
          </label>
          <input
            id="bp-holder"
            type="text"
            required
            maxLength={80}
            value={values.holderName}
            onChange={(e) => onChange({ holderName: e.target.value })}
            placeholder="Full legal name"
            className={inputClass}
          />
        </div>

        <div className="flex items-center justify-between rounded-xl bg-[#F5F8FD] border border-[#DCE6F8] px-3 py-2.5 text-[12.5px]">
          <span className="text-[#4E555F] font-medium">Payout Method</span>
          <span className="font-bold text-[#0B4FD6]">Bank Transfer (Fixed)</span>
        </div>
      </div>

      {/* Address Details (Required for Bank Setup) */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3 shadow-xs">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#0B4FD6] shrink-0" />
          <h3 className="text-[13px] font-bold text-[#050505]">
            Address Details <span className="text-[#65676B] font-normal">(Required for Bank Setup)</span>
          </h3>
        </div>

        <div>
          <label htmlFor="bp-addr1" className={labelClass}>
            Address Line 1
          </label>
          <input
            id="bp-addr1"
            type="text"
            required
            maxLength={300}
            value={values.addressLine1}
            onChange={(e) => onChange({ addressLine1: e.target.value })}
            placeholder="House / Street / Village / Area"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="bp-addr2" className={labelClass}>
            Address Line 2 <span className="font-normal text-[#8A8D91]">(optional)</span>
          </label>
          <input
            id="bp-addr2"
            type="text"
            maxLength={160}
            value={values.addressLine2}
            onChange={(e) => onChange({ addressLine2: e.target.value })}
            placeholder="Landmark / Apartment"
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="bp-city" className={labelClass}>
              City / Town
            </label>
            <input
              id="bp-city"
              type="text"
              required
              maxLength={80}
              value={values.city}
              onChange={(e) => onChange({ city: e.target.value })}
              placeholder="City or town"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="bp-state" className={labelClass}>
              District / State
            </label>
            <input
              id="bp-state"
              type="text"
              required
              maxLength={80}
              value={values.state}
              onChange={(e) => onChange({ state: e.target.value })}
              placeholder="District or state"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="bp-pin" className={labelClass}>
            Postal / PIN / ZIP Code
          </label>
          <input
            id="bp-pin"
            type="text"
            required
            maxLength={20}
            value={values.postalCode}
            onChange={(e) => onChange({ postalCode: e.target.value })}
            placeholder="Postal / PIN / ZIP code"
            className={`${inputClass} tabular-nums`}
          />
        </div>
      </div>

      {/* Country & Settlement Metadata */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3 shadow-xs">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#0B4FD6] shrink-0" />
          <h3 className="text-[13px] font-bold text-[#050505]">
            Country &amp; Settlement Metadata
          </h3>
        </div>

        <div>
          <label htmlFor="bp-country" className={labelClass}>
            Bank Country
          </label>
          <select
            id="bp-country"
            required
            value={values.bankCountry}
            onChange={(e) => {
              const name = e.target.value;
              const match = BANK_PAYOUT_COUNTRIES.find((c) => c.name === name);
              onChange({
                bankCountry: name,
                bankCurrency: match ? match.currency : '',
              });
            }}
            className={`${inputClass} cursor-pointer`}
          >
            <option value="">Select bank country...</option>
            {BANK_PAYOUT_COUNTRIES.map((c) => (
              <option key={c.code} value={c.name}>
                {c.flag} {c.name} ({c.currency})
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-xl bg-[#F8FAFC] border border-[#E4E6EB] divide-y divide-[#EEF1F5] text-[12.5px]">
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-[#65676B]">Settlement Currency</span>
            <span className="font-semibold text-[#050505]">
              {values.bankCurrency
                ? `${selectedCountry ? `${selectedCountry.flag} ` : ''}${values.bankCurrency} (Auto-mapped)`
                : 'Not set'}
            </span>
          </div>
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-[#65676B]">Display Currency</span>
            <span className="font-semibold text-[#050505]">
              USD (Fixed — RPM $0.20 / 1,000 views)
            </span>
          </div>
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-[#65676B]">Payout Limits</span>
            <span className="font-semibold text-[#050505] tabular-nums">
              Min $25.00 USD — Max $10,000.00 USD
            </span>
          </div>
        </div>
      </div>

      {/* Bank Details (Owner Only / Masked in UI) */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#0B4FD6] shrink-0" />
            <h3 className="text-[13px] font-bold text-[#050505]">
              Bank Details <span className="text-[#65676B] font-normal">(Owner Only)</span>
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#65676B]">
            <BadgeCheck className="w-3.5 h-3.5 text-[#0B4FD6]" />
            Private
          </span>
        </div>

        <div>
          <label htmlFor="bp-bank-name" className={labelClass}>
            Bank / Provider Name
          </label>
          <button
            id="bp-bank-name"
            type="button"
            onClick={() => setBankPickerOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={bankPickerOpen}
            className={`${inputClass} flex items-center justify-between gap-2 text-left cursor-pointer hover:border-[#0B4FD6]/70 transition-colors`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {matchedBankEntry ? (
                <span className="text-[15px] leading-none shrink-0" aria-hidden="true">
                  {matchedBankEntry.flag}
                </span>
              ) : (
                <Search className="w-3.5 h-3.5 text-[#8A8D91] shrink-0" />
              )}
              <span
                className={`truncate ${
                  values.bankName ? 'text-[#050505] font-medium' : 'text-[#8A8D91]'
                }`}
              >
                {values.bankName || 'Select bank or provider'}
              </span>
            </span>
            <ChevronDown className="w-4 h-4 text-[#65676B] shrink-0" />
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="bp-acct-num" className="text-[12px] font-semibold text-[#4E555F]">
              Account Number
            </label>
            {displayMasked && (
              <button
                type="button"
                onClick={() => setEditingAccount((prev) => !prev)}
                className="text-[11.5px] font-semibold text-[#0B4FD6] inline-flex items-center gap-1 cursor-pointer"
              >
                {editingAccount ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" /> Hide / Done
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" /> Show / Edit
                  </>
                )}
              </button>
            )}
          </div>
          {showPlainInput ? (
            <input
              id="bp-acct-num"
              type={editingAccount ? 'text' : 'password'}
              maxLength={200}
              value={values.accountNumber}
              onChange={(e) => onChange({ accountNumber: e.target.value })}
              placeholder=""
              className={`${inputClass} tabular-nums`}
            />
          ) : (
            <div className="h-10 px-3 rounded-xl border border-[#DCE3EE] bg-[#F8FAFC] flex items-center justify-between text-[14px] text-[#050505] tabular-nums">
              <span>{displayMasked}</span>
              <span className="text-[11px] font-medium text-[#65676B]">Masked</span>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="bp-ifsc" className={labelClass}>
            IFSC / Routing / SWIFT
          </label>
          <input
            ref={ifscInputRef}
            id="bp-ifsc"
            type="text"
            maxLength={20}
            value={values.ifscCode}
            onChange={(e) => onChange({ ifscCode: e.target.value.toUpperCase() })}
            placeholder=""
            className={`${inputClass} uppercase tracking-wide`}
          />
          {matchedBankEntry && matchedBankEntry.codeLabel === 'IFSC' && (
            <p className="text-[11px] text-[#0B4FD6] mt-1 font-medium">
              Suggested prefix: <span className="font-mono font-bold">{matchedBankEntry.defaultCode}</span> — edit to add your exact branch code.
            </p>
          )}
          {matchedBankEntry && matchedBankEntry.codeLabel !== 'IFSC' && (
            <p className="text-[11px] text-[#65676B] mt-1">
              Pre-filled {matchedBankEntry.codeLabel} code (<span className="font-mono font-semibold text-[#050505]">{matchedBankEntry.defaultCode}</span>) — edit if your branch uses a different code.
            </p>
          )}
        </div>
      </div>

      {/* Processing Note */}
      <div className="rounded-2xl bg-[#EAF2FE] border border-[#C9DDFB] px-3.5 py-2.5 text-[12px] text-[#0B4FD6] leading-relaxed">
        <p className="font-bold">Processing Note</p>
        <p className="font-medium mt-0.5">{PROCESSING_NOTE}</p>
      </div>

      {/* Actions */}
      <div className="space-y-2 pt-0.5">
        <button
          type="submit"
          disabled={saving || resetting}
          className="w-full h-11 rounded-full bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-60 text-white text-[14px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save Payout Method
        </button>

        {hasSavedAccount && (
          <button
            type="button"
            disabled={saving || resetting}
            onClick={onRequestReset}
            className="w-full h-10 rounded-full border border-red-200 bg-white hover:bg-red-50 disabled:opacity-60 text-red-600 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Reset &amp; Clear
          </button>
        )}
      </div>
      {/* Searchable Bank / Provider Picker Modal */}
      {bankPickerOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Select Bank or Provider"
          onClick={() => setBankPickerOpen(false)}
        >
          <div
            className="w-full sm:max-w-[440px] max-h-[82vh] bg-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Picker Header */}
            <div className="px-4 h-13 bg-[#0B4FD6] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4.5 h-4.5 shrink-0" />
                <h2 className="text-[15px] font-bold truncate">Select Bank / Provider</h2>
              </div>
              <button
                type="button"
                onClick={() => setBankPickerOpen(false)}
                aria-label="Close bank picker"
                className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Search & Country Scope Toggle */}
            <div className="p-3 border-b border-[#E4E6EB] bg-[#F8FAFC] space-y-2 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-[#65676B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Search bank, country, or IFSC / SWIFT..."
                  className="w-full h-10 pl-9 pr-9 rounded-xl border border-[#DCE3EE] bg-white text-[13.5px] text-[#050505] placeholder:text-[#8A8D91] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/20 focus:border-[#0B4FD6]"
                />
                {bankSearch && (
                  <button
                    type="button"
                    onClick={() => setBankSearch('')}
                    aria-label="Clear search"
                    className="w-6 h-6 rounded-full hover:bg-[#F0F2F5] text-[#65676B] flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {values.bankCountry.trim() && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOnlySelectedCountry(true)}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-semibold transition-colors cursor-pointer ${
                      onlySelectedCountry
                        ? 'bg-[#0B4FD6] text-white'
                        : 'bg-white border border-[#DCE3EE] text-[#4E555F] hover:bg-[#F0F4FA]'
                    }`}
                  >
                    {selectedCountry ? `${selectedCountry.flag} ` : ''}
                    {values.bankCountry}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlySelectedCountry(false)}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-semibold transition-colors cursor-pointer ${
                      !onlySelectedCountry
                        ? 'bg-[#0B4FD6] text-white'
                        : 'bg-white border border-[#DCE3EE] text-[#4E555F] hover:bg-[#F0F4FA]'
                    }`}
                  >
                    All countries
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable Bank List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#F0F2F5]">
              {filteredBanks.length === 0 ? (
                <div className="px-4 py-8 text-center space-y-2">
                  <p className="text-[13px] font-semibold text-[#050505]">
                    No matching banks found
                  </p>
                  <p className="text-[11.5px] text-[#65676B]">
                    {onlySelectedCountry
                      ? 'Try switching to "All countries" or enter your bank name manually.'
                      : 'You can use your typed bank name below.'}
                  </p>
                </div>
              ) : (
                filteredBanks.map((entry) => {
                  const isSelected =
                    values.bankName.trim().toLowerCase() === entry.name.toLowerCase();
                  return (
                    <button
                      key={`${entry.countryCode}-${entry.defaultCode}-${entry.name}`}
                      type="button"
                      onClick={() => handleSelectBank(entry)}
                      className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#EAF2FE]' : 'hover:bg-[#F5F8FD]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-lg leading-none shrink-0" aria-hidden="true">
                          {entry.flag}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-[#050505] truncate">
                            {entry.name}
                          </p>
                          <p className="text-[11.5px] text-[#65676B] truncate">
                            {entry.country} ·{' '}
                            <span className="font-mono font-semibold text-[#0B4FD6]">
                              {entry.codeLabel}: {entry.defaultCode}
                            </span>
                          </p>
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 text-[#0B4FD6] shrink-0" />
                      )}
                    </button>
                  );
                })
              )}

              {trimmedQuery && !hasExactBankMatch && (
                <button
                  type="button"
                  onClick={handleUseCustomBank}
                  className="w-full px-4 py-3.5 flex items-center gap-2.5 text-left bg-[#FFFBF0] hover:bg-[#FFF6DC] transition-colors cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-[#0B4FD6] shrink-0" />
                  <span className="text-[13px] font-semibold text-[#0B4FD6] truncate">
                    Use &ldquo;{trimmedQuery.slice(0, 80)}&rdquo; as custom bank
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
