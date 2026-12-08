/**
 * Tactile Web Audio API UI Sound Engine for PS6 AI.
 * Synthesizes crisp zero-latency mechanical sounds with no external audio files:
 *  - Hover over option -> soft sharp "tik"
 *  - Click / select option -> crisp deeper "takk"
 *  - Login success -> subtle harmonic chime
 *  - Delete item -> soft muted pop
 */

const SOUND_STORAGE_KEY = 'ps6_ui_sound_enabled';

let audioCtx: AudioContext | null = null;
let lastTikAt = 0;
let lastTakkAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {
      // Browser waits for first user gesture before unlocking audio
    });
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

/** Crisp, delicate "tik" sound on mouse hover over any interactive option. */
export function playHoverTik(): void {
  if (!isSoundEnabled()) return;
  const nowMs = performance.now();
  if (nowMs - lastTikAt < 52) return;
  lastTikAt = nowMs;

  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;

  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2600, t);
    filter.Q.setValueAtTime(2.2, t);

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2750, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.018);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.055, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    osc.stop(t + 0.026);
  } catch {
    // ignore audio scheduling errors
  }
}

/** Tactile, crisp deeper "takk" switch sound on clicking / selecting an option. */
export function playSelectTakk(): void {
  if (!isSoundEnabled()) return;
  const nowMs = performance.now();
  if (nowMs - lastTakkAt < 45) return;
  lastTakkAt = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().then(() => scheduleTakk(ctx)).catch(() => {});
    return;
  }
  scheduleTakk(ctx);
}

function scheduleTakk(ctx: AudioContext): void {
  try {
    const t = ctx.currentTime;

    // Layer 1: Low crisp mechanical body ("takk" thock)
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(540, t);
    body.frequency.exponentialRampToValueAtTime(145, t + 0.042);

    bodyGain.gain.setValueAtTime(0.0001, t);
    bodyGain.gain.linearRampToValueAtTime(0.11, t + 0.0025);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);

    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(t);
    body.stop(t + 0.052);

    // Layer 2: Short high transient snap
    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(1950, t);
    snap.frequency.exponentialRampToValueAtTime(680, t + 0.012);

    snapGain.gain.setValueAtTime(0.0001, t);
    snapGain.gain.linearRampToValueAtTime(0.032, t + 0.0015);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);

    snap.connect(snapGain);
    snapGain.connect(ctx.destination);
    snap.start(t);
    snap.stop(t + 0.018);
  } catch {
    // ignore
  }
}

/** Subtle glass chime played on successful sign-in. */
export function playSuccessChime(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const t = ctx.currentTime;
    const notes = [587.33, 880, 1174.66]; // D5 - A5 - D6
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.065);
      gain.gain.setValueAtTime(0.0001, t + i * 0.065);
      gain.gain.linearRampToValueAtTime(0.045, t + i * 0.065 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.065 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.065);
      osc.stop(t + i * 0.065 + 0.3);
    });
  } catch {
    // ignore
  }
}

/** Cinematic rising chord shimmer played when "to the PS6 AI" reveals after Welcome. */
export function playBrandRevealChime(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const t = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880, 1318.51]; // A major shimmer chord
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      const start = t + i * 0.055;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(i === 4 ? 0.036 : 0.028, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  } catch {
    // ignore
  }
}

/** Soft low muted pop on delete actions. */
export function playDeletePop(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.075);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.08, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.09);
  } catch {
    // ignore
  }
}

const INTERACTIVE_SELECTOR =
  'button:not(:disabled), a[href], select:not(:disabled), [role="button"], .nav, .ps6-suggest-card, .history-item';

/**
 * Attaches global delegated hover ("tik") & click/select ("takk") sound listeners.
 * Returns a cleanup function for React useEffect.
 */
export function attachGlobalUiSounds(): () => void {
  if (typeof document === 'undefined') return () => {};
  let lastHovered: Element | null = null;

  const unlock = () => {
    getAudioContext();
  };

  const onPointerOver = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const target = e.target as Element | null;
    const interactive = target?.closest(INTERACTIVE_SELECTOR) || null;
    if (interactive && interactive !== lastHovered) {
      lastHovered = interactive;
      playHoverTik();
    } else if (!interactive) {
      lastHovered = null;
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    unlock();
    const target = e.target as Element | null;
    const interactive = target?.closest(INTERACTIVE_SELECTOR);
    if (interactive) {
      playSelectTakk();
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const active = document.activeElement;
      if (active && active.matches('button:not(:disabled), [role="button"]')) {
        playSelectTakk();
      }
    }
  };

  document.addEventListener('pointerover', onPointerOver, { passive: true });
  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('keydown', onKeyDown, { passive: true });

  return () => {
    document.removeEventListener('pointerover', onPointerOver);
    document.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('keydown', onKeyDown);
  };
}
