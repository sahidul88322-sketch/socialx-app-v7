import type { ReactNode } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import type { PaymentAccountStatus } from '../../types/socialx';

export function getPaymentStatusBadge(status: PaymentAccountStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'verified':
      return {
        label: 'Verified',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'pending_verification':
      return {
        label: 'Pending verification',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'paused':
      return {
        label: 'Paused',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    default:
      return {
        label: 'Not set',
        className: 'bg-[#EEF2F7] text-[#475569] border-[#CBD5E1]',
      };
  }
}

interface PaymentScreenShellProps {
  title: string;
  stepBadge?: string;
  subtitle?: string;
  onBack: () => void;
  backLabel?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function PaymentScreenShell({
  title,
  stepBadge,
  subtitle,
  onBack,
  backLabel = 'Back',
  children,
  footer,
}: PaymentScreenShellProps) {
  return (
    <div className="min-h-dvh w-full bg-[#F4F7FC] flex flex-col overflow-x-hidden">
      <div className="status-bar-inset sticky top-0 z-30" aria-hidden="true" />
      {/* Royal Blue Header */}
      <header className="sticky top-0 z-20 bg-gradient-to-r from-[#0A42B5] via-[#0B4FD6] to-[#135CE8] text-white shadow-sm">
        <div className="max-w-lg mx-auto px-3 h-15 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            className="w-10 h-10 rounded-full hover:bg-white/15 active:bg-white/20 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex-1 min-w-0 text-center">
            <h1 className="text-[16.5px] font-bold tracking-tight truncate">{title}</h1>
            {stepBadge && (
              <p className="text-[11px] font-medium text-blue-100/95 leading-tight">
                {stepBadge}
              </p>
            )}
          </div>

          <div className="w-10 h-10 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-amber-200/95" />
          </div>
        </div>
      </header>

      {/* Main Independent Screen Body */}
      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-5 flex flex-col gap-4">
        {subtitle && (
          <p className="text-[13.5px] leading-relaxed text-[#475569] px-0.5">{subtitle}</p>
        )}
        {children}
      </main>

      {/* Optional Sticky Bottom Action Bar */}
      {footer && (
        <footer className="sticky bottom-0 z-10 bg-white/95 backdrop-blur-sm border-t border-[#DCE6F5]">
          <div className="max-w-lg mx-auto px-4 py-3.5">{footer}</div>
        </footer>
      )}
    </div>
  );
}

export function BlueGoldCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-[#C9DDFB] bg-gradient-to-br from-[#EAF2FF] via-[#FFFFFF] to-[#FFF7DF] p-4 shadow-xs ${className}`}
    >
      {children}
    </div>
  );
}
