import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { PS6Logo } from './PS6Logo';
import {
  friendlyAuthError,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
} from '../lib/firebase';
import { playSuccessChime } from '../lib/sound';

interface LoginModalProps {
  open: boolean;
  canDismiss?: boolean;
  onClose: () => void;
  onSuccess: (label: string, userName?: string) => void;
}

const modalSequenceContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      delayChildren: 0.14,
      staggerChildren: 0.055,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      staggerChildren: 0.02,
      staggerDirection: -1,
    },
  },
};

const modalSequenceItem = {
  hidden: { opacity: 0, y: 14, filter: 'blur(5px)' },
  visible: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.36, ease: [0.16, 1, 0.3, 1] as const },
  },
  exit: {
    opacity: 0,
    y: -8,
    filter: 'blur(4px)',
    transition: { duration: 0.18, ease: [0.4, 0, 1, 1] as const },
  },
};

const GoogleIcon: React.FC = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.08H12Z"
    />
    <path
      fill="#34A853"
      d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.91.61-2.08.98-3.47.98-2.67 0-4.94-1.8-5.75-4.23H2.84v2.65A10.24 10.24 0 0 0 12 22Z"
    />
    <path
      fill="#4A90E2"
      d="M6.25 13.72A6.15 6.15 0 0 1 5.93 12c0-.6.11-1.18.32-1.72V7.63H2.84A10.24 10.24 0 0 0 1.76 12c0 1.65.4 3.21 1.08 4.37l3.41-2.65Z"
    />
    <path
      fill="#FBBC05"
      d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2 8.01 2 4.55 4.29 2.84 7.63l3.41 2.65C7.06 7.85 9.33 6.05 12 6.05Z"
    />
  </svg>
);

const PARTICLES = [
  { left: '12%', top: '18%', size: 4, delay: 0, dur: 5.5 },
  { left: '84%', top: '22%', size: 5, delay: 0.8, dur: 6.4 },
  { left: '22%', top: '76%', size: 3.5, delay: 1.2, dur: 5.8 },
  { left: '78%', top: '72%', size: 4.5, delay: 0.4, dur: 6.8 },
  { left: '50%', top: '10%', size: 3, delay: 1.6, dur: 5.2 },
  { left: '90%', top: '52%', size: 3.5, delay: 1.1, dur: 6.1 },
];

