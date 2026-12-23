import { Bell, BellOff, RefreshCw, X } from 'lucide-react';
import { ReminderIntervalMinutes, ReminderMessage } from '../types';

interface ReminderBannerProps {
  visible: boolean;
  reminder: ReminderMessage | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onDismiss: () => void;
}

export function ReminderBanner({
  visible,
  reminder,
  loading,
  error,
  onRefresh,
  onDismiss,
}: ReminderBannerProps) {
  if (!visible) return null;

  return (
    <div
      className="fixed top-14 right-4 z-40 w-[min(92vw,370px)] rounded-xl popover-surface p-4 animate-popover"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-[12px] font-medium" style={{ color: 'var(--accent-ink)' }}>
          <Bell className="w-3.5 h-3.5" />
          <span>Safar reminder</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh reminder"
            className="p-1 rounded transition-colors hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50"
            style={{ color: 'var(--ink-muted)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss reminder"
            className="p-1 rounded transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {loading && !reminder ? (
        <div className="mt-3 space-y-2">
          <div className="h-4 w-2/3 rounded animate-pulse" style={{ backgroundColor: 'var(--hairline-strong)' }} />
          <div className="h-3.5 w-full rounded animate-pulse" style={{ backgroundColor: 'var(--hairline)' }} />
        </div>
      ) : error ? (
        <div className="mt-2.5">
          <p className="text-[13px]" style={{ color: 'var(--rose-ink)' }}>{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-2 text-[12px] font-medium underline underline-offset-2"
            style={{ color: 'var(--accent-ink)' }}
          >
            Try again
          </button>
        </div>
      ) : reminder ? (
        <div className="mt-2">
          <h3 className="font-display font-semibold text-[14.5px]" style={{ color: 'var(--ink-strong)' }}>
            {reminder.headline}
          </h3>
          <p className="mt-1 text-[13px] leading-[1.55]" style={{ color: 'var(--ink-secondary)' }}>
            {reminder.message}
          </p>
          {reminder.nextAction && (
            <div
              className="mt-2.5 pt-2.5 text-[12.5px] font-medium"
              style={{
                borderTop: '1px solid var(--hairline)',
                color: 'var(--ink-strong)',
              }}
            >
              Next: {reminder.nextAction}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

interface ReminderMenuContentProps {
  interval: ReminderIntervalMinutes;
  onChangeInterval: (val: ReminderIntervalMinutes) => void;
  desktopAlerts: boolean;
  onToggleDesktopAlerts: () => void;
  loading: boolean;
  onRemindNow: () => void;
}

const INTERVAL_OPTIONS: { value: ReminderIntervalMinutes; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: 30, label: '30m' },
  { value: 60, label: '1h' },
  { value: 120, label: '2h' },
];

export function ReminderMenuContent({
  interval,
  onChangeInterval,
  desktopAlerts,
  onToggleDesktopAlerts,
  loading,
  onRemindNow,
}: ReminderMenuContentProps) {
  return (
    <div className="w-[260px] p-3 space-y-3">
      <div>
        <div className="text-[12px] font-semibold" style={{ color: 'var(--ink-strong)' }}>
          AI daily check-ins
        </div>
        <p className="text-[11.5px] mt-0.5 leading-snug" style={{ color: 'var(--ink-secondary)' }}>
          Gentle reminders covering today’s pending and hourly tasks.
        </p>
      </div>

      <button
        type="button"
        onClick={onRemindNow}
        disabled={loading}
        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-[12.5px] font-medium text-white transition-opacity disabled:opacity-60"
        style={{ backgroundColor: 'var(--accent)' }}
      >
        <Bell className="w-3.5 h-3.5" />
        <span>{loading ? 'Checking tasks...' : 'Remind me now'}</span>
      </button>

      <div style={{ borderTop: '1px solid var(--hairline)' }} className="pt-2.5">
        <div className="text-[11.5px] mb-1.5" style={{ color: 'var(--ink-muted)' }}>
          Auto reminder cadence
        </div>
        <div
          className="grid grid-cols-4 gap-1 p-0.5 rounded-md"
          style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--hairline)' }}
        >
          {INTERVAL_OPTIONS.map((opt) => {
            const active = interval === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeInterval(opt.value)}
                className="py-1 rounded text-[11.5px] font-mono-tabular font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--surface)' : 'transparent',
                  color: active ? 'var(--ink-strong)' : 'var(--ink-secondary)',
                  boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleDesktopAlerts}
        className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[12px] transition-colors hover:bg-black/5 dark:hover:bg-white/5"
        style={{ color: 'var(--ink-secondary)' }}
      >
        <span className="inline-flex items-center gap-2">
          {desktopAlerts ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
          <span>Desktop alerts</span>
        </span>
        <span className="font-mono-tabular text-[11px]" style={{ color: desktopAlerts ? 'var(--emerald-ink)' : 'var(--ink-muted)' }}>
          {desktopAlerts ? 'On' : 'Off'}
        </span>
      </button>
    </div>
  );
}
