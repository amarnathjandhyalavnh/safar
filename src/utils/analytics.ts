import { AnalyticsRange, Block, DailyStatEntry, Page } from '../types';
import { addDays, fromDateKey, parseTimeToMinutes, toDateKey } from './dates';
import { computePageStats } from './tree';
import { ActivityRibbonPoint } from '../components/ActivityRibbon';

export interface ResolvedDayStats {
  dateKey: string;
  label: string;
  shortLabel: string;
  planned: number;
  completed: number;
  rate: number; // 0..100 integer
  pageId: string | null;
}

export interface RangeAnalyticsSummary {
  range: AnalyticsRange;
  title: string;
  periodLabel: string;
  planned: number;
  completed: number;
  completionRate: number; // 0..100
  prevPlanned: number;
  prevCompleted: number;
  prevCompletionRate: number;
  growthRate: number | null; // % change in completed vs prior period (null if prior = 0 and current = 0)
  rateDelta: number; // percentage-point change in completion rate
  streakDays: number;
  allDone: boolean;
  verdictTitle: string;
  verdictDetail: string;
  ribbonLabel: string;
  ribbonUnit: string;
  series: ActivityRibbonPoint[];
  daysBreakdown: ResolvedDayStats[];
  hourlyPeakLabel: string | null;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pct(completed: number, planned: number): number {
  if (planned <= 0) return 0;
  return Math.min(100, Math.round((completed / planned) * 100));
}

function computeGrowth(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current > 0 ? 100 : null;
  }
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Resolves stats for a single calendar date by merging live blocks (for any
 * existing daily page) with stored dailyHistory snapshots so historical days
 * remain accurate even after unfinished tasks auto-roll over to Today.
 */
export function resolveDayStats(
  dateKey: string,
  pages: Page[],
  blocks: Block[],
  dailyHistory: Record<string, DailyStatEntry> = {},
  todayKey?: string
): ResolvedDayStats {
  const page = pages.find((p) => p.kind === 'daily' && p.dateKey === dateKey) || null;
  const hist = dailyHistory[dateKey];

  let planned = hist ? Math.max(0, Math.round(hist.planned)) : 0;
  let completed = hist ? Math.max(0, Math.round(hist.completed)) : 0;

  if (page) {
    const live = computePageStats(blocks, page.id);
    if (dateKey === todayKey) {
      // Today is strictly live so checking/adding/deleting immediately reflects reality
      planned = live.totalTodos;
      completed = live.completedTodos;
    } else if (dateKey > (todayKey || '')) {
      planned = live.totalTodos;
      completed = live.completedTodos;
    } else {
      // Past days: preserve original marked count if unfinished items rolled forward
      completed = Math.max(live.completedTodos, completed);
      planned = Math.max(live.totalTodos, planned, completed);
    }
  }

  const d = fromDateKey(dateKey);
  const label =
    dateKey === todayKey
      ? 'Today'
      : dateKey === addDays(todayKey || dateKey, -1)
      ? 'Yesterday'
      : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const shortLabel =
    dateKey === todayKey ? 'Today' : `${WEEKDAY_SHORT[d.getDay()]} ${d.getDate()}`;

  return {
    dateKey,
    label,
    shortLabel,
    planned,
    completed,
    rate: pct(completed, planned),
    pageId: page?.id ?? null,
  };
}

function buildHourlySeriesForDay(
  dateKey: string,
  pages: Page[],
  blocks: Block[]
): { series: ActivityRibbonPoint[]; peakLabel: string | null } {
  const page = pages.find((p) => p.kind === 'daily' && p.dateKey === dateKey);
  const hours: number[] = [];
  for (let h = 6; h <= 22; h++) hours.push(h);

  const buckets = new Map<number, { planned: number; completed: number }>();
  for (const h of hours) buckets.set(h, { planned: 0, completed: 0 });

  let unscheduledPlanned = 0;
  let unscheduledDone = 0;

  if (page) {
    const todos = blocks.filter((b) => b.pageId === page.id && b.type === 'todo');
    for (const t of todos) {
      const mins = parseTimeToMinutes(t.startTime);
      if (mins === null) {
        unscheduledPlanned += 1;
        if (t.checked) unscheduledDone += 1;
        continue;
      }
      const h = Math.max(6, Math.min(22, Math.floor(mins / 60)));
      const bucket = buckets.get(h)!;
      bucket.planned += 1;
      if (t.checked) bucket.completed += 1;
    }
  }

  let bestHour: number | null = null;
  let bestCount = 0;
  for (const h of hours) {
    const b = buckets.get(h)!;
    if (b.completed > bestCount) {
      bestCount = b.completed;
      bestHour = h;
    }
  }

  const series: ActivityRibbonPoint[] = hours.map((h) => {
    const b = buckets.get(h)!;
    const label = `${String(h).padStart(2, '0')}:00`;
    const meta =
      b.planned > 0
        ? `${b.completed} of ${b.planned} marked · ${pct(b.completed, b.planned)}%`
        : 'No tasks scheduled';
    return {
      label,
      value: b.completed,
      secondary: b.planned,
      meta,
    };
  });

  if (unscheduledPlanned > 0) {
    series.push({
      label: 'Anytime',
      value: unscheduledDone,
      secondary: unscheduledPlanned,
      meta: `${unscheduledDone} of ${unscheduledPlanned} unscheduled · ${pct(
        unscheduledDone,
        unscheduledPlanned
      )}%`,
    });
  }

  const peakLabel =
    bestHour !== null
      ? `${bestHour % 12 === 0 ? 12 : bestHour % 12}:00 ${bestHour >= 12 ? 'PM' : 'AM'}`
      : null;

  return { series, peakLabel };
}

function computeStreak(
  todayKey: string,
  pages: Page[],
  blocks: Block[],
  dailyHistory: Record<string, DailyStatEntry>
): number {
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const dk = addDays(todayKey, -i);
    const stats = resolveDayStats(dk, pages, blocks, dailyHistory, todayKey);
    if (stats.completed > 0) {
      streak += 1;
    } else if (i === 0) {
      // Allow today to still be in progress without breaking streak
      continue;
    } else {
      break;
    }
  }
  return streak;
}

