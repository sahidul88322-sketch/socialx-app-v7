import { useState } from 'react';
import { Eye, EyeOff, Save } from 'lucide-react';
import { BANK_PAYOUT_COUNTRIES } from '../../lib/bankPayoutCountries';
import type { BankDraftState } from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

interface UpdateBankDetailsScreenProps {
  draft: BankDraftState;
  onChange: (patch: Partial<BankDraftState>) => void;
  onSaveChanges: () => void;
  onCancel: () => void;
}

export function UpdateBankDetailsScreen({
  draft,
  onChange,
  onSaveChanges,
  onCancel,
}: UpdateBankDetailsScreenProps) {
  const [showNewNumber, setShowNewNumber] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSaveChanges() {
    if (draft.accountHolderName.trim().length < 2) {
      setError('Account Holder Name is required.');
      return;
    }
    if (draft.bankName.trim().length < 2) {
      setError('Bank Name is required.');
      return;
    }
    const cleanNew = draft.bankAccountNumber.replace(/\s+/g, '').trim();
    if (!draft.keepExistingAccountNumber || cleanNew.length > 0) {
      if (cleanNew.length > 0 && cleanNew.length < 6) {
        setError('New Bank Account Number must be at least 6 characters.');
        return;
      }
      if (!draft.existingAccountMasked && cleanNew.length < 6) {
        setError('Please enter a valid Bank Account Number.');
        return;
      }
    }
    const cleanIfsc = draft.ifscCode.replace(/\s+/g, '').toUpperCase();
    if (cleanIfsc.length < 4) {
      setError('Please enter a valid IFSC code.');
      return;
    }
    if (!draft.bankCountry.trim()) {
      setError('Please select your Bank Country.');
      return;
    }
    if (!draft.bankCurrency.trim()) {
      setError('Please select your Bank Currency.');
      return;
    }
    setError(null);
    onChange({
      accountHolderName: draft.accountHolderName.trim(),
      bankName: draft.bankName.trim(),
      bankAccountNumber: cleanNew,
      ifscCode: cleanIfsc,
      keepExistingAccountNumber: cleanNew.length === 0 && Boolean(draft.existingAccountMasked),
    });
    onSaveChanges();
  }

  return (
    <PaymentScreenShell
      title="Update Bank Details"
      stepBadge="Screen 13"
      subtitle="Edit your existing bank transfer details. Your current account number stays masked and unchanged unless you enter a new one."
      onBack={onCancel}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveChanges}
            className="flex-[1.5] h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save Changes
          </button>
        </div>
      }
    >
      <BlueGoldCard className="space-y-4">
        <div className="space-y-1">
          <label className="block text-xs font-bold text-[#334155]" htmlFor="upd-holder">
            Account Holder Name
          </label>
          <input
            id="upd-holder"
            type="text"
            maxLength={80}
            value={draft.accountHolderName}
            onChange={(e) => {
              onChange({ accountHolderName: e.target.value });
              if (error) setError(null);
            }}
            className="w-full h-11 rounded-xl bg-white border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-[#334155]" htmlFor="upd-bank">
            Bank Name
          </label>
          <input
            id="upd-bank"
            type="text"
            maxLength={80}
            value={draft.bankName}
            onChange={(e) => {
              onChange({ bankName: e.target.value });
              if (error) setError(null);
            }}
            className="w-full h-11 rounded-xl bg-white border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-bold text-[#334155]" htmlFor="upd-acct">
              Bank Account Number
            </label>
            {draft.existingAccountMasked && (
              <span className="text-[11px] font-semibold text-[#0B4FD6] tabular-nums">
                Current: {draft.existingAccountMasked}
              </span>
            )}
          </div>
          <div className="relative">
            <input
              id="upd-acct"
              type={showNewNumber ? 'text' : 'password'}
              autoComplete="off"
              maxLength={34}
              value={draft.bankAccountNumber}
              onChange={(e) => {
                onChange({
                  bankAccountNumber: e.target.value,
                  keepExistingAccountNumber: e.target.value.trim().length === 0,
                });
                if (error) setError(null);
              }}
              placeholder={
                draft.existingAccountMasked
                  ? 'Leave blank to keep current account'
                  : 'Enter bank account number'
              }
              className="w-full h-11 rounded-xl bg-white border border-[#CBD5E1] pl-3.5 pr-11 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30"
            />
            <button
              type="button"
              onClick={() => setShowNewNumber((v) => !v)}
              aria-label={showNewNumber ? 'Hide account number' : 'Show account number'}
              className="w-9 h-9 rounded-full hover:bg-[#F1F5F9] text-[#475569] flex items-center justify-center absolute right-1 top-1 cursor-pointer"
            >
              {showNewNumber ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-[#334155]" htmlFor="upd-ifsc">
            IFSC Code
          </label>
          <input
            id="upd-ifsc"
            type="text"
            maxLength={20}
            value={draft.ifscCode}
            onChange={(e) => {
              onChange({ ifscCode: e.target.value.toUpperCase() });
              if (error) setError(null);
            }}
            className="w-full h-11 rounded-xl bg-white border border-[#CBD5E1] px-3.5 text-sm font-semibold uppercase tracking-wider text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#334155]" htmlFor="upd-country">
              Bank Country
            </label>
            <select
              id="upd-country"
              value={draft.bankCountry}
              onChange={(e) => {
                const chosen = BANK_PAYOUT_COUNTRIES.find((c) => c.name === e.target.value);
                onChange({
                  bankCountry: e.target.value,
                  ...(chosen && !draft.bankCurrency ? { bankCurrency: chosen.currency } : {}),
                });
              }}
              className="w-full h-11 rounded-xl bg-white border border-[#CBD5E1] px-3 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30"
            >
              <option value="">Select</option>
              {BANK_PAYOUT_COUNTRIES.map((c) => (
                <option key={c.code} value={c.name}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#334155]" htmlFor="upd-currency">
              Bank Currency
            </label>
            <input
              id="upd-currency"
              type="text"
              maxLength={10}
              value={draft.bankCurrency}
              onChange={(e) => onChange({ bankCurrency: e.target.value.toUpperCase() })}
              className="w-full h-11 rounded-xl bg-white border border-[#CBD5E1] px-3 text-sm font-semibold uppercase text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0B4FD6]/30"
            />
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </p>
        )}
      </BlueGoldCard>
    </PaymentScreenShell>
  );
}
