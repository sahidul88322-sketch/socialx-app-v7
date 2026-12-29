import { onValue, ref as rtdbRef } from 'firebase/database';
import { auth, databaseURL, rtdb } from './firebase';

export const RPM_RATE_USD = 0.2;
export const RPM_UNIT = 'per_1000_views' as const;
export const OWNER_COMMISSION_RATE = 0.2;
export const USER_SHARE_RATE = 0.8;
export const MIN_WITHDRAWAL_USD = 25;
export const MAX_WITHDRAWAL_USD = 10000;
export const PROCESSING_DAYS_MIN = 1;
export const PROCESSING_DAYS_MAX = 7;
export const PROCESSING_NOTE_TEXT = 'Bank Processing (Up to 7 Days)';

export type EarningsStatus = 'pending' | 'eligible' | 'processing' | 'locked';

export interface CreatorEarningsBreakdown {
  reels: number;
  vlogs: number;
  engagement: number;
}

export interface WithdrawalReceipt {
  amount: number;
  maskedAccount: string;
  statusLabel: string;
  requestedAt: number;
}

export interface CreatorEarningsRecord {
  balance: number;
  currency: 'USD';
  rpmRate: number;
  rpmUnit: typeof RPM_UNIT;
  payoutMethod: string | null;
  minPayoutUSD: number;
  maxPayoutUSD: number;
  processingDaysMin: number;
  processingDaysMax: number;
  status: EarningsStatus;
  breakdown: CreatorEarningsBreakdown;
  updatedAt: number;
  lastWithdrawal?: WithdrawalReceipt | null;
}

export interface RevenueSplit {
  grossEarnings: number;
  ownerCommission: number;
  userShare: number;
}

function roundUsd(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 100) / 100;
}

function toSafeNonNegative(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.round(value * 100) / 100)
    : fallback;
}

function toPositiveNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

/**
 * Fixed SocialX RPM calculation:
 * gross = (views / 1000) * $0.20
 */
export function calculateEstimatedEarnings(
  views: number,
  rpmRate: number = RPM_RATE_USD
): number {
  if (!Number.isFinite(views) || views <= 0) return 0;
  const safeRate = toPositiveNumber(rpmRate, RPM_RATE_USD);
  return roundUsd((views / 1000) * safeRate);
}

/**
 * Full platform split (for Owner Admin Console ONLY — never show commission to regular users).
 * Rule: 1,000 Views = $0.20 -> Owner 20% / User 80%.
 */
export function calculateRevenueSplit(
  views: number,
  rpmRate: number = RPM_RATE_USD
): RevenueSplit {
  const grossEarnings = calculateEstimatedEarnings(views, rpmRate);
  const ownerCommission = roundUsd(grossEarnings * OWNER_COMMISSION_RATE);
  const userShare = roundUsd(grossEarnings - ownerCommission);
  return { grossEarnings, ownerCommission, userShare };
}

/**
 * Creator-facing payable share (80% of gross view revenue; never exposes owner commission details).
 */
export function calculateCreatorShareEarnings(
  views: number,
  rpmRate: number = RPM_RATE_USD
): number {
  return calculateRevenueSplit(views, rpmRate).userShare;
}

