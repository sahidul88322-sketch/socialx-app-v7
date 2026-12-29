import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Globe,
  Image as ImageIcon,
  Lock,
  MapPin,
  MoreHorizontal,
  Music,
  Palette,
  Pencil,
  Plus,
  Smile,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { FeedPost, PublicUser } from '../types/socialx';
import { subscribeMyPosts } from '../lib/socialxService';
import { STORY_MUSIC_TRACKS } from '../lib/storyMusic';
import { Avatar } from './Avatar';

type CalendarStep = 'calendar' | 'compose' | 'schedule';
type AudienceOption = 'Public' | 'Friends' | 'Only me';

export interface ScheduledPostItem {
  id: string;
  text: string;
  mediaDataUrl?: string;
  audience: AudienceOption;
  album?: string;
  aiLabel: boolean;
  musicTitle?: string;
  musicArtist?: string;
  location?: string;
  feeling?: string;
  taggedPeople?: string;
  bgGradient?: string;
  filterClass?: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM
  createdAt: string;
}

const BG_GRADIENTS = [
  { id: 'none', label: 'None', className: '' },
  {
    id: 'ocean',
    label: 'Ocean',
    className: 'bg-gradient-to-br from-[#0866FF] to-[#3B82F6] text-white',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    className: 'bg-gradient-to-br from-[#F97316] via-[#EC4899] to-[#8B5CF6] text-white',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    className: 'bg-gradient-to-br from-[#059669] to-[#0D9488] text-white',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    className: 'bg-gradient-to-br from-[#0F172A] to-[#334155] text-white',
  },
];

const PHOTO_FILTERS = [
  { id: 'normal', label: 'Normal', className: '' },
  { id: 'vivid', label: 'Vivid', className: 'contrast-110 saturate-125' },
  { id: 'warm', label: 'Warm', className: 'sepia-[.22] saturate-115 brightness-105' },
  { id: 'mono', label: 'B&W', className: 'grayscale contrast-110' },
];

const ALBUM_OPTIONS = [
  'Timeline Photos',
  'Moments',
  'Creator Highlights',
  'Travel',
];

const FEELING_OPTIONS = [
  'Happy',
  'Blessed',
  'Excited',
  'Grateful',
  'Inspired',
  'Relaxed',
];

function getStorageKey(uid: string): string {
  return `socialx_scheduled_posts_${uid}`;
}

function readScheduledPosts(uid: string): ScheduledPostItem[] {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScheduledPostItem[]) : [];
  } catch {
    return [];
  }
}

