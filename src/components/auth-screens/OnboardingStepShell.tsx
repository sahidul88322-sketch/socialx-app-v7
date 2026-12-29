import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

interface OnboardingStepShellProps {
  step: number;
  totalSteps: number;
  title: string;
  subtitle?: string;
  onBack: () => void;
  onOpenLogin?: () => void;
  alreadyHaveAccountLabel?: string;
  children: ReactNode;
}

export function OnboardingStepShell({
  step,
  totalSteps,
  title,
  subtitle,
  onBack,
  onOpenLogin,
  alreadyHaveAccountLabel = 'Already have an account? Log in',
  children,
}: OnboardingStepShellProps) {
  const progressPct = Math.min(100, Math.max(0, (step / totalSteps) * 100));

  return (
    <div className="min-h-screen bg-white text-[#050505] flex flex-col">
      <header className="pt-safe shrink-0 bg-white sticky top-0 z-10">
        <div className="h-14 px-2 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-11 h-11 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <span className="pr-4 text-[13px] font-medium text-[#65676B] tabular-nums">
            {step} of {totalSteps}
          </span>
        </div>
        <div className="w-full h-0.5 bg-[#E4E6EB]" aria-hidden="true">
          <div
            className="h-full bg-[#1877F2] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      <main className="flex-1 flex flex-col px-5 pt-6 max-w-[440px] w-full mx-auto">
        <h1 className="text-[26px] font-bold tracking-tight text-[#050505] leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 text-[15px] text-[#52627A] leading-relaxed">
            {subtitle}
          </p>
        )}

        <div className="mt-6 flex-1 flex flex-col">{children}</div>
      </main>

      {onOpenLogin && (
        <footer className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 text-center">
          <button
            type="button"
            onClick={onOpenLogin}
            className="text-[14.5px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
          >
            {alreadyHaveAccountLabel}
          </button>
        </footer>
      )}
    </div>
  );
}
