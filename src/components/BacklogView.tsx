import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Inbox,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
} from 'lucide-react';
import { Block } from '../types';
import { formatMonthDay } from '../utils/dates';
import { PriorityMark } from './PriorityMark';

interface BacklogViewProps {
  items: Block[];
  todayKey: string;
  onAddTask: (content: string) => void;
  onUpdateContent: (blockId: string, content: string) => void;
  onPushToDay: (blockId: string, target: 'today' | 'tomorrow') => void;
  onDelete: (blockId: string) => void;
}

type BacklogFilter = 'all' | 'missed' | 'parked';

function formatAddedDate(ts: number): string {
  try {
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export function BacklogView({
  items,
  todayKey,
  onAddTask,
  onUpdateContent,
  onPushToDay,
  onDelete,
}: BacklogViewProps) {
  const [draft, setDraft] = useState('');
  const [filter, setFilter] = useState<BacklogFilter>('all');
  const [search, setSearch] = useState('');

  const todoItems = useMemo(
    () =>
      items
        .filter((b) => b.type === 'todo' && !b.checked)
        .sort(
          (a, b) =>
            Number(Boolean(b.isPriority)) - Number(Boolean(a.isPriority)) ||
            a.order - b.order
        ),
    [items]
  );

  const missedCount = useMemo(
    () => todoItems.filter((b) => Boolean(b.carriedFromDate)).length,
    [todoItems]
  );
  const parkedCount = todoItems.length - missedCount;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return todoItems.filter((b) => {
      if (filter === 'missed' && !b.carriedFromDate) return false;
      if (filter === 'parked' && b.carriedFromDate) return false;
      if (q && !b.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [todoItems, filter, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onAddTask(cleaned);
    setDraft('');
  };

  return (
    <div className="@container h-full overflow-y-auto ambient-canvas-grid px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="max-w-6xl mx-auto space-y-6 pb-24">
        {/* Header */}
        <header className="space-y-2">
          <div className="flex items-center gap-2 text-[12px] font-medium" style={{ color: 'var(--accent-ink)' }}>
            <Inbox className="w-3.5 h-3.5" />
            <span>Backlog · Revisit when it matters</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h1
              className="font-display text-[28px] sm:text-[32px] font-bold tracking-[-0.025em] leading-[1.15]"
              style={{ color: 'var(--ink-strong)' }}
            >
              Someday Backlog
            </h1>
            <span
              className="font-mono-tabular text-[13px]"
              style={{ color: 'var(--ink-muted)' }}
            >
              {todoItems.length} {todoItems.length === 1 ? 'task' : 'tasks'} waiting
            </span>
          </div>
          <p className="text-[14px] leading-relaxed max-w-2xl" style={{ color: 'var(--ink-secondary)' }}>
            Missed tasks and ideas parked for later live here. Push anything worth your energy into{' '}
            <span style={{ color: 'var(--ink-strong)' }}>Today</span> or{' '}
            <span style={{ color: 'var(--ink-strong)' }}>Tomorrow</span>, or delete what no longer fits your life.
          </p>
        </header>

        {/* Quick add bar */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 p-1.5 rounded-xl border transition-colors focus-within:border-[var(--accent)]"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--hairline-strong)',
          }}
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Park a task for someday…"
            aria-label="New someday backlog task"
            className="flex-1 min-w-0 bg-transparent px-3 py-2 text-[14px] outline-none placeholder:text-[var(--ink-muted)]"
            style={{ color: 'var(--ink-strong)' }}
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-white shrink-0 transition-opacity disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        {/* Filter & Search bar */}
        {todoItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="inline-flex items-center p-1 rounded-lg border"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                borderColor: 'var(--hairline)',
              }}
              role="tablist"
              aria-label="Filter backlog tasks"
            >
              {(
                [
                  { id: 'all', label: `All (${todoItems.length})` },
                  { id: 'missed', label: `Missed (${missedCount})` },
                  { id: 'parked', label: `Parked (${parkedCount})` },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className="px-3 py-1 rounded-md text-[12px] font-medium transition-colors tabular-nums"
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

            {todoItems.length >= 4 && (
              <div
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border w-full sm:w-56"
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
                  placeholder="Filter tasks…"
                  aria-label="Filter backlog tasks by text"
                  className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-[var(--ink-muted)]"
                  style={{ color: 'var(--ink-strong)' }}
                />
              </div>
            )}
          </div>
        )}

        {/* Backlog task list */}
        {filteredItems.length === 0 ? (
          <div
            className="rounded-2xl border px-6 py-12 text-center space-y-2"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--hairline)',
            }}
          >
            <div
              className="w-10 h-10 rounded-xl mx-auto flex items-center justify-center mb-3"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-ink)',
              }}
            >
              <Inbox className="w-5 h-5" />
            </div>
            <p className="text-[14.5px] font-medium" style={{ color: 'var(--ink-strong)' }}>
              {todoItems.length === 0
                ? 'Your Someday Backlog is clear'
                : 'No tasks match this filter'}
            </p>
            <p className="text-[13px] max-w-sm mx-auto" style={{ color: 'var(--ink-muted)' }}>
              {todoItems.length === 0
                ? 'Park any idea above, drag a task onto Someday Backlog in the sidebar, or click Park on missed tasks in Today.'
                : 'Try switching back to All or clearing the search box.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 @min-[900px]:grid-cols-2 gap-3">
            {filteredItems.map((item) => {
              const isMissed = Boolean(item.carriedFromDate);
              const originLabel = isMissed && item.carriedFromDate
                ? item.carriedFromDate === todayKey
                  ? 'Moved from Today'
                  : `Missed · ${formatMonthDay(item.carriedFromDate)}`
                : `Parked · ${formatAddedDate(item.createdAt)}`;

              return (
                <div
                  key={item.id}
                  className={`group rounded-[22px] border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 transition-colors ${
                    item.isPriority ? 'priority-task-card' : ''
                  }`}
                  style={
                    item.isPriority
                      ? undefined
                      : {
                          backgroundColor: 'var(--surface)',
                          borderColor: isMissed ? 'var(--accent-border)' : 'var(--hairline)',
                        }
                  }
                >
                  <div className="flex-1 min-w-0 space-y-1">
                    <input
                      type="text"
                      value={item.content}
                      onChange={(e) => onUpdateContent(item.id, e.target.value)}
                      placeholder="Untitled task"
                      aria-label="Edit someday task"
                      className={`w-full bg-transparent text-[14.5px] outline-none placeholder:text-[var(--ink-muted)] ${
                        item.isPriority ? 'priority-task-text' : 'font-medium'
                      }`}
                      style={item.isPriority ? undefined : { color: 'var(--ink-strong)' }}
                    />
                    <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-mono-tabular">
                      {item.isPriority && (
                        <span
                          className="inline-flex items-center gap-1 font-semibold"
                          style={{ color: '#8B5CF6' }}
                        >
                          <PriorityMark className="w-3.5 h-3.5" />
                          Priority
                        </span>
                      )}
                      <span
                        style={{
                          color: isMissed ? 'var(--saffron)' : 'var(--ink-muted)',
                        }}
                      >
                        {originLabel}
                      </span>
                    </div>
                  </div>

                  {/* Crisp action buttons: Push to Today, Tomorrow, or Delete */}
                  <div className="flex items-center gap-1.5 shrink-0">

                    <button
                      type="button"
                      onClick={() => onPushToDay(item.id, 'today')}
                      title="Push to Today"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-white transition-opacity hover:opacity-90"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>Today</span>
                      <ArrowUpRight className="w-3 h-3 opacity-80" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onPushToDay(item.id, 'tomorrow')}
                      title="Push to Tomorrow"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium border transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                      style={{
                        borderColor: 'var(--hairline-strong)',
                        color: 'var(--ink-strong)',
                        backgroundColor: 'var(--surface-subtle)',
                      }}
                    >
                      <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-ink)' }} />
                      <span>Tomorrow</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      title="Delete task permanently"
                      aria-label={`Delete ${item.content || 'task'}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                      style={{ color: 'var(--rose-ink)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
