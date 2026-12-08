import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { PS6Logo } from './PS6Logo';
import { playBrandRevealChime } from '../lib/sound';

interface WelcomeSequenceProps {
  open: boolean;
  userName?: string;
  onComplete: () => void;
}

type Stage = 'welcome' | 'bridge' | 'brand';

const WELCOME_LETTERS = 'Welcome'.split('');
const BRAND_LETTERS = ['P', 'S', '6', ' ', 'A', 'I'];

const STAR_PARTICLES = [
  { left: '12%', top: '18%', size: 3, delay: 0.0, dur: 3.4 },
  { left: '24%', top: '76%', size: 4, delay: 0.25, dur: 4.1 },
  { left: '34%', top: '28%', size: 2.5, delay: 0.5, dur: 3.1 },
  { left: '46%', top: '84%', size: 3, delay: 0.15, dur: 3.8 },
  { left: '58%', top: '14%', size: 3.5, delay: 0.35, dur: 4.0 },
  { left: '68%', top: '72%', size: 2.5, delay: 0.6, dur: 3.2 },
  { left: '78%', top: '24%', size: 4, delay: 0.2, dur: 3.9 },
  { left: '88%', top: '62%', size: 3, delay: 0.45, dur: 3.5 },
  { left: '16%', top: '52%', size: 2.5, delay: 0.7, dur: 3.6 },
  { left: '84%', top: '42%', size: 3, delay: 0.1, dur: 4.2 },
  { left: '42%', top: '20%', size: 2, delay: 0.55, dur: 3.0 },
  { left: '62%', top: '80%', size: 3.5, delay: 0.3, dur: 3.7 },
];

