import React, { useEffect } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';

/**
 * Subtle GPU-composited interactive cursor spotlight + architectural grid + drifting aurora orbs.
 */
export const SpotlightBackdrop: React.FC = () => {
  const rawX = useMotionValue(-600);
  const rawY = useMotionValue(-600);
  const smoothX = useSpring(rawX, { stiffness: 120, damping: 28, mass: 0.4 });
  const smoothY = useSpring(rawY, { stiffness: 120, damping: 28, mass: 0.4 });

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      rawX.set(e.clientX);
      rawY.set(e.clientY);
    };
    const handleLeave = () => {
      rawX.set(-600);
      rawY.set(-600);
    };
    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerleave', handleLeave, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerleave', handleLeave);
    };
  }, [rawX, rawY]);

  const spotlightBg = useMotionTemplate`radial-gradient(560px circle at ${smoothX}px ${smoothY}px, rgba(84, 247, 236, 0.085), rgba(92, 168, 255, 0.045) 36%, transparent 72%)`;

  return (
    <div className="ambient-bg" aria-hidden="true">
      {/* Subtle architectural dot matrix */}
      <div className="ambient-grid" />

      {/* Drifting aurora orbs */}
      <div className="ambient-orb orb-pink" />
      <div className="ambient-orb orb-cyan" />
      <div className="ambient-orb orb-violet" />

      {/* Live cursor-following glow */}
      <motion.div
        className="pointer-events-none absolute inset-0"
        style={{ background: spotlightBg }}
      />
    </div>
  );
};
