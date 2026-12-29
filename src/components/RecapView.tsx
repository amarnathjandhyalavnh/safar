import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Minus,
  Target,
} from 'lucide-react';
import { AnalyticsRange, Block, DailyStatEntry, Page } from '../types';
import { buildAnalyticsSummary } from '../utils/analytics';
import ActivityRibbon, { ActivityRibbonPoint } from './ActivityRibbon';
import { LiveClock } from './LiveClock';
import RubberSegment from './RubberSegment';

interface RecapViewProps {
  todayKey: string;
  pages: Page[];
  blocks: Block[];
  dailyHistory: Record<string, DailyStatEntry>;
  onOpenDailyDate: (dateKey: string) => void;
}

const RANGE_OPTIONS: { id: AnalyticsRange; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

export function RecapView({
  todayKey,
  pages,
  blocks,
  dailyHistory,
  onOpenDailyDate,
}: RecapViewProps) {
  const [range, setRange] = useState<AnalyticsRange>('week');
  const [inspectedPoint, setInspectedPoint] = useState<ActivityRibbonPoint | null>(null);

  const summary = useMemo(
    () => buildAnalyticsSummary(range, todayKey, pages, blocks, dailyHistory),
    [range, todayKey, pages, blocks, dailyHistory]
  );

  const handleRangeChange = (next: AnalyticsRange) => {
    setRange(next);
    setInspectedPoint(null);
  };

  const growthPositive = summary.growthRate !== null && summary.growthRate > 0;
  const growthNegative = summary.growthRate !== null && summary.growthRate < 0;

  return (
    <div className="h-full overflow-y-auto ambient-canvas-grid">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Header row */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1
              className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] leading-tight"
              style={{ color: 'var(--ink-strong)' }}
            >
              {summary.title}
            </h1>
            <p className="mt-1 text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
              {summary.periodLabel} · Live progress synced with your daily pages
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <LiveClock />
            <RubberSegment
              items={RANGE_OPTIONS.map((o) => ({ value: o.id, label: o.label }))}
              value={range}
              onChange={(val) => handleRangeChange(val as AnalyticsRange)}
              trackColor="var(--surface-subtle)"
              thumbColor="var(--accent)"
              textColor="var(--ink-strong)"
              activeTextColor="#FFFFFF"
              size="md"
              radius={13}
              inset={4}
              equalSlots
              stretch={100}
              squash={3}
              speed={1}
              glide={75}
              draggable
              aria-label="Analytics timeframe"
            />
          </div>
        </div>

        {/* Verdict recap strip answering "Am I completing all tasks I marked?" */}
        <section
          className="rounded-xl border px-5 py-4 flex flex-wrap items-center justify-between gap-4"
          style={{
            backgroundColor: summary.allDone ? 'var(--emerald-soft)' : 'var(--accent-soft)',
            borderColor: summary.allDone ? 'var(--emerald-ink)' : 'var(--accent-border)',
          }}
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {summary.allDone ? (
              <CheckCircle2
                className="w-5 h-5 mt-0.5 shrink-0"
                style={{ color: 'var(--emerald-ink)' }}
              />
            ) : (
              <Target
                className="w-5 h-5 mt-0.5 shrink-0"
                style={{ color: 'var(--accent-ink)' }}
              />
            )}
            <div className="min-w-0">
              <div
                className="text-[14.5px] font-semibold leading-snug"
                style={{ color: 'var(--ink-strong)' }}
              >
                {summary.verdictTitle}
              </div>
              <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                {summary.verdictDetail}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-[12px] tabular-nums">
            <div className="flex items-center gap-1.5" style={{ color: 'var(--ink-strong)' }}>
              <Flame className="w-4 h-4" style={{ color: 'var(--accent-ink)' }} />
              <span className="font-semibold">{summary.streakDays}d</span>
              <span style={{ color: 'var(--ink-secondary)' }}>streak</span>
            </div>
            {summary.hourlyPeakLabel && (
              <div className="flex items-center gap-1.5" style={{ color: 'var(--ink-strong)' }}>
                <Clock className="w-4 h-4" style={{ color: 'var(--ink-muted)' }} />
                <span className="font-semibold">{summary.hourlyPeakLabel}</span>
                <span style={{ color: 'var(--ink-secondary)' }}>peak</span>
              </div>
            )}
          </div>
        </section>

        {/* Headline KPI row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--hairline)',
            }}
          >
            <div className="text-[11.5px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              Tasks marked
            </div>
            <div
              className="mt-2 text-[28px] font-semibold tracking-[-0.03em] leading-none tabular-nums"
              style={{ color: 'var(--ink-strong)' }}
            >
              {summary.planned}
            </div>
            <div className="mt-2 text-[11.5px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              vs {summary.prevPlanned} prior {range}
            </div>
          </div>

          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--hairline)',
            }}
          >
            <div className="text-[11.5px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              Tasks completed
            </div>
            <div
              className="mt-2 text-[28px] font-semibold tracking-[-0.03em] leading-none tabular-nums"
              style={{ color: 'var(--ink-strong)' }}
            >
              {summary.completed}
            </div>
            <div className="mt-2 text-[11.5px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              {Math.max(0, summary.planned - summary.completed)} remaining
            </div>
          </div>

          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--hairline)',
            }}
          >
            <div className="text-[11.5px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              Completion rate
            </div>
            <div
              className="mt-2 text-[28px] font-semibold tracking-[-0.03em] leading-none tabular-nums"
              style={{ color: 'var(--ink-strong)' }}
            >
              {summary.completionRate}%
            </div>
            <div className="mt-2 h-[3px] w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hairline)' }}>
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${summary.completionRate}%`,
                  backgroundColor: summary.completionRate >= 100 ? 'var(--emerald-ink)' : 'var(--accent)',
                }}
              />
            </div>
          </div>

          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--hairline)',
            }}
          >
            <div className="text-[11.5px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              Growth rate
            </div>
            <div
              className="mt-2 flex items-center gap-1.5 text-[28px] font-semibold tracking-[-0.03em] leading-none tabular-nums"
              style={{
                color: growthPositive
                  ? 'var(--emerald-ink)'
                  : growthNegative
                  ? 'var(--rose-ink)'
                  : 'var(--ink-strong)',
              }}
            >
              {growthPositive && <ArrowUpRight className="w-5 h-5 shrink-0" />}
              {growthNegative && <ArrowDownRight className="w-5 h-5 shrink-0" />}
              {!growthPositive && !growthNegative && <Minus className="w-5 h-5 shrink-0" />}
              <span>
                {summary.growthRate === null
                  ? '—'
                  : `${summary.growthRate > 0 ? '+' : ''}${summary.growthRate}%`}
              </span>
            </div>
            <div className="mt-2 text-[11.5px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              Rate {summary.rateDelta > 0 ? `+${summary.rateDelta}` : summary.rateDelta} pts vs prior
            </div>
          </div>
        </section>

        {/* Primary interactive infographic */}
        <section className="space-y-2">
          <ActivityRibbon
            key={range}
            label={summary.ribbonLabel}
            unit={summary.ribbonUnit}
            data={summary.series}
            onIndexChange={(_, point) => setInspectedPoint(point)}
          />
          {inspectedPoint && (
            <div
              className="px-1 flex flex-wrap items-center justify-between gap-2 text-[12px] tabular-nums"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span>
                Inspecting <strong style={{ color: 'var(--ink-strong)' }}>{inspectedPoint.label}</strong>
                {inspectedPoint.meta ? ` — ${inspectedPoint.meta}` : ''}
              </span>
            </div>
          )}
        </section>

        {/* Day-by-day completion breakdown */}
        <section
          className="rounded-xl border p-4 sm:p-5 space-y-3.5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--hairline)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14.5px] font-semibold" style={{ color: 'var(--ink-strong)' }}>
                7-day completion breakdown
              </h2>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                Click any day to open its task stack
              </p>
            </div>
            <span className="text-[11.5px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
              Completed / Marked
            </span>
          </div>

          <div className="space-y-2">
            {summary.daysBreakdown.map((day) => {
              const isToday = day.dateKey === todayKey;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => onOpenDailyDate(day.dateKey)}
                  className="w-full text-left group rounded-lg px-3 py-2.5 transition-colors flex items-center gap-3 hover:bg-black/[0.04] dark:hover:bg-[#1A1426]"
                  style={{
                    backgroundColor: isToday ? 'var(--accent-soft)' : 'transparent',
                    border: isToday
                      ? '1px solid var(--accent-border)'
                      : '1px solid transparent',
                  }}
                >
                  <Calendar
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: isToday ? 'var(--accent-ink)' : 'var(--ink-muted)' }}
                  />
                  <span
                    className="w-[104px] sm:w-[132px] shrink-0 text-[12.5px] truncate"
                    style={{
                      color: isToday ? 'var(--ink-strong)' : 'var(--ink)',
                      fontWeight: isToday ? 600 : 500,
                    }}
                  >
                    {day.label}
                  </span>

                  <div
                    className="flex-1 h-[6px] rounded-full overflow-hidden min-w-[60px]"
                    style={{ backgroundColor: 'var(--hairline)' }}
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${day.rate}%`,
                        backgroundColor:
                          day.planned > 0 && day.completed >= day.planned
                            ? 'var(--emerald-ink)'
                            : 'var(--accent)',
                      }}
                    />
                  </div>

                  <span
                    className="w-[56px] text-right text-[12px] font-medium tabular-nums shrink-0"
                    style={{ color: 'var(--ink-strong)' }}
                  >
                    {day.completed}/{day.planned}
                  </span>
                  <span
                    className="w-[40px] text-right text-[11.5px] tabular-nums shrink-0"
                    style={{
                      color:
                        day.planned > 0 && day.completed >= day.planned
                          ? 'var(--emerald-ink)'
                          : 'var(--ink-secondary)',
                    }}
                  >
                    {day.planned > 0 ? `${day.rate}%` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Quick range comparison row */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-4">
          {RANGE_OPTIONS.map((opt) => {
            const s = buildAnalyticsSummary(opt.id, todayKey, pages, blocks, dailyHistory);
            const active = opt.id === range;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleRangeChange(opt.id)}
                className="text-left rounded-xl border p-3.5 transition-colors hover:border-[var(--accent)]"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                  borderColor: active ? 'var(--accent)' : 'var(--hairline)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                    {opt.label}
                  </span>
                  <span
                    className="text-[11.5px] font-semibold tabular-nums"
                    style={{ color: active ? 'var(--ink-strong)' : 'var(--ink-muted)' }}
                  >
                    {s.completionRate}%
                  </span>
                </div>
                <div className="mt-1.5 text-[15px] font-semibold tabular-nums" style={{ color: 'var(--ink-strong)' }}>
                  {s.completed} / {s.planned}
                </div>
                <div className="mt-0.5 text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                  {s.growthRate === null
                    ? 'No prior data'
                    : `${s.growthRate > 0 ? '+' : ''}${s.growthRate}% growth`}
                </div>
              </button>
            );
          })}
        </section>
      </div>
    </div>
  );
}
