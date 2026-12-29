import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  Inbox,
  Lock,
  Play,
} from 'lucide-react';
import { Block, DailyStatEntry, PageStats, StreakState } from '../types';
import {
  addDays,
  formatCompletionTime,
  formatTimeRange,
  getCurrentMinutesNow,
  parseTimeToMinutes,
} from '../utils/dates';
import {
  EMPTY_STREAK,
  getLiveStreakStatus,
} from '../utils/streak';
import { PriorityMark } from './PriorityMark';

const ANCHOR_STORAGE_KEY = 'safar.personalAnchor.v1';

const DAILY_MANTRAS = [
  'Small completed blocks build unstoppable momentum.',
  'Protect your next hour before worrying about the whole week.',
  'Clarity comes from finishing what is right in front of you.',
  'Discipline is quiet; results make the noise.',
  'One focused session outweighs five distracted hours.',
  'Close today cleanly so tomorrow begins lighter.',
  'Progress compounds when you keep your promises to yourself.',
];

function getMantraForDate(dateKey: string): string {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return DAILY_MANTRAS[hash % DAILY_MANTRAS.length];
}

function getShortWeekday(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'narrow' });
}

function getFullShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function useLiveNowMinutes(enabled: boolean): number {
  const [nowMins, setNowMins] = useState(() => getCurrentMinutesNow());
  useEffect(() => {
    if (!enabled) return;
    const t = window.setInterval(() => setNowMins(getCurrentMinutesNow()), 30000);
    return () => window.clearInterval(t);
  }, [enabled]);
  return nowMins;
}

/* -------------------------------------------------------------------------- */
/* Individual Disciplined Cards (guaranteed zero overflow at any width)        */
/* -------------------------------------------------------------------------- */

function MomentumCard({
  isTodayPage,
  isPastDaily = false,
  stats,
}: {
  isTodayPage: boolean;
  isPastDaily?: boolean;
  stats: PageStats;
}) {
  const pct =
    stats.totalTodos > 0
      ? Math.round((stats.completedTodos / stats.totalTodos) * 100)
      : 0;

  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  const statusText = isPastDaily
    ? stats.totalTodos === 0
      ? 'No tasks recorded'
      : stats.completedTodos === stats.totalTodos
      ? 'All tasks completed'
      : `${stats.totalTodos - stats.completedTodos} left unfinished`
    : stats.totalTodos === 0
    ? 'Add your first task to start tracking'
    : stats.completedTodos === stats.totalTodos
    ? 'Everything cleared'
    : `${stats.totalTodos - stats.completedTodos} remaining today`;

  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-3"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <h2
          className="text-[12px] font-medium whitespace-nowrap truncate"
          style={{ color: 'var(--ink-secondary)' }}
        >
          {isPastDaily
            ? 'Final summary'
            : isTodayPage
            ? 'Today’s momentum'
            : 'Planned progress'}
        </h2>
        <span
          className="text-[11.5px] font-mono-tabular whitespace-nowrap shrink-0"
          style={{
            color:
              stats.totalTodos > 0 && stats.completedTodos === stats.totalTodos
                ? 'var(--emerald-ink)'
                : 'var(--ink-muted)',
          }}
        >
          {stats.completedTodos} / {stats.totalTodos}
        </span>
      </div>

      <div className="flex flex-col items-center justify-center py-1 gap-2.5">
        <div className="relative w-[96px] h-[96px] shrink-0">
          <svg
            viewBox="0 0 96 96"
            className="w-full h-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke="var(--hairline-strong)"
              strokeWidth="6"
            />
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke={
                stats.totalTodos > 0 && stats.completedTodos === stats.totalTodos
                  ? 'var(--emerald-ink)'
                  : 'var(--accent)'
              }
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{
                transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span
              className="font-display text-[22px] font-bold tabular-nums leading-none"
              style={{ color: 'var(--ink-strong)' }}
            >
              {pct}%
            </span>
          </div>
        </div>

        <div className="text-center min-w-0 w-full space-y-0.5">
          <div
            className="text-[13.5px] font-semibold tabular-nums truncate"
            style={{ color: 'var(--ink-strong)' }}
          >
            {stats.totalTodos === 0
              ? isPastDaily
                ? 'Day ended'
                : 'Ready to plan'
              : `${stats.completedTodos} of ${stats.totalTodos} done`}
          </div>
          <div
            className="text-[12px] leading-snug break-words"
            style={{ color: 'var(--ink-muted)' }}
          >
            {statusText}
          </div>
        </div>
      </div>
    </section>
  );
}

