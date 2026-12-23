import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import { AlertCircle, Check, ChevronsRight, Loader2, RotateCcw } from 'lucide-react';
import './SlideCommit.css';

export type SlideCommitState = 'idle' | 'pending' | 'done' | 'error';

export interface SlideCommitProps {
  label?: string;
  doneLabel?: string;
  errorLabel?: string;
  /** Called when the handle crosses the commit threshold. Return `false` or reject to show the error state. */
  onConfirm?: () => void | boolean | Promise<void | boolean>;
  onDone?: () => void;
  onError?: (reason: unknown) => void;
  /** Controlled completion state for persistent tasks. */
  completed?: boolean;
  /** Called when a completed slider is clicked or nudged back to undo completion. */
  onUndo?: () => void;
  /** Keep the slider in the done state instead of auto-resetting after `holdMs`. */
  persistDone?: boolean;
  trackColor?: string;
  handleColor?: string;
  labelColor?: string;
  handleIconColor?: string;
  successColor?: string;
  dangerColor?: string;
  width?: number | string;
  height?: number;
  radius?: number;
  /** Spring speed tuning factor (default 50). Higher feels snappier. */
  speed?: number;
  /** Bounce factor when the handle springs back after an incomplete slide (0–1). */
  returnBounce?: number;
  /** Subtle scale dip on landing (e.g. 0.026). */
  landingDip?: number;
  /** Delay before resetting after error (or after done when `persistDone` is false). */
  holdMs?: number;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

const COMMIT_THRESHOLD = 0.8;

export default function SlideCommit({
  label = 'Slide to complete',
  doneLabel = 'Done',
  errorLabel = 'Try again',
  onConfirm,
  onDone,
  onError,
  completed,
  onUndo,
  persistDone,
  trackColor = '#262626',
  handleColor = '#f5f5f5',
  labelColor,
  handleIconColor,
  successColor = '#22c55e',
  dangerColor = '#e5484d',
  width = 280,
  height = 56,
  radius = 28,
  speed = 50,
  returnBounce = 0.38,
  landingDip = 0.026,
  holdMs = 1500,
  disabled = false,
  className = '',
  ariaLabel,
}: SlideCommitProps) {
  const isControlled = typeof completed === 'boolean';
  const shouldPersistDone = persistDone ?? isControlled;
  const reducedMotion = useReducedMotion();

  const [internalState, setInternalState] = useState<SlideCommitState>(
    completed ? 'done' : 'idle'
  );
  const [measuredWidth, setMeasuredWidth] = useState<number>(
    typeof width === 'number' ? width : 160
  );
  const [hoveredDone, setHoveredDone] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartValRef = useRef(0);
  const mountedRef = useRef(true);

  const state: SlideCommitState =
    isControlled && internalState !== 'pending' && internalState !== 'error'
      ? completed
        ? 'done'
        : 'idle'
      : internalState;

  const pad = Math.max(3, Math.round(height * 0.09));
  const handleSize = Math.max(16, height - pad * 2);
  const maxTravel = Math.max(0, measuredWidth - handleSize - pad * 2);
  const iconSize = Math.max(12, Math.round(handleSize * 0.54));
  const fontSize = height <= 26 ? 10.5 : height <= 34 ? 11.5 : height <= 44 ? 12.5 : 13.5;

  const x = useMotionValue(completed ? maxTravel : 0);
  const scale = useMotionValue(1);
  const shakeX = useMotionValue(0);

  const progress = useTransform(x, (val) => (maxTravel > 0 ? Math.min(1, Math.max(0, val / maxTravel)) : 0));
  const idleOpacity = useTransform(progress, [0, 0.55], [1, 0]);
  const fillScaleX = useTransform(x, (val) => {
    if (measuredWidth <= 0) return 0;
    const rightEdge = val + handleSize + pad * 2;
    return Math.min(1, Math.max(0, rightEdge / measuredWidth));
  });
  const handleX = useTransform(x, (val) => val + pad);

  const clearResetTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearResetTimer();
    };
  }, [clearResetTimer]);

  // Measure track width when responsive string width is passed
  useLayoutEffect(() => {
    if (typeof width === 'number') {
      setMeasuredWidth(width);
      return;
    }
    const el = trackRef.current;
    if (!el) return;
    const update = () => {
      const next = el.getBoundingClientRect().width;
      if (next > 0) setMeasuredWidth(next);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  // Keep handle synced when controlled `completed` prop or track width changes
  useEffect(() => {
    if (draggingRef.current) return;
    if (state === 'done' || state === 'pending') {
      animate(x, maxTravel, {
        duration: reducedMotion ? 0 : 0.22,
        ease: [0.22, 1, 0.36, 1],
      });
    } else if (state === 'idle') {
      const bounce = Math.max(0, Math.min(0.85, returnBounce));
      animate(x, 0, reducedMotion ? { duration: 0 } : {
        type: 'spring',
        bounce,
        visualDuration: Math.max(0.18, Math.min(0.55, 22 / Math.max(10, speed))),
      });
    }
  }, [state, maxTravel, reducedMotion, returnBounce, speed, x]);

  const pulseLanding = useCallback(() => {
    if (reducedMotion || landingDip <= 0) return;
    animate(scale, [1, 1 - landingDip, 1 + landingDip * 0.25, 1], {
      duration: 0.28,
      ease: [0.22, 1, 0.36, 1],
    });
  }, [landingDip, reducedMotion, scale]);

  const triggerShake = useCallback(() => {
    if (reducedMotion) return;
    animate(shakeX, [0, -5, 5, -3, 3, 0], {
      duration: 0.34,
      ease: 'easeInOut',
    });
  }, [reducedMotion, shakeX]);

  const scheduleReset = useCallback(() => {
    clearResetTimer();
    timerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setInternalState('idle');
    }, holdMs);
  }, [clearResetTimer, holdMs]);

  const commitSlide = useCallback(async () => {
    if (disabled || state === 'pending' || state === 'done') return;
    clearResetTimer();

    animate(x, maxTravel, {
      duration: reducedMotion ? 0 : Math.max(0.12, Math.min(0.26, 8 / Math.max(10, speed))),
      ease: [0.22, 1, 0.36, 1],
    });
    pulseLanding();

    if (!onConfirm) {
      setInternalState('done');
      onDone?.();
      if (!shouldPersistDone && holdMs > 0) scheduleReset();
      return;
    }

    try {
      const result = onConfirm();
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        setInternalState('pending');
        const resolved = await result;
        if (!mountedRef.current) return;
        if (resolved === false) {
          setInternalState('error');
          triggerShake();
          onError?.(false);
          scheduleReset();
          return;
        }
        setInternalState('done');
        onDone?.();
        if (!shouldPersistDone && holdMs > 0) scheduleReset();
      } else if (result === false) {
        setInternalState('error');
        triggerShake();
        onError?.(false);
        scheduleReset();
      } else {
        setInternalState('done');
        onDone?.();
        if (!shouldPersistDone && holdMs > 0) scheduleReset();
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setInternalState('error');
      triggerShake();
      onError?.(err);
      scheduleReset();
    }
  }, [
    clearResetTimer,
    disabled,
    holdMs,
    maxTravel,
    onConfirm,
    onDone,
    onError,
    pulseLanding,
    reducedMotion,
    scheduleReset,
    shouldPersistDone,
    speed,
    state,
    triggerShake,
    x,
  ]);

  const handleUndo = useCallback(() => {
    if (disabled || state !== 'done' || !onUndo) return;
    clearResetTimer();
    setHoveredDone(false);
    setInternalState('idle');
    onUndo();
  }, [clearResetTimer, disabled, onUndo, state]);

  const springHome = useCallback(() => {
    const bounce = Math.max(0, Math.min(0.85, returnBounce));
    animate(
      x,
      0,
      reducedMotion
        ? { duration: 0 }
        : {
            type: 'spring',
            bounce,
            visualDuration: Math.max(0.2, Math.min(0.6, 22 / Math.max(10, speed))),
          }
    );
  }, [reducedMotion, returnBounce, speed, x]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (disabled || state === 'pending' || state === 'error') return;
    if (state === 'done') {
      return;
    }
    e.preventDefault();
    draggingRef.current = true;
    dragStartXRef.current = e.clientX;
    dragStartValRef.current = x.get();
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!draggingRef.current || state !== 'idle') return;
    const dx = e.clientX - dragStartXRef.current;
    const next = Math.max(0, Math.min(maxTravel, dragStartValRef.current + dx));
    x.set(next);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release failures when pointer capture was already dropped
    }
    if (maxTravel <= 0 || x.get() / maxTravel >= COMMIT_THRESHOLD) {
      void commitSlide();
    } else {
      springHome();
    }
  };

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (state === 'done' && onUndo) {
      handleUndo();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (state === 'idle' && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
      e.preventDefault();
      e.stopPropagation();
      void commitSlide();
    } else if (
      state === 'done' &&
      onUndo &&
      (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowLeft' || e.key === 'Backspace')
    ) {
      e.preventDefault();
      e.stopPropagation();
      handleUndo();
    }
  };

  const resolvedTrackBg =
    state === 'done'
      ? `color-mix(in srgb, ${successColor} 20%, ${trackColor})`
      : state === 'error'
      ? `color-mix(in srgb, ${dangerColor} 20%, ${trackColor})`
      : trackColor;

  const resolvedBorderColor =
    state === 'done'
      ? `color-mix(in srgb, ${successColor} 58%, transparent)`
      : state === 'error'
      ? `color-mix(in srgb, ${dangerColor} 65%, transparent)`
      : undefined;

  const resolvedHandleBg =
    state === 'done'
      ? successColor
      : state === 'error'
      ? dangerColor
      : handleColor;

  const resolvedHandleIconColor =
    state === 'done' || state === 'error'
      ? '#FFFFFF'
      : handleIconColor ?? '#111018';

  const resolvedLabelColor =
    state === 'done'
      ? successColor
      : state === 'error'
      ? dangerColor
      : labelColor ?? 'var(--ink-secondary, #a1a1aa)';

  const handlePadLeft = Math.round(handleSize * 0.72);

  return (
    <motion.div
      ref={trackRef}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-label={
        ariaLabel ??
        (state === 'done'
          ? `${doneLabel}. Press Enter to undo.`
          : `${label}. Drag right or press Enter to complete.`)
      }
      data-state={state}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      onClick={handleTrackClick}
      onKeyDown={handleKeyDown}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseEnter={() => {
        if (state === 'done') setHoveredDone(true);
      }}
      onMouseLeave={() => setHoveredDone(false)}
      className={`slide-commit ${className}`}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: `${height}px`,
        borderRadius: `${radius}px`,
        backgroundColor: resolvedTrackBg,
        borderColor: resolvedBorderColor,
        opacity: disabled ? 0.5 : 1,
        scale,
        x: shakeX,
      }}
      title={state === 'done' && onUndo ? 'Click to undo completion' : undefined}
    >
      {/* Drag progress fill */}
      <motion.div
        className="slide-commit__fill"
        style={{
          scaleX: state === 'done' ? 1 : fillScaleX,
          backgroundColor:
            state === 'error'
              ? `color-mix(in srgb, ${dangerColor} 22%, transparent)`
              : `color-mix(in srgb, ${successColor} 24%, transparent)`,
          opacity: state === 'idle' ? 0.92 : 0.45,
        }}
      />

      {/* Idle label with subtle sheen */}
      {state === 'idle' && (
        <motion.span
          className="slide-commit__label slide-commit__label--idle"
          style={{
            opacity: idleOpacity,
            fontSize,
            color: resolvedLabelColor,
            paddingLeft: `${handlePadLeft}px`,
            paddingRight: '8px',
          }}
        >
          {label}
        </motion.span>
      )}

      {/* Pending / Done / Error label */}
      {state !== 'idle' && (
        <span
          className="slide-commit__label"
          style={{
            fontSize,
            color: resolvedLabelColor,
            paddingLeft: '8px',
            paddingRight: state === 'done' || state === 'error' ? `${handlePadLeft}px` : '8px',
          }}
        >
          {state === 'pending' && 'Saving…'}
          {state === 'done' && (hoveredDone && onUndo ? 'Undo' : doneLabel)}
          {state === 'error' && errorLabel}
        </span>
      )}

      {/* Draggable handle */}
      <motion.button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled || state === 'pending'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onClick={(e) => {
          e.stopPropagation();
          if (state === 'done' && onUndo) {
            handleUndo();
          }
        }}
        className="slide-commit__handle"
        style={{
          width: `${handleSize}px`,
          height: `${handleSize}px`,
          borderRadius: `${Math.max(4, radius - pad)}px`,
          x: handleX,
          y: '-50%',
          backgroundColor: resolvedHandleBg,
          color: resolvedHandleIconColor,
        }}
      >
        {state === 'idle' && <ChevronsRight style={{ width: iconSize, height: iconSize }} strokeWidth={2.5} />}
        {state === 'pending' && (
          <Loader2
            className="slide-commit__spinner"
            style={{ width: iconSize, height: iconSize }}
            strokeWidth={2.4}
          />
        )}
        {state === 'done' &&
          (hoveredDone && onUndo ? (
            <RotateCcw style={{ width: Math.max(10, iconSize - 1), height: Math.max(10, iconSize - 1) }} strokeWidth={2.5} />
          ) : (
            <Check style={{ width: iconSize, height: iconSize }} strokeWidth={2.8} />
          ))}
        {state === 'error' && <AlertCircle style={{ width: iconSize, height: iconSize }} strokeWidth={2.5} />}
      </motion.button>
    </motion.div>
  );
}
