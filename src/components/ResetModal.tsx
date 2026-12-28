import { useEffect } from 'react';
import { Eraser, RotateCcw, Trash2, X } from 'lucide-react';

interface ResetModalProps {
  open: boolean;
  todayTaskCount: number;
  totalTaskCount: number;
  onClose: () => void;
  onClearToday: () => void;
  onResetAll: () => void;
}

export function ResetModal({
  open,
  todayTaskCount,
  totalTaskCount,
  onClose,
  onClearToday,
  onResetAll,
}: ResetModalProps) {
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

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 backdrop-blur-[2px]"
      style={{ backgroundColor: 'var(--overlay)' }}
      onMouseDown={onClose}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-xl popover-surface overflow-hidden animate-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reset-modal-title"
      >
        <div
          className="flex items-start justify-between gap-3 px-5 pt-5 pb-4"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-ink)',
                border: '1px solid var(--accent-border)',
              }}
            >
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="reset-modal-title"
                className="font-display text-[16px] font-semibold leading-tight"
                style={{ color: 'var(--ink-strong)' }}
              >
                Reset Safar
              </h2>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                Start fresh for today or clear the whole workspace.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reset dialog"
            className="w-7 h-7 rounded-md flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-2.5">
          <button
            type="button"
            disabled={todayTaskCount === 0}
            onClick={() => {
              onClearToday();
              onClose();
            }}
            className="w-full flex items-start gap-3 px-3.5 py-3 rounded-lg text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--hairline)',
            }}
          >
            <Eraser
              className="w-4 h-4 mt-0.5 shrink-0"
              style={{ color: 'var(--accent-ink)' }}
            />
            <div className="min-w-0 flex-1">
              <div
                className="text-[13.5px] font-medium"
                style={{ color: 'var(--ink-strong)' }}
              >
                Clear today&apos;s tasks
              </div>
              <div className="text-[12px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                {todayTaskCount === 0
                  ? 'Today is already empty.'
                  : `Removes ${todayTaskCount} task${todayTaskCount === 1 ? '' : 's'} from Today while keeping Backlog and other pages.`}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onResetAll();
              onClose();
            }}
            className="w-full flex items-start gap-3 px-3.5 py-3 rounded-lg text-left transition-colors hover:opacity-95"
            style={{
              backgroundColor: 'rgba(229, 72, 77, 0.08)',
              border: '1px solid rgba(229, 72, 77, 0.28)',
            }}
          >
            <Trash2
              className="w-4 h-4 mt-0.5 shrink-0"
              style={{ color: 'var(--rose-ink)' }}
            />
            <div className="min-w-0 flex-1">
              <div
                className="text-[13.5px] font-medium"
                style={{ color: 'var(--rose-ink)' }}
              >
                Reset entire app
              </div>
              <div className="text-[12px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                {totalTaskCount > 0
                  ? `Clears all ${totalTaskCount} task${totalTaskCount === 1 ? '' : 's'}, pages, backlog items, and recap stats.`
                  : 'Resets pages, backlog items, and recap stats to a blank start.'}
              </div>
            </div>
          </button>

          <p className="text-[11.5px] pt-1" style={{ color: 'var(--ink-muted)' }}>
            You can immediately restore your previous tasks using the Undo button after resetting.
          </p>
        </div>

        <div
          className="px-5 py-3 flex justify-end"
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
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
