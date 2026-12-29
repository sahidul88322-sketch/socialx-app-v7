import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Plus,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  STORY_MUSIC_TRACKS,
  type StoryMusicTrack,
} from '../lib/storyMusic';
import { formatSeconds } from '../lib/reelEffects';

const SAVED_TRACKS_KEY = 'socialx_saved_music_tracks_v1';
const SUGGESTED_REEL_TRACK_IDS = [
  'sahidul-tumi-pashe',      // Bangla romantic dance duet
  'm-sahidul-kemon-kore',    // Bangla romantic/sad duet
  'sahidul-123-pakhi-full',  // Bangla sad duet full
  'bhojpuri-dj-wala-baja-di', // Bhojpuri DJ dance duet
];

type MusicFilterTab =
  | 'for-you'
  | 'trending'
  | 'saved'
  | 'all'
  | 'bangla'
  | 'hindi'
  | 'bhojpuri'
  | 'assamese';

function getLanguageBadgeClass(language?: string): string {
  switch (language) {
    case 'Bangla':
      return 'bg-blue-50 text-[#1877F2] border-blue-200/80';
    case 'Hindi':
      return 'bg-orange-50 text-orange-700 border-orange-200/80';
    case 'Bhojpuri':
      return 'bg-amber-50 text-amber-800 border-amber-200/80';
    case 'Assamese':
      return 'bg-teal-50 text-teal-700 border-teal-200/80';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

interface StoryMusicSheetProps {
  selectedTrackId: string;
  isPlaying: boolean;
  onSelectTrack: (trackId: string) => void;
  onTogglePlay: (trackId: string) => void;
  onRemoveTrack: () => void;
  onDone: () => void;
}

function readSavedTrackIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SAVED_TRACKS_KEY);
    if (!raw) return ['blue-hour', 'sunny-pop'];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function StoryMusicSheet({
  selectedTrackId,
  isPlaying,
  onSelectTrack,
  onTogglePlay,
  onRemoveTrack,
  onDone,
}: StoryMusicSheetProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<MusicFilterTab>('for-you');
  const [savedIds, setSavedIds] = useState<string[]>(readSavedTrackIds);
  const [menuOpen, setMenuOpen] = useState(false);
  const [trimOpen, setTrimOpen] = useState(false);
  const [clipStartSec, setClipStartSec] = useState(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_TRACKS_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedIds]);

  const activeTrack: StoryMusicTrack | null = useMemo(() => {
    if (!selectedTrackId || selectedTrackId === 'none') return null;
    return STORY_MUSIC_TRACKS.find((t) => t.id === selectedTrackId) || null;
  }, [selectedTrackId]);

  useEffect(() => {
    setClipStartSec(0);
    setTrimOpen(false);
    setMenuOpen(false);
  }, [selectedTrackId]);

  const originalOption = STORY_MUSIC_TRACKS[0];

  const suggestedTracks = useMemo(
    () =>
      SUGGESTED_REEL_TRACK_IDS.map((id) =>
        STORY_MUSIC_TRACKS.find((t) => t.id === id)
      ).filter((t): t is StoryMusicTrack => Boolean(t)),
    []
  );

  const isSearching = query.trim().length > 0;

  const LANGUAGE_ALIASES: Record<string, string[]> = {
    bangla: ['bangla', 'bengali', 'বাংলা', 'বাংলা গান', 'bengal'],
    hindi: ['hindi', 'हिंदी', 'হিন্দি', 'bollywood'],
    bhojpuri: ['bhojpuri', 'भोजपुरी', 'ভোজপুরী', 'bihar'],
    assamese: ['assamese', 'oxomiya', 'axomiya', 'অসমীয়া', 'অহমিয়া', 'assam'],
  };

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = STORY_MUSIC_TRACKS.slice(1); // Exclude 'Original / No music'

    // Global search: when user types anything, search across ALL tracks regardless of selected tab
    if (q) {
      return list.filter((track) => {
        const langKey = (track.language || '').toLowerCase();
        const inTitle = track.title.toLowerCase().includes(q);
        const inArtist = track.artist.toLowerCase().includes(q);
        const inLang = langKey.includes(q);
        const inTags = (track.tags || []).some((t) => t.toLowerCase().includes(q));
        const inAliases = (LANGUAGE_ALIASES[langKey] || []).some(
          (alias) => alias.includes(q) || q.includes(alias)
        );
        return inTitle || inArtist || inLang || inTags || inAliases;
      });
    }

    // No search query: apply selected filter tab
    return list.filter((track) => {
      if (tab === 'all' || tab === 'for-you') return true;
      if (tab === 'trending') return Boolean(track.trending);
      if (tab === 'bangla') return track.language?.toLowerCase() === 'bangla';
      if (tab === 'hindi') return track.language?.toLowerCase() === 'hindi';
      if (tab === 'bhojpuri') return track.language?.toLowerCase() === 'bhojpuri';
      if (tab === 'assamese') return track.language?.toLowerCase() === 'assamese';
      if (tab === 'saved') return savedIds.includes(track.id);
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, tab, savedIds]);

  function toggleSaved(trackId: string) {
    setSavedIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [...prev, trackId]
    );
  }

  const clipDuration = activeTrack ? Math.min(15, activeTrack.durationSec || 15) : 15;
  const maxClipStart = activeTrack ? Math.max(0, (activeTrack.durationSec || 15) - clipDuration) : 0;

  return (
    <div
      className="relative z-30 flex flex-col bg-white text-slate-900 rounded-t-3xl shadow-2xl border-t border-slate-200 max-h-[68%]"
      onClick={(e) => {
        e.stopPropagation();
        if (menuOpen) setMenuOpen(false);
      }}
    >
      {/* Drag Handle */}
      <div className="pt-2.5 pb-1 flex justify-center shrink-0">
        <div className="w-10 h-1 rounded-full bg-slate-300" />
      </div>

      {/* Header: Title + Done button */}
      <div className="px-4 pt-1 pb-2.5 flex items-center justify-between shrink-0">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
          <Music2 className="w-4 h-4 text-[#1877F2]" />
          Add Music
        </h3>
        <button
          type="button"
          onClick={onDone}
          className="px-4 py-1.5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold cursor-pointer transition-colors"
        >
          Done
        </button>
      </div>

      {/* Search Bar + Filter Tabs */}
      <div className="px-4 pb-3 space-y-2.5 border-b border-slate-100 shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search artists, songs, Bangla, Hindi, Bhojpuri, Assamese..."
            aria-label="Search artists, songs, or languages"
            className="w-full h-10 pl-10 pr-9 rounded-full bg-slate-100 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40 transition-shadow"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'for-you', label: 'For you' },
              { id: 'all', label: 'All' },
              { id: 'trending', label: 'Trending' },
              { id: 'saved', label: `Saved${savedIds.length > 0 ? ` (${savedIds.length})` : ''}` },
              { id: 'bangla', label: 'Bangla' },
              { id: 'hindi', label: 'Hindi' },
              { id: 'bhojpuri', label: 'Bhojpuri' },
              { id: 'assamese', label: 'Assamese' },
            ] as const
          ).map((item) => {
            const active = isSearching ? item.id === 'all' : tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (isSearching) setQuery('');
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 pb-24">
        {/* Active Track Banner */}
        {activeTrack && (
          <div className="relative rounded-2xl bg-[#E7F3FF] border border-[#1877F2]/25 p-2.5 flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-xl bg-gradient-to-br ${activeTrack.coverGradient} flex items-center justify-center text-white shadow-xs shrink-0`}
            >
              <Music2 className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#1877F2] truncate">
                Added • {activeTrack.title}
              </p>
              <p className="text-[11px] text-slate-600 truncate">
                {activeTrack.artist}
              </p>
            </div>

            <button
              type="button"
              onClick={() => toggleSaved(activeTrack.id)}
              aria-label={savedIds.includes(activeTrack.id) ? 'Remove bookmark' : 'Save track'}
              className="w-8 h-8 rounded-full hover:bg-white/70 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Bookmark
                className={`w-4 h-4 ${
                  savedIds.includes(activeTrack.id)
                    ? 'fill-[#1877F2] text-[#1877F2]'
                    : 'text-slate-600'
                }`}
              />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((v) => !v);
                }}
                aria-label="Track options"
                className="w-8 h-8 rounded-full hover:bg-white/70 text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 top-9 z-40 w-44 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 text-left"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      toggleSaved(activeTrack.id);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    {savedIds.includes(activeTrack.id) ? 'Remove from Saved' : 'Save track'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrimOpen(true);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    Trim audio clip
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onRemoveTrack();
                    }}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove track
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Original / No music (First Option — hidden while searching so matching songs appear right at the top) */}
        {!isSearching && (
          <button
            type="button"
            onClick={() => onSelectTrack(originalOption.id)}
            className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors cursor-pointer ${
              selectedTrackId === 'none'
                ? 'bg-slate-100 border border-slate-300'
                : 'hover:bg-slate-50 border border-transparent'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center text-white shrink-0">
              <Volume2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {originalOption.title}
              </p>
              <p className="text-xs text-slate-500 truncate">{originalOption.artist}</p>
            </div>
            {selectedTrackId === 'none' && (
              <span className="w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </button>
        )}

        {/* Suggested for this Reel (4 upbeat tracks: Bangla, Assamese, Hindi, Bhojpuri) */}
        {!isSearching && (tab === 'for-you' || tab === 'all') && suggestedTracks.length > 0 && (
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#1877F2]" />
                Suggested for this Reel
              </h4>
              <span className="text-[10px] font-semibold text-slate-500">
                Featured tracks
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {suggestedTracks.map((track) => {
                const isSelected = selectedTrackId === track.id;
                const isThisPlaying = isSelected && isPlaying;
                return (
                  <div
                    key={track.id}
                    onClick={() => onSelectTrack(track.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectTrack(track.id);
                      }
                    }}
                    className={`rounded-2xl p-2 border transition-colors cursor-pointer flex items-center gap-2 ${
                      isSelected
                        ? 'bg-[#E7F3FF] border-[#1877F2]/40'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isSelected) onTogglePlay(track.id);
                        else onSelectTrack(track.id);
                      }}
                      aria-label={isThisPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                      className={`relative w-10 h-10 rounded-xl bg-gradient-to-br ${track.coverGradient} flex items-center justify-center text-white shrink-0 shadow-xs cursor-pointer`}
                    >
                      {isThisPlaying ? (
                        <Pause className="w-4 h-4 fill-white" />
                      ) : (
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-slate-900 truncate leading-tight">
                        {track.title}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate mt-0.5">
                        {track.language} · {track.duration}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTrack(track.id);
                      }}
                      aria-label={isSelected ? `${track.title} selected` : `Add ${track.title}`}
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#1877F2] text-white'
                          : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {isSelected ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Business Use Disclaimer Label / Global Search Status */}
        <div className="flex items-center justify-between gap-2 px-1 pt-0.5 text-[11px] font-medium text-slate-500">
          <span className="flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">
              {isSearching
                ? `Searching all tracks (${filteredTracks.length})`
                : 'Only showing music tracks available for business use.'}
            </span>
          </span>
        </div>

        {/* Filtered Track List */}
        {filteredTracks.length === 0 ? (
          <div className="py-8 text-center space-y-1">
            <p className="text-sm font-semibold text-slate-700">
              {isSearching
                ? 'No songs found'
                : tab === 'saved'
                  ? 'No saved tracks yet'
                  : 'No songs found'}
            </p>
            <p className="text-xs text-slate-500">
              {isSearching
                ? 'Try searching another song title, artist, or language (e.g., Bangla, Hindi, Bhojpuri, Assamese).'
                : tab === 'saved'
                  ? 'Tap the bookmark icon on any track to save it here.'
                  : 'Try switching to All or searching a different track.'}
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {filteredTracks.map((track) => {
              const isSelected = selectedTrackId === track.id;
              const isThisPlaying = isSelected && isPlaying;
              const isSaved = savedIds.includes(track.id);

              return (
                <div
                  key={track.id}
                  onClick={() => onSelectTrack(track.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectTrack(track.id);
                    }
                  }}
                  className={`w-full flex items-center gap-3 p-2 rounded-2xl transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#E7F3FF]/75 border border-[#1877F2]/30'
                      : 'hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  {/* Square Thumbnail */}
                  <div
                    className={`relative w-12 h-12 rounded-xl bg-gradient-to-br ${track.coverGradient} flex items-center justify-center text-white shadow-xs shrink-0 overflow-hidden`}
                  >
                    <Music2 className="w-5 h-5 drop-shadow-xs" />
                    {isThisPlaying && (
                      <div className="absolute inset-0 bg-black/25 flex items-end justify-center gap-0.5 pb-1.5">
                        <span className="w-1 h-2.5 bg-white rounded-full animate-pulse" />
                        <span className="w-1 h-4 bg-white rounded-full animate-pulse" />
                        <span className="w-1 h-2 bg-white rounded-full animate-pulse" />
                      </div>
                    )}
                  </div>

                  {/* Title, Artist, Language & Royalty-free Badges */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {track.title}
                      </p>
                    </div>
                    <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                      <p className="text-xs text-slate-500 truncate">{track.artist}</p>
                      <span className="text-slate-300 text-[10px]">•</span>
                      <span className="text-[10px] text-slate-400 tabular-nums shrink-0">{track.duration}</span>
                      {track.language && track.language !== 'Instrumental' && (
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${getLanguageBadgeClass(
                            track.language
                          )}`}
                        >
                          {track.language}
                        </span>
                      )}
                      {track.royaltyFree !== false ? (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-semibold shrink-0">
                          Royalty-free
                        </span>
                      ) : track.audioUrl ? (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200/70 text-[10px] font-semibold shrink-0">
                          Audio
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Bookmark / Save Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSaved(track.id);
                    }}
                    aria-label={isSaved ? `Remove ${track.title} from saved` : `Save ${track.title}`}
                    className="w-8 h-8 rounded-full hover:bg-slate-200/70 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Bookmark
                      className={`w-4 h-4 ${
                        isSaved ? 'fill-[#1877F2] text-[#1877F2]' : 'text-slate-400'
                      }`}
                    />
                  </button>

                  {/* Play / Pause Preview Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isSelected) onTogglePlay(track.id);
                      else onSelectTrack(track.id);
                    }}
                    aria-label={isThisPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      isThisPlaying
                        ? 'bg-[#1877F2] text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                    }`}
                  >
                    {isThisPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-white" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </button>

                  {/* Explicit + / Checkmark Add Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTrack(track.id);
                    }}
                    aria-label={isSelected ? `${track.title} selected` : `Add ${track.title}`}
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1877F2] text-white shadow-xs'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {isSelected ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Audio Clip Trim Bar + Floating Dark Mini-Player */}
      {activeTrack && (
        <div className="absolute inset-x-0 bottom-0 p-3 pt-1 bg-gradient-to-t from-white via-white to-white/0 space-y-2">
          {trimOpen && (
            <div className="rounded-2xl bg-slate-900 text-white px-3.5 py-2.5 shadow-xl space-y-2 border border-white/10">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 text-slate-200">
                  <Scissors className="w-3.5 h-3.5 text-[#60A5FA]" />
                  Clip range ({formatSeconds(clipStartSec)} – {formatSeconds(clipStartSec + clipDuration)})
                </span>
                <button
                  type="button"
                  onClick={() => setTrimOpen(false)}
                  className="text-[#60A5FA] cursor-pointer"
                >
                  Close
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(maxClipStart, 1)}
                step={1}
                value={Math.min(clipStartSec, Math.max(maxClipStart, 0))}
                disabled={maxClipStart <= 0}
                onChange={(e) => setClipStartSec(Number(e.target.value))}
                aria-label="Audio clip start position"
                className="w-full accent-[#1877F2] cursor-pointer"
              />
            </div>
          )}

          {/* Floating Dark Mini-Player Bar */}
          <div className="rounded-2xl bg-slate-900 text-white px-3 py-2.5 shadow-2xl flex items-center gap-2.5 border border-white/10">
            <button
              type="button"
              onClick={() => onTogglePlay(activeTrack.id)}
              aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
              className="w-9 h-9 rounded-full bg-white text-slate-900 flex items-center justify-center shrink-0 cursor-pointer hover:bg-slate-100 transition-colors"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-slate-900" />
              ) : (
                <Play className="w-4 h-4 fill-slate-900 ml-0.5" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">{activeTrack.title}</p>
              <p className="text-[11px] text-slate-300 truncate">
                {activeTrack.artist} · {activeTrack.duration}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setTrimOpen((v) => !v)}
              aria-label="Trim or cut audio clip"
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                trimOpen
                  ? 'bg-[#1877F2] text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <Scissors className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onRemoveTrack}
              aria-label="Remove music track"
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-red-500/80 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
