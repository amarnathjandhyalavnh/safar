import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface LiveClockProps {
  compact?: boolean;
}

export function LiveClock({ compact = false }: LiveClockProps) {
  const [now, setNow] = useState(() => new Date());
  const [hour24, setHour24] = useState<boolean>(() => {
    try {
      return localStorage.getItem('safar.clock24h') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const toggleFormat = () => {
    setHour24((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('safar.clock24h', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const timeStr = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: compact ? undefined : '2-digit',
    hour12: !hour24,
  });

  const dayStr = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <button
      type="button"
      onClick={toggleFormat}
      title="Click to switch between 12-hour and 24-hour clock"
      aria-label={`Current time ${timeStr}. Click to toggle 12 or 24 hour format.`}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] transition-colors whitespace-nowrap shrink-0 tabular-nums hover:bg-black/5 dark:hover:bg-white/[0.06]"
      style={{
        color: 'var(--ink-strong)',
        backgroundColor: 'var(--surface-subtle)',
        border: '1px solid var(--hairline)',
      }}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-ink)' }} />
      <span className="font-medium">{timeStr}</span>
      {!compact && (
        <span className="hidden lg:inline text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          {dayStr}
        </span>
      )}
    </button>
  );
}