function buildVerdict(
  rangeLabel: string,
  planned: number,
  completed: number,
  rate: number,
  growthRate: number | null
): { allDone: boolean; verdictTitle: string; verdictDetail: string } {
  if (planned === 0) {
    return {
      allDone: false,
      verdictTitle: 'No tasks marked yet',
      verdictDetail: `Plan a few tasks for this ${rangeLabel} to track completion rate and growth.`,
    };
  }
  if (completed >= planned) {
    return {
      allDone: true,
      verdictTitle: `Yes — all ${planned} marked tasks completed`,
      verdictDetail:
        growthRate !== null && growthRate > 0
          ? `100% completion rate and ${growthRate}% higher output than the previous ${rangeLabel}.`
          : `You hit a 100% completion rate across every task you set for this ${rangeLabel}.`,
    };
  }
  const remaining = planned - completed;
  const growthNote =
    growthRate === null
      ? ''
      : growthRate > 0
      ? ` Output is up ${growthRate}% vs. the previous ${rangeLabel}.`
      : growthRate < 0
      ? ` Output is down ${Math.abs(growthRate)}% vs. the previous ${rangeLabel}.`
      : ` Output is steady with the previous ${rangeLabel}.`;

  if (rate >= 75) {
    return {
      allDone: false,
      verdictTitle: `Strong pace — ${remaining} task${remaining === 1 ? '' : 's'} left to hit 100%`,
      verdictDetail: `You completed ${completed} of ${planned} marked tasks (${rate}%).${growthNote}`,
    };
  }
  if (rate >= 45) {
    return {
      allDone: false,
      verdictTitle: `Steady progress — ${remaining} marked task${remaining === 1 ? '' : 's'} open`,
      verdictDetail: `You completed ${completed} of ${planned} marked tasks (${rate}%).${growthNote}`,
    };
  }
  return {
    allDone: false,
    verdictTitle: `Room to focus — ${completed} of ${planned} marked tasks finished`,
    verdictDetail: `Trim tomorrow’s list or time-block your top priority to lift your ${rate}% completion rate.${growthNote}`,
  };
}