export function formatUsdAmount(value: number): string {
  const safe = Number.isFinite(value) && value > 0 ? value : 0;
  return `$${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function createDefaultCreatorEarnings(): CreatorEarningsRecord {
  return {
    balance: 0,
    currency: 'USD',
    rpmRate: RPM_RATE_USD,
    rpmUnit: RPM_UNIT,
    payoutMethod: 'bank',
    minPayoutUSD: MIN_WITHDRAWAL_USD,
    maxPayoutUSD: MAX_WITHDRAWAL_USD,
    processingDaysMin: PROCESSING_DAYS_MIN,
    processingDaysMax: PROCESSING_DAYS_MAX,
    status: 'pending',
    breakdown: {
      reels: 0,
      vlogs: 0,
      engagement: 0,
    },
    updatedAt: 0,
    lastWithdrawal: null,
  };
}

/**
 * Live read-only subscription to /creators/{uid}/earnings in Firebase Realtime Database.
 * Never touches or overwrites /creators/{uid}/dashboard/weeklyTargets.
 */
export function subscribeCreatorEarnings(
  uid: string | null | undefined,
  onChange: (record: CreatorEarningsRecord) => void
): () => void {
  const authUid = auth.currentUser?.uid;
  if (!uid || !authUid || authUid !== uid || !rtdb || !databaseURL) {
    onChange(createDefaultCreatorEarnings());
    return () => {};
  }

  const nodeRef = rtdbRef(rtdb, `creators/${authUid}/earnings`);
  return onValue(
    nodeRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange(createDefaultCreatorEarnings());
        return;
      }
      const raw = (snapshot.val() || {}) as Record<string, unknown>;
      const breakdownRaw = (raw.breakdown || {}) as Record<string, unknown>;
      const statusRaw = raw.status;
      const status: EarningsStatus =
        statusRaw === 'eligible' ||
        statusRaw === 'processing' ||
        statusRaw === 'locked' ||
        statusRaw === 'pending'
          ? statusRaw
          : 'pending';

      const wRaw =
        raw.lastWithdrawal && typeof raw.lastWithdrawal === 'object'
          ? (raw.lastWithdrawal as Record<string, unknown>)
          : null;

      const daysMin = Math.max(
        1,
        Math.round(toPositiveNumber(raw.processingDaysMin, PROCESSING_DAYS_MIN))
      );
      const daysMax = Math.max(
        daysMin,
        Math.round(toPositiveNumber(raw.processingDaysMax, PROCESSING_DAYS_MAX))
      );

      onChange({
        balance: toSafeNonNegative(raw.balance, 0),
        currency: 'USD',
        rpmRate: toPositiveNumber(raw.rpmRate, RPM_RATE_USD),
        rpmUnit: RPM_UNIT,
        payoutMethod:
          typeof raw.payoutMethod === 'string' && raw.payoutMethod.trim()
            ? raw.payoutMethod.trim()
            : 'bank',
        minPayoutUSD: toPositiveNumber(raw.minPayoutUSD, MIN_WITHDRAWAL_USD),
        maxPayoutUSD: Math.max(
          toPositiveNumber(raw.minPayoutUSD, MIN_WITHDRAWAL_USD),
          toPositiveNumber(raw.maxPayoutUSD, MAX_WITHDRAWAL_USD)
        ),
        processingDaysMin: daysMin,
        processingDaysMax: daysMax,
        status,
        breakdown: {
          reels: toSafeNonNegative(breakdownRaw.reels, 0),
          vlogs: toSafeNonNegative(breakdownRaw.vlogs, 0),
          engagement: toSafeNonNegative(breakdownRaw.engagement, 0),
        },
        updatedAt:
          typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
            ? raw.updatedAt
            : 0,
        lastWithdrawal: wRaw
          ? {
              amount: toSafeNonNegative(wRaw.amount, 0),
              maskedAccount:
                typeof wRaw.maskedAccount === 'string' ? wRaw.maskedAccount : '••••',
              statusLabel:
                typeof wRaw.statusLabel === 'string'
                  ? wRaw.statusLabel
                  : `Processing (${daysMin}–${daysMax} business days)`,
              requestedAt:
                typeof wRaw.requestedAt === 'number' && Number.isFinite(wRaw.requestedAt)
                  ? wRaw.requestedAt
                  : Date.now(),
            }
          : null,
      });
    },
    () => {
      onChange(createDefaultCreatorEarnings());
    }
  );
}

export function getWithdrawalStatusLabel(
  status: 'pending' | 'processing' | 'paid' | 'rejected' | 'failed',
  daysMin: number = PROCESSING_DAYS_MIN,
  daysMax: number = PROCESSING_DAYS_MAX
): string {
  switch (status) {
    case 'paid':
      return 'Paid';
    case 'processing':
      return `Processing (${daysMin}–${daysMax} business days)`;
    case 'rejected':
      return 'Rejected';
    case 'failed':
      return 'Failed';
    default:
      return 'Pending review';
  }
}
