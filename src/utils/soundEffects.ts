// Subtle, tactile Web Audio API sound effects for review micro-interactions
// Zero external asset downloads, respects user mute preference.

const SFX_MUTED_KEY = 'nativeflow_sfx_muted';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }

  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // ignore autoplay restriction
    });
  }

  return sharedAudioCtx;
}

export function isSfxMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(SFX_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SFX_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}

function playTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
  }
): void {
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(opts.freq, opts.startTime);
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(opts.endFreq, opts.startTime + opts.duration);
  }

  gainNode.gain.setValueAtTime(0.0001, opts.startTime);
  gainNode.gain.linearRampToValueAtTime(opts.gain, opts.startTime + 0.012);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.02);
}

/**
 * Crisp wooden tap when clicking a word tile in or out of a sentence slot.
 */
export function playTileTapSound(removing = false): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playTone(ctx, {
    freq: removing ? 480 : 540,
    endFreq: removing ? 360 : 690,
    startTime: now,
    duration: 0.055,
    gain: 0.055,
    type: 'triangle',
  });
}

/**
 * Bright ascending chord chime on correct answer; rises gently with combo streak.
 */
export function playCorrectSound(combo = 1): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Subtle semitone lift as combo climbs (capped at +4 semitones)
  const liftSemitones = Math.min(Math.max(combo - 1, 0), 4);
  const multiplier = Math.pow(2, liftSemitones / 12);

  const notes = combo >= 3 ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
  notes.forEach((baseFreq, idx) => {
    playTone(ctx, {
      freq: baseFreq * multiplier,
      startTime: now + idx * 0.065,
      duration: idx === notes.length - 1 ? 0.24 : 0.14,
      gain: idx === notes.length - 1 ? 0.11 : 0.085,
      type: 'sine',
    });
  });
}

/**
 * Warm, non-harsh gentle thud on a wrong attempt so users stay encouraged to retry.
 */
export function playWrongSound(): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playTone(ctx, {
    freq: 265,
    endFreq: 215,
    startTime: now,
    duration: 0.13,
    gain: 0.085,
    type: 'triangle',
  });
  playTone(ctx, {
    freq: 215,
    endFreq: 185,
    startTime: now + 0.11,
    duration: 0.16,
    gain: 0.075,
    type: 'triangle',
  });
}

/**
 * Warm celebratory arpeggio when completing a 3-card micro-session batch.
 */
export function playBatchCompleteSound(): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const arpeggio = [523.25, 659.25, 783.99, 1046.5];
  arpeggio.forEach((freq, idx) => {
    playTone(ctx, {
      freq,
      startTime: now + idx * 0.085,
      duration: idx === arpeggio.length - 1 ? 0.4 : 0.18,
      gain: idx === arpeggio.length - 1 ? 0.12 : 0.09,
      type: 'sine',
    });
  });
}
