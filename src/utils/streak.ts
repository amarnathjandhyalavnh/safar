import { StreakState } from '../types';

export const STREAK_WINDOW_MS = 24 * 60 * 60 * 1000;
const URGENT_THRESHOLD_MS = 3 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const EMPTY_STREAK: StreakState = {
  count: 0,
  best: 0,
  lastCompletedAt: null,
  lastIncrementDateKey: null,
  expiresAt: null,
};

export interface LiveStreakStatus {
  isActive: boolean;
  displayCount: number;
  best: number;
  remainingMs: number;
  progressPct: number;
  isUrgent: boolean;
}

export type StreakCompletionEvent = 'started' | 'extended' | 'refreshed';

export function sanitizeStreak(raw: unknown): StreakState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_STREAK };
  const candidate = raw as Partial<StreakState>;
  const count =
    typeof candidate.count === 'number' && Number.isFinite(candidate.count)
      ? Math.max(0, Math.floor(candidate.count))
      : 0;
  const best =
    typeof candidate.best === 'number' && Number.isFinite(candidate.best)
      ? Math.max(count, Math.floor(candidate.best))
      : count;
  const lastCompletedAt =
    typeof candidate.lastCompletedAt === 'number' && Number.isFinite(candidate.lastCompletedAt)
      ? candidate.lastCompletedAt
      : null;
  const lastIncrementDateKey =
    typeof candidate.lastIncrementDateKey === 'string' && DATE_RE.test(candidate.lastIncrementDateKey)
      ? candidate.lastIncrementDateKey
      : null;
  const expiresAt =
    typeof candidate.expiresAt === 'number' && Number.isFinite(candidate.expiresAt)
      ? candidate.expiresAt
      : null;

  return {
    count,
    best,
    lastCompletedAt,
    lastIncrementDateKey,
    expiresAt,
  };
}

export function applyStreakCompletion(
  prev: StreakState,
  now: number,
  todayKey: string
): { streak: StreakState; event: StreakCompletionEvent } {
  const isCurrentlyActive =
    prev.count > 0 && typeof prev.expiresAt === 'number' && prev.expiresAt > now;

  let nextCount: number;
  let nextIncrementDateKey: string;
  let event: StreakCompletionEvent;

  if (!isCurrentlyActive) {
    nextCount = 1;
    nextIncrementDateKey = todayKey;
    event = 'started';
  } else if (prev.lastIncrementDateKey !== todayKey) {
    nextCount = prev.count + 1;
    nextIncrementDateKey = todayKey;
    event = 'extended';
  } else {
    nextCount = prev.count;
    nextIncrementDateKey = prev.lastIncrementDateKey;
    event = 'refreshed';
  }

  return {
    event,
    streak: {
      count: nextCount,
      best: Math.max(prev.best, nextCount),
      lastCompletedAt: now,
      lastIncrementDateKey: nextIncrementDateKey,
      expiresAt: now + STREAK_WINDOW_MS,
    },
  };
}

export function getLiveStreakStatus(streak: StreakState, now: number): LiveStreakStatus {
  const isActive =
    streak.count > 0 && typeof streak.expiresAt === 'number' && streak.expiresAt > now;
  const remainingMs = isActive ? Math.max(0, streak.expiresAt! - now) : 0;
  const progressPct = isActive
    ? Math.max(0, Math.min(100, (remainingMs / STREAK_WINDOW_MS) * 100))
    : 0;

  return {
    isActive,
    displayCount: isActive ? streak.count : 0,
    best: streak.best,
    remainingMs,
    progressPct,
    isUrgent: isActive && remainingMs <= URGENT_THRESHOLD_MS,
  };
}

export function formatStreakCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
    seconds
  ).padStart(2, '0')}`;
}
