import { Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { ActiveTimer } from '../types';
import { formatCountdown } from '../utils/dates';

interface TimerBarProps {
  timer: ActiveTimer | null;
  onTogglePause: () => void;
  onReset: () => void;
  onStop: () => void;
}

export function TimerBar({ timer, onTogglePause, onReset, onStop }: TimerBarProps) {
  if (!timer) return null;

  const progress =
    timer.totalSeconds > 0
      ? Math.min(100, Math.max(0, ((timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds) * 100))
      : 0;

  return (
    <div
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,440px)] rounded-xl popover-surface px-4 py-3 animate-popover"
      role="region"
      aria-label="Active focus timer"
    >
      <div className="flex items-center gap-3">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
        >
          <Timer className="w-4 h-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div
            className="text-[12.5px] font-medium truncate"
            style={{ color: 'var(--ink-strong)' }}
          >
            {timer.label}
          </div>
          <div
            className="text-[11.5px] font-mono-tabular"
            style={{ color: timer.remainingSeconds === 0 ? 'var(--emerald-ink)' : 'var(--ink-secondary)' }}
          >
            {timer.remainingSeconds === 0 ? 'Complete' : timer.running ? 'In progress' : 'Paused'}
          </div>
        </div>

        <div
          className="font-mono-tabular text-[19px] font-medium tracking-tight shrink-0"
          style={{ color: 'var(--ink-strong)' }}
        >
          {formatCountdown(timer.remainingSeconds)}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={timer.running ? 'Pause timer' : 'Resume timer'}
            title={timer.running ? 'Pause' : 'Resume'}
            className="w-7 h-7 rounded-md flex items-center justify-center transition-colors"
            style={{ backgroundColor: 'var(--accent)', color: '#FFFFFF' }}
          >
            {timer.running ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onReset}
            aria-label="Reset timer"
            title="Reset"
            className="w-7 h-7 rounded-md flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onStop}
            aria-label="Close timer"
            title="Stop timer"
            className="w-7 h-7 rounded-md flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        className="mt-2.5 h-[2px] w-full rounded-full overflow-hidden"
        style={{ backgroundColor: 'var(--hairline)' }}
      >
        <div
          className="h-full transition-[width] duration-300"
          style={{
            width: `${progress}%`,
            backgroundColor: timer.remainingSeconds === 0 ? 'var(--emerald-ink)' : 'var(--accent)',
          }}
        />
      </div>
    </div>
  );
}
