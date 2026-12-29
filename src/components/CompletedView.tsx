import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { Block, Page } from '../types';
import {
  addDays,
  formatCompletionTime,
  formatDailyTitle,
  formatMonthDay,
  formatTimeRange,
  toDateKey,
} from '../utils/dates';
import { PriorityMark } from './PriorityMark';

interface CompletedViewProps {
  items: Block[];
  pages: Page[];
  todayKey: string;
  onRestore: (blockId: string) => void;
  onDelete: (blockId: string) => void;
}

type RangeFilter = 'all' | 'today' | 'week';

function resolveCompletedDateKey(block: Block, pageMap: Map<string, Page>, fallbackKey: string): string {
  if (block.completedDateKey && /^\d{4}-\d{2}-\d{2}$/.test(block.completedDateKey)) {
    return block.completedDateKey;
  }
  const page = pageMap.get(block.pageId);
  if (page?.kind === 'daily' && page.dateKey) {
    return page.dateKey;
  }
  if (block.completedAt && Number.isFinite(block.completedAt)) {
    return toDateKey(new Date(block.completedAt));
  }
  if (Number.isFinite(block.createdAt)) {
    return toDateKey(new Date(block.createdAt));
  }
  return fallbackKey;
}

export function CompletedView({
  items,
  pages,
  todayKey,
  onRestore,
  onDelete,
}: CompletedViewProps) {
  const [range, setRange] = useState<RangeFilter>('all');
  const [search, setSearch] = useState('');

  const pageMap = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]);
  const weekStartKey = useMemo(() => addDays(todayKey, -6), [todayKey]);

  const enriched = useMemo(() => {
    return items
      .filter((b) => b.type === 'todo' && Boolean(b.checked))
      .map((b) => {
        const dateKey = resolveCompletedDateKey(b, pageMap, todayKey);
        const page = pageMap.get(b.pageId);
        const originPageTitle =
          page && page.kind === 'custom' && page.title.trim() ? page.title.trim() : '';
        return {
          block: b,
          dateKey,
          sortTime: b.completedAt ?? b.createdAt ?? 0,
          originPageTitle,
        };
      });
  }, [items, pageMap, todayKey]);

  const todayCount = useMemo(
    () => enriched.filter((e) => e.dateKey === todayKey).length,
    [enriched, todayKey]
  );

  const weekCount = useMemo(
    () => enriched.filter((e) => e.dateKey >= weekStartKey && e.dateKey <= todayKey).length,
    [enriched, weekStartKey, todayKey]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((e) => {
      if (range === 'today' && e.dateKey !== todayKey) return false;
      if (range === 'week' && (e.dateKey < weekStartKey || e.dateKey > todayKey)) return false;
      if (q && !e.block.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [enriched, range, search, todayKey, weekStartKey]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const entry of filtered) {
      const list = map.get(entry.dateKey) || [];
      list.push(entry);
      map.set(entry.dateKey, list);
    }
    const keys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));
    return keys.map((dateKey) => ({
      dateKey,
      entries: (map.get(dateKey) || []).sort((a, b) => b.sortTime - a.sortTime),
    }));
  }, [filtered]);

  return (
    <div className="@container h-full overflow-y-auto ambient-canvas-grid px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="max-w-6xl mx-auto space-y-6 pb-24">
        {/* Header */}
        <header className="space-y-2">
          <div
            className="flex items-center gap-2 text-[12px] font-medium"
            style={{ color: 'var(--emerald-ink)' }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Archive · Sorted by completion date</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h1
              className="font-display text-[28px] sm:text-[32px] font-bold tracking-[-0.025em] leading-[1.15]"
              style={{ color: 'var(--ink-strong)' }}
            >
              Completed
            </h1>
            <span
              className="font-mono-tabular text-[13px]"
              style={{ color: 'var(--ink-muted)' }}
            >
              {enriched.length} {enriched.length === 1 ? 'task' : 'tasks'} across{' '}
              {new Set(enriched.map((e) => e.dateKey)).size}{' '}
              {new Set(enriched.map((e) => e.dateKey)).size === 1 ? 'day' : 'days'}
            </span>
          </div>
          <p
            className="text-[14px] leading-relaxed max-w-2xl"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Every task you slide to finish disappears from your active list and is saved here with
            the exact date and time you completed it.
          </p>
        </header>

        {/* Filter tabs & search */}
        {enriched.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="inline-flex items-center p-1 rounded-lg border"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                borderColor: 'var(--hairline)',
              }}
              role="tablist"
              aria-label="Filter completed tasks by date"
            >
              {(
                [
                  { id: 'all', label: `All (${enriched.length})` },
                  { id: 'today', label: `Today (${todayCount})` },
                  { id: 'week', label: `Last 7 days (${weekCount})` },
                ] as const
              ).map((tab) => {
                const active = range === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setRange(tab.id)}
                    className="px-3 py-1 rounded-md text-[12px] font-medium transition-colors tabular-nums whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'transparent',
                      color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border w-full sm:w-60"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--hairline)',
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ink-muted)' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search completed tasks…"
                aria-label="Search completed tasks"
                className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-[var(--ink-muted)]"
                style={{ color: 'var(--ink-strong)' }}
              />
            </div>
          </div>
        )}

        {/* Date-sorted groups */}
        {groupedByDate.length === 0 ? (
          <div
            className="rounded-xl border px-6 py-12 text-center space-y-2"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--hairline)',
            }}
          >
            <div
              className="w-10 h-10 rounded-xl mx-auto flex items-center justify-center mb-3"
              style={{
                backgroundColor: 'var(--emerald-soft)',
                color: 'var(--emerald-ink)',
              }}
            >
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <p className="text-[14.5px] font-medium" style={{ color: 'var(--ink-strong)' }}>
              {enriched.length === 0
                ? 'No completed tasks yet'
                : 'No completed tasks match this view'}
            </p>
            <p className="text-[13px] max-w-sm mx-auto" style={{ color: 'var(--ink-muted)' }}>
              {enriched.length === 0
                ? 'Slide any task bar on Today or Tomorrow to finish it — it will automatically appear here with its completion time and date.'
                : 'Try switching back to All or clearing your search text.'}
            </p>
          </div>
        ) : (
          <div className="space-y-7">
            {groupedByDate.map(({ dateKey, entries }) => {
              const relTitle = formatDailyTitle(dateKey, todayKey);
              const shortDate = formatMonthDay(dateKey);
              const heading =
                relTitle === 'Today' || relTitle === 'Yesterday'
                  ? `${relTitle} · ${shortDate}`
                  : relTitle;

              return (
                <section key={dateKey} className="space-y-2.5">
                  <div
                    className="flex items-baseline justify-between gap-3 pb-2"
                    style={{ borderBottom: '1px solid var(--hairline)' }}
                  >
                    <h2
                      className="font-display text-[15px] font-semibold tracking-[-0.01em]"
                      style={{ color: 'var(--ink-strong)' }}
                    >
                      {heading}
                    </h2>
                    <span
                      className="font-mono-tabular text-[12px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {entries.length} completed
                    </span>
                  </div>

                  <div
                    className={
                      entries.length >= 2
                        ? 'grid grid-cols-1 @min-[880px]:grid-cols-2 gap-2.5'
                        : 'grid grid-cols-1 gap-2.5'
                    }
                  >
                    {entries.map(({ block, originPageTitle }) => {
                      const finishedTime = formatCompletionTime(block.completedAt);
                      const scheduledRange = block.startTime
                        ? formatTimeRange(block.startTime, block.endTime)
                        : '';

                      return (
                        <div
                          key={block.id}
                          className={`group rounded-lg border px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 transition-colors ${
                            block.isPriority ? 'priority-task-card' : ''
                          }`}
                          style={
                            block.isPriority
                              ? undefined
                              : {
                                  backgroundColor: 'var(--surface)',
                                  borderColor: 'var(--hairline)',
                                }
                          }
                        >
                          <div className="flex items-start gap-2.5 flex-1 min-w-0">
                            <CheckCircle2
                              className="w-4 h-4 mt-0.5 shrink-0"
                              style={{ color: 'var(--emerald-ink)' }}
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div
                                className={`text-[14px] leading-snug break-words ${
                                  block.isPriority ? 'priority-task-text' : 'font-medium'
                                }`}
                                style={block.isPriority ? undefined : { color: 'var(--ink-strong)' }}
                              >
                                {block.content || 'Untitled task'}
                              </div>
                              <div
                                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-mono-tabular"
                                style={{ color: 'var(--ink-muted)' }}
                              >
                                {block.isPriority && (
                                  <>
                                    <span
                                      className="inline-flex items-center gap-1 font-semibold"
                                      style={{ color: '#8B5CF6' }}
                                    >
                                      <PriorityMark className="w-3.5 h-3.5" />
                                      Priority
                                    </span>
                                    <span aria-hidden="true">·</span>
                                  </>
                                )}
                                <span>
                                  {finishedTime
                                    ? `Finished ${finishedTime}`
                                    : 'Completed'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{shortDate}</span>
                                {scheduledRange && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Slot {scheduledRange}</span>
                                  </>
                                )}
                                {originPageTitle && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{originPageTitle}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                            <button
                              type="button"
                              onClick={() => onRestore(block.id)}
                              title="Restore task to its active list"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-medium border transition-colors whitespace-nowrap hover:bg-black/5 dark:hover:bg-white/10"
                              style={{
                                borderColor: 'var(--hairline-strong)',
                                color: 'var(--ink-secondary)',
                                backgroundColor: 'var(--surface-subtle)',
                              }}
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(block.id)}
                              title="Delete task permanently"
                              aria-label={`Delete ${block.content || 'task'}`}
                              className="w-8 h-8 rounded-md flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                              style={{ color: 'var(--rose-ink)' }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
