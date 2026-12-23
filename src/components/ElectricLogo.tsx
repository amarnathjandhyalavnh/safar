import React, { useEffect, useRef, useState } from 'react';

export interface ElectricLogoProps {
  src: string;
  alt?: string;
  color?: string;
  glowColor?: string;
  scale?: number;
  strands?: number;
  bend?: number;
  crackle?: number;
  arcs?: number;
  speed?: number;
  interactive?: boolean;
  className?: string;
}

export default function ElectricLogo({
  src,
  alt = 'Safar logo',
  color = '#ecc7ff',
  glowColor = '#7c3aed',
  scale = 0.78,
  strands = 4,
  bend = 0.6,
  crackle = 1.5,
  arcs = 1,
  speed = 2.5,
  interactive = true,
  className = '',
}: ElectricLogoProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const hoveredRef = useRef(false);
  const pointerRef = useRef({ x: 0.5, y: 0.5 });

  useEffect(() => {
    hoveredRef.current = hovered;
  }, [hovered]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = wrap.clientWidth || 40;
    let h = wrap.clientHeight || 40;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = Math.max(24, wrap.clientWidth || 40);
      h = Math.max(24, wrap.clientHeight || 40);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    let rafId = 0;
    let t = 0;
    const safeStrands = Math.max(1, Math.min(8, Math.round(strands)));

    const drawStrand = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      phase: number,
      intensity: number,
      isArc: boolean
    ) => {
      const steps = isArc ? 14 : 28;
      const startAngle = isArc ? (t * speed * 0.9 + phase) % (Math.PI * 2) : phase;
      const span = isArc ? Math.PI * 0.65 : Math.PI * 2;

      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const a = startAngle + frac * span;
        const wave =
          Math.sin(a * 3 + t * speed * 2.1 + phase * 2) * bend * (rx * 0.14) +
          (Math.sin(a * 9 - t * speed * 4.7 + i * 1.9) * crackle * (rx * 0.045) * intensity);

        // Subtle pointer attraction when interactive
        let pullX = 0;
        let pullY = 0;
        if (interactive && hoveredRef.current) {
          const px = pointerRef.current.x * w;
          const py = pointerRef.current.y * h;
          const bx = cx + Math.cos(a) * rx;
          const by = cy + Math.sin(a) * ry;
          const dist = Math.hypot(px - bx, py - by) || 1;
          const pull = Math.max(0, 1 - dist / (rx * 1.6)) * rx * 0.16;
          pullX = ((px - bx) / dist) * pull;
          pullY = ((py - by) / dist) * pull;
        }

        const x = cx + Math.cos(a) * (rx + wave) + pullX;
        const y = cy + Math.sin(a) * (ry + wave) + pullY;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      if (!isArc) ctx.closePath();

      ctx.strokeStyle = glowColor;
      ctx.globalAlpha = isArc ? 0.55 * intensity : 0.34 * intensity;
      ctx.lineWidth = isArc ? Math.max(2, w * 0.065) : Math.max(1.5, w * 0.045);
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = Math.max(6, w * 0.22);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.globalAlpha = isArc ? 0.9 * intensity : 0.65 * intensity;
      ctx.lineWidth = isArc ? Math.max(1, w * 0.028) : Math.max(0.75, w * 0.018);
      ctx.shadowColor = color;
      ctx.shadowBlur = Math.max(3, w * 0.1);
      ctx.stroke();
    };

    const render = () => {
      t += 0.016;
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const boost = hoveredRef.current && interactive ? 1.38 : 1;
      const baseR = Math.min(w, h) * 0.42;

      for (let s = 0; s < safeStrands; s++) {
        const phase = (s / safeStrands) * Math.PI * 2 + t * 0.32 * (s % 2 === 0 ? 1 : -1);
        const rx = baseR * (0.94 + Math.sin(t * 1.3 + s) * 0.06);
        const ry = baseR * (0.94 + Math.cos(t * 1.1 + s * 1.7) * 0.06);
        drawStrand(cx, cy, rx, ry, phase, boost * 0.85, false);
      }

      const arcCount = Math.max(0, Math.min(4, Math.round(arcs)));
      for (let a = 0; a < arcCount; a++) {
        const phase = a * 2.1 + Math.sin(t * 3.1 + a) * 1.4;
        drawStrand(cx, cy, baseR * 1.04, baseR * 1.04, phase, boost, true);
      }

      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [color, glowColor, strands, bend, crackle, arcs, speed, interactive]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    pointerRef.current = {
      x: (e.clientX - rect.left) / Math.max(1, rect.width),
      y: (e.clientY - rect.top) / Math.max(1, rect.height),
    };
  };

  // Clip the uploaded dark emblem smoothly inside a circular radial mask so its outer noisy gray border disappears cleanly
  const imgScale = Math.max(0.6, Math.min(1.8, scale * 1.85));

  return (
    <div
      ref={wrapRef}
      onPointerEnter={() => interactive && setHovered(true)}
      onPointerLeave={() => interactive && setHovered(false)}
      onPointerMove={handlePointerMove}
      className={`relative inline-flex items-center justify-center overflow-visible shrink-0 ${className}`}
    >
      <div
        className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center"
        style={{
          backgroundColor: '#09060E',
          boxShadow: hovered
            ? `0 0 18px ${glowColor}88`
            : `0 0 10px ${glowColor}44`,
          transition: 'box-shadow 180ms ease',
        }}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="w-full h-full object-cover select-none pointer-events-none"
          style={{
            transform: `scale(${hovered && interactive ? imgScale * 1.07 : imgScale})`,
            transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
            WebkitMaskImage:
              'radial-gradient(circle at 50% 50%, #000 42%, rgba(0,0,0,0.85) 56%, transparent 74%)',
            maskImage:
              'radial-gradient(circle at 50% 50%, #000 42%, rgba(0,0,0,0.85) 56%, transparent 74%)',
          }}
        />
      </div>

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[18%] w-[136%] h-[136%]"
        style={{ mixBlendMode: 'screen' }}
      />
    </div>
  );
}
