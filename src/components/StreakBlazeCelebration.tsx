import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Flame } from 'lucide-react';

export interface StreakCelebrationEvent {
  id: string;
  count: number;
  event: 'started' | 'extended';
}

interface StreakBlazeCelebrationProps {
  celebration: StreakCelebrationEvent | null;
  onDone: () => void;
}

const EMBER_ANGLES = [
  0, 22, 46, 72, 96, 120, 146, 170, 194, 218, 244, 268, 292, 316, 338,
];

const SPARK_ANGLES = [35, 90, 145, 215, 270, 325];

const TOTAL_DURATION_MS = 2800;

export function StreakBlazeCelebration({
  celebration,
  onDone,
}: StreakBlazeCelebrationProps) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!celebration) return;
    const duration = prefersReducedMotion ? 2100 : TOTAL_DURATION_MS;
    const timer = window.setTimeout(onDone, duration);
    return () => window.clearTimeout(timer);
  }, [celebration, onDone, prefersReducedMotion]);

  const totalSec = TOTAL_DURATION_MS / 1000;

  return (
    <AnimatePresence>
      {celebration && (
        <motion.div
          key={celebration.id}
          role="status"
          aria-live="polite"
          aria-label={`Day ${celebration.count} streak ${
            celebration.event === 'started' ? 'started' : 'ignited'
          }`}
          className="fixed inset-0 z-[70] pointer-events-none flex items-center justify-center overflow-hidden select-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          {/* Full-screen radial blaze wash sweeping across the entire viewport */}
          <motion.div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 52%, rgba(251, 146, 60, 0.44) 0%, rgba(220, 38, 38, 0.26) 24%, rgba(109, 40, 217, 0.3) 54%, rgba(7, 6, 10, 0.56) 100%)',
            }}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.7 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: [0, 0.95, 0.92, 0] }
                : {
                    opacity: [0, 1, 0.96, 0.9, 0],
                    scale: [0.7, 1.12, 1.24, 1.38, 1.62],
                  }
            }
            transition={{
              duration: prefersReducedMotion ? 2.0 : totalSec,
              times: prefersReducedMotion ? [0, 0.14, 0.84, 1] : [0, 0.12, 0.45, 0.76, 1],
              ease: [0.16, 1, 0.3, 1],
            }}
          />

          {/* Subtle expanding shockwave rings */}
          {!prefersReducedMotion && (
            <>
              <motion.div
                className="absolute w-44 h-44 rounded-full"
                style={{
                  border: '3px solid rgba(251, 146, 60, 0.85)',
                  boxShadow:
                    '0 0 60px rgba(249, 115, 22, 0.65), inset 0 0 40px rgba(139, 92, 246, 0.45)',
                }}
                initial={{ scale: 0.3, opacity: 0.95 }}
                animate={{ scale: 6.4, opacity: 0 }}
                transition={{ duration: 1.55, ease: [0.12, 0.82, 0.24, 1] }}
              />
              <motion.div
                className="absolute w-44 h-44 rounded-full"
                style={{
                  border: '2px solid rgba(167, 139, 250, 0.8)',
                  boxShadow: '0 0 48px rgba(124, 58, 237, 0.6)',
                }}
                initial={{ scale: 0.25, opacity: 0.85 }}
                animate={{ scale: 5.4, opacity: 0 }}
                transition={{
                  duration: 1.65,
                  delay: 0.16,
                  ease: [0.12, 0.82, 0.24, 1],
                }}
              />
              <motion.div
                className="absolute w-44 h-44 rounded-full"
                style={{
                  border: '1.5px solid rgba(254, 240, 138, 0.65)',
                  boxShadow: '0 0 36px rgba(251, 191, 36, 0.45)',
                }}
                initial={{ scale: 0.35, opacity: 0.78 }}
                animate={{ scale: 4.5, opacity: 0 }}
                transition={{
                  duration: 1.5,
                  delay: 0.42,
                  ease: [0.12, 0.82, 0.24, 1],
                }}
              />
            </>
          )}

          {/* Outward bursting embers */}
          {!prefersReducedMotion &&
            EMBER_ANGLES.map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const dist = idx % 3 === 0 ? 255 : idx % 2 === 0 ? 210 : 155;
              const tx = Math.cos(rad) * dist;
              const ty = Math.sin(rad) * dist - 30;
              const size = idx % 3 === 0 ? 11 : idx % 2 === 0 ? 8 : 6;
              const color =
                idx % 3 === 0
                  ? '#FDE047'
                  : idx % 2 === 0
                  ? '#FB923C'
                  : '#A78BFA';

              return (
                <motion.span
                  key={deg}
                  className="absolute rounded-full"
                  style={{
                    width: size,
                    height: size,
                    backgroundColor: color,
                    boxShadow: `0 0 14px ${color}, 0 0 26px rgba(249, 115, 22, 0.82)`,
                  }}
                  initial={{ x: 0, y: 8, scale: 0.4, opacity: 0 }}
                  animate={{
                    x: tx,
                    y: ty,
                    scale: [0.4, 1.35, 0.95, 0],
                    opacity: [0, 1, 0.92, 0],
                  }}
                  transition={{
                    duration: 1.65 + (idx % 4) * 0.16,
                    delay: 0.08 + (idx % 3) * 0.05,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
              );
            })}

          {/* Crisp diamond flare accents around the flame */}
          {!prefersReducedMotion &&
            SPARK_ANGLES.map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const dist = idx % 2 === 0 ? 128 : 152;
              const tx = Math.cos(rad) * dist;
              const ty = Math.sin(rad) * dist - 14;
              return (
                <motion.svg
                  key={`spark-${deg}`}
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                  className="absolute w-4 h-4"
                  initial={{ x: 0, y: 0, scale: 0, opacity: 0, rotate: 0 }}
                  animate={{
                    x: tx,
                    y: ty,
                    scale: [0, 1.25, 0.9, 0],
                    opacity: [0, 1, 0.85, 0],
                    rotate: 45,
                  }}
                  transition={{
                    duration: 1.5,
                    delay: 0.18 + idx * 0.06,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  style={{
                    filter: 'drop-shadow(0 0 8px rgba(254, 240, 138, 0.95))',
                  }}
                >
                  <path
                    d="M8 0L9.8 6.2L16 8L9.8 9.8L8 16L6.2 9.8L0 8L6.2 6.2L8 0Z"
                    fill="#FEF08A"
                  />
                </motion.svg>
              );
            })}

          {/* Center blazing flame heart + bold streak badge (holds solidly ~1.75s) */}
          <motion.div
            className="relative flex flex-col items-center justify-center gap-3.5 px-8 py-6 text-center"
            initial={
              prefersReducedMotion
                ? { opacity: 0, scale: 0.96 }
                : { opacity: 0, scale: 0.35, y: 42 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: [0, 1, 1, 0], scale: 1 }
                : {
                    opacity: [0, 1, 1, 1, 0],
                    scale: [0.35, 1.22, 1.06, 1.1, 1.26],
                    y: [42, -8, -2, -10, -40],
                  }
            }
            transition={{
              duration: prefersReducedMotion ? 2.0 : totalSec,
              times: prefersReducedMotion ? [0, 0.14, 0.82, 1] : [0, 0.12, 0.24, 0.78, 1],
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {/* Glowing layered blaze icon */}
            <div className="relative flex items-center justify-center">
              {/* Outer ambient glow */}
              <motion.div
                className="absolute w-40 h-40 rounded-full blur-2xl"
                style={{
                  background:
                    'radial-gradient(circle, rgba(251, 146, 60, 0.85) 0%, rgba(239, 68, 68, 0.55) 45%, rgba(124, 58, 237, 0.48) 75%, transparent 100%)',
                }}
                animate={
                  prefersReducedMotion
                    ? { opacity: 0.85 }
                    : {
                        scale: [0.85, 1.32, 1.05, 1.28, 1.38],
                        opacity: [0.78, 1, 0.9, 0.85, 0],
                      }
                }
                transition={{ duration: totalSec, ease: 'easeInOut' }}
              />

              {/* Subtle ornamental halo ring framing the flame */}
              {!prefersReducedMotion && (
                <motion.div
                  className="absolute w-32 h-32 sm:w-36 sm:h-36 rounded-full"
                  style={{
                    border: '1.5px solid rgba(254, 240, 138, 0.38)',
                    boxShadow:
                      '0 0 28px rgba(249, 115, 22, 0.45), inset 0 0 22px rgba(139, 92, 246, 0.35)',
                  }}
                  animate={{ scale: [0.82, 1.06, 1.0, 1.08, 1.24], opacity: [0, 0.9, 0.72, 0.7, 0] }}
                  transition={{ duration: totalSec, times: [0, 0.16, 0.45, 0.78, 1], ease: 'easeInOut' }}
                />
              )}

              {/* Back flame silhouette (violet-crimson halo) */}
              <Flame
                className="absolute w-28 h-28 sm:w-32 sm:h-32"
                strokeWidth={1.6}
                style={{
                  color: '#EF4444',
                  fill: 'rgba(220, 38, 38, 0.55)',
                  filter: 'drop-shadow(0 0 30px rgba(249, 115, 22, 0.92))',
                }}
              />

              {/* Flickering main blaze */}
              <motion.div
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        scale: [1, 1.12, 0.96, 1.1, 0.98, 1.06, 1],
                        rotate: [0, -3, 3, -2, 2, -1, 0],
                      }
                }
                transition={{
                  duration: 1.05,
                  repeat: prefersReducedMotion ? 0 : 1,
                  ease: 'easeInOut',
                }}
              >
                <Flame
                  className="relative w-24 h-24 sm:w-28 sm:h-28"
                  strokeWidth={1.8}
                  style={{
                    color: '#FEF08A',
                    fill: '#FB923C',
                    filter:
                      'drop-shadow(0 0 22px rgba(251, 191, 36, 0.95)) drop-shadow(0 0 42px rgba(124, 58, 237, 0.75))',
                  }}
                />
              </motion.div>
            </div>

            <div className="space-y-1.5">
              <div
                className="font-display text-[40px] sm:text-[50px] font-extrabold tracking-[-0.03em] leading-none tabular-nums"
                style={{
                  color: '#FFFFFF',
                  textShadow:
                    '0 4px 28px rgba(234, 88, 12, 0.88), 0 0 46px rgba(109, 40, 217, 0.75)',
                }}
              >
                Day {celebration.count}
              </div>
              <div
                className="font-display text-[15px] sm:text-[17px] font-bold uppercase tracking-[0.24em]"
                style={{
                  color: '#FDE68A',
                  textShadow:
                    '0 2px 18px rgba(124, 45, 18, 0.9), 0 0 24px rgba(91, 33, 182, 0.78)',
                }}
              >
                {celebration.event === 'started' ? 'Streak Started!' : 'Streak Ignited!'}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
