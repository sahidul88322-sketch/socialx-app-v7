import { Phone, PhoneOff, Video } from 'lucide-react';
import type { CallRecord } from '../types/socialx';
import { Avatar } from './Avatar';

interface IncomingCallModalProps {
  call: CallRecord;
  accepting?: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCallModal({
  call,
  accepting = false,
  onAccept,
  onDecline,
}: IncomingCallModalProps) {
  const isVideo = call.type === 'video';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Incoming ${isVideo ? 'video' : 'audio'} call from ${call.callerName}`}
      className="fixed inset-0 z-[120] bg-[#0B1120]/95 backdrop-blur-md text-white flex flex-col items-center justify-between px-6 py-12 safe-area-inset"
    >
      <div className="flex flex-col items-center gap-2 pt-4">
        <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold tracking-wide uppercase text-sky-200">
          {isVideo ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
          {isVideo ? 'Incoming Video Call' : 'Incoming Audio Call'}
        </span>
      </div>

      <div className="flex flex-col items-center text-center gap-5 my-auto">
        <div className="relative flex items-center justify-center">
          <span className="absolute w-40 h-40 rounded-full bg-[#1877F2]/25 animate-ping" />
          <span className="absolute w-32 h-32 rounded-full bg-[#1877F2]/35 animate-pulse" />
          <div className="relative w-28 h-28 rounded-full ring-4 ring-white/25 overflow-hidden bg-[#1E293B] flex items-center justify-center">
            <Avatar src={call.callerPhotoURL} name={call.callerName} size="xl" />
          </div>
        </div>
        <div className="space-y-1.5 max-w-xs">
          <h2 className="text-2xl font-bold tracking-tight truncate">{call.callerName}</h2>
          <p className="text-sm text-slate-300">
            {accepting
              ? 'Connecting...'
              : `SocialX ${isVideo ? 'video' : 'audio'} call`}
          </p>
        </div>
      </div>

      <div className="w-full max-w-xs flex items-center justify-around pb-4">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            disabled={accepting}
            onClick={onDecline}
            aria-label="Decline call"
            className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 active:scale-95 disabled:opacity-50 text-white flex items-center justify-center shadow-lg transition-all cursor-pointer"
          >
            <PhoneOff className="w-7 h-7" />
          </button>
          <span className="text-xs font-medium text-slate-300">Decline</span>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            disabled={accepting}
            onClick={onAccept}
            aria-label="Accept call"
            className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 disabled:opacity-50 text-white flex items-center justify-center shadow-lg transition-all cursor-pointer"
          >
            {isVideo ? <Video className="w-7 h-7" /> : <Phone className="w-7 h-7" />}
          </button>
          <span className="text-xs font-medium text-emerald-300">
            {accepting ? 'Joining...' : 'Accept'}
          </span>
        </div>
      </div>
    </div>
  );
}