export const WelcomeSequence: React.FC<WelcomeSequenceProps> = ({
  open,
  userName,
  onComplete,
}) => {
  const [stage, setStage] = useState<Stage>('welcome');

  useEffect(() => {
    if (!open) return;
    setStage('welcome');

    // Stage 1: "Welcome" (0ms -> 1750ms)
    // Stage 2: Prismatic transition sweep (1750ms -> 2250ms)
    // Stage 3: "to the PS6 AI" reveal (2250ms -> 4450ms)
    const tBridge = window.setTimeout(() => {
      setStage('bridge');
    }, 1750);

    const tBrand = window.setTimeout(() => {
      setStage('brand');
      playBrandRevealChime();
    }, 2220);

    const tDone = window.setTimeout(() => {
      onComplete();
    }, 4550);

    return () => {
      window.clearTimeout(tBridge);
      window.clearTimeout(tBrand);
      window.clearTimeout(tDone);
    };
  }, [open, onComplete]);

  const cleanName = userName?.trim();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="ps6-welcome-sequence"
          role="status"
          aria-live="polite"
          aria-label="Welcome to the PS6 AI"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.06, filter: 'blur(12px)' }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#03050d]"
        >
          {/* Ambient radial dot grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'radial-gradient(rgba(130, 170, 255, 0.24) 1px, transparent 1px)',
              backgroundSize: '30px 30px',
              maskImage:
                'radial-gradient(circle at 50% 50%, black 25%, transparent 78%)',
              WebkitMaskImage:
                'radial-gradient(circle at 50% 50%, black 25%, transparent 78%)',
            }}
          />

          {/* Shifting dual aurora glow clouds */}
          <motion.div
            aria-hidden="true"
            animate={
              stage === 'brand'
                ? { scale: [1.15, 1.35, 1.2], x: [0, 40, 0], opacity: 0.42 }
                : { scale: [0.9, 1.15, 1], x: [-30, 10, -15], opacity: 0.28 }
            }
            transition={{ duration: 1.8, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute -top-24 left-1/4 h-[460px] w-[460px] -translate-x-1/2 rounded-full bg-[#4df3e8] blur-[150px]"
          />
          <motion.div
            aria-hidden="true"
            animate={
              stage === 'brand'
                ? { scale: [1.1, 1.38, 1.22], x: [0, -40, 0], opacity: 0.4 }
                : { scale: [0.85, 1.1, 0.98], x: [30, -10, 15], opacity: 0.26 }
            }
            transition={{ duration: 1.8, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute -bottom-24 right-1/4 h-[460px] w-[460px] translate-x-1/2 rounded-full bg-[#ff4fa3] blur-[155px]"
          />

          {/* Floating luminous starlight particles */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {STAR_PARTICLES.map((p, i) => (
              <motion.span
                key={i}
                style={{ left: p.left, top: p.top, width: p.size, height: p.size }}
                initial={{ opacity: 0, scale: 0 }}
                animate={{
                  opacity: [0, 0.9, 0.25, 0.85, 0],
                  y: [16, -28],
                  scale: [0.6, 1.35, 0.8],
                }}
                transition={{
                  duration: p.dur,
                  delay: p.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute rounded-full bg-gradient-to-br from-[#5ef7ed] to-[#ff6bb5] shadow-[0_0_14px_#4df3e8]"
              />
            ))}
          </div>

          {/* Persistent rotating orbital halo backdrop */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.55 }}
            animate={
              stage === 'bridge'
                ? { opacity: 0.9, scale: 1.45, rotate: 120 }
                : stage === 'brand'
                  ? { opacity: 0.55, scale: 1.18, rotate: 240 }
                  : { opacity: 0.4, scale: 0.92, rotate: 45 }
            }
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute h-[380px] w-[380px] rounded-full border border-dashed border-[#4df3e8]/25 sm:h-[480px] sm:w-[480px]"
          />
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.4 }}
            animate={
              stage === 'bridge'
                ? { opacity: 0.85, scale: 1.7, rotate: -140 }
                : stage === 'brand'
                  ? { opacity: 0.45, scale: 1.36, rotate: -260 }
                  : { opacity: 0.25, scale: 0.72, rotate: -35 }
            }
            transition={{ duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute h-[470px] w-[470px] rounded-full border border-[#ff4fa3]/20 sm:h-[600px] sm:w-[600px]"
          />

          {/* Bridge transition: laser beam slash + shockwave burst */}
          <AnimatePresence>
            {stage === 'bridge' && (
              <>
                <motion.div
                  key="bridge-shockwave"
                  aria-hidden="true"
                  initial={{ scale: 0.15, opacity: 0.95 }}
                  animate={{ scale: 3.4, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute h-44 w-44 rounded-full border-2 border-[#4df3e8] shadow-[0_0_50px_#4df3e8]"
                />
                <motion.div
                  key="bridge-shockwave-2"
                  aria-hidden="true"
                  initial={{ scale: 0.1, opacity: 0.85 }}
                  animate={{ scale: 2.8, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute h-44 w-44 rounded-full border border-[#ff4fa3] shadow-[0_0_45px_#ff4fa3]"
                />
                <motion.div
                  key="bridge-beam"
                  aria-hidden="true"
                  initial={{ scaleX: 0, opacity: 0.2 }}
                  animate={{ scaleX: [0, 1.15, 0], opacity: [0.2, 1, 0] }}
                  transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute h-[2px] w-full max-w-4xl origin-center bg-gradient-to-r from-transparent via-[#5ef7ed] to-transparent shadow-[0_0_28px_#4df3e8]"
                />
                <motion.div
                  key="bridge-core"
                  aria-hidden="true"
                  initial={{ scale: 0.3, opacity: 0 }}
                  animate={{ scale: [0.3, 1.35, 0.85], opacity: [0, 1, 0] }}
                  transition={{ duration: 0.48, ease: 'easeInOut' }}
                  className="pointer-events-none absolute h-16 w-16 rounded-full bg-white/80 blur-xl"
                />
              </>
            )}
          </AnimatePresence>

          {/* Main center kinetic stage */}
          <div className="relative z-10 flex w-full max-w-3xl flex-col items-center px-6 text-center">
            <AnimatePresence mode="wait">
              {stage === 'welcome' && (
                <motion.div
                  key="stage-welcome"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{
                    opacity: 0,
                    y: -38,
                    scale: 0.9,
                    filter: 'blur(14px)',
                    transition: { duration: 0.38, ease: [0.4, 0, 1, 1] },
                  }}
                  className="flex flex-col items-center"
                >
                  {/* Animated PS6 Logo entrance */}
                  <motion.div
                    initial={{ scale: 0.35, rotate: -28, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                    className="relative mb-8 flex h-24 w-24 items-center justify-center rounded-3xl border border-white/15 bg-white/[0.04] shadow-[0_0_60px_rgba(77,243,232,0.28)] backdrop-blur-xl"
                  >
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.8, opacity: 0.85 }}
                      animate={{ scale: 1.85, opacity: 0 }}
                      transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-3xl border border-[#4df3e8]/60"
                    />
                    <PS6Logo size={60} animated />
                  </motion.div>

                  {/* Kinetic letter-by-letter "Welcome" */}
                  <h1 className="font-display flex items-center justify-center text-5xl font-bold tracking-tight text-white sm:text-7xl">
                    {WELCOME_LETTERS.map((ch, idx) => (
                      <motion.span
                        key={idx}
                        initial={{ opacity: 0, y: 34, filter: 'blur(10px)', scale: 0.82 }}
                        animate={{ opacity: 1, y: 0, filter: 'blur(0px)', scale: 1 }}
                        transition={{
                          duration: 0.55,
                          delay: 0.14 + idx * 0.055,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="inline-block bg-gradient-to-b from-white via-[#eef6ff] to-[#9beee8] bg-clip-text text-transparent drop-shadow-[0_6px_28px_rgba(77,243,232,0.35)]"
                      >
                        {ch}
                      </motion.span>
                    ))}
                  </h1>

                  {/* Expanding prismatic underline */}
                  <motion.div
                    initial={{ scaleX: 0, opacity: 0 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={{ duration: 0.65, delay: 0.55, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-5 h-[2px] w-44 origin-center rounded-full bg-gradient-to-r from-transparent via-[#4df3e8] to-transparent"
                  />

                  {/* Signed-in user name */}
                  {cleanName && (
                    <motion.p
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.45, delay: 0.65, ease: [0.16, 1, 0.3, 1] }}
                      className="mt-4 text-base font-medium tracking-wide text-[#a8b8d4] sm:text-lg"
                    >
                      {cleanName}
                    </motion.p>
                  )}
                </motion.div>
              )}

              {stage === 'brand' && (
                <motion.div
                  key="stage-brand"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.08, filter: 'blur(12px)' }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col items-center"
                >
                  {/* "to the" reveal */}
                  <motion.span
                    initial={{ opacity: 0, y: 20, letterSpacing: '0.7em', filter: 'blur(8px)' }}
                    animate={{ opacity: 1, y: 0, letterSpacing: '0.42em', filter: 'blur(0px)' }}
                    transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                    className="font-display mb-4 text-sm font-medium uppercase text-[#b4c6e4] sm:text-base"
                  >
                    to the
                  </motion.span>

                  {/* Glowing "PS6 AI" flagship kinetic wordmark */}
                  <div className="relative flex items-center justify-center">
                    {/* Pulsing halo behind text */}
                    <motion.div
                      aria-hidden="true"
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: [0, 0.75, 0.45], scale: [0.6, 1.15, 1] }}
                      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute -inset-x-10 -inset-y-6 rounded-full bg-gradient-to-r from-[#4df3e8]/30 via-[#6e7bff]/28 to-[#ff4fa3]/32 blur-3xl"
                    />

                    <motion.div
                      initial={{ scale: 0.78, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.55, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      className="relative flex items-center gap-3 sm:gap-5"
                    >
                      <motion.div
                        initial={{ rotate: -90, scale: 0, opacity: 0 }}
                        animate={{ rotate: 0, scale: 1, opacity: 1 }}
                        transition={{
                          type: 'spring',
                          stiffness: 280,
                          damping: 20,
                          delay: 0.16,
                        }}
                        className="hidden sm:block"
                      >
                        <PS6Logo size={68} animated />
                      </motion.div>

                      <div className="relative overflow-hidden py-1">
                        <h2 className="font-display relative flex items-center text-6xl font-extrabold tracking-wider sm:text-8xl">
                          {BRAND_LETTERS.map((ch, idx) =>
                            ch === ' ' ? (
                              <span key={idx} className="inline-block w-3 sm:w-5" />
                            ) : (
                              <motion.span
                                key={idx}
                                initial={{
                                  opacity: 0,
                                  y: 42,
                                  rotateX: -55,
                                  scale: 0.7,
                                  filter: 'blur(12px)',
                                }}
                                animate={{
                                  opacity: 1,
                                  y: 0,
                                  rotateX: 0,
                                  scale: 1,
                                  filter: 'blur(0px)',
                                }}
                                transition={{
                                  duration: 0.55,
                                  delay: 0.18 + idx * 0.065,
                                  ease: [0.16, 1, 0.3, 1],
                                }}
                                className="inline-block bg-gradient-to-r from-[#5ef7ed] via-[#7aa8ff] via-60% to-[#ff5aa8] bg-clip-text text-transparent drop-shadow-[0_10px_38px_rgba(77,243,232,0.42)]"
                              >
                                {ch}
                              </motion.span>
                            )
                          )}
                        </h2>
                        <motion.span
                          aria-hidden="true"
                          initial={{ x: '-130%', opacity: 0 }}
                          animate={{ x: '230%', opacity: [0, 0.9, 0] }}
                          transition={{
                            duration: 0.95,
                            delay: 0.72,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 skew-x-[-24deg] bg-gradient-to-r from-transparent via-white/45 to-transparent blur-[2px]"
                        />
                      </div>
                    </motion.div>
                  </div>

                  {/* Shimmering flanking lines + tagline */}
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.65, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-6 flex items-center gap-4"
                  >
                    <motion.span
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.55, delay: 0.7 }}
                      className="h-px w-12 origin-right bg-gradient-to-l from-[#4df3e8]/80 to-transparent sm:w-20"
                    />
                    <span className="font-mono text-[11px] font-medium tracking-[0.34em] text-[#8ea5c8] uppercase sm:text-xs">
                      Beyond Intelligence
                    </span>
                    <motion.span
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.55, delay: 0.7 }}
                      className="h-px w-12 origin-left bg-gradient-to-r from-[#ff4fa3]/80 to-transparent sm:w-20"
                    />
                  </motion.div>

                  {/* Smooth bottom progress loader */}
                  <div className="mt-10 h-1 w-48 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 2.05, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#4df3e8] via-[#6e7bff] to-[#ff4fa3] shadow-[0_0_16px_#4df3e8]"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Subtle Skip button */}
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.65 }}
            whileHover={{ opacity: 1, scale: 1.03 }}
            transition={{ delay: 0.8 }}
            onClick={onComplete}
            className="fixed right-6 bottom-6 z-20 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-[11px] font-medium tracking-wider text-[#b7c6e0] backdrop-blur-md transition hover:border-[#4df3e8]/45 hover:text-white"
          >
            Skip →
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
