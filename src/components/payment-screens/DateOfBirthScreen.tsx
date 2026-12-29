import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  formatDobDDMMYYYY,
  formatDobIsoYYYYMMDD,
  getDaysInMonth,
  isAtLeast18YearsOld,
  parseDobParts,
} from '../../lib/paymentRoutes';
import { BlueGoldCard, PaymentScreenShell } from './PaymentScreenShell';

const MONTHS = [
  { value: 1, label: '01 - January' },
  { value: 2, label: '02 - February' },
  { value: 3, label: '03 - March' },
  { value: 4, label: '04 - April' },
  { value: 5, label: '05 - May' },
  { value: 6, label: '06 - June' },
  { value: 7, label: '07 - July' },
  { value: 8, label: '08 - August' },
  { value: 9, label: '09 - September' },
  { value: 10, label: '10 - October' },
  { value: 11, label: '11 - November' },
  { value: 12, label: '12 - December' },
] as const;

interface DateOfBirthScreenProps {
  savedDob?: string;
  savedConfirmed?: boolean;
  saving: boolean;
  externalError?: string | null;
  onConfirmDob: (formattedDDMMYYYY: string) => Promise<void> | void;
  onBack: () => void;
  onNext: () => void;
}

export function DateOfBirthScreen({
  savedDob,
  savedConfirmed,
  saving,
  externalError,
  onConfirmDob,
  onBack,
  onNext,
}: DateOfBirthScreenProps) {
  const initialParts = useMemo(() => parseDobParts(savedDob), [savedDob]);
  const [day, setDay] = useState<number>(initialParts?.day ?? 0);
  const [month, setMonth] = useState<number>(initialParts?.month ?? 0);
  const [year, setYear] = useState<number>(initialParts?.year ?? 0);
  const [checkedConfirm, setCheckedConfirm] = useState<boolean>(Boolean(savedConfirmed));
  const [localError, setLocalError] = useState<string | null>(null);

  const currentYear = new Date().getFullYear();
  const maxYear = currentYear;
  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = maxYear; y >= 1920; y -= 1) {
      list.push(y);
    }
    return list;
  }, [maxYear]);

  const maxDays = getDaysInMonth(year || 2000, month || 1);
  const days = useMemo(() => {
    const list: number[] = [];
    for (let d = 1; d <= maxDays; d += 1) {
      list.push(d);
    }
    return list;
  }, [maxDays]);

  const formattedDisplay = formatDobDDMMYYYY(day, month, year);
  const isoPickerValue = formatDobIsoYYYYMMDD(day, month, year);
  const isSavedAndMatches = Boolean(
    savedConfirmed && savedDob && formattedDisplay && savedDob === formattedDisplay
  );

  function handleDayChange(nextDay: number) {
    setLocalError(null);
    setDay(nextDay);
  }

  function handleMonthChange(nextMonth: number) {
    setLocalError(null);
    setMonth(nextMonth);
    const limit = getDaysInMonth(year || 2000, nextMonth || 1);
    if (day > limit) setDay(limit);
  }

  function handleYearChange(nextYear: number) {
    setLocalError(null);
    setYear(nextYear);
    const limit = getDaysInMonth(nextYear || 2000, month || 1);
    if (day > limit) setDay(limit);
  }

  function handleCalendarPickerChange(isoValue: string) {
    setLocalError(null);
    const parsed = parseDobParts(isoValue);
    if (parsed) {
      setDay(parsed.day);
      setMonth(parsed.month);
      setYear(parsed.year);
    } else if (!isoValue) {
      setDay(0);
      setMonth(0);
      setYear(0);
    }
  }

  async function handleConfirmClick() {
    setLocalError(null);
    if (!day || !month || !year) {
      setLocalError('Please select Day, Month, and Year or use the Calendar Date Picker.');
      return;
    }
    if (!isAtLeast18YearsOld(day, month, year)) {
      setLocalError('You must be at least 18 years old with a valid date of birth.');
      return;
    }
    if (!checkedConfirm) {
      setLocalError('Please check the confirmation box to confirm your Date of Birth.');
      return;
    }
    await onConfirmDob(formattedDisplay);
  }

  function handleNextClick() {
    setLocalError(null);
    if (!isSavedAndMatches) {
      setLocalError('Please click "Confirm Date of Birth" first to save and confirm your date.');
      return;
    }
    onNext();
  }

  const displayError = localError || externalError;
  const maxIsoDate = `${maxYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(
    new Date().getDate()
  ).padStart(2, '0')}`;

  return (
    <PaymentScreenShell
      title="Date of Birth"
      stepBadge="Screen 18"
      subtitle="Select your date of birth matching your PAN card and official ID. Display format: DD/MM/YYYY."
      onBack={onBack}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={onBack}
            className="flex-1 h-12 rounded-2xl bg-[#EEF2F7] hover:bg-[#E2E8F0] disabled:opacity-60 text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <button
            type="button"
            disabled={saving || !isSavedAndMatches}
            onClick={handleNextClick}
            className="flex-[1.5] h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            Next
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      }
    >
      {/* Live DD/MM/YYYY Display Card */}
      <BlueGoldCard className="text-center space-y-1.5 py-5">
        <div className="w-11 h-11 mx-auto rounded-2xl bg-[#0B4FD6] text-white flex items-center justify-center">
          <Calendar className="w-5.5 h-5.5" />
        </div>
        <p className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
          Display Format: DD/MM/YYYY
        </p>
        <p className="text-2xl font-extrabold text-[#0F172A] tracking-wide tabular-nums">
          {formattedDisplay || 'DD/MM/YYYY'}
        </p>
        {isSavedAndMatches && (
          <p className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Date of Birth Confirmed &amp; Saved
          </p>
        )}
      </BlueGoldCard>

      {/* Day / Month / Year Dropdown Selectors */}
      <div className="bg-white rounded-2xl border border-[#DCE6F5] p-4 space-y-4 shadow-xs">
        <h2 className="text-xs font-bold text-[#0F172A]">Date of Birth</h2>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label
              htmlFor="dob-day"
              className="block text-[11px] font-semibold text-[#475569]"
            >
              Select Day
            </label>
            <select
              id="dob-day"
              value={day || ''}
              onChange={(e) => handleDayChange(Number(e.target.value) || 0)}
              className="w-full h-11 px-2.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm font-semibold text-[#0F172A] bg-white"
            >
              <option value="">Day</option>
              {days.map((d) => (
                <option key={d} value={d}>
                  {String(d).padStart(2, '0')}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="dob-month"
              className="block text-[11px] font-semibold text-[#475569]"
            >
              Select Month
            </label>
            <select
              id="dob-month"
              value={month || ''}
              onChange={(e) => handleMonthChange(Number(e.target.value) || 0)}
              className="w-full h-11 px-2 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-xs font-semibold text-[#0F172A] bg-white"
            >
              <option value="">Month</option>
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="dob-year"
              className="block text-[11px] font-semibold text-[#475569]"
            >
              Select Year
            </label>
            <select
              id="dob-year"
              value={year || ''}
              onChange={(e) => handleYearChange(Number(e.target.value) || 0)}
              className="w-full h-11 px-2.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm font-semibold text-[#0F172A] bg-white"
            >
              <option value="">Year</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Calendar Date Picker */}
        <div className="space-y-1.5 pt-2 border-t border-[#F1F5F9]">
          <label
            htmlFor="dob-calendar-picker"
            className="block text-[11px] font-semibold text-[#475569]"
          >
            Calendar Date Picker
          </label>
          <input
            id="dob-calendar-picker"
            type="date"
            min="1920-01-01"
            max={maxIsoDate}
            value={isoPickerValue}
            onChange={(e) => handleCalendarPickerChange(e.target.value)}
            className="w-full h-12 px-3.5 rounded-xl border border-[#CBD5E1] focus:border-[#0B4FD6] focus:ring-2 focus:ring-[#0B4FD6]/20 outline-none text-sm font-semibold text-[#0F172A] bg-white"
          />
        </div>
      </div>

      {/* Explicit Confirmation Checkbox */}
      <label className="flex items-start gap-3 rounded-2xl border border-[#C9DDFB] bg-[#F5F9FF] p-4 cursor-pointer">
        <input
          type="checkbox"
          checked={checkedConfirm}
          onChange={(e) => {
            setLocalError(null);
            setCheckedConfirm(e.target.checked);
          }}
          className="mt-0.5 w-4.5 h-4.5 rounded accent-[#0B4FD6] shrink-0 cursor-pointer"
        />
        <span className="text-xs leading-relaxed text-[#0F172A] font-medium">
          I confirm my date of birth
          {formattedDisplay ? ` (${formattedDisplay})` : ''} matches my official government
          ID and PAN card.
        </span>
      </label>

      {/* Confirm Date of Birth Button */}
      <button
        type="button"
        disabled={saving || !formattedDisplay || !checkedConfirm}
        onClick={() => void handleConfirmClick()}
        className="w-full h-12 rounded-2xl bg-[#0B4FD6] hover:bg-[#0A42B5] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        {saving ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Confirming...
          </>
        ) : (
          <>
            <CheckCircle2 className="w-4 h-4" />
            Confirm Date of Birth
          </>
        )}
      </button>

      {displayError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{displayError}</span>
        </div>
      )}
    </PaymentScreenShell>
  );
}
