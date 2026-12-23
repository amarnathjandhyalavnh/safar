import { Flame, RefreshCw } from 'lucide-react';
import { DailyQuote } from '../types';

interface DailyQuoteBannerProps {
  quote: DailyQuote | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function DailyQuoteBanner({
  quote,
  loading,
  error,
  onRefresh,
}: DailyQuoteBannerProps) {
  return (
    <section
      aria-label="Daily Swami Vivekananda motivation"
      className="ml-10 mt-4 rounded-2xl border overflow-hidden transition-all"
      style={{
        background:
          'radial-gradient(ellipse at 10% 0%, rgba(220, 38, 38, 0.34), transparent 58%), radial-gradient(ellipse at 92% 100%, rgba(127, 29, 29, 0.32), transparent 60%), linear-gradient(135deg, #080203 0%, #170407 48%, #0B0204 100%)',
        borderColor: 'rgba(220, 38, 38, 0.56)',
        boxShadow:
          '0 14px 36px -14px rgba(185, 28, 28, 0.58), inset 0 1px 0 rgba(254, 202, 202, 0.14)',
      }}
    >
      <div className="px-5 sm:px-6 py-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold tracking-[0.06em] uppercase mb-2.5">
              <Flame
                className="w-4 h-4 shrink-0"
                style={{ color: '#EF4444' }}
                aria-hidden="true"
              />
              <span style={{ color: '#F87171' }}>Quote of the day</span>
              {quote?.theme && (
                <>
                  <span style={{ color: 'rgba(248, 113, 113, 0.45)' }} aria-hidden="true">
                    ·
                  </span>
                  <span
                    className="normal-case tracking-normal font-medium"
                    style={{ color: '#E5B4B4' }}
                  >
                    {quote.theme}
                  </span>
                </>
              )}
            </div>

            {loading && !quote ? (
              <div className="space-y-2.5 py-1.5">
                <div
                  className="h-5 w-11/12 rounded animate-pulse"
                  style={{ backgroundColor: 'rgba(220, 38, 38, 0.24)' }}
                />
                <div
                  className="h-4 w-2/3 rounded animate-pulse"
                  style={{ backgroundColor: 'rgba(185, 28, 28, 0.18)' }}
                />
              </div>
            ) : error && !quote ? (
              <div className="flex flex-wrap items-center gap-3 py-1">
                <p className="text-[13.5px]" style={{ color: '#FECACA' }}>
                  {error}
                </p>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="text-[12.5px] font-semibold underline underline-offset-2 whitespace-nowrap"
                  style={{ color: '#F87171' }}
                >
                  Try again
                </button>
              </div>
            ) : quote ? (
              <>
                <blockquote
                  className="text-[19px] sm:text-[22px] font-semibold leading-[1.38] tracking-[-0.02em]"
                  style={{ color: '#FFF5F5' }}
                >
                  “{quote.quote}”
                </blockquote>

                <div
                  className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]"
                  style={{ color: '#FCA5A5' }}
                >
                  <span className="font-semibold" style={{ color: '#FFFFFF' }}>
                    — {quote.attribution}
                  </span>
                  {quote.actionNudge && (
                    <>
                      <span
                        style={{ color: 'rgba(248, 113, 113, 0.5)' }}
                        aria-hidden="true"
                      >
                        ·
                      </span>
                      <span style={{ color: '#F4CCCC' }}>{quote.actionNudge}</span>
                    </>
                  )}
                </div>

                {error && (
                  <p className="mt-2 text-[12px]" style={{ color: '#FCA5A5' }}>
                    {error}
                  </p>
                )}
              </>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title="Generate a fresh Swami Vivekananda quote based on today’s tasks"
            aria-label="Refresh daily quote"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 whitespace-nowrap transition-colors disabled:opacity-50 hover:bg-[#7F1D1D]/60"
            style={{
              color: '#FEE2E2',
              backgroundColor: 'rgba(127, 29, 29, 0.36)',
              border: '1px solid rgba(220, 38, 38, 0.5)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">New quote</span>
          </button>
        </div>
      </div>
    </section>
  );
}
