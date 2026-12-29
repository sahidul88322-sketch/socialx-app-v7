import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
}

export function PWAInstallButton({ className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`w-full px-3.5 py-3 bg-white rounded-2xl border border-[#E4E6EB]/70 shadow-xs hover:bg-[#F7F8FA] flex items-center justify-between text-left cursor-pointer transition-colors ${className}`}
      >
        <span className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-xl bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center shrink-0">
            <Download className="w-4.5 h-4.5" />
          </span>
          <span>
            <span className="block text-[14px] font-bold text-[#050505] leading-tight">
              Install SocialX App
            </span>
            <span className="block text-[11.5px] text-[#65676B]">
              Add to home screen with notifications
            </span>
          </span>
        </span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`w-full px-3.5 py-3 bg-white rounded-2xl border border-[#E4E6EB]/70 shadow-xs hover:bg-[#F7F8FA] flex items-center justify-between text-left cursor-pointer transition-colors ${className}`}
        >
          <span className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-xl bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center shrink-0">
              <Download className="w-4.5 h-4.5" />
            </span>
            <span>
              <span className="block text-[14px] font-bold text-[#050505] leading-tight">
                Install SocialX on iPhone
              </span>
              <span className="block text-[11.5px] text-[#65676B]">
                Tap for Add to Home Screen steps
              </span>
            </span>
          </span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[16px] font-bold text-[#050505]">
                  Install SocialX on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#65676B] cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>
              <p className="text-[13.5px] text-[#52627A] leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-xl bg-[#1877F2] text-white text-sm font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
