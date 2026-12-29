import { useEffect } from 'react';
import { X } from 'lucide-react';
import { Block } from '../types';
import { PriorityMark } from './PriorityMark';

interface PriorityPromptModalProps {
  task: Block | null;
  onConfirm: () => void;
  onDecline: () => void;
}

export function PriorityPromptModal({
  task,
  onConfirm,
  onDecline,
}: PriorityPromptModalProps) {
  useEffect(() => {
    if (!task) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onDecline();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [task, onConfirm, onDecline]);

  if (!task) return null;

  const taskTitle = task.content.trim() || 'Untitled task';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 backdrop-blur-[3px]"
      style={{ backgroundColor: 'var(--overlay)' }}
      onMouseDown={onDecline}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[448px] rounded-2xl popover-surface overflow-hidden animate-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby="priority-prompt-title"
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 px-5 pt-5 pb-4"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background:
                  'linear-gradient(135deg, rgba(124, 58, 237, 0.3), rgba(91, 33, 182, 0.16))',
                color: '#A78BFA',
                border: '1px solid rgba(139, 92, 246, 0.45)',
                boxShadow: '0 6px 18px -6px rgba(109, 40, 217, 0.55)',
              }}
            >
              <PriorityMark className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="priority-prompt-title"
                className="font-display text-[17px] font-semibold leading-tight tracking-[-0.01em]"
                style={{ color: 'var(--ink-strong)' }}
              >
                Set as priority task?
              </h2>
              <p
                className="text-[12.5px] mt-0.5 leading-snug"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Keep what matters most right at the top of your list.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDecline}
            aria-label="Close priority prompt"
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body — Task preview + clickable Tap Yes / Tap No buttons */}
        <div className="px-5 py-5 space-y-4">
          <div className="priority-task-card rounded-xl px-4 py-3.5 flex items-start gap-2.5">
            <PriorityMark
              className="w-4 h-4 mt-0.5 shrink-0"
              style={{ color: '#A78BFA' }}
            />
            <p className="text-[15px] leading-snug break-words priority-task-text flex-1 min-w-0">
              {taskTitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onConfirm}
              className="group text-left rounded-xl px-4 py-3.5 border space-y-1 transition-all cursor-pointer hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              style={{
                background:
                  'linear-gradient(145deg, rgba(124, 58, 237, 0.28) 0%, rgba(91, 33, 182, 0.16) 100%)',
                borderColor: 'rgba(139, 92, 246, 0.55)',
                boxShadow: '0 6px 20px -8px rgba(109, 40, 217, 0.65)',
              }}
            >
              <div
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#5B21B6] dark:text-[#C4B5FD]"
              >
                <PriorityMark className="w-4 h-4 transition-transform group-hover:scale-110" />
                <span>Tap Yes</span>
              </div>
              <p
                className="text-[12px] leading-snug"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Keep this task at the top of your list as a priority task.
              </p>
            </button>

            <button
              type="button"
              onClick={onDecline}
              className="text-left rounded-xl px-4 py-3.5 border space-y-1 transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/[0.06] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                borderColor: 'var(--hairline-strong)',
              }}
            >
              <div
                className="text-[13px] font-semibold"
                style={{ color: 'var(--ink-strong)' }}
              >
                Tap No
              </div>
              <p
                className="text-[12px] leading-snug"
                style={{ color: 'var(--ink-muted)' }}
              >
                Leave it as a regular task in your list.
              </p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
