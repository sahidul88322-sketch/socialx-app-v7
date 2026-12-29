import { ArrowLeft } from 'lucide-react';
import type { PublicUser } from '../../types/socialx';
import type { AuthScreenCopy } from '../../lib/authRoutes';
import { Avatar } from '../Avatar';

interface LogoutConfirmScreenProps {
  currentUser: PublicUser | null;
  copy: AuthScreenCopy;
  loading: boolean;
  onConfirmLogout: () => void;
  onCancel: () => void;
}

export function LogoutConfirmScreen({
  currentUser,
  copy,
  loading,
  onConfirmLogout,
  onCancel,
}: LogoutConfirmScreenProps) {
  return (
    <div className="min-h-screen bg-white text-[#050505] flex flex-col">
      {/* Top Bar */}
      <header className="pt-safe shrink-0 bg-white">
        <div className="h-14 px-2 flex items-center">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Back"
          className="w-11 h-11 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-6 h-6" />
        </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col justify-center px-6 pb-12 max-w-[440px] w-full mx-auto text-center">
        {currentUser && (
          <div className="flex flex-col items-center mb-6">
            <Avatar src={currentUser.photoURL} name={currentUser.displayName} size="lg" />
            <p className="mt-3 text-[17px] font-bold text-[#050505]">
              {currentUser.displayName}
            </p>
            <p className="text-[13px] text-[#65676B]">@{currentUser.username}</p>
          </div>
        )}

        <h1 className="text-[26px] font-bold tracking-tight text-[#050505]">
          {copy.logoutTitle}
        </h1>
        <p className="mt-2.5 text-[15px] text-[#52627A] leading-relaxed">
          {copy.logoutSubtitle}
        </p>

        <div className="mt-8 space-y-3">
          <button
            type="button"
            disabled={loading}
            onClick={onConfirmLogout}
            className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] disabled:opacity-60 text-white text-[16px] font-semibold transition-colors cursor-pointer"
          >
            {loading ? 'Logging out...' : copy.logoutConfirm}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="w-full h-12 rounded-full bg-[#E4E6EB] hover:bg-[#D8DADF] active:bg-[#CFD2D7] disabled:opacity-60 text-[#050505] text-[16px] font-semibold transition-colors cursor-pointer"
          >
            {copy.cancel}
          </button>
        </div>
      </main>

      <footer className="pb-8 text-center">
        <span className="text-[14px] font-bold tracking-tight text-[#65676B]">
          Social<span className="text-[#1877F2]">X</span>
        </span>
      </footer>
    </div>
  );
}
