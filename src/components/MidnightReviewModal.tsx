import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Inbox, Moon, X } from 'lucide-react';

export interface MidnightReviewTaskItem {
  id: string;
  content: string;
  timeRange: string;
  subtaskCount: number;
}

interface MidnightReviewModalProps {
  open: boolean;
  mode: 'midnight' | 'manual';
  sourceDateLabel: string;
  targetLabel: 'Today' | 'Tomorrow';
  tasks: MidnightReviewTaskItem[];
  onApplyChoices: (choices: Record<string, 'target' | 'backlog'>) => void;
  onPushAllToBacklog: () => void;
  onPushAllToTarget: () => void;
  onClose: () => void;
}

export function MidnightReviewModal({
  open,
  mode,
  sourceDateLabel,
  targetLabel,
  tasks,
  onApplyChoices,
  onPushAllToBacklog,
  onPushAllToTarget,
  onClose,
}: MidnightReviewModalProps) {
  const [choices, setChoices] = useState<Record<string, 'target' | 'backlog'>>({});

  useEffect(() => {
    if (!open) return;
    const defaults: Record<string, 'target' | 'backlog'> = {};
    for (const t of tasks) {
      defaults[t.id] = 'target';
    }
    setChoices(defaults);
  }, [open, tasks]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const counts = useMemo(() => {
    let targetCount = 0;
    let backlogCount = 0;
    for (const t of tasks) {
      if ((choices[t.id] ?? 'target') === 'backlog') backlogCount += 1;
      else targetCount += 1;
    }
    return { targetCount, backlogCount };
  }, [tasks, choices]);

  if (!open || tasks.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6 backdrop-blur-[2px]"
      style={{ backgroundColor: 'var(--overlay)' }}
      onMouseDown={onClose}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] max-h-[90vh] flex flex-col rounded-xl popover-surface overflow-hidden animate-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby="midnight-review-title"
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 shrink-0"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-ink)',
                border: '1px solid var(--accent-border)',
              }}
            >
              <Moon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="midnight-review-title"
                className="font-display text-[16px] font-semibold leading-tight"
                style={{ color: 'var(--ink-strong)' }}
              >
                {mode === 'midnight'
                  ? '12:00 AM End-of-Day Review'
                  : 'End-of-Day Task Review'}
              </h2>
              <p
                className="text-[12px] mt-0.5 tabular-nums"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {sourceDateLabel} · {tasks.length} unfinished task
                {tasks.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close end-of-day review"
            className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Option 2: Quick one-click bulk actions */}
        <div
          className="px-5 py-3.5 shrink-0 space-y-2"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            borderBottom: '1px solid var(--hairline)',
          }}
        >
          <div
            className="text-[11px] font-medium uppercase tracking-[0.06em]"
            style={{ color: 'var(--ink-muted)' }}
          >
            Quick option — move everything at once
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onPushAllToBacklog}
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--canvas)',
                color: 'var(--ink-strong)',
                border: '1px solid var(--hairline-strong)',
              }}
            >
              <Inbox className="w-3.5 h-3.5" style={{ color: 'var(--accent-ink)' }} />
              <span>Push all to Someday Backlog</span>
            </button>
            <button
              type="button"
              onClick={onPushAllToTarget}
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-ink)',
                border: '1px solid var(--accent-border)',
              }}
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>Push all to {targetLabel}</span>
            </button>
          </div>
        </div>

        {/* Option 1: Per-task selection */}
        <div className="px-5 py-3.5 flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-2.5 shrink-0">
            <span
              className="text-[11px] font-medium uppercase tracking-[0.06em]"
              style={{ color: 'var(--ink-muted)' }}
            >
              Or choose for each task
            </span>
            <span
              className="text-[11.5px] font-mono-tabular"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {counts.targetCount} {targetLabel} · {counts.backlogCount} Backlog
            </span>
          </div>

          <div className="space-y-1.5 overflow-y-auto pr-1 -mr-1 max-h-[300px]">
            {tasks.map((task) => {
              const selected = choices[task.id] ?? 'target';
              return (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg"
                  style={{
                    backgroundColor: 'var(--canvas)',
                    border: '1px solid var(--hairline)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-[13.5px] font-medium truncate"
                      style={{ color: 'var(--ink-strong)' }}
                    >
                      {task.content || 'Untitled task'}
                    </div>
                    {(task.timeRange || task.subtaskCount > 0) && (
                      <div
                        className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono-tabular mt-0.5"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {task.timeRange && <span>{task.timeRange}</span>}
                        {task.timeRange && task.subtaskCount > 0 && (
                          <span aria-hidden="true">·</span>
                        )}
                        {task.subtaskCount > 0 && (
                          <span>
                            +{task.subtaskCount} subtask{task.subtaskCount === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div
                    className="inline-flex items-center p-0.5 rounded-md shrink-0"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      border: '1px solid var(--hairline)',
                    }}
                    role="group"
                    aria-label={`Destination for ${task.content || 'Untitled task'}`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setChoices((prev) => ({ ...prev, [task.id]: 'target' }))
                      }
                      className="px-2.5 py-1 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor:
                          selected === 'target' ? 'var(--accent)' : 'transparent',
                        color:
                          selected === 'target' ? '#FFFFFF' : 'var(--ink-secondary)',
                      }}
                    >
                      {targetLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setChoices((prev) => ({ ...prev, [task.id]: 'backlog' }))
                      }
                      className="px-2.5 py-1 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor:
                          selected === 'backlog' ? 'var(--surface)' : 'transparent',
                        color:
                          selected === 'backlog'
                            ? 'var(--ink-strong)'
                            : 'var(--ink-secondary)',
                        boxShadow:
                          selected === 'backlog'
                            ? '0 1px 2px rgba(0,0,0,0.18)'
                            : 'none',
                      }}
                    >
                      Backlog
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3.5 flex items-center justify-between gap-3 shrink-0"
          style={{ borderTop: '1px solid var(--hairline)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{
              color: 'var(--ink-secondary)',
              border: '1px solid var(--hairline)',
            }}
          >
            Later
          </button>
          <button
            type="button"
            onClick={() => onApplyChoices(choices)}
            className="px-3.5 py-1.5 rounded-md text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 tabular-nums"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Apply choices ({counts.targetCount} {targetLabel} · {counts.backlogCount}{' '}
            Backlog)
          </button>
        </div>
      </div>
    </div>
  );
}
