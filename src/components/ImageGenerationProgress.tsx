import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useSpring } from 'motion/react';
import { Check } from 'lucide-react';

export type GenerationPhase =
  | 'submitting'
  | 'queued'
  | 'rendering'
  | 'finalizing'
  | 'reconnecting';

interface ImageGenerationProgressProps {
  progress: number;
  phase: GenerationPhase;
  stageText: string;
  elapsedSec: number;
  pollCount: number;
  modelName: string;
  ratio: string;
  isProxyLoading?: boolean;
}

const STEPS: Array<{ key: 'submitting' | 'queued' | 'rendering' | 'finalizing'; label: string }> = [
  { key: 'submitting', label: 'Submit' },
  { key: 'queued', label: 'Queue' },
  { key: 'rendering', label: 'Render' },
  { key: 'finalizing', label: 'Finalize' },
];

function phaseToStepIndex(phase: GenerationPhase): number {
  switch (phase) {
    case 'submitting':
      return 0;
    case 'queued':
      return 1;
    case 'rendering':
    case 'reconnecting':
      return 2;
    case 'finalizing':
      return 3;
  }
}

export const ImageGenerationProgress: React.FC<ImageGenerationProgressProps> = ({
  progress,
  phase,
  stageText,
  elapsedSec,
  pollCount,
  modelName,
  ratio,
  isProxyLoading = false,
}) => {
  const clamped = Math.max(4, Math.min(100, progress));
  const springProgress = useSpring(clamped, {
    stiffness: 95,
    damping: 22,
    mass: 0.75,
  });
  const [displayPct, setDisplayPct] = useState(Math.round(clamped));

  useEffect(() => {
    springProgress.set(clamped);
  }, [clamped, springProgress]);

  useEffect(() => {
    const unsubscribe = springProgress.on('change', (latest) => {
      setDisplayPct(Math.max(0, Math.min(100, Math.round(latest))));
    });
    return unsubscribe;
  }, [springProgress]);

  const activeIndex = isProxyLoading ? 3 : phaseToStepIndex(phase);
  const isReconnecting = phase === 'reconnecting' && !isProxyLoading;
  const shortModel = modelName.split('/').pop() || modelName;

  return (
    <div className="w-full max-w-md space-y-3.5 text-left">
      {/* Header row: status + live animated percentage */}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <motion.span
              key={`pulse-${pollCount}-${phase}`}
              initial={{ scale: 1.55, opacity: 1 }}
              animate={{ scale: 1, opacity: 0.85 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                isReconnecting
                  ? 'bg-[#f5b963] shadow-[0_0_10px_#f5b963]'
                  : 'bg-[#38d9d2] shadow-[0_0_10px_#38d9d2]'
              }`}
              aria-hidden="true"
            />
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9adfe5]">
              {isProxyLoading
                ? 'Finalizing preview'
                : isReconnecting
                  ? 'Reconnecting'
                  : 'XKiro Live Poll'}
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.p
              key={stageText}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="m-0 mt-1 truncate text-xs text-[#d6edf2]"
              title={stageText}
            >
              {stageText}
            </motion.p>
          </AnimatePresence>
        </div>

        <div className="shrink-0 text-right font-mono tabular-nums">
          <span className="bg-gradient-to-r from-[#7ef5ee] via-[#b7c7ff] to-[#ff85bf] bg-clip-text text-xl font-extrabold leading-none text-transparent">
            {displayPct}%
          </span>
        </div>
      </div>

      {/* Main Framer Motion Progress Track */}
      <div
        role="progressbar"
        aria-label="Image generation progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={displayPct}
        aria-valuetext={`${displayPct}% — ${stageText}`}
        className="relative h-3 w-full overflow-hidden rounded-full border border-white/15 bg-[#08111c]/90 p-[2px] shadow-[inset_0_1px_4px_rgba(0,0,0,0.65)]"
      >
        {/* Subtle tick grid behind the fill */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, transparent, transparent 19%, rgba(255,255,255,0.22) 19%, rgba(255,255,255,0.22) 20%)',
          }}
        />

        {/* Animated gradient fill bar */}
        <motion.div
          className="relative h-full overflow-hidden rounded-full"
          initial={{ width: '4%' }}
          animate={{ width: `${clamped}%` }}
          transition={{
            type: 'spring',
            stiffness: 95,
            damping: 22,
            mass: 0.75,
          }}
          style={{
            background: isReconnecting
              ? 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 55%, #ff6b9f 100%)'
              : 'linear-gradient(90deg, #25c5be 0%, #5ce1e6 36%, #8f9bff 68%, #ff4fa3 100%)',
            boxShadow: isReconnecting
              ? '0 0 16px rgba(245, 185, 99, 0.55)'
              : '0 0 18px rgba(56, 217, 210, 0.5), 0 0 28px rgba(255, 79, 163, 0.28)',
          }}
        >
          {/* Top specular highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[45%] rounded-full bg-gradient-to-b from-white/45 to-transparent"
          />

          {/* Continuous GPU shimmer sweep */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/55 to-transparent"
            initial={{ x: '-120%' }}
            animate={{ x: '260%' }}
            transition={{
              repeat: Infinity,
              duration: 1.55,
              repeatDelay: 0.35,
              ease: 'easeInOut',
            }}
          />

          {/* Leading-edge bright spark */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-0 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_#fff,0_0_18px_#ff78bc]"
            animate={{ opacity: [0.7, 1, 0.7], scale: [0.88, 1.12, 0.88] }}
            transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
          />
        </motion.div>
      </div>

      {/* 4-Step Pipeline Indicator */}
      <div className="grid grid-cols-4 gap-1.5 pt-0.5">
        {STEPS.map((step, idx) => {
          const completed = idx < activeIndex || displayPct >= 100;
          const active = idx === activeIndex && displayPct < 100;
          return (
            <div key={step.key} className="flex flex-col items-center gap-1">
              <div className="flex w-full items-center gap-1">
                <div
                  className={`h-[2px] flex-1 rounded-full transition-colors duration-300 ${
                    idx === 0
                      ? 'bg-transparent'
                      : idx <= activeIndex
                        ? 'bg-gradient-to-r from-[#38d9d2] to-[#ff65a3]'
                        : 'bg-white/10'
                  }`}
                />
                <motion.span
                  animate={
                    active
                      ? { scale: [1, 1.18, 1] }
                      : { scale: 1 }
                  }
                  transition={
                    active
                      ? { repeat: Infinity, duration: 1.4, ease: 'easeInOut' }
                      : { duration: 0.2 }
                  }
                  className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[9px] font-bold transition-colors duration-300 ${
                    completed
                      ? 'border-[#38d9d2] bg-[#15454b] text-[#7ef5ee]'
                      : active
                        ? 'border-[#ff65a3] bg-[#3b1c36] text-white shadow-[0_0_10px_rgba(255,101,163,0.55)]'
                        : 'border-white/15 bg-white/5 text-white/35'
                  }`}
                >
                  {completed ? <Check className="h-2.5 w-2.5 stroke-[3]" /> : idx + 1}
                </motion.span>
                <div
                  className={`h-[2px] flex-1 rounded-full transition-colors duration-300 ${
                    idx === STEPS.length - 1
                      ? 'bg-transparent'
                      : idx < activeIndex
                        ? 'bg-gradient-to-r from-[#38d9d2] to-[#ff65a3]'
                        : 'bg-white/10'
                  }`}
                />
              </div>
              <span
                className={`text-[9px] font-semibold tracking-wide transition-colors duration-200 ${
                  completed
                    ? 'text-[#8fe8e4]'
                    : active
                      ? 'text-white'
                      : 'text-[#6e8a96]'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Metadata footer */}
      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 pt-0.5 font-mono text-[10px] tabular-nums text-[#8fb2be]">
        <span>{elapsedSec}s elapsed</span>
        <span className="text-white/25">·</span>
        <span>{shortModel}</span>
        <span className="text-white/25">·</span>
        <span>{ratio}</span>
        {pollCount > 0 && !isProxyLoading && (
          <>
            <span className="text-white/25">·</span>
            <span>check #{pollCount}</span>
          </>
        )}
      </div>
    </div>
  );
};
