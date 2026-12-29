import {
  Ban,
  Bell,
  BellOff,
  Flag,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  ShieldCheck,
  Trash2,
  User,
  Video,
  X,
} from 'lucide-react';
import type { CallRecord } from '../types/socialx';
import { formatCallDuration } from '../lib/callConfig';
import { formatRelativeTime } from '../lib/validation';
import { Avatar } from './Avatar';

interface ChatInfoDrawerProps {
  open: boolean;
  currentUserId: string;
  peer: {
    uid: string;
    name: string;
    username?: string;
    photo: string;
  };
  online: boolean;
  muted: boolean;
  blocked: boolean;
  peerCalls: CallRecord[];
  onClose: () => void;
  onViewProfile: (uid: string) => void;
  onAudioCall: () => void;
  onVideoCall: () => void;
  onToggleMute: () => void;
  onToggleBlock: () => void;
  onOpenReport: () => void;
  onDeleteConversation: () => void;
}

export function ChatInfoDrawer({
  open,
  currentUserId,
  peer,
  online,
  muted,
  blocked,
  peerCalls,
  onClose,
  onViewProfile,
  onAudioCall,
  onVideoCall,
  onToggleMute,
  onToggleBlock,
  onOpenReport,
  onDeleteConversation,
}: ChatInfoDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/45 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[88dvh] bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E9F3] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E9F3] flex items-center justify-between">
          <h3 className="text-base font-bold text-[#0F172A]">Chat information</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat information"
            className="w-9 h-9 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center text-[#334155] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Peer Profile Summary */}
          <div className="flex flex-col items-center text-center gap-2">
            <div className="relative">
              <Avatar src={peer.photo} name={peer.name} size="xl" />
              {!blocked && online && (
                <span className="absolute right-0.5 bottom-0.5 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white" />
              )}
            </div>
            <div>
              <h4 className="text-lg font-bold text-[#0F172A]">{peer.name}</h4>
              <p className="text-xs text-[#64748B]">
                {blocked
                  ? 'Blocked'
                  : online
                    ? 'Active now'
                    : peer.username
                      ? `@${peer.username}`
                      : 'SocialX member'}
              </p>
            </div>

            <div className="flex items-center gap-3 mt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewProfile(peer.uid);
                }}
                className="flex flex-col items-center gap-1 px-3 py-2 rounded-xl hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-[#F1F5F9] flex items-center justify-center">
                  <User className="w-4.5 h-4.5" />
                </span>
                Profile
              </button>
              <button
                type="button"
                disabled={blocked}
                onClick={() => {
                  onClose();
                  onAudioCall();
                }}
                className="flex flex-col items-center gap-1 px-3 py-2 rounded-xl hover:bg-[#F1F5F9] disabled:opacity-45 text-xs font-medium text-[#0F172A] cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center">
                  <Phone className="w-4.5 h-4.5" />
                </span>
                Audio
              </button>
              <button
                type="button"
                disabled={blocked}
                onClick={() => {
                  onClose();
                  onVideoCall();
                }}
                className="flex flex-col items-center gap-1 px-3 py-2 rounded-xl hover:bg-[#F1F5F9] disabled:opacity-45 text-xs font-medium text-[#0F172A] cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-[#EAF2FE] text-[#1877F2] flex items-center justify-center">
                  <Video className="w-4.5 h-4.5" />
                </span>
                Video
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="flex flex-col items-center gap-1 px-3 py-2 rounded-xl hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-[#F1F5F9] flex items-center justify-center">
                  {muted ? <Bell className="w-4.5 h-4.5" /> : <BellOff className="w-4.5 h-4.5" />}
                </span>
                {muted ? 'Unmute' : 'Mute'}
              </button>
            </div>
          </div>

          {/* Privacy & Safety Actions */}
          <div className="rounded-2xl border border-[#E2E9F3] divide-y divide-[#F1F5F9] overflow-hidden">
            <button
              type="button"
              onClick={onToggleBlock}
              className={`w-full px-4 py-3 flex items-center gap-3 text-sm font-semibold text-left cursor-pointer ${
                blocked
                  ? 'text-[#1877F2] hover:bg-[#EAF2FE]/60'
                  : 'text-rose-600 hover:bg-rose-50'
              }`}
            >
              {blocked ? <ShieldCheck className="w-4.5 h-4.5" /> : <Ban className="w-4.5 h-4.5" />}
              <span>{blocked ? `Unblock ${peer.name}` : `Block ${peer.name}`}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReport();
              }}
              className="w-full px-4 py-3 flex items-center gap-3 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFD] text-left cursor-pointer"
            >
              <Flag className="w-4.5 h-4.5 text-amber-600" />
              <span>Report {peer.name}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onDeleteConversation();
              }}
              className="w-full px-4 py-3 flex items-center gap-3 text-sm font-medium text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
            >
              <Trash2 className="w-4.5 h-4.5" />
              <span>Delete conversation</span>
            </button>
          </div>

          {/* Recent Call History With This User */}
          <div className="space-y-2">
            <h5 className="text-xs font-bold uppercase tracking-wide text-[#64748B] px-1">
              Recent calls
            </h5>
            {peerCalls.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-[#F8FAFD] rounded-2xl px-4 py-4 text-center border border-[#E2E9F3]">
                No calls with {peer.name} yet.
              </p>
            ) : (
              <div className="rounded-2xl border border-[#E2E9F3] divide-y divide-[#F1F5F9] overflow-hidden">
                {peerCalls.slice(0, 8).map((c) => {
                  const outgoing = c.callerId === currentUserId;
                  const missed = c.status === 'missed' || c.status === 'rejected';
                  return (
                    <div key={c.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                            missed && !outgoing
                              ? 'bg-rose-100 text-rose-600'
                              : 'bg-[#F1F5F9] text-[#334155]'
                          }`}
                        >
                          {missed && !outgoing ? (
                            <PhoneMissed className="w-4 h-4" />
                          ) : outgoing ? (
                            <PhoneOutgoing className="w-4 h-4" />
                          ) : (
                            <PhoneIncoming className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0F172A] truncate">
                            {c.type === 'video' ? 'Video call' : 'Audio call'} ·{' '}
                            {missed
                              ? c.status === 'rejected'
                                ? 'Declined'
                                : 'Missed'
                              : c.durationSec > 0
                                ? formatCallDuration(c.durationSec)
                                : outgoing
                                  ? 'Outgoing'
                                  : 'Incoming'}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {formatRelativeTime(c.createdAt)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
