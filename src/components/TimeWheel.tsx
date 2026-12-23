import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  animate,
  motion,
  MotionValue,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import './TimeWheel.css';

const wrap = (n: number, count: number) => ((n % count) + count) % count;
const pad = (n: number) => String(n).padStart(2, '0');
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export interface TimeWheelProps {
  value?: string;
  defaultValue?: string;
  onChange?: (time: string) => void;
  format?: '12h' | '24h';
  minuteStep?: number;
  rowHeight?: number;
  visibleRows?: number;
  fontSize?: number;
  inertia?: number;
  settle?: number;
  surfaceColor?: string;
  selectionColor?: string;
  inkColor?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

function parseHHMM(raw: string | undefined, fallback = '09:41'): { h24: number; m: number } {
  const src = raw && /^\d{1,2}:\d{2}$/.test(raw) ? raw : fallback;
  const [hStr, mStr] = src.split(':');
  return {
    h24: clamp(Number(hStr) || 0, 0, 23),
    m: clamp(Number(mStr) || 0, 0, 59),
  };
}

function roundMinuteToStep(m: number, step: number): number {
  const safeStep = Math.max(1, Math.min(30, Math.round(step)));
  const count = Math.ceil(60 / safeStep);
  const idx = wrap(Math.round(m / safeStep), count);
  return (idx * safeStep) % 60;
}

interface WheelItemProps {
  label: string;
  index: number;
  count: number;
  loop: boolean;
  offset: MotionValue<number>;
  rowHeight: number;
  visibleRows: number;
  fontSize: number;
}

function WheelItem({
  label,
  index,
  count,
  loop,
  offset,
  rowHeight,
  visibleRows,
  fontSize,
}: WheelItemProps) {
  const half = Math.ceil(visibleRows / 2) + 1;

  const rel = useTransform(offset, (curr) => {
    let diff = index - curr;
    if (loop && count > 1) {
      while (diff > count / 2) diff -= count;
      while (diff < -count / 2) diff += count;
    }
    return diff;
  });

  const y = useTransform(rel, (d) => d * rowHeight - rowHeight / 2);
  const opacity = useTransform(rel, (d) => {
    const ad = Math.abs(d);
    if (ad > half) return 0;
    if (ad <= 0.35) return 1;
    return clamp(1 - ad / (visibleRows * 0.56), 0.14, 1);
  });
  const scale = useTransform(rel, (d) => {
    const ad = Math.abs(d);
    return clamp(1 - ad * 0.08, 0.78, 1);
  });
  const rotateX = useTransform(rel, (d) => clamp(-d * 18, -58, 58));

  return (
    <motion.div
      className="tw-item"
      style={{
        height: rowHeight,
        fontSize,
        y,
        opacity,
        scale,
        rotateX,
        transformPerspective: 500,
      }}
    >
      {label}
    </motion.div>
  );
}

interface WheelColumnProps {
  items: string[];
  selectedIndex: number;
  loop?: boolean;
  rowHeight: number;
  visibleRows: number;
  fontSize: number;
  width: number;
  inertia: number;
  settle: number;
  disabled?: boolean;
  ariaLabel: string;
  onSelectIndex: (index: number) => void;
}

function WheelColumn({
  items,
  selectedIndex,
  loop = true,
  rowHeight,
  visibleRows,
  fontSize,
  width,
  inertia,
  settle,
  disabled,
  ariaLabel,
  onSelectIndex,
}: WheelColumnProps) {
  const prefersReduced = useReducedMotion();
  const count = items.length;
  const offset = useMotionValue(selectedIndex);
  const animRef = useRef<ReturnType<typeof animate> | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startY: number;
    startOffset: number;
    lastY: number;
    lastTime: number;
    velocity: number;
  }>({ active: false, startY: 0, startOffset: 0, lastY: 0, lastTime: 0, velocity: 0 });
  const lastReportedRef = useRef(selectedIndex);
  const wheelTimerRef = useRef<number | null>(null);

  const normalizeIndex = useCallback(
    (rawIdx: number) => (loop ? wrap(rawIdx, count) : clamp(rawIdx, 0, count - 1)),
    [loop, count]
  );

  // Sync external selectedIndex changes
  useEffect(() => {
    if (dragRef.current.active) return;
    const current = offset.get();
    const normCurrent = normalizeIndex(Math.round(current));
    if (normCurrent === selectedIndex && Math.abs(current - Math.round(current)) < 0.01) {
      return;
    }
    let target = selectedIndex;
    if (loop && count > 1) {
      let diff = selectedIndex - normCurrent;
      if (diff > count / 2) diff -= count;
      if (diff < -count / 2) diff += count;
      target = Math.round(current) + diff;
    }
    lastReportedRef.current = selectedIndex;
    animRef.current?.stop();
    if (prefersReduced) {
      offset.set(target);
    } else {
      animRef.current = animate(offset, target, {
        type: 'spring',
        duration: settle,
        bounce: 0.12,
      });
    }
  }, [selectedIndex, count, loop, normalizeIndex, offset, prefersReduced, settle]);

  useMotionValueEvent(offset, 'change', (latest) => {
    const idx = normalizeIndex(Math.round(latest));
    if (idx !== lastReportedRef.current) {
      lastReportedRef.current = idx;
      onSelectIndex(idx);
    }
  });

  const snapTo = useCallback(
    (targetRaw: number) => {
      const target = loop ? Math.round(targetRaw) : clamp(Math.round(targetRaw), 0, count - 1);
      const idx = normalizeIndex(target);
      animRef.current?.stop();
      if (prefersReduced) {
        offset.set(target);
      } else {
        animRef.current = animate(offset, target, {
          type: 'spring',
          duration: settle,
          bounce: 0.1,
        });
      }
      if (idx !== lastReportedRef.current) {
        lastReportedRef.current = idx;
        onSelectIndex(idx);
      }
    },
    [count, loop, normalizeIndex, offset, onSelectIndex, prefersReduced, settle]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    animRef.current?.stop();
    dragRef.current = {
      active: true,
      startY: e.clientY,
      startOffset: offset.get(),
      lastY: e.clientY,
      lastTime: performance.now(),
      velocity: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || disabled) return;
    const now = performance.now();
    const dt = Math.max(8, now - dragRef.current.lastTime);
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.velocity = (-dy / rowHeight) / (dt / 1000);
    dragRef.current.lastY = e.clientY;
    dragRef.current.lastTime = now;

    const totalDy = e.clientY - dragRef.current.startY;
    let next = dragRef.current.startOffset - totalDy / rowHeight;
    if (!loop) {
      next = clamp(next, -0.45, count - 1 + 0.45);
    }
    offset.set(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    const projected = offset.get() + dragRef.current.velocity * inertia;
    snapTo(projected);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    animRef.current?.stop();
    const deltaRows = e.deltaY / (rowHeight * 1.4);
    let next = offset.get() + deltaRows;
    if (!loop) {
      next = clamp(next, 0, count - 1);
    }
    offset.set(next);
    if (wheelTimerRef.current) window.clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = window.setTimeout(() => {
      snapTo(offset.get());
    }, 90);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      snapTo(Math.round(offset.get()) - 1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      snapTo(Math.round(offset.get()) + 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      snapTo(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      snapTo(count - 1);
    }
  };

  useEffect(() => {
    return () => {
      animRef.current?.stop();
      if (wheelTimerRef.current) window.clearTimeout(wheelTimerRef.current);
    };
  }, []);

  const height = visibleRows * rowHeight;

  return (
    <div
      role="spinbutton"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={count - 1}
      aria-valuenow={selectedIndex}
      aria-valuetext={items[selectedIndex]}
      className="tw-col"
      style={{ width, height }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
    >
      {items.map((label, idx) => (
        <WheelItem
          key={`${idx}-${label}`}
          label={label}
          index={idx}
          count={count}
          loop={loop}
          offset={offset}
          rowHeight={rowHeight}
          visibleRows={visibleRows}
          fontSize={fontSize}
        />
      ))}
    </div>
  );
}

export default function TimeWheel({
  value,
  defaultValue = '09:41',
  onChange,
  format = '12h',
  minuteStep = 1,
  rowHeight = 40,
  visibleRows = 5,
  fontSize = 22,
  inertia = 0.15,
  settle = 0.32,
  surfaceColor = '#110E19',
  selectionColor = '#2E1065',
  inkColor = '#F4F2F8',
  disabled = false,
  ariaLabel = 'Time',
  className = '',
}: TimeWheelProps) {
  const safeRows = Math.max(3, visibleRows % 2 === 0 ? visibleRows + 1 : visibleRows);
  const safeStep = Math.max(1, Math.min(30, Math.round(minuteStep)));

  const [internal, setInternal] = useState<string>(() => {
    const parsed = parseHHMM(value ?? defaultValue);
    return `${pad(parsed.h24)}:${pad(roundMinuteToStep(parsed.m, safeStep))}`;
  });

  const isControlled = value !== undefined;
  const activeTime = useMemo(() => {
    const parsed = parseHHMM(isControlled ? value : internal, defaultValue);
    return {
      h24: parsed.h24,
      m: roundMinuteToStep(parsed.m, safeStep),
    };
  }, [isControlled, value, internal, defaultValue, safeStep]);

  const emitChange = useCallback(
    (h24: number, m: number) => {
      const next = `${pad(clamp(h24, 0, 23))}:${pad(clamp(m, 0, 59))}`;
      if (!isControlled) setInternal(next);
      onChange?.(next);
    },
    [isControlled, onChange]
  );

  const hourItems = useMemo(() => {
    if (format === '12h') {
      return Array.from({ length: 12 }, (_, i) => String(i + 1));
    }
    return Array.from({ length: 24 }, (_, i) => pad(i));
  }, [format]);

  const minuteItems = useMemo(() => {
    const list: string[] = [];
    for (let m = 0; m < 60; m += safeStep) {
      list.push(pad(m));
    }
    return list;
  }, [safeStep]);

  const meridiemItems = useMemo(() => ['AM', 'PM'], []);

  const selectedHourIdx = format === '12h' ? (activeTime.h24 % 12 === 0 ? 11 : (activeTime.h24 % 12) - 1) : activeTime.h24;
  const selectedMinuteIdx = Math.max(0, Math.floor(activeTime.m / safeStep));
  const selectedMeridiemIdx = activeTime.h24 >= 12 ? 1 : 0;

  const handleHourSelect = useCallback(
    (idx: number) => {
      if (format === '12h') {
        const h12 = (idx + 1) % 12; // 12 -> 0
        const isPM = activeTime.h24 >= 12;
        emitChange(isPM ? h12 + 12 : h12, activeTime.m);
      } else {
        emitChange(idx, activeTime.m);
      }
    },
    [format, activeTime.h24, activeTime.m, emitChange]
  );

  const handleMinuteSelect = useCallback(
    (idx: number) => {
      const nextM = (idx * safeStep) % 60;
      emitChange(activeTime.h24, nextM);
    },
    [safeStep, activeTime.h24, emitChange]
  );

  const handleMeridiemSelect = useCallback(
    (idx: number) => {
      const wantPM = idx === 1;
      const isPM = activeTime.h24 >= 12;
      if (wantPM === isPM) return;
      const nextH = wantPM ? activeTime.h24 + 12 : activeTime.h24 - 12;
      emitChange(clamp(nextH, 0, 23), activeTime.m);
    },
    [activeTime.h24, activeTime.m, emitChange]
  );

  const colWidth = Math.max(46, Math.round(fontSize * 2.25));
  const fadeHeight = Math.max(24, Math.floor((safeRows - 1) / 2) * rowHeight * 0.88);

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`tw-root ${disabled ? 'tw-disabled' : ''} ${className}`}
      style={
        {
          '--tw-surface': surfaceColor,
          '--tw-selection': selectionColor,
          '--tw-ink': inkColor,
        } as React.CSSProperties
      }
    >
      <div className="tw-selection" style={{ height: rowHeight }} aria-hidden="true" />
      <div
        className="tw-fade tw-fade-top"
        style={{ height: fadeHeight }}
        aria-hidden="true"
      />
      <div
        className="tw-fade tw-fade-bottom"
        style={{ height: fadeHeight }}
        aria-hidden="true"
      />

      <WheelColumn
        items={hourItems}
        selectedIndex={selectedHourIdx}
        loop
        rowHeight={rowHeight}
        visibleRows={safeRows}
        fontSize={fontSize}
        width={colWidth}
        inertia={inertia}
        settle={settle}
        disabled={disabled}
        ariaLabel="Hours"
        onSelectIndex={handleHourSelect}
      />

      <div className="tw-sep" style={{ fontSize }} aria-hidden="true">
        :
      </div>

      <WheelColumn
        items={minuteItems}
        selectedIndex={selectedMinuteIdx}
        loop
        rowHeight={rowHeight}
        visibleRows={safeRows}
        fontSize={fontSize}
        width={colWidth}
        inertia={inertia}
        settle={settle}
        disabled={disabled}
        ariaLabel="Minutes"
        onSelectIndex={handleMinuteSelect}
      />

      {format === '12h' && (
        <WheelColumn
          items={meridiemItems}
          selectedIndex={selectedMeridiemIdx}
          loop={false}
          rowHeight={rowHeight}
          visibleRows={safeRows}
          fontSize={Math.max(14, Math.round(fontSize * 0.72))}
          width={Math.max(46, Math.round(fontSize * 2.15))}
          inertia={inertia}
          settle={settle}
          disabled={disabled}
          ariaLabel="AM or PM"
          onSelectIndex={handleMeridiemSelect}
        />
      )}
    </div>
  );
}
