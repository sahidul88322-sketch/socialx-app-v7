import { Avatar } from '../Avatar';

interface SaveLoginInfoScreenProps {
  displayName: string;
  email: string;
  photoURL: string;
  onSave: () => void;
  onNotNow: () => void;
  onUseAnotherAccount?: () => void;
}

export function SaveLoginInfoScreen({
  displayName,
  email,
  photoURL,
  onSave,
  onNotNow,
  onUseAnotherAccount,
}: SaveLoginInfoScreenProps) {
  return (
    <div className="min-h-screen bg-white text-[#050505] flex flex-col">
      <div className="pt-safe shrink-0 bg-white" aria-hidden="true" />

      <main className="flex-1 px-5 pt-14 max-w-[440px] w-full mx-auto">
        <h1 className="text-[28px] font-bold tracking-tight text-[#050505] leading-tight">
          Save your login info to SocialX?
        </h1>
        <p className="mt-2.5 text-[15.5px] text-[#52627A] leading-relaxed">
          We&apos;ll remember your account email for{' '}
          <span className="font-semibold text-[#050505]">{displayName || 'your account'}</span> on
          this device so it&apos;s faster next time you log in. Your password is never stored.
        </p>

        <div className="mt-7 rounded-2xl border border-[#D8DCE3] px-4 py-3.5 flex items-center gap-3.5 bg-white">
          <Avatar src={photoURL} name={displayName || email || 'User'} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-[16.5px] font-bold text-[#050505] truncate">
              {displayName || 'SocialX User'}
            </p>
            {email && (
              <p className="text-[13px] text-[#65676B] truncate">{email}</p>
            )}
          </div>
        </div>
      </main>

      <footer className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 max-w-[440px] w-full mx-auto space-y-2.5">
        <button
          type="button"
          onClick={onSave}
          className="w-full h-12 rounded-full bg-[#1877F2] hover:bg-[#1463CC] active:bg-[#1155B0] text-white text-[16px] font-semibold transition-colors cursor-pointer"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onNotNow}
          className="w-full h-12 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] active:bg-[#D8DADF] text-[#050505] text-[16px] font-semibold transition-colors cursor-pointer"
        >
          Not now
        </button>
        {onUseAnotherAccount && (
          <button
            type="button"
            onClick={onUseAnotherAccount}
            className="w-full h-10 rounded-full text-[#1877F2] hover:bg-[#E7F3FF] text-[14.5px] font-semibold transition-colors cursor-pointer"
          >
            Log in with another account
          </button>
        )}
      </footer>
    </div>
  );
}