export function buildAnalyticsSummary(
  range: AnalyticsRange,
  todayKey: string,
  pages: Page[],
  blocks: Block[],
  dailyHistory: Record<string, DailyStatEntry> = {}
): RangeAnalyticsSummary {
  const streakDays = computeStreak(todayKey, pages, blocks, dailyHistory);
  const { peakLabel } = buildHourlySeriesForDay(todayKey, pages, blocks);

  if (range === 'day') {
    const todayStats = resolveDayStats(todayKey, pages, blocks, dailyHistory, todayKey);
    const yKey = addDays(todayKey, -1);
    const yStats = resolveDayStats(yKey, pages, blocks, dailyHistory, todayKey);
    const hourly = buildHourlySeriesForDay(todayKey, pages, blocks);
    const growth = computeGrowth(todayStats.completed, yStats.completed);
    const verdict = buildVerdict(
      'day',
      todayStats.planned,
      todayStats.completed,
      todayStats.rate,
      growth
    );
    const last7 = Array.from({ length: 7 }, (_, i) =>
      resolveDayStats(addDays(todayKey, -(6 - i)), pages, blocks, dailyHistory, todayKey)
    );

    return {
      range,
      title: 'Today’s Progress',
      periodLabel: fromDateKey(todayKey).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
      planned: todayStats.planned,
      completed: todayStats.completed,
      completionRate: todayStats.rate,
      prevPlanned: yStats.planned,
      prevCompleted: yStats.completed,
      prevCompletionRate: yStats.rate,
      growthRate: growth,
      rateDelta: todayStats.rate - yStats.rate,
      streakDays,
      ...verdict,
      ribbonLabel: 'Hourly completions today',
      ribbonUnit: 'tasks',
      series: hourly.series,
      daysBreakdown: last7,
      hourlyPeakLabel: hourly.peakLabel,
    };
  }

  if (range === 'week') {
    const days: ResolvedDayStats[] = Array.from({ length: 7 }, (_, i) =>
      resolveDayStats(addDays(todayKey, -(6 - i)), pages, blocks, dailyHistory, todayKey)
    );
    const prevDays: ResolvedDayStats[] = Array.from({ length: 7 }, (_, i) =>
      resolveDayStats(addDays(todayKey, -(13 - i)), pages, blocks, dailyHistory, todayKey)
    );

    const planned = days.reduce((s, d) => s + d.planned, 0);
    const completed = days.reduce((s, d) => s + d.completed, 0);
    const prevPlanned = prevDays.reduce((s, d) => s + d.planned, 0);
    const prevCompleted = prevDays.reduce((s, d) => s + d.completed, 0);
    const rate = pct(completed, planned);
    const prevRate = pct(prevCompleted, prevPlanned);
    const growth = computeGrowth(completed, prevCompleted);
    const verdict = buildVerdict('week', planned, completed, rate, growth);

    const startD = fromDateKey(days[0].dateKey).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const endD = fromDateKey(days[6].dateKey).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    const series: ActivityRibbonPoint[] = days.map((d) => ({
      label: d.shortLabel,
      value: d.completed,
      secondary: d.planned,
      meta: `${d.completed} of ${d.planned} marked · ${d.rate}% completed`,
    }));

    return {
      range,
      title: 'Weekly Recap',
      periodLabel: `${startD} – ${endD}`,
      planned,
      completed,
      completionRate: rate,
      prevPlanned,
      prevCompleted,
      prevCompletionRate: prevRate,
      growthRate: growth,
      rateDelta: rate - prevRate,
      streakDays,
      ...verdict,
      ribbonLabel: 'Weekly task completions',
      ribbonUnit: 'tasks',
      series,
      daysBreakdown: days,
      hourlyPeakLabel: peakLabel,
    };
  }

  if (range === 'month') {
    const days: ResolvedDayStats[] = Array.from({ length: 30 }, (_, i) =>
      resolveDayStats(addDays(todayKey, -(29 - i)), pages, blocks, dailyHistory, todayKey)
    );
    const prevDays: ResolvedDayStats[] = Array.from({ length: 30 }, (_, i) =>
      resolveDayStats(addDays(todayKey, -(59 - i)), pages, blocks, dailyHistory, todayKey)
    );

    const planned = days.reduce((s, d) => s + d.planned, 0);
    const completed = days.reduce((s, d) => s + d.completed, 0);
    const prevPlanned = prevDays.reduce((s, d) => s + d.planned, 0);
    const prevCompleted = prevDays.reduce((s, d) => s + d.completed, 0);
    const rate = pct(completed, planned);
    const prevRate = pct(prevCompleted, prevPlanned);
    const growth = computeGrowth(completed, prevCompleted);
    const verdict = buildVerdict('month', planned, completed, rate, growth);

    const series: ActivityRibbonPoint[] = days.map((d) => ({
      label: fromDateKey(d.dateKey).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      }),
      value: d.completed,
      secondary: d.planned,
      meta: `${d.completed} of ${d.planned} marked · ${d.rate}% completed`,
    }));

    return {
      range,
      title: 'Monthly Recap',
      periodLabel: 'Last 30 days',
      planned,
      completed,
      completionRate: rate,
      prevPlanned,
      prevCompleted,
      prevCompletionRate: prevRate,
      growthRate: growth,
      rateDelta: rate - prevRate,
      streakDays,
      ...verdict,
      ribbonLabel: '30-day task completions',
      ribbonUnit: 'tasks',
      series,
      daysBreakdown: days.slice(-7),
      hourlyPeakLabel: peakLabel,
    };
  }

  // Year view: trailing 12 months ending in current month
  const todayDate = fromDateKey(todayKey);
  const currentYear = todayDate.getFullYear();
  const currentMonth = todayDate.getMonth();

  const monthBuckets: { key: string; label: string; planned: number; completed: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const mDate = new Date(currentYear, currentMonth - i, 1, 12, 0, 0, 0);
    const y = mDate.getFullYear();
    const m = mDate.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    let mp = 0;
    let mc = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const dk = toDateKey(new Date(y, m, day, 12, 0, 0, 0));
      if (dk > todayKey) break;
      const ds = resolveDayStats(dk, pages, blocks, dailyHistory, todayKey);
      mp += ds.planned;
      mc += ds.completed;
    }
    monthBuckets.push({
      key: `${y}-${String(m + 1).padStart(2, '0')}`,
      label: `${MONTH_SHORT[m]} ${String(y).slice(-2)}`,
      planned: mp,
      completed: mc,
    });
  }

  const planned = monthBuckets.reduce((s, m) => s + m.planned, 0);
  const completed = monthBuckets.reduce((s, m) => s + m.completed, 0);
  const rate = pct(completed, planned);

  // Compare last 6 months vs preceding 6 months for meaningful YoY/half-year momentum
  const recentHalf = monthBuckets.slice(6);
  const earlierHalf = monthBuckets.slice(0, 6);
  const prevPlanned = earlierHalf.reduce((s, m) => s + m.planned, 0);
  const prevCompleted = earlierHalf.reduce((s, m) => s + m.completed, 0);
  const recentCompleted = recentHalf.reduce((s, m) => s + m.completed, 0);
  const prevRate = pct(prevCompleted, prevPlanned);
  const growth = computeGrowth(recentCompleted, prevCompleted);
  const verdict = buildVerdict('year', planned, completed, rate, growth);

  const series: ActivityRibbonPoint[] = monthBuckets.map((m) => ({
    label: m.label,
    value: m.completed,
    secondary: m.planned,
    meta: `${m.completed} of ${m.planned} marked · ${pct(m.completed, m.planned)}% completed`,
  }));

  const recent7 = Array.from({ length: 7 }, (_, i) =>
    resolveDayStats(addDays(todayKey, -(6 - i)), pages, blocks, dailyHistory, todayKey)
  );

  return {
    range,
    title: 'Yearly Recap',
    periodLabel: 'Trailing 12 months',
    planned,
    completed,
    completionRate: rate,
    prevPlanned,
    prevCompleted,
    prevCompletionRate: prevRate,
    growthRate: growth,
    rateDelta: rate - prevRate,
    streakDays,
    ...verdict,
    ribbonLabel: '12-month task completions',
    ribbonUnit: 'tasks',
    series,
    daysBreakdown: recent7,
    hourlyPeakLabel: peakLabel,
  };
}
