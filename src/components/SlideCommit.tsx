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
  onConfirm?: () => void | boolean | Promise<void | boolean>;
  onDone?: () => void;
  onError?: (reason: unknown) => void;
  completed?: boolean;
  onUndo?: () => void;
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
  speed?: number;
  returnBounce?: number;
  landingDip?: number;
  holdMs?: number;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

const COMMIT_THRESHOLD = 0.72;
const UNDO_THRESHOLD = 0.35;

export default function SlideCommit({
  label = 'Slide',
  doneLabel = 'Done',
  errorLabel = 'Retry',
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
  width = 112,
  height = 24,
  radius = 12,
  speed = 55,
  returnBounce = 0.32,
  landingDip = 0.03,
  holdMs = 1400,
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
    typeof width === 'number' ? width : 112
  );
  const [hoveredDone, setHoveredDone] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const dragModeRef = useRef<'commit' | 'undo'>('commit');
  const dragMovedRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartValRef = useRef(0);
  const mountedRef = useRef(true);

  const state: SlideCommitState =
    isControlled && internalState !== 'pending' && internalState !== 'error'
      ? completed
        ? 'done'
        : 'idle'
      : internalState;

  // Exact symmetric concentric geometry (borderless track uses inset box-shadow ring)
  const pad = height <= 22 ? 2 : 3;
  const handleSize = Math.max(16, height - pad * 2);
  const innerRadius = Math.max(4, Math.min(radius, height / 2));
  const handleRadius = Math.max(4, innerRadius - pad);
  const maxTravel = Math.max(0, measuredWidth - handleSize - pad * 2);
  const iconSize = Math.max(10, Math.round(handleSize * 0.62));
  const fontSize = height <= 22 ? 10 : height <= 28 ? 10.5 : height <= 38 ? 12 : 13;

  const x = useMotionValue(completed ? maxTravel : 0);
  const scale = useMotionValue(1);
  const shakeX = useMotionValue(0);
  const knobScaleX = useMotionValue(1);

  const progress = useTransform(x, (val) =>
    maxTravel > 0 ? Math.min(1, Math.max(0, val / maxTravel)) : 0
  );
  const idleOpacity = useTransform(progress, [0, 0.42], [1, 0]);
  const doneOpacity = useTransform(progress, [0.58, 1], [0, 1]);
  const fillWidth = useTransform(x, (val) =>
    Math.min(measuredWidth, Math.max(0, val + handleSize + pad * 2))
  );
  const fillOpacity = useTransform(progress, [0, 0.08, 1], [0, 0.9, 1]);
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

  useLayoutEffect(() => {
    if (typeof width === 'number') {
      setMeasuredWidth(width);
      return;
    }
    const el = trackRef.current;
    if (!el) return;
    const update = () => {
      const next = el.clientWidth;
      if (next > 0) setMeasuredWidth(next);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  const springVisualDuration = Math.max(0.16, Math.min(0.42, 16 / Math.max(12, speed)));

  useEffect(() => {
    if (draggingRef.current) return;
    const target = state === 'done' || state === 'pending' ? maxTravel : 0;
    if (reducedMotion) {
      x.set(target);
      return;
    }
    animate(x, target, {
      type: 'spring',
      bounce: state === 'done' ? 0.14 : Math.max(0, Math.min(0.75, returnBounce)),
      visualDuration: springVisualDuration,
    });
  }, [state, maxTravel, reducedMotion, returnBounce, springVisualDuration, x]);

  const pulseLanding = useCallback(() => {
    if (reducedMotion || landingDip <= 0) return;
    animate(scale, [1, 1 - landingDip, 1 + landingDip * 0.2, 1], {
      duration: 0.24,
      ease: [0.22, 1, 0.36, 1],
    });
  }, [landingDip, reducedMotion, scale]);

  const triggerShake = useCallback(() => {
    if (reducedMotion) return;
    animate(shakeX, [0, -4, 4, -2.5, 2.5, 0], {
      duration: 0.3,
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
      duration: reducedMotion ? 0 : 0.18,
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

  const springTo = useCallback(
    (target: number) => {
      if (reducedMotion) {
        x.set(target);
        return;
      }
      animate(x, target, {
        type: 'spring',
        bounce: target === 0 ? Math.max(0, Math.min(0.75, returnBounce)) : 0.14,
        visualDuration: springVisualDuration,
      });
    },
    [reducedMotion, returnBounce, springVisualDuration, x]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (disabled || state === 'pending' || state === 'error') return;
    if (state === 'done' && !onUndo) return;

    e.preventDefault();
    draggingRef.current = true;
    dragMovedRef.current = false;
    dragModeRef.current = state === 'done' ? 'undo' : 'commit';
    dragStartXRef.current = e.clientX;
    dragStartValRef.current = x.get();
    e.currentTarget.setPointerCapture(e.pointerId);

    if (!reducedMotion) {
      animate(knobScaleX, 1.1, { duration: 0.12, ease: 'easeOut' });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!draggingRef.current) return;
    const dx = e.clientX - dragStartXRef.current;
    if (Math.abs(dx) > 3) dragMovedRef.current = true;
    const next = Math.max(0, Math.min(maxTravel, dragStartValRef.current + dx));
    x.set(next);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!draggingRef.current) return;
    draggingRef.current = false;

    if (!reducedMotion) {
      animate(knobScaleX, 1, { duration: 0.14, ease: 'easeOut' });
    }

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }

    const ratio = maxTravel > 0 ? x.get() / maxTravel : 1;

    if (dragModeRef.current === 'undo') {
      if (!dragMovedRef.current || ratio <= 1 - UNDO_THRESHOLD) {
        handleUndo();
      } else {
        springTo(maxTravel);
      }
      return;
    }

    if (ratio >= COMMIT_THRESHOLD) {
      void commitSlide();
    } else {
      springTo(0);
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

  const hasIdleLabel = Boolean(label && label.trim().length > 0);
  const labelOffset = Math.round(handleSize * 0.85);

  const ringColor =
    state === 'done'
      ? `color-mix(in srgb, ${successColor} 55%, transparent)`
      : state === 'error'
      ? `color-mix(in srgb, ${dangerColor} 65%, transparent)`
      : 'var(--hairline-strong, rgba(109, 40, 217, 0.28))';

  const resolvedTrackBg =
    state === 'done'
      ? `color-mix(in srgb, ${successColor} 18%, ${trackColor})`
      : state === 'error'
      ? `color-mix(in srgb, ${dangerColor} 18%, ${trackColor})`
      : trackColor;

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
      : labelColor ?? 'var(--ink-muted, #8e86a0)';

  return (
    <motion.div
      ref={trackRef}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-label={
        ariaLabel ??
        (state === 'done'
          ? `${doneLabel}. Click or slide left to undo.`
          : `${label || 'Slide to complete'}. Drag right or press Enter to complete.`)
      }
      data-state={state}
      onClick={handleTrackClick}
      onKeyDown={handleKeyDown}
      onMouseDown={(e) => e.stopPropagation()}
      onDragStart={(e) => e.preventDefault()}
      onMouseEnter={() => {
        if (state === 'done') setHoveredDone(true);
      }}
      onMouseLeave={() => setHoveredDone(false)}
      className={`slide-commit ${className}`}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: `${height}px`,
        borderRadius: `${innerRadius}px`,
        backgroundColor: resolvedTrackBg,
        boxShadow: `inset 0 0 0 1px ${ringColor}, inset 0 1px 2px rgba(0, 0, 0, 0.22)`,
        opacity: disabled ? 0.45 : 1,
        scale,
        x: shakeX,
      }}
      title={state === 'done' && onUndo ? 'Click or slide left to undo' : undefined}
    >
      {/* Fluid progress rail fill */}
      <motion.div
        className="slide-commit__fill"
        style={{
          width: state === 'done' ? '100%' : fillWidth,
          opacity: state === 'done' ? 0.28 : fillOpacity,
          backgroundColor:
            state === 'error'
              ? `color-mix(in srgb, ${dangerColor} 32%, transparent)`
              : `color-mix(in srgb, ${successColor} 28%, transparent)`,
        }}
      />

      {/* Idle label (omitted automatically when compact/empty) */}
      {state === 'idle' && hasIdleLabel && (
        <motion.span
          className="slide-commit__label"
          style={{
            opacity: idleOpacity,
            fontSize,
            color: resolvedLabelColor,
            paddingLeft: `${labelOffset}px`,
            paddingRight: '8px',
          }}
        >
          {label}
        </motion.span>
      )}

      {/* Done / Pending / Error label */}
      {state !== 'idle' && (hasIdleLabel || state === 'pending' || state === 'error') && (
        <motion.span
          className="slide-commit__label"
          style={{
            opacity: state === 'done' ? doneOpacity : 1,
            fontSize,
            color: resolvedLabelColor,
            paddingLeft: '8px',
            paddingRight: `${labelOffset}px`,
          }}
        >
          {state === 'pending' && 'Saving…'}
          {state === 'done' && (hoveredDone && onUndo ? 'Undo' : doneLabel)}
          {state === 'error' && errorLabel}
        </motion.span>
      )}

      {/* Concentric draggable handle */}
      <motion.button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled || state === 'pending'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onDragStart={(e) => e.preventDefault()}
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
          borderRadius: `${handleRadius}px`,
          x: handleX,
          y: '-50%',
          scaleX: knobScaleX,
          backgroundColor: resolvedHandleBg,
          color: resolvedHandleIconColor,
        }}
      >
        {state === 'idle' && (
          <ChevronsRight
            style={{ width: iconSize, height: iconSize, transform: 'translateX(0.5px)' }}
            strokeWidth={2.5}
          />
        )}
        {state === 'pending' && (
          <Loader2
            className="slide-commit__spinner"
            style={{ width: iconSize, height: iconSize }}
            strokeWidth={2.4}
          />
        )}
        {state === 'done' &&
          (hoveredDone && onUndo ? (
            <RotateCcw
              style={{ width: Math.max(9, iconSize - 1), height: Math.max(9, iconSize - 1) }}
              strokeWidth={2.5}
            />
          ) : (
            <Check style={{ width: iconSize, height: iconSize }} strokeWidth={2.8} />
          ))}
        {state === 'error' && (
          <AlertCircle style={{ width: iconSize, height: iconSize }} strokeWidth={2.5} />
        )}
      </motion.button>
    </motion.div>
  );
}
