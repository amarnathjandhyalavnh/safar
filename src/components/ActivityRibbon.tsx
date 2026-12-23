import React, { useId, useMemo, useRef, useState } from 'react';

export interface ActivityRibbonPoint {
  label: string;
  value: number;
  secondary?: number; // Optional planned/marked count for completion tooltips
  meta?: string; // Optional contextual note (e.g. "75% completed")
}

export interface ActivityRibbonProps {
  label?: string;
  unit?: string;
  data: ActivityRibbonPoint[];
  onIndexChange?: (index: number, point: ActivityRibbonPoint) => void;
  height?: number;
  className?: string;
}

const PADDING_X = 16;
const PADDING_TOP = 20;
const PADDING_BOTTOM = 16;
const VB_WIDTH = 720;

export default function ActivityRibbon({
  label = 'Activity',
  unit = 'tasks',
  data,
  onIndexChange,
  height = 176,
  className = '',
}: ActivityRibbonProps) {
  const gradId = useId();
  const strokeGradId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(0, data.length - 1)
  );
  const [isHovering, setIsHovering] = useState(false);

  const safeIndex = data.length > 0 ? Math.min(activeIndex, data.length - 1) : 0;
  const activePoint = data[safeIndex] ?? null;

  const totalValue = useMemo(
    () => data.reduce((sum, p) => sum + (Number.isFinite(p.value) ? p.value : 0), 0),
    [data]
  );

  const maxValue = useMemo(() => {
    const peak = data.reduce(
      (m, p) => Math.max(m, Number.isFinite(p.value) ? p.value : 0, p.secondary ?? 0),
      0
    );
    return Math.max(1, peak);
  }, [data]);

  const coords = useMemo(() => {
    const innerW = VB_WIDTH - PADDING_X * 2;
    const innerH = height - PADDING_TOP - PADDING_BOTTOM;
    if (data.length === 0) return [];
    if (data.length === 1) {
      return [
        {
          x: VB_WIDTH / 2,
          y: PADDING_TOP + innerH - (data[0].value / maxValue) * innerH,
          plannedY:
            data[0].secondary !== undefined
              ? PADDING_TOP + innerH - (data[0].secondary / maxValue) * innerH
              : null,
        },
      ];
    }
    return data.map((p, i) => {
      const ratio = i / (data.length - 1);
      const val = Number.isFinite(p.value) ? Math.max(0, p.value) : 0;
      const y = PADDING_TOP + innerH - (val / maxValue) * innerH;
      const plannedY =
        p.secondary !== undefined && Number.isFinite(p.secondary)
          ? PADDING_TOP + innerH - (Math.max(0, p.secondary) / maxValue) * innerH
          : null;
      return { x: PADDING_X + ratio * innerW, y, plannedY };
    });
  }, [data, height, maxValue]);

  // Smooth cubic Bezier path for the main ribbon line
  const buildSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const mainPath = useMemo(() => buildSmoothPath(coords), [coords]);
  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const baseY = height - PADDING_BOTTOM;
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${mainPath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
  }, [coords, mainPath, height]);

  const plannedPath = useMemo(() => {
    if (!coords.some((c) => c.plannedY !== null)) return '';
    return buildSmoothPath(
      coords.map((c) => ({ x: c.x, y: c.plannedY ?? c.y }))
    );
  }, [coords]);

  const selectIndex = (idx: number) => {
    if (data.length === 0) return;
    const clamped = Math.max(0, Math.min(data.length - 1, idx));
    if (clamped !== activeIndex) {
      setActiveIndex(clamped);
    }
    onIndexChange?.(clamped, data[clamped]);
  };

  const handlePointer = (clientX: number) => {
    if (!containerRef.current || data.length === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const rel = (clientX - rect.left) / Math.max(1, rect.width);
    const idx = Math.round(Math.max(0, Math.min(1, rel)) * (data.length - 1));
    selectIndex(idx);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectIndex(safeIndex + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectIndex(safeIndex - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      selectIndex(data.length - 1);
    }
  };

  const activeCoord = coords[safeIndex] ?? null;

  // Choose sparse bottom labels so they never crowd on mobile or 30-day views
  const labelStep = data.length <= 8 ? 1 : data.length <= 14 ? 2 : data.length <= 24 ? 4 : 5;

  return (
    <div
      className={`rounded-xl border p-4 sm:p-5 select-none transition-colors ${className}`}
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--hairline-strong)',
      }}
    >
      {/* Top readout header */}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="text-[12px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
            {label}
          </div>
          <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
            <span
              className="text-[28px] sm:text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums"
              style={{ color: 'var(--ink-strong)' }}
            >
              {activePoint ? activePoint.value.toLocaleString() : '0'}
            </span>
            <span className="text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
              {unit}
              {activePoint ? ` · ${activePoint.label}` : ''}
            </span>
          </div>
          {activePoint?.meta && (
            <div
              className="mt-1 text-[12px] tabular-nums"
              style={{ color: 'var(--ink-muted)' }}
            >
              {activePoint.meta}
            </div>
          )}
        </div>

        <div className="text-right shrink-0">
          <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            Period total
          </div>
          <div
            className="text-[15px] font-semibold tabular-nums mt-0.5"
            style={{ color: 'var(--ink-strong)' }}
          >
            {totalValue.toLocaleString()} {unit}
          </div>
        </div>
      </div>

      {/* Interactive SVG Activity Ribbon */}
      {data.length === 0 ? (
        <div
          className="flex items-center justify-center text-[13px]"
          style={{ height, color: 'var(--ink-muted)' }}
        >
          No activity recorded for this range yet.
        </div>
      ) : (
        <>
          <div
            ref={containerRef}
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={Math.max(0, data.length - 1)}
            aria-valuenow={safeIndex}
            aria-valuetext={
              activePoint ? `${activePoint.label}: ${activePoint.value} ${unit}` : undefined
            }
            className="relative w-full cursor-crosshair outline-none rounded-lg focus-visible:ring-2 focus-visible:ring-[var(--accent-hover)]"
            onPointerEnter={(e) => {
              setIsHovering(true);
              handlePointer(e.clientX);
            }}
            onPointerMove={(e) => {
              setIsHovering(true);
              handlePointer(e.clientX);
            }}
            onPointerLeave={() => setIsHovering(false)}
            onKeyDown={handleKeyDown}
          >
            <svg
              viewBox={`0 0 ${VB_WIDTH} ${height}`}
              preserveAspectRatio="none"
              className="w-full block overflow-visible"
              style={{ height }}
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5B21B6" stopOpacity="0.52" />
                  <stop offset="55%" stopColor="#3B0764" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#07060A" stopOpacity="0" />
                </linearGradient>
                <linearGradient id={strokeGradId} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#4C1D95" />
                  <stop offset="50%" stopColor="#6D28D9" />
                  <stop offset="100%" stopColor="#5B21B6" />
                </linearGradient>
              </defs>

              {/* Subtle horizontal reference hairlines */}
              {[0, 0.5, 1].map((frac) => {
                const y =
                  PADDING_TOP + (height - PADDING_TOP - PADDING_BOTTOM) * frac;
                return (
                  <line
                    key={frac}
                    x1={PADDING_X}
                    x2={VB_WIDTH - PADDING_X}
                    y1={y}
                    y2={y}
                    stroke="var(--hairline)"
                    strokeWidth="1"
                    strokeDasharray={frac === 1 ? undefined : '3 5'}
                  />
                );
              })}

              {/* Optional dashed line for tasks marked/planned */}
              {plannedPath && (
                <path
                  d={plannedPath}
                  fill="none"
                  stroke="var(--ink-muted)"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
              )}

              {/* Deep dark-purple filled ribbon */}
              <path d={areaPath} fill={`url(#${gradId})`} />

              {/* Ribbon baseline columns for tactile bar-like density */}
              {coords.map((c, idx) => {
                const isActive = idx === safeIndex;
                const baseY = height - PADDING_BOTTOM;
                return (
                  <line
                    key={data[idx].label + idx}
                    x1={c.x}
                    x2={c.x}
                    y1={c.y}
                    y2={baseY}
                    stroke={isActive ? '#7C3AED' : '#4C1D95'}
                    strokeOpacity={isActive ? 0.65 : 0.22}
                    strokeWidth={isActive ? 3 : 2}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Crisp dark-purple ribbon curve */}
              <path
                d={mainPath}
                fill="none"
                stroke={`url(#${strokeGradId})`}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Active point indicator */}
              {activeCoord && (
                <g>
                  <line
                    x1={activeCoord.x}
                    x2={activeCoord.x}
                    y1={PADDING_TOP - 8}
                    y2={height - PADDING_BOTTOM}
                    stroke={isHovering ? '#7C3AED' : '#5B21B6'}
                    strokeWidth="1"
                    strokeOpacity="0.7"
                    strokeDasharray="3 3"
                  />
                  {activeCoord.plannedY !== null && (
                    <circle
                      cx={activeCoord.x}
                      cy={activeCoord.plannedY}
                      r="3.5"
                      fill="var(--surface)"
                      stroke="var(--ink-muted)"
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={activeCoord.x}
                    cy={activeCoord.y}
                    r="8"
                    fill="#5B21B6"
                    fillOpacity="0.28"
                  />
                  <circle
                    cx={activeCoord.x}
                    cy={activeCoord.y}
                    r="4"
                    fill="#F4F2F8"
                    stroke="#5B21B6"
                    strokeWidth="2.5"
                  />
                </g>
              )}
            </svg>
          </div>

          {/* X-axis labels */}
          <div className="mt-2 px-1 flex items-center justify-between gap-1 text-[11px] tabular-nums">
            {data.map((p, i) => {
              const show = i === 0 || i === data.length - 1 || i % labelStep === 0;
              if (!show) return null;
              const isActive = i === safeIndex;
              return (
                <button
                  key={`${p.label}-${i}`}
                  type="button"
                  onClick={() => selectIndex(i)}
                  className="transition-colors whitespace-nowrap"
                  style={{
                    color: isActive ? 'var(--ink-strong)' : 'var(--ink-muted)',
                    fontWeight: isActive ? 600 : 400,
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Quiet legend when planned line is shown */}
          {plannedPath && (
            <div
              className="mt-3 pt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]"
              style={{
                borderTop: '1px solid var(--hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-[2.5px] rounded-full"
                  style={{ backgroundColor: '#5B21B6' }}
                />
                <span>Completed</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-0 border-t-[1.5px] border-dashed"
                  style={{ borderColor: 'var(--ink-muted)' }}
                />
                <span>Marked / planned</span>
              </span>
              <span className="ml-auto text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                Hover or use arrow keys to inspect
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
