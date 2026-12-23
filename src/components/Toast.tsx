import { RotateCcw, X } from 'lucide-react';
import { ToastState } from '../types';

interface ToastProps {
  toast: ToastState | null;
  canUndo: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}

export function Toast({ toast, canUndo, onUndo, onDismiss }: ToastProps) {
  if (!toast) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-2.5 rounded-lg popover-surface text-[13px] animate-popover"
      style={{ color: 'var(--ink-strong)' }}
      role="status"
      aria-live="polite"
    >
      <span>{toast.message}</span>
      {toast.canUndo && canUndo && (
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[12px] font-medium hover:bg-black/5 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          style={{ color: 'var(--accent-ink)' }}
        >
          <RotateCcw className="w-3 h-3" />
          Undo
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
        style={{ color: 'var(--ink-muted)' }}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