function StreakCard({ streak }: { streak: StreakState }) {
  const status = getLiveStreakStatus(streak, Date.now());

  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-3"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: status.isActive ? 'var(--accent-border)' : 'var(--hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div
          className="flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap min-w-0"
          style={{
            color: status.isActive ? '#8B5CF6' : 'var(--ink-secondary)',
          }}
        >
          <Flame className="w-4 h-4 shrink-0" />
          <span className="truncate">Daily streak</span>
        </div>
        <span
          className="text-[11px] font-mono-tabular whitespace-nowrap shrink-0"
          style={{ color: 'var(--ink-muted)' }}
        >
          Best {status.best}d
        </span>
      </div>

      <div className="flex items-baseline gap-1.5 min-w-0">
        <span
          className="font-display text-[26px] font-bold leading-none tabular-nums"
          style={{ color: 'var(--ink-strong)' }}
        >
          {status.displayCount}
        </span>
        <span
          className="text-[13px] font-medium whitespace-nowrap"
          style={{ color: 'var(--ink-secondary)' }}
        >
          {status.displayCount === 1 ? 'day' : 'days'}
        </span>
      </div>

      <p
        className="text-[12px] leading-snug break-words"
        style={{ color: 'var(--ink-muted)' }}
      >
        {status.isActive
          ? 'Plan your next task and finish it tomorrow to level up your streak.'
          : 'Plan a task and finish it to start your daily streak.'}
      </p>
    </section>
  );
}

function DayRhythmCard({ nowMins }: { nowMins: number }) {
  const dayStart = 6 * 60;
  const dayEnd = 24 * 60;
  const dayProgress = Math.max(
    0,
    Math.min(1, (nowMins - dayStart) / (dayEnd - dayStart))
  );
  const pctElapsed = Math.round(dayProgress * 100);
  const remainingMinsTotal = Math.max(0, Math.round(dayEnd - nowMins));
  const wholeHoursLeft = Math.floor(remainingMinsTotal / 60);
  const minsLeft = remainingMinsTotal % 60;

  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-3"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <h2
          className="text-[12px] font-medium whitespace-nowrap shrink-0"
          style={{ color: 'var(--ink-secondary)' }}
        >
          Day rhythm
        </h2>
        <span
          className="text-[11.5px] font-mono-tabular whitespace-nowrap shrink-0"
          style={{ color: 'var(--ink-muted)' }}
        >
          {pctElapsed}% elapsed
        </span>
      </div>

      <div className="space-y-2">
        <div
          className="relative h-2 rounded-full overflow-hidden"
          style={{ backgroundColor: 'var(--hairline)' }}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
            style={{
              width: `${dayProgress * 100}%`,
              background:
                'linear-gradient(90deg, var(--accent-deep) 0%, var(--accent-hover) 100%)',
            }}
          />
        </div>
        <div
          className="flex items-center justify-between text-[11px] font-mono-tabular"
          style={{ color: 'var(--ink-muted)' }}
        >
          <span className="whitespace-nowrap">6 AM</span>
          <span className="whitespace-nowrap">12 AM</span>
        </div>
      </div>

      <div
        className="pt-2.5 flex items-baseline justify-between gap-2 border-t"
        style={{ borderColor: 'var(--hairline)' }}
      >
        <span
          className="text-[15px] font-semibold font-mono-tabular whitespace-nowrap"
          style={{ color: 'var(--ink-strong)' }}
        >
          {wholeHoursLeft}h {minsLeft}m left
        </span>
        <span
          className="text-[11.5px] whitespace-nowrap truncate"
          style={{ color: 'var(--ink-muted)' }}
        >
          until midnight
        </span>
      </div>
    </section>
  );
}