function writeScheduledPosts(uid: string, items: ScheduledPostItem[]): boolean {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatMonthHeading(date: Date): string {
  return `${date.toLocaleDateString('en-US', { month: 'short' })}, ${date.getFullYear()}`;
}

function getPostTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof value === 'object' && value !== null) {
    const v = value as { toMillis?: () => number; seconds?: number };
    if (typeof v.toMillis === 'function') return v.toMillis();
    if (typeof v.seconds === 'number') return v.seconds * 1000;
  }
  return 0;
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Empty image data'));
        return;
      }
      const img = new window.Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const maxSide = 720;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } catch {
          resolve(result);
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

interface CreatorCalendarViewProps {
  currentUser: PublicUser | null;
  dashboardLabel: string;
  onBack: () => void;
  onNotify?: (msg: string) => void;
}

export function CreatorCalendarView({
  currentUser,
  dashboardLabel,
  onBack,
  onNotify,
}: CreatorCalendarViewProps) {
  const uid = currentUser?.uid || 'guest';
  const displayName = (currentUser?.displayName || '').trim() || 'Creator';

  const today = useMemo(() => new Date(), []);
  const [step, setStep] = useState<CalendarStep>('calendar');
  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    toDateKey(today)
  );

  const [scheduledPosts, setScheduledPosts] = useState<ScheduledPostItem[]>(() =>
    readScheduledPosts(uid)
  );
  const [publishedPosts, setPublishedPosts] = useState<FeedPost[]>([]);

  // Compose state
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<AudienceOption>('Public');
  const [album, setAlbum] = useState('');
  const [aiLabelOn, setAiLabelOn] = useState(false);
  const [mediaDataUrl, setMediaDataUrl] = useState('');
  const [filterIdx, setFilterIdx] = useState(0);
  const [bgIdx, setBgIdx] = useState(0);
  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('');
  const [location, setLocation] = useState('');
  const [feeling, setFeeling] = useState('');
  const [taggedPeople, setTaggedPeople] = useState('');
  const [scheduleDate, setScheduleDate] = useState(() => toDateKey(today));
  const [scheduleTime, setScheduleTime] = useState('10:00');
  const [toolbarExpanded, setToolbarExpanded] = useState(true);
  const [composeError, setComposeError] = useState('');

  // Sheets & pickers
  const [showAiSheet, setShowAiSheet] = useState(false);
  const [showAiLearnMore, setShowAiLearnMore] = useState(false);
  const [showAudienceSheet, setShowAudienceSheet] = useState(false);
  const [showAlbumSheet, setShowAlbumSheet] = useState(false);
  const [customAlbum, setCustomAlbum] = useState('');
  const [showMusicSheet, setShowMusicSheet] = useState(false);
  const [musicQuery, setMusicQuery] = useState('');
  const [showFeelingSheet, setShowFeelingSheet] = useState(false);
  const [showTagInput, setShowTagInput] = useState(false);
  const [showLocationInput, setShowLocationInput] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const dayStripRef = useRef<HTMLDivElement | null>(null);
  const selectedDayBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setScheduledPosts(readScheduledPosts(uid));
  }, [uid]);

  useEffect(() => {
    if (!currentUser?.uid) {
      setPublishedPosts([]);
      return;
    }
    const unsub = subscribeMyPosts(
      currentUser.uid,
      (list) => setPublishedPosts(list),
      () => {
        // Ignore offline/permission errors silently in Calendar view
      }
    );
    return () => unsub();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (step === 'calendar' && selectedDayBtnRef.current) {
      selectedDayBtnRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'start',
        block: 'nearest',
      });
    }
  }, [step, viewMonth]);

  const daysInViewMonth = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const total = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: total }, (_, idx) => {
      const d = new Date(year, month, idx + 1);
      return {
        key: toDateKey(d),
        weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: idx + 1,
      };
    });
  }, [viewMonth]);

  const publishedByDate = useMemo(() => {
    const map: Record<string, FeedPost[]> = {};
    for (const post of publishedPosts) {
      const ms = getPostTimestampMs(post.createdAt);
      if (!ms) continue;
      const key = toDateKey(new Date(ms));
      if (!map[key]) map[key] = [];
      map[key].push(post);
    }
    return map;
  }, [publishedPosts]);

  const scheduledByDate = useMemo(() => {
    const map: Record<string, ScheduledPostItem[]> = {};
    for (const item of scheduledPosts) {
      if (!map[item.scheduledDate]) map[item.scheduledDate] = [];
      map[item.scheduledDate].push(item);
    }
    Object.values(map).forEach((arr) =>
      arr.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime))
    );
    return map;
  }, [scheduledPosts]);

  const selectedScheduled = scheduledByDate[selectedDateKey] || [];
  const selectedPublished = publishedByDate[selectedDateKey] || [];
  const hasAnyForDate =
    selectedScheduled.length > 0 || selectedPublished.length > 0;

  const canProceedCompose = Boolean(caption.trim() || mediaDataUrl);

  const filteredTracks = useMemo(() => {
    const q = musicQuery.trim().toLowerCase();
    return STORY_MUSIC_TRACKS.filter((t) => {
      if (t.id === 'none') return true;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q)
      );
    }).slice(0, 20);
  }, [musicQuery]);

  function openCompose() {
    setCaption('');
    setAudience('Public');
    setAlbum('');
    setAiLabelOn(false);
    setMediaDataUrl('');
    setFilterIdx(0);
    setBgIdx(0);
    setMusicTitle('');
    setMusicArtist('');
    setLocation('');
    setFeeling('');
    setTaggedPeople('');
    setScheduleDate(selectedDateKey);
    setScheduleTime('10:00');
    setToolbarExpanded(true);
    setComposeError('');
    setShowTagInput(false);
    setShowLocationInput(false);
    setStep('compose');
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setMediaDataUrl(dataUrl);
      setBgIdx(0);
      setToolbarExpanded(false);
      setComposeError('');
    } catch {
      setComposeError('Could not load the selected photo.');
    }
  }

  function handleSaveSchedule() {
    setComposeError('');
    if (!scheduleDate) {
      setComposeError('Please choose a schedule date.');
      return;
    }
    const newItem: ScheduledPostItem = {
      id: `sched_${Date.now()}`,
      text: caption.trim(),
      mediaDataUrl: mediaDataUrl || undefined,
      audience,
      album: album || undefined,
      aiLabel: aiLabelOn,
      musicTitle: musicTitle || undefined,
      musicArtist: musicArtist || undefined,
      location: location.trim() || undefined,
      feeling: feeling || undefined,
      taggedPeople: taggedPeople.trim() || undefined,
      bgGradient:
        !mediaDataUrl && bgIdx > 0 ? BG_GRADIENTS[bgIdx].className : undefined,
      filterClass: mediaDataUrl ? PHOTO_FILTERS[filterIdx].className : undefined,
      scheduledDate: scheduleDate,
      scheduledTime: scheduleTime || '10:00',
      createdAt: new Date().toISOString(),
    };
    const nextList = [newItem, ...scheduledPosts];
    const ok = writeScheduledPosts(uid, nextList);
    if (!ok && newItem.mediaDataUrl) {
      // Retry without storing the large image data URL if quota is tight
      const liteItem = { ...newItem, mediaDataUrl: undefined };
      const liteList = [liteItem, ...scheduledPosts];
      writeScheduledPosts(uid, liteList);
      setScheduledPosts(liteList);
      onNotify?.('Post scheduled (photo skipped due to storage limit)');
    } else {
      setScheduledPosts(nextList);
      onNotify?.('Post scheduled');
    }

    const [y, m, d] = scheduleDate.split('-').map(Number);
    if (y && m && d) {
      setViewMonth(new Date(y, m - 1, 1));
    }
    setSelectedDateKey(scheduleDate);
    setStep('calendar');
  }

  function handleDeleteScheduled(id: string) {
    const nextList = scheduledPosts.filter((item) => item.id !== id);
    writeScheduledPosts(uid, nextList);
    setScheduledPosts(nextList);
    onNotify?.('Scheduled post removed');
  }

  function shiftMonth(delta: number) {
    setViewMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1)
    );
  }

  const AudienceIcon =
    audience === 'Friends' ? Users : audience === 'Only me' ? Lock : Globe;

  return (
    <div
      className="fixed inset-0 z-[82] bg-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Calendar"
    >
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* ==================== CALENDAR VIEW ==================== */}
      {step === 'calendar' && (
        <>
          <header className="bg-white border-b border-[#F0F2F5] shrink-0">
            <div className="max-w-2xl mx-auto h-14 px-3 flex items-center gap-2">
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="text-[19px] font-bold text-[#050505] leading-tight truncate">
                  {dashboardLabel}
                </h1>
                <p className="text-[13px] text-[#65676B] leading-none mt-0.5">
                  Calendar
                </p>
              </div>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto bg-white">
            <div className="max-w-2xl mx-auto px-4 pt-3 pb-12 space-y-5">
              {/* Month Heading */}
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-bold text-[#050505]">
                  {formatMonthHeading(viewMonth)}
                </h2>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() => shiftMonth(-1)}
                    className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() => shiftMonth(1)}
                    className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Horizontal Day Strip */}
              <div
                ref={dayStripRef}
                className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar"
              >
                {daysInViewMonth.map((day) => {
                  const isSelected = day.key === selectedDateKey;
                  const hasSched = (scheduledByDate[day.key]?.length || 0) > 0;
                  const hasPub = (publishedByDate[day.key]?.length || 0) > 0;
                  return (
                    <button
                      key={day.key}
                      ref={isSelected ? selectedDayBtnRef : undefined}
                      type="button"
                      onClick={() => setSelectedDateKey(day.key)}
                      className={`w-[72px] h-[76px] rounded-xl border shrink-0 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#E7F3FF] border-[#0866FF] text-[#0866FF]'
                          : 'bg-white border-[#E4E6EB] text-[#050505] hover:bg-[#F7F8FA]'
                      }`}
                    >
                      <span
                        className={`text-[13.5px] font-medium leading-tight ${
                          isSelected ? 'text-[#0866FF]' : 'text-[#65676B]'
                        }`}
                      >
                        {day.weekday}
                      </span>
                      <span className="text-[19px] font-bold leading-tight">
                        {day.dayNum}
                      </span>
                      <span className="h-1.5 flex items-center gap-1 mt-0.5">
                        {hasSched && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0866FF]" />
                        )}
                        {hasPub && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#31A24C]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Empty State vs Posts List */}
              {!hasAnyForDate ? (
                <div className="pt-10 pb-8 flex flex-col items-center text-center space-y-3">
                  {/* Minimal document + magnifying glass illustration */}
                  <div className="w-28 h-28 flex items-center justify-center">
                    <svg
                      viewBox="0 0 120 120"
                      className="w-28 h-28"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M32 22h34l18 18v52a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6Z"
                        fill="#FFFFFF"
                        stroke="#050505"
                        strokeWidth="2.8"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M66 22v14a4 4 0 0 0 4 4h14"
                        stroke="#050505"
                        strokeWidth="2.8"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx="67"
                        cy="64"
                        r="21"
                        fill="#93C5FD"
                        fillOpacity="0.88"
                        stroke="#1D4ED8"
                        strokeWidth="3.5"
                      />
                      <path
                        d="M82 79l16 16"
                        stroke="#2563EB"
                        strokeWidth="8"
                        strokeLinecap="round"
                      />
                      <path
                        d="M55 56a14 14 0 0 1 12-6"
                        stroke="#FFFFFF"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeOpacity="0.7"
                      />
                    </svg>
                  </div>
                  <h3 className="text-[21px] font-bold text-[#65676B]">
                    No scheduled posts
                  </h3>
                  <p className="text-[15.5px] text-[#65676B] max-w-xs leading-snug">
                    You can create and schedule posts for a later date and time.
                  </p>
                  <button
                    type="button"
                    onClick={openCompose}
                    className="mt-2 h-11 px-6 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-[15.5px] font-semibold cursor-pointer transition-colors"
                  >
                    Create a post
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <p className="text-[14px] font-semibold text-[#65676B]">
                      {selectedScheduled.length + selectedPublished.length}{' '}
                      {selectedScheduled.length + selectedPublished.length === 1
                        ? 'post'
                        : 'posts'}{' '}
                      on {selectedDateKey}
                    </p>
                    <button
                      type="button"
                      onClick={openCompose}
                      className="h-9 px-3.5 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create a post</span>
                    </button>
                  </div>

                  {selectedScheduled.length > 0 && (
                    <section className="space-y-2.5">
                      <h3 className="text-[15px] font-bold text-[#050505]">
                        Scheduled
                      </h3>
                      {selectedScheduled.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-[#E4E6EB] bg-white p-3.5 shadow-[0_1px_4px_rgba(0,0,0,0.04)] space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F3FF] px-2.5 py-0.5 text-[12px] font-semibold text-[#0866FF]">
                                <Clock className="w-3.5 h-3.5" />
                                {item.scheduledTime}
                              </span>
                              <span className="text-[12.5px] text-[#65676B]">
                                {item.audience}
                              </span>
                              {item.aiLabel && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#F0F2F5] px-2 py-0.5 text-[11.5px] font-semibold text-[#050505]">
                                  <Sparkles className="w-3 h-3" />
                                  AI label
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              aria-label="Delete scheduled post"
                              onClick={() => handleDeleteScheduled(item.id)}
                              className="w-8 h-8 rounded-full hover:bg-red-50 flex items-center justify-center text-[#65676B] hover:text-red-600 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex items-start gap-3">
                            {item.mediaDataUrl ? (
                              <img
                                src={item.mediaDataUrl}
                                alt="Scheduled preview"
                                className={`w-16 h-16 rounded-xl object-cover shrink-0 ${item.filterClass || ''}`}
                              />
                            ) : item.bgGradient ? (
                              <div
                                className={`w-16 h-16 rounded-xl shrink-0 flex items-center justify-center p-1.5 text-[10px] font-semibold text-center leading-tight ${item.bgGradient}`}
                              >
                                {(item.text || 'Post').slice(0, 28)}
                              </div>
                            ) : null}
                            <div className="min-w-0 flex-1 space-y-1">
                              {item.text && (
                                <p className="text-[14.5px] text-[#050505] leading-snug line-clamp-3">
                                  {item.text}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#65676B]">
                                {item.musicTitle && (
                                  <span className="inline-flex items-center gap-1">
                                    <Music className="w-3 h-3" />
                                    {item.musicTitle}
                                  </span>
                                )}
                                {item.album && <span>Album: {item.album}</span>}
                                {item.feeling && <span>Feeling {item.feeling}</span>}
                                {item.location && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <MapPin className="w-3 h-3" />
                                    {item.location}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </section>
                  )}

                  {selectedPublished.length > 0 && (
                    <section className="space-y-2.5">
                      <h3 className="text-[15px] font-bold text-[#050505]">
                        Published
                      </h3>
                      {selectedPublished.map((post) => (
                        <div
                          key={post.id}
                          className="rounded-2xl border border-[#E4E6EB] bg-white p-3.5 flex items-start gap-3"
                        >
                          {post.mediaType === 'image' && post.mediaURL ? (
                            <img
                              src={post.mediaURL}
                              alt="Post thumbnail"
                              className="w-16 h-16 rounded-xl object-cover shrink-0"
                            />
                          ) : post.thumbnailURL ? (
                            <img
                              src={post.thumbnailURL}
                              alt="Video thumbnail"
                              className="w-16 h-16 rounded-xl object-cover shrink-0"
                            />
                          ) : null}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#1E7E34]">
                                Published
                              </span>
                              <span className="text-[12px] text-[#65676B] capitalize">
                                {post.visibility}
                              </span>
                            </div>
                            <p className="text-[14.5px] text-[#050505] leading-snug line-clamp-2">
                              {post.text || post.title || 'Media post'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </section>
                  )}
                </div>
              )}
            </div>
          </main>
        </>
      )}

      {/* ==================== CREATE POST ==================== */}
      {step === 'compose' && (
        <>
          <header className="bg-white border-b border-[#E4E6EB] shrink-0">
            <div className="max-w-2xl mx-auto h-14 px-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setStep('calendar')}
                  aria-label="Back"
                  className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <h1 className="text-[18px] font-medium text-[#050505] truncate">
                  Create post
                </h1>
              </div>

              <button
                type="button"
                disabled={!canProceedCompose}
                onClick={() => {
                  setComposeError('');
                  setStep('schedule');
                }}
                className={`h-9 px-4 rounded-lg text-[15px] font-semibold transition-colors ${
                  canProceedCompose
                    ? 'bg-[#0866FF] hover:bg-[#0657D8] text-white cursor-pointer'
                    : 'bg-[#E4E6EB] text-[#A8ABAF] cursor-not-allowed'
                }`}
              >
                Next
              </button>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto bg-white flex flex-col">
            <div className="max-w-2xl w-full mx-auto flex-1 flex flex-col">
              {/* Profile & Option Chips */}
              <div className="px-4 pt-3.5 pb-2 flex items-start gap-3">
                <Avatar
                  src={currentUser?.photoURL}
                  name={displayName}
                  size="md"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div>
                    <p className="text-[16px] font-bold text-[#050505] leading-tight truncate">
                      {displayName}
                    </p>
                    {musicTitle && (
                      <p className="text-[13px] text-[#65676B] flex items-center gap-1 mt-0.5 leading-snug">
                        <Music className="w-3.5 h-3.5 shrink-0 text-[#050505]" />
                        <span className="truncate">
                          {musicTitle}
                          {musicArtist ? ` · ${musicArtist}` : ''}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAudienceSheet(true)}
                      className="h-7.5 px-2.5 rounded-lg bg-[#E7F3FF] text-[#0866FF] text-[13px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <AudienceIcon className="w-3.5 h-3.5" />
                      <span>{audience}</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>

                    {(mediaDataUrl || album) && (
                      <button
                        type="button"
                        onClick={() => setShowAlbumSheet(true)}
                        className="h-7.5 px-2.5 rounded-lg bg-[#E7F3FF] text-[#0866FF] text-[13px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {!album && <Plus className="w-3.5 h-3.5" />}
                        <span>{album || 'Album'}</span>
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowAiLearnMore(false);
                        setShowAiSheet(true);
                      }}
                      className={`h-7.5 px-2.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        aiLabelOn
                          ? 'bg-[#0866FF] text-white'
                          : 'bg-[#E7F3FF] text-[#0866FF]'
                      }`}
                    >
                      {aiLabelOn ? (
                        <Sparkles className="w-3.5 h-3.5" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>{aiLabelOn ? 'AI label on' : 'AI label off'}</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Meta Chips */}
              {(feeling || location || taggedPeople) && (
                <div className="px-4 py-1 flex flex-wrap gap-1.5">
                  {feeling && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4E5] px-2.5 py-1 text-[12.5px] font-medium text-[#B45309]">
                      <Smile className="w-3.5 h-3.5" />
                      Feeling {feeling}
                      <button
                        type="button"
                        onClick={() => setFeeling('')}
                        className="ml-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {location && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-1 text-[12.5px] font-medium text-[#B91C1C]">
                      <MapPin className="w-3.5 h-3.5" />
                      {location}
                      <button
                        type="button"
                        onClick={() => setLocation('')}
                        className="ml-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {taggedPeople && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F3FF] px-2.5 py-1 text-[12.5px] font-medium text-[#0866FF]">
                      <UserPlus className="w-3.5 h-3.5" />
                      with {taggedPeople}
                      <button
                        type="button"
                        onClick={() => setTaggedPeople('')}
                        className="ml-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
              )}

              {/* Caption Box */}
              <div className="px-4 py-2">
                {!mediaDataUrl && bgIdx > 0 ? (
                  <div
                    className={`rounded-2xl min-h-[220px] p-5 flex items-center justify-center ${BG_GRADIENTS[bgIdx].className}`}
                  >
                    <textarea
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="What's on your mind?"
                      rows={4}
                      className="w-full bg-transparent text-center text-[24px] font-bold placeholder:text-white/75 focus:outline-none resize-none"
                    />
                  </div>
                ) : (
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder={
                      mediaDataUrl
                        ? 'Say something about this photo...'
                        : "What's on your mind?"
                    }
                    rows={mediaDataUrl ? 2 : 5}
                    className="w-full bg-transparent text-[20px] text-[#050505] placeholder:text-[#65676B] focus:outline-none resize-none leading-snug"
                  />
                )}
              </div>

              {/* Inline Tag / Location inputs */}
              {showTagInput && (
                <div className="px-4 pb-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={taggedPeople}
                    onChange={(e) => setTaggedPeople(e.target.value)}
                    placeholder="Tag people by name"
                    className="flex-1 h-10 rounded-xl border border-[#CED0D4] px-3 text-[14.5px] focus:outline-none focus:border-[#0866FF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTagInput(false)}
                    className="h-10 px-3 rounded-xl bg-[#E4E6EB] text-[13.5px] font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              )}

              {showLocationInput && (
                <div className="px-4 pb-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Add location"
                    className="flex-1 h-10 rounded-xl border border-[#CED0D4] px-3 text-[14.5px] focus:outline-none focus:border-[#0866FF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLocationInput(false)}
                    className="h-10 px-3 rounded-xl bg-[#E4E6EB] text-[13.5px] font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              )}

              {/* Photo Preview */}
              {mediaDataUrl && (
                <div className="relative w-full bg-[#F0F2F5] mt-1">
                  <img
                    src={mediaDataUrl}
                    alt="Selected post preview"
                    className={`w-full max-h-[420px] object-cover transition-all ${PHOTO_FILTERS[filterIdx].className}`}
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setFilterIdx((prev) => (prev + 1) % PHOTO_FILTERS.length)
                      }
                      className="h-9 px-3.5 rounded-lg bg-white/95 text-[#050505] text-[14px] font-semibold inline-flex items-center gap-1.5 shadow cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>
                        {filterIdx === 0
                          ? 'Edit'
                          : PHOTO_FILTERS[filterIdx].label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMusicSheet(true)}
                      className="h-9 px-3.5 rounded-lg bg-black/55 hover:bg-black/70 text-white text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Music className="w-4 h-4" />
                      <span>{musicTitle ? 'Change music' : 'Add music'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => {
                      setMediaDataUrl('');
                      setFilterIdx(0);
                      setToolbarExpanded(true);
                    }}
                    className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/55 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              )}

              {composeError && (
                <div className="mx-4 mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700">
                  {composeError}
                </div>
              )}

              <div className="flex-1" />

              {/* Bottom Toolbar: Expanded List vs Compact Icon Bar */}
              {toolbarExpanded ? (
                <div className="border-t border-[#E4E6EB] bg-white">
                  <button
                    type="button"
                    aria-label="Collapse options"
                    onClick={() => setToolbarExpanded(false)}
                    className="w-full h-8 flex items-center justify-center text-[#65676B] hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                  <div className="divide-y divide-[#F0F2F5]">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#F7F8FA] cursor-pointer text-left"
                    >
                      <ImageIcon className="w-6 h-6 text-[#45BD62]" />
                      <span className="text-[16px] text-[#050505]">
                        Photo/video
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTagInput(true)}
                      className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#F7F8FA] cursor-pointer text-left"
                    >
                      <UserPlus className="w-6 h-6 text-[#1877F2]" />
                      <span className="text-[16px] text-[#050505]">
                        Tag people
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onNotify?.('Live video scheduling coming soon')
                      }
                      className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#F7F8FA] cursor-pointer text-left"
                    >
                      <Video className="w-6 h-6 text-[#F02849]" />
                      <span className="text-[16px] text-[#050505]">
                        Live video
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLocationInput(true)}
                      className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#F7F8FA] cursor-pointer text-left"
                    >
                      <MapPin className="w-6 h-6 text-[#F5533D]" />
                      <span className="text-[16px] text-[#050505]">
                        Check in
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (mediaDataUrl) {
                          onNotify?.(
                            'Remove the photo to use a background colour'
                          );
                          return;
                        }
                        setBgIdx((prev) => (prev + 1) % BG_GRADIENTS.length);
                      }}
                      className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#F7F8FA] cursor-pointer text-left"
                    >
                      <Palette className="w-6 h-6 text-[#2ABBA7]" />
                      <span className="text-[16px] text-[#050505]">
                        Background colour
                        {!mediaDataUrl && bgIdx > 0
                          ? ` (${BG_GRADIENTS[bgIdx].label})`
                          : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFeelingSheet(true)}
                      className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#F7F8FA] cursor-pointer text-left"
                    >
                      <Smile className="w-6 h-6 text-[#F7B928]" />
                      <span className="text-[16px] text-[#050505]">
                        Feeling/activity
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#F7F8FA] cursor-pointer text-left"
                    >
                      <Camera className="w-6 h-6 text-[#1877F2]" />
                      <span className="text-[16px] text-[#050505]">Camera</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="border-t border-[#E4E6EB] bg-white px-4 h-13 flex items-center justify-around">
                  <button
                    type="button"
                    aria-label="Photo"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 rounded-full hover:bg-[#F0F2F5] cursor-pointer"
                  >
                    <ImageIcon className="w-6 h-6 text-[#45BD62]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Tag people"
                    onClick={() => setShowTagInput(true)}
                    className="p-2 rounded-full hover:bg-[#F0F2F5] cursor-pointer"
                  >
                    <UserPlus className="w-6 h-6 text-[#1877F2]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Check in"
                    onClick={() => setShowLocationInput(true)}
                    className="p-2 rounded-full hover:bg-[#F0F2F5] cursor-pointer"
                  >
                    <MapPin className="w-6 h-6 text-[#F5533D]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Feeling"
                    onClick={() => setShowFeelingSheet(true)}
                    className="p-2 rounded-full hover:bg-[#F0F2F5] cursor-pointer"
                  >
                    <Smile className="w-6 h-6 text-[#F7B928]" />
                  </button>
                  <button
                    type="button"
                    aria-label="More options"
                    onClick={() => setToolbarExpanded(true)}
                    className="p-2 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#65676B] cursor-pointer"
                  >
                    {toolbarExpanded ? (
                      <ChevronUp className="w-5 h-5" />
                    ) : (
                      <MoreHorizontal className="w-5 h-5" />
                    )}
                  </button>
                </div>
              )}
            </div>
          </main>
        </>
      )}

      {/* ==================== SCHEDULE CONFIRMATION ==================== */}
      {step === 'schedule' && (
        <>
          <header className="bg-white border-b border-[#E4E6EB] shrink-0">
            <div className="max-w-2xl mx-auto h-14 px-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep('compose')}
                aria-label="Back"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] flex items-center justify-center text-[#050505] cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <h1 className="text-[18px] font-bold text-[#050505]">
                Schedule post
              </h1>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto bg-white">
            <div className="max-w-2xl mx-auto px-4 py-5 space-y-5">
              <div className="rounded-2xl border border-[#E4E6EB] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <Avatar
                    src={currentUser?.photoURL}
                    name={displayName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-[#050505] truncate">
                      {displayName}
                    </p>
                    <p className="text-[12.5px] text-[#65676B]">
                      {audience}
                      {album ? ` · ${album}` : ''}
                      {aiLabelOn ? ' · AI label on' : ''}
                    </p>
                  </div>
                </div>
                {caption && (
                  <p className="text-[15px] text-[#050505] whitespace-pre-wrap">
                    {caption}
                  </p>
                )}
                {mediaDataUrl && (
                  <img
                    src={mediaDataUrl}
                    alt="Post preview"
                    className={`w-full max-h-60 object-cover rounded-xl ${PHOTO_FILTERS[filterIdx].className}`}
                  />
                )}
                {musicTitle && (
                  <p className="text-[13px] text-[#65676B] inline-flex items-center gap-1.5">
                    <Music className="w-4 h-4 text-[#050505]" />
                    {musicTitle}
                    {musicArtist ? ` · ${musicArtist}` : ''}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[13px] font-semibold text-[#050505] block mb-1">
                    Schedule date
                  </label>
                  <input
                    type="date"
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    className="w-full h-12 rounded-xl border border-[#CED0D4] px-3.5 text-[15px] text-[#050505] focus:outline-none focus:border-[#0866FF]"
                  />
                </div>
                <div>
                  <label className="text-[13px] font-semibold text-[#050505] block mb-1">
                    Schedule time
                  </label>
                  <input
                    type="time"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="w-full h-12 rounded-xl border border-[#CED0D4] px-3.5 text-[15px] text-[#050505] focus:outline-none focus:border-[#0866FF]"
                  />
                </div>
              </div>

              {composeError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                  {composeError}
                </div>
              )}
            </div>
          </main>

          <footer className="px-4 py-3 bg-white border-t border-[#E4E6EB] shrink-0">
            <div className="max-w-2xl mx-auto">
              <button
                type="button"
                onClick={handleSaveSchedule}
                className="w-full h-11 rounded-xl bg-[#0866FF] hover:bg-[#0657D8] text-white text-[15.5px] font-semibold cursor-pointer transition-colors"
              >
                Schedule post
              </button>
            </div>
          </footer>
        </>
      )}

      {/* ==================== LABELLING YOUR CONTENT SHEET ==================== */}
      {showAiSheet && (
        <div
          className="fixed inset-0 z-[90] bg-black/45 flex items-end justify-center"
          onClick={() => setShowAiSheet(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Labelling your content"
        >
          <div
            className="w-full max-w-2xl rounded-t-3xl bg-white px-4 pt-2.5 pb-7 space-y-5 shadow-[0_-6px_28px_rgba(0,0,0,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#CED0D4] mx-auto" />
            <h2 className="text-[19px] font-bold text-[#050505] text-center">
              Labelling your content
            </h2>

            <div className="space-y-3">
              <div className="flex items-start gap-3.5">
                <span className="w-9 h-9 rounded-xl border-2 border-[#050505] flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-5 h-5 text-[#050505]" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[16.5px] font-semibold text-[#050505] leading-tight">
                    Add AI label
                  </p>
                  <p className="text-[14.5px] text-[#65676B] leading-snug">
                    This label is required for realistic content that&apos;s
                    created or edited with AI. People will see it on your
                    content.{' '}
                    <button
                      type="button"
                      onClick={() => setShowAiLearnMore((v) => !v)}
                      className="text-[#0866FF] font-medium hover:underline cursor-pointer"
                    >
                      Learn more
                    </button>
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={aiLabelOn}
                  aria-label="Add AI label"
                  onClick={() => setAiLabelOn((v) => !v)}
                  className={`relative w-13 h-7.5 rounded-full transition-colors cursor-pointer shrink-0 mt-2 ${
                    aiLabelOn ? 'bg-[#0866FF]' : 'bg-[#8A8D91]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-6.5 h-6.5 rounded-full bg-white shadow transition-all ${
                      aiLabelOn ? 'left-6' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
              {showAiLearnMore && (
                <div className="ml-12 rounded-xl border border-[#DCE7F7] bg-[#F5F9FF] px-3.5 py-2.5 text-[13px] text-[#334155] leading-relaxed">
                  Turning on this label helps viewers understand when a photo,
                  video, or audio clip was generated or significantly altered
                  with AI tools.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== AUDIENCE SHEET ==================== */}
      {showAudienceSheet && (
        <div
          className="fixed inset-0 z-[90] bg-black/45 flex items-end justify-center"
          onClick={() => setShowAudienceSheet(false)}
        >
          <div
            className="w-full max-w-2xl rounded-t-3xl bg-white px-4 pt-2.5 pb-6 space-y-2 shadow-[0_-6px_28px_rgba(0,0,0,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#CED0D4] mx-auto mb-2" />
            <h2 className="text-[18px] font-bold text-[#050505] text-center pb-2">
              Who can see your post?
            </h2>
            {(['Public', 'Friends', 'Only me'] as AudienceOption[]).map(
              (opt) => {
                const Icon =
                  opt === 'Friends' ? Users : opt === 'Only me' ? Lock : Globe;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setAudience(opt);
                      setShowAudienceSheet(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[#F2F3F5] cursor-pointer text-left"
                  >
                    <Icon className="w-5.5 h-5.5 text-[#050505]" />
                    <span className="flex-1 text-[16px] font-medium text-[#050505]">
                      {opt}
                    </span>
                    {audience === opt && (
                      <Check className="w-5 h-5 text-[#0866FF]" />
                    )}
                  </button>
                );
              }
            )}
          </div>
        </div>
      )}

      {/* ==================== ALBUM SHEET ==================== */}
      {showAlbumSheet && (
        <div
          className="fixed inset-0 z-[90] bg-black/45 flex items-end justify-center"
          onClick={() => setShowAlbumSheet(false)}
        >
          <div
            className="w-full max-w-2xl rounded-t-3xl bg-white px-4 pt-2.5 pb-6 space-y-3 shadow-[0_-6px_28px_rgba(0,0,0,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#CED0D4] mx-auto" />
            <h2 className="text-[18px] font-bold text-[#050505] text-center">
              Choose album
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={customAlbum}
                onChange={(e) => setCustomAlbum(e.target.value)}
                placeholder="New album name"
                className="flex-1 h-10 rounded-xl border border-[#CED0D4] px-3 text-[14.5px] focus:outline-none focus:border-[#0866FF]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!customAlbum.trim()) return;
                  setAlbum(customAlbum.trim());
                  setCustomAlbum('');
                  setShowAlbumSheet(false);
                }}
                className="h-10 px-4 rounded-xl bg-[#0866FF] text-white text-[14px] font-semibold cursor-pointer"
              >
                Add
              </button>
            </div>
            <div className="divide-y divide-[#F0F2F5]">
              {ALBUM_OPTIONS.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setAlbum(name);
                    setShowAlbumSheet(false);
                  }}
                  className="w-full flex items-center justify-between px-2 py-3 hover:bg-[#F7F8FA] cursor-pointer text-left"
                >
                  <span className="text-[15.5px] text-[#050505]">{name}</span>
                  {album === name && (
                    <Check className="w-5 h-5 text-[#0866FF]" />
                  )}
                </button>
              ))}
              {album && (
                <button
                  type="button"
                  onClick={() => {
                    setAlbum('');
                    setShowAlbumSheet(false);
                  }}
                  className="w-full px-2 py-3 text-left text-[15px] text-red-600 font-medium cursor-pointer"
                >
                  Remove from album
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MUSIC SHEET ==================== */}
      {showMusicSheet && (
        <div
          className="fixed inset-0 z-[90] bg-black/45 flex items-end justify-center"
          onClick={() => setShowMusicSheet(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[75vh] flex flex-col rounded-t-3xl bg-white px-4 pt-2.5 pb-6 shadow-[0_-6px_28px_rgba(0,0,0,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#CED0D4] mx-auto mb-2 shrink-0" />
            <h2 className="text-[18px] font-bold text-[#050505] text-center mb-3 shrink-0">
              Add music
            </h2>
            <input
              type="text"
              value={musicQuery}
              onChange={(e) => setMusicQuery(e.target.value)}
              placeholder="Search music or artist"
              className="w-full h-10 rounded-xl border border-[#CED0D4] px-3.5 text-[14.5px] mb-3 focus:outline-none focus:border-[#0866FF] shrink-0"
            />
            <div className="overflow-y-auto divide-y divide-[#F0F2F5] flex-1">
              {filteredTracks.map((track) => {
                const isSelected =
                  track.id === 'none'
                    ? !musicTitle
                    : musicTitle === track.title;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => {
                      if (track.id === 'none') {
                        setMusicTitle('');
                        setMusicArtist('');
                      } else {
                        setMusicTitle(track.title);
                        setMusicArtist(track.artist);
                      }
                      setShowMusicSheet(false);
                    }}
                    className="w-full flex items-center gap-3 py-2.5 px-1 hover:bg-[#F7F8FA] cursor-pointer text-left"
                  >
                    <span
                      className={`w-10 h-10 rounded-lg bg-gradient-to-br ${track.coverGradient} flex items-center justify-center text-white shrink-0`}
                    >
                      <Music className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-[#050505] truncate">
                        {track.title}
                      </p>
                      <p className="text-[13px] text-[#65676B] truncate">
                        {track.artist}
                      </p>
                    </div>
                    {isSelected && (
                      <Check className="w-5 h-5 text-[#0866FF] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== FEELING SHEET ==================== */}
      {showFeelingSheet && (
        <div
          className="fixed inset-0 z-[90] bg-black/45 flex items-end justify-center"
          onClick={() => setShowFeelingSheet(false)}
        >
          <div
            className="w-full max-w-2xl rounded-t-3xl bg-white px-4 pt-2.5 pb-6 space-y-3 shadow-[0_-6px_28px_rgba(0,0,0,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#CED0D4] mx-auto" />
            <h2 className="text-[18px] font-bold text-[#050505] text-center">
              How are you feeling?
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {FEELING_OPTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setFeeling(item);
                    setShowFeelingSheet(false);
                  }}
                  className={`h-11 rounded-xl border text-[15px] font-medium cursor-pointer ${
                    feeling === item
                      ? 'border-[#0866FF] bg-[#E7F3FF] text-[#0866FF]'
                      : 'border-[#E4E6EB] text-[#050505] hover:bg-[#F7F8FA]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