export const LoginModal: React.FC<LoginModalProps> = ({
  open,
  canDismiss = true,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState<'google' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGoogle = async () => {
    if (loading) return;
    setError(null);
    setLoading('google');
    try {
      const user = await loginWithGoogle();
      const displayName = user.displayName || user.email?.split('@')[0] || 'Creator';
      playSuccessChime();
      onSuccess(`Welcome back, ${displayName}!`, displayName);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError(null);
    setLoading('email');
    try {
      if (mode === 'login') {
        const user = await loginWithEmail(email, password);
        const displayName = user.displayName || user.email?.split('@')[0] || 'Creator';
        playSuccessChime();
        onSuccess(`Signed in as ${displayName}.`, displayName);
      } else {
        const user = await registerWithEmail(name, email, password);
        const displayName = user.displayName || name.trim() || user.email?.split('@')[0] || 'Creator';
        playSuccessChime();
        onSuccess(`Account created! Welcome, ${displayName}.`, displayName);
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="ps6-login-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          onClick={() => {
            if (canDismiss && !loading) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#03040a]/85 p-4 backdrop-blur-xl"
        >
          {/* Floating luminous aura particles */}
          <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
            <motion.div
              animate={{ scale: [1, 1.15, 1], x: [0, 30, 0], y: [0, -25, 0] }}
              transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -top-32 -left-24 h-96 w-96 rounded-full bg-[#4df3e8]/18 blur-[120px]"
            />
            <motion.div
              animate={{ scale: [1.05, 0.92, 1.05], x: [0, -35, 0], y: [0, 28, 0] }}
              transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -right-24 -bottom-32 h-96 w-96 rounded-full bg-[#ff4fa3]/18 blur-[120px]"
            />
            {PARTICLES.map((p, i) => (
              <motion.span
                key={i}
                style={{ left: p.left, top: p.top, width: p.size, height: p.size }}
                animate={{
                  y: [0, -24, 0],
                  opacity: [0.2, 0.85, 0.2],
                  scale: [0.8, 1.3, 0.8],
                }}
                transition={{
                  duration: p.dur,
                  delay: p.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute rounded-full bg-gradient-to-br from-[#54f7ec] to-[#ff6bb5] shadow-[0_0_12px_#54f7ec]"
              />
            ))}
          </div>

          {/* Rotating prismatic border frame */}
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 34, rotateX: 8, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.92, y: -24, filter: 'blur(10px)' }}
            transition={{ type: 'spring', stiffness: 290, damping: 25 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[430px] rounded-[26px] p-[1.5px] shadow-[0_32px_100px_rgba(0,0,0,0.85)]"
            style={{
              background:
                'conic-gradient(from var(--beam-angle), rgba(77,243,232,0.55), rgba(82,155,255,0.28), rgba(155,118,255,0.45), rgba(255,79,163,0.6), rgba(77,243,232,0.55))',
              animation: 'beam-spin 7s linear infinite',
            }}
          >
            <motion.div
              variants={modalSequenceContainer}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="relative overflow-hidden rounded-[24.5px] bg-[#080b16]/96 p-7 backdrop-blur-2xl sm:p-8"
            >
              {/* Top subtle glow reflection */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 -top-24 h-44 bg-gradient-to-b from-[#4df3e8]/14 via-[#529bff]/8 to-transparent blur-2xl"
              />

              {canDismiss && (
                <motion.button
                  type="button"
                  variants={modalSequenceItem}
                  whileHover={{ scale: 1.06, rotate: 90 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  onClick={onClose}
                  disabled={Boolean(loading)}
                  aria-label="Close login modal"
                  className="absolute top-4 right-4 z-10 grid h-8 w-8 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-[#8d99b3] transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </motion.button>
              )}

              {/* Animated orbital logo header */}
              <motion.div
                variants={modalSequenceItem}
                className="relative mb-5 flex flex-col items-center text-center"
              >
                <div className="relative mb-4 grid h-20 w-20 place-items-center">
                  <div className="welcome-orbit-a !inset-[-8px]" aria-hidden="true" />
                  <div className="welcome-orbit-b !inset-[-16px]" aria-hidden="true" />
                  <motion.div
                    initial={{ rotate: -24, scale: 0.55, opacity: 0 }}
                    animate={{ rotate: 0, scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 17, delay: 0.14 }}
                  >
                    <PS6Logo size={58} animated />
                  </motion.div>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={mode}
                    initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <h2 className="ps6-gradient-title font-display m-0 text-2xl font-bold tracking-tight">
                      {mode === 'login' ? 'Welcome to PS6 AI' : 'Create PS6 Account'}
                    </h2>
                    <p className="m-0 mt-1 text-xs text-[#8b96b0]">
                      {mode === 'login'
                        ? 'Sync your chats securely across devices with real cloud history.'
                        : 'Unlock cloud-synced conversations across all your studios.'}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              {/* Sliding spring tab switcher */}
              <motion.div
                variants={modalSequenceItem}
                className="relative mb-5 grid grid-cols-2 rounded-xl border border-white/10 bg-[#04060e]/85 p-1"
              >
                {(['login', 'signup'] as const).map((tab) => {
                  const active = mode === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setMode(tab);
                        setError(null);
                      }}
                      className={`relative z-10 rounded-lg py-2 text-xs font-semibold transition-colors ${
                        active ? 'text-white' : 'text-[#7e8aa6] hover:text-[#cbd5e8]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="ps6-auth-tab"
                          transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                          className="absolute inset-0 -z-10 rounded-lg border border-[#4df3e8]/30 bg-gradient-to-r from-[#4df3e8]/18 via-[#529bff]/16 to-[#ff4fa3]/16 shadow-[0_4px_14px_rgba(0,0,0,0.4)]"
                        />
                      )}
                      {tab === 'login' ? 'Sign In' : 'Sign Up'}
                    </button>
                  );
                })}
              </motion.div>

              {/* Google OAuth button */}
              <motion.button
                type="button"
                variants={modalSequenceItem}
                whileHover={{ y: -1.5, scale: 1.01 }}
                whileTap={{ scale: 0.985 }}
                disabled={Boolean(loading)}
                onClick={() => void handleGoogle()}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:border-[#4df3e8]/45 hover:bg-white/[0.11] disabled:opacity-60"
              >
                {loading === 'google' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#4df3e8]" />
                ) : (
                  <GoogleIcon />
                )}
                <span>{loading === 'google' ? 'Connecting Google…' : 'Continue with Google'}</span>
              </motion.button>

              <motion.div
                variants={modalSequenceItem}
                className="my-4 flex items-center gap-3 text-[10px] font-semibold tracking-widest text-[#5d6882]"
              >
                <span className="h-px flex-1 bg-white/10" />
                <span>OR WITH EMAIL</span>
                <span className="h-px flex-1 bg-white/10" />
              </motion.div>

              {/* Animated Error Banner */}
              <AnimatePresence mode="wait">
                {error && (
                  <motion.div
                    key={error}
                    initial={{ opacity: 0, y: -6, x: -4 }}
                    animate={{ opacity: 1, y: 0, x: [0, -5, 5, -3, 3, 0] }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.32 }}
                    className="mb-3.5 rounded-xl border border-[#ff5c8a]/40 bg-[#321321]/90 px-3 py-2 text-[11px] leading-relaxed text-[#ffc4d6]"
                  >
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Email / Password Form */}
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <AnimatePresence initial={false}>
                  {mode === 'signup' && (
                    <motion.div
                      key="name-field"
                      initial={{ opacity: 0, height: 0, y: -6 }}
                      animate={{ opacity: 1, height: 'auto', y: 0 }}
                      exit={{ opacity: 0, height: 0, y: -6 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden"
                    >
                      <label className="mb-1 block text-[11px] font-medium text-[#9fb0cc]">
                        Full Name
                      </label>
                      <div className="relative flex items-center">
                        <UserIcon className="pointer-events-none absolute left-3 h-4 w-4 text-[#63708d]" />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Zain Ali"
                          autoComplete="name"
                          className="w-full rounded-xl border border-white/10 bg-[#050812]/90 py-2.5 pr-3 pl-9 text-xs text-white placeholder-[#56617a] outline-none transition focus:border-[#4df3e8]/60 focus:shadow-[0_0_0_3px_rgba(77,243,232,0.12)]"
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.div variants={modalSequenceItem}>
                  <label className="mb-1 block text-[11px] font-medium text-[#9fb0cc]">
                    Email Address
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="pointer-events-none absolute left-3 h-4 w-4 text-[#63708d]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      className="w-full rounded-xl border border-white/10 bg-[#050812]/90 py-2.5 pr-3 pl-9 text-xs text-white placeholder-[#56617a] outline-none transition focus:border-[#4df3e8]/60 focus:shadow-[0_0_0_3px_rgba(77,243,232,0.12)]"
                    />
                  </div>
                </motion.div>

                <motion.div variants={modalSequenceItem}>
                  <label className="mb-1 block text-[11px] font-medium text-[#9fb0cc]">
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="pointer-events-none absolute left-3 h-4 w-4 text-[#63708d]" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      className="w-full rounded-xl border border-white/10 bg-[#050812]/90 py-2.5 pr-10 pl-9 text-xs text-white placeholder-[#56617a] outline-none transition focus:border-[#4df3e8]/60 focus:shadow-[0_0_0_3px_rgba(77,243,232,0.12)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 grid h-6 w-6 place-items-center rounded-md text-[#7885a2] hover:bg-white/10 hover:text-white"
                    >
                      {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </motion.div>

                <motion.button
                  type="submit"
                  variants={modalSequenceItem}
                  whileHover={{ y: -1.5, scale: 1.01 }}
                  whileTap={{ scale: 0.985 }}
                  disabled={Boolean(loading)}
                  className="btn primary relative mt-1 flex w-full items-center justify-center gap-2 overflow-hidden !rounded-xl !py-2.5 !text-xs"
                >
                  <motion.span
                    aria-hidden="true"
                    initial={{ x: '-120%' }}
                    animate={{ x: '220%' }}
                    transition={{
                      duration: 2.2,
                      repeat: Infinity,
                      repeatDelay: 2.4,
                      ease: 'easeInOut',
                    }}
                    className="pointer-events-none absolute inset-y-0 w-1/3 skew-x-[-20deg] bg-gradient-to-r from-transparent via-white/30 to-transparent"
                  />
                  {loading === 'email' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{mode === 'login' ? 'Signing in…' : 'Creating account…'}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{mode === 'login' ? 'Sign In to PS6 AI' : 'Create Free Account'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </motion.button>
              </form>

              <motion.div
                variants={modalSequenceItem}
                className="mt-4 flex items-center justify-between gap-2 border-t border-white/8 pt-3.5 text-[10px] text-[#707d99]"
              >
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#4df3e8]" />
                  Secured by Firebase Auth
                </span>
                {canDismiss && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="font-semibold text-[#9fc1e0] underline-offset-2 hover:text-white hover:underline"
                  >
                    Continue as Guest
                  </button>
                )}
              </motion.div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