function MiniWeekCard({
  dateKey,
  isTodayPage,
  stats,
  dailyHistory,
}: {
  dateKey: string;
  isTodayPage: boolean;
  stats: PageStats;
  dailyHistory: Record<string, DailyStatEntry>;
}) {
  const days = useMemo(() => {
    const out: {
      key: string;
      shortDay: string;
      label: string;
      planned: number;
      completed: number;
      rate: number;
      isCurrent: boolean;
    }[] = [];

    for (let offset = -6; offset <= 0; offset++) {
      const key = addDays(dateKey, offset);
      const isCurrent = offset === 0;
      const hist = dailyHistory[key];
      const planned = isCurrent ? stats.totalTodos : hist?.planned ?? 0;
      const completed = isCurrent ? stats.completedTodos : hist?.completed ?? 0;
      const rate =
        planned > 0 ? Math.min(100, Math.round((completed / planned) * 100)) : 0;
      out.push({
        key,
        shortDay: getShortWeekday(key),
        label: getFullShortDate(key),
        planned,
        completed,
        rate,
        isCurrent,
      });
    }
    return out;
  }, [dateKey, stats.totalTodos, stats.completedTodos, dailyHistory]);

  const weekCompleted = days.reduce((acc, d) => acc + d.completed, 0);
  const weekPlanned = days.reduce((acc, d) => acc + d.planned, 0);

  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-3"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div
          className="flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap shrink-0"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <BarChart3 className="w-3.5 h-3.5 shrink-0" />
          <span>{isTodayPage ? 'Last 7 days' : 'Week pace'}</span>
        </div>
        <span
          className="text-[11.5px] font-mono-tabular whitespace-nowrap shrink-0"
          style={{ color: 'var(--ink-muted)' }}
        >
          {weekCompleted}/{weekPlanned}
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1.5 items-end pt-1">
        {days.map((day) => {
          const allDone = day.planned > 0 && day.completed >= day.planned;
          const barHeightPct =
            day.planned === 0 ? 12 : Math.max(18, day.rate);
          const barColor =
            day.planned === 0
              ? 'var(--hairline-strong)'
              : allDone
              ? 'var(--emerald-ink)'
              : day.isCurrent
              ? 'var(--accent)'
              : 'var(--accent-ink)';

          return (
            <div
              key={day.key}
              className="flex flex-col items-center gap-1.5 min-w-0"
              title={`${day.label}: ${day.completed}/${day.planned} done`}
            >
              <div
                className="w-full max-w-[18px] h-14 rounded-md flex items-end overflow-hidden p-[2px]"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                <div
                  className="w-full rounded-[3px] transition-all duration-300"
                  style={{
                    height: `${barHeightPct}%`,
                    backgroundColor: barColor,
                    opacity: day.planned === 0 ? 0.45 : day.isCurrent || allDone ? 1 : 0.72,
                  }}
                />
              </div>
              <span
                className="text-[10.5px] font-mono-tabular leading-none"
                style={{
                  color: day.isCurrent ? 'var(--ink-strong)' : 'var(--ink-muted)',
                  fontWeight: day.isCurrent ? 600 : 400,
                }}
              >
                {day.shortDay}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function MantraCard({ dateKey }: { dateKey: string }) {
  const mantra = useMemo(() => getMantraForDate(dateKey), [dateKey]);
  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-2.5"
      style={{
        backgroundColor: 'var(--surface-subtle)',
        borderColor: 'var(--hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-medium uppercase tracking-[0.06em] whitespace-nowrap"
          style={{ color: 'var(--ink-muted)' }}
        >
          Focus note
        </span>
        <svg
          width="28"
          height="14"
          viewBox="0 0 28 14"
          fill="none"
          aria-hidden="true"
          className="opacity-75 shrink-0"
        >
          <path
            d="M0 7H9L13 1.5L17.5 12.5L21 7H28"
            stroke="var(--accent-ink)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <p
        className="text-[13px] leading-relaxed break-words"
        style={{ color: 'var(--ink-secondary)' }}
      >
        {mantra}
      </p>
    </section>
  );
}

function UpNextCard({
  pageId,
  isTodayPage,
  isPastDaily = false,
  leftoverCount = 0,
  blocks,
  nowMins,
  onStartTimer,
  onOpenHourly,
  onMoveLeftoverToBacklog,
}: {
  pageId: string;
  isTodayPage: boolean;
  isPastDaily?: boolean;
  leftoverCount?: number;
  blocks: Block[];
  nowMins: number;
  onStartTimer: (block: Block) => void;
  onOpenHourly?: () => void;
  onMoveLeftoverToBacklog?: () => void;
}) {
  const upcomingBlock = useMemo(() => {
    if (isPastDaily) return null;
    const scheduled = blocks
      .filter(
        (b) =>
          b.pageId === pageId &&
          b.type === 'todo' &&
          !b.checked &&
          parseTimeToMinutes(b.startTime) !== null
      )
      .sort(
        (a, b) =>
          (parseTimeToMinutes(a.startTime) ?? 0) -
          (parseTimeToMinutes(b.startTime) ?? 0)
      );
    if (!isTodayPage) return scheduled[0] || null;

    const current = scheduled.find((b) => {
      const s = parseTimeToMinutes(b.startTime)!;
      const e = parseTimeToMinutes(b.endTime) ?? s + 60;
      return nowMins >= s && nowMins < e;
    });
    if (current) return current;
    return (
      scheduled.find((b) => (parseTimeToMinutes(b.startTime) ?? 0) > nowMins) ||
      null
    );
  }, [blocks, pageId, isTodayPage, isPastDaily, nowMins]);

  const isLiveNow = useMemo(() => {
    if (isPastDaily || !isTodayPage || !upcomingBlock) return false;
    const s = parseTimeToMinutes(upcomingBlock.startTime);
    const e =
      parseTimeToMinutes(upcomingBlock.endTime) ?? (s !== null ? s + 60 : null);
    return s !== null && e !== null && nowMins >= s && nowMins < e;
  }, [isPastDaily, isTodayPage, upcomingBlock, nowMins]);

  if (isPastDaily) {
    return (
      <section
        className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-3"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--hairline)',
        }}
      >
        <div
          className="flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Day ended</span>
        </div>
        <p
          className="text-[12.5px] leading-relaxed break-words"
          style={{ color: 'var(--ink-muted)' }}
        >
          {leftoverCount > 0
            ? `${leftoverCount} leftover task${leftoverCount === 1 ? '' : 's'} can be moved to Someday Backlog.`
            : 'This past day is sealed and read-only. Plan new tasks on Today or upcoming days.'}
        </p>
        {leftoverCount > 0 && onMoveLeftoverToBacklog && (
          <button
            type="button"
            onClick={onMoveLeftoverToBacklog}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors whitespace-nowrap hover:bg-black/5 dark:hover:bg-white/10"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              borderColor: 'var(--hairline-strong)',
              color: 'var(--ink-strong)',
            }}
          >
            <Inbox className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-ink)' }} />
            <span>Send leftover to Backlog</span>
          </button>
        )}
      </section>
    );
  }

  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-3"
      style={{
        backgroundColor: isLiveNow ? 'var(--accent-soft)' : 'var(--surface)',
        borderColor: isLiveNow ? 'var(--accent-border)' : 'var(--hairline)',
      }}
    >
      <div
        className="flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap"
        style={{ color: isLiveNow ? 'var(--accent-ink)' : 'var(--ink-secondary)' }}
      >
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{isLiveNow ? 'In focus now' : 'Up next'}</span>
      </div>

      {upcomingBlock ? (
        <div className="space-y-3 min-w-0">
          <div className="space-y-0.5 min-w-0">
            <div
              className="text-[13.5px] font-semibold leading-snug line-clamp-2 break-words flex items-start gap-1.5"
              style={{ color: 'var(--ink-strong)' }}
            >
              {upcomingBlock.isPriority && (
                <PriorityMark className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: '#8B5CF6' }} />
              )}
              <span>{upcomingBlock.content || 'Untitled block'}</span>
            </div>
            <div
              className="text-[11.5px] font-mono-tabular whitespace-nowrap"
              style={{ color: 'var(--ink-muted)' }}
            >
              {formatTimeRange(upcomingBlock.startTime, upcomingBlock.endTime)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onStartTimer(upcomingBlock)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Play className="w-3.5 h-3.5 shrink-0" />
            <span>Start focus timer</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p
            className="text-[12.5px] leading-relaxed break-words"
            style={{ color: 'var(--ink-muted)' }}
          >
            {isTodayPage
              ? 'No upcoming timed blocks yet. Reserve a focused hour to stay locked in.'
              : 'No time blocks planned yet for this day.'}
          </p>
          {onOpenHourly && (
            <button
              type="button"
              onClick={onOpenHourly}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors whitespace-nowrap hover:bg-black/5 dark:hover:bg-white/10"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                borderColor: 'var(--hairline-strong)',
                color: 'var(--ink-strong)',
              }}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-ink)' }} />
              <span>Open Hourly view</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function RecentWinsCard({
  pageId,
  isTodayPage,
  blocks,
  onOpenCompleted,
}: {
  pageId: string;
  isTodayPage: boolean;
  blocks: Block[];
  onOpenCompleted?: () => void;
}) {
  const recentWins = useMemo(() => {
    return blocks
      .filter((b) => b.pageId === pageId && b.type === 'todo' && Boolean(b.checked))
      .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt))
      .slice(0, 4);
  }, [blocks, pageId]);

  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-3"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div
          className="flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap min-w-0"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <CheckCircle2
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: 'var(--emerald-ink)' }}
          />
          <span className="truncate">{isTodayPage ? 'Finished today' : 'Completed'}</span>
        </div>
        {onOpenCompleted && (
          <button
            type="button"
            onClick={onOpenCompleted}
            className="inline-flex items-center gap-0.5 text-[11.5px] font-medium transition-opacity hover:opacity-80 whitespace-nowrap shrink-0"
            style={{ color: 'var(--accent-ink)' }}
          >
            <span>All</span>
            <ArrowRight className="w-3 h-3 shrink-0" />
          </button>
        )}
      </div>

      {recentWins.length === 0 ? (
        <p
          className="text-[12.5px] leading-relaxed break-words"
          style={{ color: 'var(--ink-muted)' }}
        >
          Slide a task to finish it and your wins appear here with exact timestamps.
        </p>
      ) : (
        <div className="flex flex-col">
          {recentWins.map((task, idx) => {
            const finishedTime = formatCompletionTime(task.completedAt);
            const hasDivider = idx < recentWins.length - 1;
            return (
              <div
                key={task.id}
                className={`flex items-baseline justify-between gap-2.5 min-w-0 ${
                  idx > 0 ? 'pt-2' : ''
                } ${hasDivider ? 'pb-2 border-b' : ''}`}
                style={hasDivider ? { borderColor: 'var(--hairline)' } : undefined}
              >
                <span
                  className="text-[13px] leading-snug truncate min-w-0 flex-1"
                  style={{ color: 'var(--ink-strong)' }}
                  title={task.content || 'Untitled task'}
                >
                  {task.content || 'Untitled task'}
                </span>
                <span
                  className="text-[11px] font-mono-tabular whitespace-nowrap shrink-0"
                  style={{ color: 'var(--emerald-ink)' }}
                >
                  {finishedTime || 'Done'}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function BacklogSnapshotCard({
  backlogItems,
  onOpenBacklog,
}: {
  backlogItems: Block[];
  onOpenBacklog?: () => void;
}) {
  const openItems = useMemo(
    () =>
      backlogItems
        .filter((b) => b.type === 'todo' && !b.checked)
        .sort((a, b) => a.order - b.order),
    [backlogItems]
  );

  const preview = openItems.slice(0, 2);

  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-3"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div
          className="flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap min-w-0"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Inbox className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-ink)' }} />
          <span className="truncate">Someday backlog</span>
        </div>
        <span
          className="text-[11.5px] font-mono-tabular whitespace-nowrap shrink-0"
          style={{ color: 'var(--ink-muted)' }}
        >
          {openItems.length}
        </span>
      </div>

      {preview.length === 0 ? (
        <p
          className="text-[12.5px] leading-relaxed break-words"
          style={{ color: 'var(--ink-muted)' }}
        >
          Clear backlog. Park non-urgent ideas here for later review.
        </p>
      ) : (
        <div className="flex flex-col">
          {preview.map((item, idx) => {
            const hasDivider = idx < preview.length - 1;
            return (
              <div
                key={item.id}
                className={`text-[12.5px] truncate min-w-0 ${idx > 0 ? 'pt-2' : ''} ${
                  hasDivider ? 'pb-2 border-b' : ''
                }`}
                style={{
                  color: 'var(--ink)',
                  ...(hasDivider ? { borderColor: 'var(--hairline)' } : {}),
                }}
                title={item.content || 'Untitled task'}
              >
                {item.content || 'Untitled task'}
              </div>
            );
          })}
          {openItems.length > preview.length && (
            <div
              className="pt-1.5 text-[11.5px] font-mono-tabular"
              style={{ color: 'var(--ink-muted)' }}
            >
              +{openItems.length - preview.length} more parked
            </div>
          )}
        </div>
      )}

      {onOpenBacklog && (
        <button
          type="button"
          onClick={onOpenBacklog}
          className="inline-flex items-center justify-between gap-2 pt-2 border-t text-[12px] font-medium transition-opacity hover:opacity-80 whitespace-nowrap"
          style={{
            borderColor: 'var(--hairline)',
            color: 'var(--accent-ink)',
          }}
        >
          <span>Open Backlog</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      )}
    </section>
  );
}

function PersonalAnchorCard() {
  const [anchorNote, setAnchorNote] = useState<string>(() => {
    try {
      return localStorage.getItem(ANCHOR_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(68, el.scrollHeight)}px`;
  }, [anchorNote]);

  const handleAnchorChange = (val: string) => {
    setAnchorNote(val);
    try {
      localStorage.setItem(ANCHOR_STORAGE_KEY, val);
    } catch {
      // ignore storage failures
    }
  };

  return (
    <section
      className="min-w-0 overflow-hidden rounded-xl border p-4 flex flex-col gap-2"
      style={{
        backgroundColor: 'var(--surface-subtle)',
        borderColor: 'var(--hairline)',
      }}
    >
      <label
        htmlFor="safar-personal-anchor"
        className="text-[12px] font-medium whitespace-nowrap"
        style={{ color: 'var(--ink-secondary)' }}
      >
        Personal anchor
      </label>
      <textarea
        id="safar-personal-anchor"
        ref={textareaRef}
        rows={3}
        value={anchorNote}
        onChange={(e) => handleAnchorChange(e.target.value)}
        placeholder="Keep one guiding thought, target, or reminder pinned here…"
        className="w-full resize-none overflow-hidden bg-transparent border-0 outline-none focus-visible:outline-none p-0 text-[12.5px] leading-relaxed placeholder:text-[var(--ink-muted)]"
        style={{ color: 'var(--ink)' }}
      />
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Composed Responsive Containers                                              */
/* -------------------------------------------------------------------------- */

interface LeftAmbientRailProps {
  dateKey: string;
  isTodayPage: boolean;
  isPastDaily?: boolean;
  stats: PageStats;
  dailyHistory?: Record<string, DailyStatEntry>;
  streak?: StreakState;
}

export function LeftAmbientRail({
  dateKey,
  isTodayPage,
  isPastDaily = false,
  stats,
  dailyHistory = {},
  streak = EMPTY_STREAK,
}: LeftAmbientRailProps) {
  const nowMins = useLiveNowMinutes(isTodayPage);

  return (
    <aside
      aria-label="Daily momentum"
      className="hidden @min-[1080px]:flex flex-col gap-4 pt-2 sticky top-6 self-start min-w-0"
    >
      <MomentumCard isTodayPage={isTodayPage} isPastDaily={isPastDaily} stats={stats} />
      <StreakCard streak={streak} />
      {isTodayPage && <DayRhythmCard nowMins={nowMins} />}
      <MiniWeekCard
        dateKey={dateKey}
        isTodayPage={isTodayPage}
        stats={stats}
        dailyHistory={dailyHistory}
      />
      <MantraCard dateKey={dateKey} />
    </aside>
  );
}

interface RightAmbientRailProps {
  pageId: string;
  isTodayPage: boolean;
  isPastDaily?: boolean;
  leftoverCount?: number;
  blocks: Block[];
  backlogItems?: Block[];
  onStartTimer: (block: Block) => void;
  onOpenHourly?: () => void;
  onOpenCompleted?: () => void;
  onOpenBacklog?: () => void;
  onMoveLeftoverToBacklog?: () => void;
}

export function RightAmbientRail({
  pageId,
  isTodayPage,
  isPastDaily = false,
  leftoverCount = 0,
  blocks,
  backlogItems = [],
  onStartTimer,
  onOpenHourly,
  onOpenCompleted,
  onOpenBacklog,
  onMoveLeftoverToBacklog,
}: RightAmbientRailProps) {
  const nowMins = useLiveNowMinutes(isTodayPage);

  return (
    <aside
      aria-label="Up next and recent wins"
      className="hidden @min-[1080px]:flex flex-col gap-4 pt-2 sticky top-6 self-start min-w-0"
    >
      <UpNextCard
        pageId={pageId}
        isTodayPage={isTodayPage}
        isPastDaily={isPastDaily}
        leftoverCount={leftoverCount}
        blocks={blocks}
        nowMins={nowMins}
        onStartTimer={onStartTimer}
        onOpenHourly={onOpenHourly}
        onMoveLeftoverToBacklog={onMoveLeftoverToBacklog}
      />
      <RecentWinsCard
        pageId={pageId}
        isTodayPage={isTodayPage}
        blocks={blocks}
        onOpenCompleted={onOpenCompleted}
      />
      <BacklogSnapshotCard
        backlogItems={backlogItems}
        onOpenBacklog={onOpenBacklog}
      />
      <PersonalAnchorCard />
    </aside>
  );
}

interface CompanionPanelProps {
  pageId: string;
  dateKey: string;
  isTodayPage: boolean;
  isPastDaily?: boolean;
  leftoverCount?: number;
  stats: PageStats;
  blocks: Block[];
  dailyHistory?: Record<string, DailyStatEntry>;
  backlogItems?: Block[];
  streak?: StreakState;
  onStartTimer: (block: Block) => void;
  onOpenHourly?: () => void;
  onOpenCompleted?: () => void;
  onOpenBacklog?: () => void;
  onMoveLeftoverToBacklog?: () => void;
}

/** Right companion panel shown on medium/laptop widths (820px–1079px container). */
export function CompactCompanionRail({
  pageId,
  dateKey,
  isTodayPage,
  isPastDaily = false,
  leftoverCount = 0,
  stats,
  blocks,
  dailyHistory = {},
  backlogItems = [],
  streak = EMPTY_STREAK,
  onStartTimer,
  onOpenHourly,
  onOpenCompleted,
  onOpenBacklog,
  onMoveLeftoverToBacklog,
}: CompanionPanelProps) {
  const nowMins = useLiveNowMinutes(isTodayPage);

  return (
    <aside
      aria-label="Daily overview"
      className="hidden @min-[820px]:flex @min-[1080px]:hidden flex-col gap-4 pt-2 sticky top-6 self-start min-w-0"
    >
      <MomentumCard isTodayPage={isTodayPage} isPastDaily={isPastDaily} stats={stats} />
      <StreakCard streak={streak} />
      {isTodayPage && <DayRhythmCard nowMins={nowMins} />}
      <UpNextCard
        pageId={pageId}
        isTodayPage={isTodayPage}
        isPastDaily={isPastDaily}
        leftoverCount={leftoverCount}
        blocks={blocks}
        nowMins={nowMins}
        onStartTimer={onStartTimer}
        onOpenHourly={onOpenHourly}
        onMoveLeftoverToBacklog={onMoveLeftoverToBacklog}
      />
      <RecentWinsCard
        pageId={pageId}
        isTodayPage={isTodayPage}
        blocks={blocks}
        onOpenCompleted={onOpenCompleted}
      />
      <MiniWeekCard
        dateKey={dateKey}
        isTodayPage={isTodayPage}
        stats={stats}
        dailyHistory={dailyHistory}
      />
      <BacklogSnapshotCard
        backlogItems={backlogItems}
        onOpenBacklog={onOpenBacklog}
      />
      <PersonalAnchorCard />
    </aside>
  );
}

/** Clean Bento grid shown below the main canvas on tablet & mobile (< 820px container). */
export function TabletMobileSummaryGrid({
  pageId,
  dateKey,
  isTodayPage,
  isPastDaily = false,
  leftoverCount = 0,
  stats,
  blocks,
  dailyHistory = {},
  backlogItems = [],
  streak = EMPTY_STREAK,
  onStartTimer,
  onOpenHourly,
  onOpenCompleted,
  onOpenBacklog,
  onMoveLeftoverToBacklog,
}: CompanionPanelProps) {
  const nowMins = useLiveNowMinutes(isTodayPage);

  return (
    <section
      aria-label="Daily summary cards"
      className="grid @min-[820px]:hidden grid-cols-1 @min-[540px]:grid-cols-2 gap-3.5 mt-8 pt-6 border-t"
      style={{ borderColor: 'var(--hairline)' }}
    >
      <MomentumCard isTodayPage={isTodayPage} isPastDaily={isPastDaily} stats={stats} />
      <StreakCard streak={streak} />
      {isTodayPage ? (
        <DayRhythmCard nowMins={nowMins} />
      ) : (
        <MantraCard dateKey={dateKey} />
      )}
      <UpNextCard
        pageId={pageId}
        isTodayPage={isTodayPage}
        isPastDaily={isPastDaily}
        leftoverCount={leftoverCount}
        blocks={blocks}
        nowMins={nowMins}
        onStartTimer={onStartTimer}
        onOpenHourly={onOpenHourly}
        onMoveLeftoverToBacklog={onMoveLeftoverToBacklog}
      />
      <RecentWinsCard
        pageId={pageId}
        isTodayPage={isTodayPage}
        blocks={blocks}
        onOpenCompleted={onOpenCompleted}
      />
      <MiniWeekCard
        dateKey={dateKey}
        isTodayPage={isTodayPage}
        stats={stats}
        dailyHistory={dailyHistory}
      />
      <BacklogSnapshotCard
        backlogItems={backlogItems}
        onOpenBacklog={onOpenBacklog}
      />
      <div className="@min-[540px]:col-span-2">
        <PersonalAnchorCard />
      </div>
    </section>
  );
}
