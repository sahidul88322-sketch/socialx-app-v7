import {
  onValue,
  ref as rtdbRef,
  runTransaction,
  set as rtdbSet,
} from 'firebase/database';
import { rtdb } from './firebase';

export type DashboardRangeKey = '30d' | '7d' | 'today';

export interface DashboardRingMetric {
  current: number;
  target: number;
}

export interface DashboardAnalyticsCard {
  value: number;
  deltaPct: number;
}

export interface CreatorDashboardData {
  thisWeek: {
    primary: DashboardRingMetric;
    secondary: DashboardRingMetric;
    tertiary: DashboardRingMetric;
  };
  analytics: Record<
    DashboardRangeKey,
    [
      DashboardAnalyticsCard,
      DashboardAnalyticsCard,
      DashboardAnalyticsCard,
      DashboardAnalyticsCard,
    ]
  >;
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function toNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.max(0, Math.round(toFiniteNumber(value, fallback)));
}

function toPositiveTarget(value: unknown, fallback: number): number {
  const n = Math.round(toFiniteNumber(value, fallback));
  return n > 0 ? n : fallback;
}

export function createZeroCreatorDashboard(): CreatorDashboardData {
  const emptyCards: [
    DashboardAnalyticsCard,
    DashboardAnalyticsCard,
    DashboardAnalyticsCard,
    DashboardAnalyticsCard,
  ] = [
    { value: 0, deltaPct: 0 },
    { value: 0, deltaPct: 0 },
    { value: 0, deltaPct: 0 },
    { value: 0, deltaPct: 0 },
  ];

  return {
    thisWeek: {
      primary: { current: 0, target: 24 },
      secondary: { current: 0, target: 14 },
      tertiary: { current: 0, target: 10 },
    },
    analytics: {
      '30d': emptyCards.map((c) => ({ ...c })) as CreatorDashboardData['analytics']['30d'],
      '7d': emptyCards.map((c) => ({ ...c })) as CreatorDashboardData['analytics']['7d'],
      today: emptyCards.map((c) => ({ ...c })) as CreatorDashboardData['analytics']['today'],
    },
  };
}

function parseRangeCards(
  raw: Record<string, unknown> | undefined
): CreatorDashboardData['analytics']['30d'] {
  const views = (raw?.views ?? raw?.m1) as Record<string, unknown> | number | undefined;
  const earnings = (raw?.earnings ?? raw?.m2) as Record<string, unknown> | number | undefined;
  const engagement = (raw?.interactions ?? raw?.engagement ?? raw?.m3) as
    | Record<string, unknown>
    | number
    | undefined;
  const followers = (raw?.followers ?? raw?.follows ?? raw?.m4) as
    | Record<string, unknown>
    | number
    | undefined;

  const parseCard = (
    entry: Record<string, unknown> | number | undefined,
    fallbackDeltaKey: string
  ): DashboardAnalyticsCard => {
    if (typeof entry === 'number') {
      return {
        value: Math.max(0, toFiniteNumber(entry, 0)),
        deltaPct: toFiniteNumber(raw?.[fallbackDeltaKey], 0),
      };
    }
    return {
      value: Math.max(0, toFiniteNumber(entry?.value ?? entry?.count ?? entry?.amount, 0)),
      deltaPct: toFiniteNumber(entry?.deltaPct ?? entry?.delta ?? entry?.change, 0),
    };
  };

  return [
    parseCard(views, 'viewsDelta'),
    parseCard(earnings, 'earningsDelta'),
    parseCard(engagement, 'interactionsDelta'),
    parseCard(followers, 'followersDelta'),
  ];
}

export function subscribeCreatorDashboard(
  uid: string | null | undefined,
  onChange: (data: CreatorDashboardData) => void
): () => void {
  if (!uid || !rtdb) {
    onChange(createZeroCreatorDashboard());
    return () => {};
  }

  const nodeRef = rtdbRef(rtdb, `creators/${uid}/dashboard`);
  return onValue(
    nodeRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange(createZeroCreatorDashboard());
        return;
      }

      const raw = (snapshot.val() || {}) as Record<string, unknown>;
      const weekly = (raw.thisWeek ?? raw.weekly ?? raw.rings ?? {}) as Record<string, unknown>;
      const analytics = (raw.analytics ?? {}) as Record<string, unknown>;

      const r1 = (weekly.primary ?? weekly.blue ?? weekly.ring1 ?? {}) as Record<string, unknown>;
      const r2 = (weekly.secondary ?? weekly.purple ?? weekly.ring2 ?? {}) as Record<string, unknown>;
      const r3 = (weekly.tertiary ?? weekly.pink ?? weekly.ring3 ?? {}) as Record<string, unknown>;

      onChange({
        thisWeek: {
          primary: {
            current: toNonNegativeInt(r1.current ?? r1.value ?? weekly.blueCurrent, 0),
            target: toPositiveTarget(r1.target ?? r1.total ?? weekly.blueTarget, 24),
          },
          secondary: {
            current: toNonNegativeInt(r2.current ?? r2.value ?? weekly.purpleCurrent, 0),
            target: toPositiveTarget(r2.target ?? r2.total ?? weekly.purpleTarget, 14),
          },
          tertiary: {
            current: toNonNegativeInt(r3.current ?? r3.value ?? weekly.pinkCurrent, 0),
            target: toPositiveTarget(r3.target ?? r3.total ?? weekly.pinkTarget, 10),
          },
        },
        analytics: {
          '30d': parseRangeCards(
            (analytics['30d'] ?? analytics.thirtyDays ?? raw['30d']) as
              | Record<string, unknown>
              | undefined
          ),
          '7d': parseRangeCards(
            (analytics['7d'] ?? analytics.sevenDays ?? raw['7d']) as
              | Record<string, unknown>
              | undefined
          ),
          today: parseRangeCards(
            (analytics.today ?? analytics['1d'] ?? raw.today) as
              | Record<string, unknown>
              | undefined
          ),
        },
      });
    },
    () => {
      onChange(createZeroCreatorDashboard());
    }
  );
}

export interface UserUploadRecord {
  authorUid: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  sourceType: 'cloudinary' | 'external_url';
  createdAt: number;
}

export async function saveUserUploadToRealtimeDb(
  uploadId: string,
  record: UserUploadRecord
): Promise<{ saved: boolean }> {
  if (!rtdb || !record.mediaUrl.startsWith('https://')) {
    return { saved: false };
  }
  try {
    await rtdbSet(rtdbRef(rtdb, `users/${record.authorUid}/uploads/${uploadId}`), {
      authorUid: record.authorUid,
      mediaType: record.mediaType,
      mediaUrl: record.mediaUrl,
      sourceType: record.sourceType,
      createdAt: record.createdAt,
    });
    return { saved: true };
  } catch {
    return { saved: false };
  }
}

export async function incrementWeeklyDashboardPostCount(
  uid: string | null | undefined
): Promise<void> {
  if (!uid || !rtdb) return;
  try {
    const countRef = rtdbRef(rtdb, `creators/${uid}/dashboard/thisWeek/primary/current`);
    await runTransaction(countRef, (currentValue) => {
      const numeric =
        typeof currentValue === 'number' && Number.isFinite(currentValue)
          ? Math.max(0, Math.round(currentValue))
          : 0;
      return numeric + 1;
    });
  } catch {
    // Non-blocking: silently ignore if RTDB rules or connectivity prevent updating the ring.
  }
}

