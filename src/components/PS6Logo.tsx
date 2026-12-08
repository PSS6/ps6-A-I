import React, { useId } from 'react';
import { motion } from 'motion/react';

interface PS6LogoProps {
  size?: number;
  animated?: boolean;
  className?: string;
}

/**
 * Sculpted luminous "P" monogram for PS6 AI with an integrated
 * 4-point concave AI star spark nested inside the bowl of the P.
 */
export const PS6Logo: React.FC<PS6LogoProps> = ({
  size = 40,
  animated = true,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `ps6-bg-${uid}`;
  const borderId = `ps6-border-${uid}`;
  const pGradId = `ps6-pgrad-${uid}`;
  const pSheenId = `ps6-psheen-${uid}`;
  const starGradId = `ps6-star-${uid}`;
  const glowId = `ps6-glow-${uid}`;
  const ambientId = `ps6-ambient-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`block shrink-0 select-none ${className}`}
      role="img"
      aria-label="PS6 AI logo"
    >
      <defs>
        {/* Deep obsidian-indigo glass tile background */}
        <radialGradient id={bgId} cx="30%" cy="22%" r="85%">
          <stop offset="0%" stopColor="#1b2342" />
          <stop offset="52%" stopColor="#0f1328" />
          <stop offset="100%" stopColor="#070914" />
        </radialGradient>

        {/* Soft internal aura bloom behind the P */}
        <radialGradient id={ambientId} cx="52%" cy="42%" r="48%">
          <stop offset="0%" stopColor="#58b4ff" stopOpacity="0.34" />
          <stop offset="48%" stopColor="#9b7cff" stopOpacity="0.16" />
          <stop offset="78%" stopColor="#ff4fa3" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#070914" stopOpacity="0" />
        </radialGradient>

        {/* Luminous prismatic outer rim */}
        <linearGradient id={borderId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4df3e8" stopOpacity="0.9" />
          <stop offset="38%" stopColor="#5ca8ff" stopOpacity="0.65" />
          <stop offset="72%" stopColor="#a77dff" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#ff4fa3" stopOpacity="0.92" />
        </linearGradient>

        {/* Primary flagship gradient for the sculpted "P" ribbon */}
        <linearGradient id={pGradId} x1="16" y1="10" x2="50" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#54f7ec" />
          <stop offset="32%" stopColor="#4da3ff" />
          <stop offset="68%" stopColor="#9b76ff" />
          <stop offset="100%" stopColor="#ff4fa3" />
        </linearGradient>

        {/* Specular upper edge highlight on the "P" */}
        <linearGradient id={pSheenId} x1="18" y1="12" x2="40" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="55%" stopColor="#c4f3ff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>

        {/* Luminous star-spark gradient */}
        <linearGradient id={starGradId} x1="27" y1="19" x2="43" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#b8f8ff" />
          <stop offset="80%" stopColor="#c4b5ff" />
          <stop offset="100%" stopColor="#ff9bd0" />
        </linearGradient>

        {/* Soft glow filter for the star & P energy */}
        <filter id={glowId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="2.1" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Rounded glass squircle container */}
      <rect x="1.5" y="1.5" width="61" height="61" rx="18" fill={`url(#${bgId})`} />
      <rect x="1.5" y="1.5" width="61" height="61" rx="18" fill={`url(#${ambientId})`} />

      {/* Top subtle glass reflection arc */}
      <path
        d="M12 4.5H52C56.2 4.5 59.5 7.8 59.5 12V16C50 10.5 34 8.5 14 13.5C9.8 14.5 6.8 16 4.5 17.5V12C4.5 7.8 7.8 4.5 12 4.5Z"
        fill="white"
        fillOpacity="0.06"
      />

      {/* Sculpted continuous "P" ribbon monogram */}
      <path
        d="M21 49.5V20.5C21 16.3579 24.3579 13 28.5 13H35.5C43.5081 13 49.5 18.7 49.5 26.4C49.5 34.1 43.5081 39.8 35.5 39.8H29.5"
        stroke={`url(#${pGradId})`}
        strokeWidth="6.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter={`url(#${glowId})`}
      />

      {/* Inner bright specular ridge along the top curve of the P */}
      <path
        d="M21 44V20.5C21 16.3579 24.3579 13 28.5 13H35.5C40.8 13 45.1 15.6 47.4 19.6"
        stroke={`url(#${pSheenId})`}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Glowing 4-point concave AI star nested inside the bowl of the P */}
      <motion.g
        style={{ transformOrigin: '35.2px 26.4px' }}
        animate={
          animated
            ? {
                scale: [0.94, 1.09, 0.94],
                rotate: [0, 8, 0, -6, 0],
                opacity: [0.92, 1, 0.92],
              }
            : undefined
        }
        transition={
          animated
            ? {
                duration: 4.2,
                repeat: Infinity,
                ease: 'easeInOut',
              }
            : undefined
        }
        filter={`url(#${glowId})`}
      >
        <path
          d="M35.2 18.2C35.8 22.9 38.7 25.8 43.4 26.4C38.7 27 35.8 29.9 35.2 34.6C34.6 29.9 31.7 27 27 26.4C31.7 25.8 34.6 22.9 35.2 18.2Z"
          fill={`url(#${starGradId})`}
        />
      </motion.g>

      {/* Secondary micro satellite spark on bottom-right for depth */}
      <motion.path
        d="M46.5 43.5C46.85 45.65 48.05 46.85 50.2 47.2C48.05 47.55 46.85 48.75 46.5 50.9C46.15 48.75 44.95 47.55 42.8 47.2C44.95 46.85 46.15 45.65 46.5 43.5Z"
        fill="#7ef7f0"
        style={{ transformOrigin: '46.5px 47.2px' }}
        animate={
          animated
            ? {
                scale: [0.78, 1.15, 0.78],
                opacity: [0.55, 0.98, 0.55],
              }
            : undefined
        }
        transition={
          animated
            ? {
                duration: 3.1,
                delay: 0.7,
                repeat: Infinity,
                ease: 'easeInOut',
              }
            : undefined
        }
      />

      {/* Crisp prismatic glass border */}
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="18"
        stroke={`url(#${borderId})`}
        strokeWidth="1.5"
      />
    </svg>
  );
};
