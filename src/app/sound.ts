// The sounds of the app, made on the spot with the browser's own synthesiser. There is no audio
// file: nothing to download, nothing to license, and it works offline. Every sound is short and
// quiet, and all of them can be turned off in Settings.

export type Sound = 'stamp' | 'open' | 'right' | 'caught' | 'patched' | 'poke' | 'key';

let enabled = true;
let context: AudioContext | null = null;

/** Called by the app with the student's setting. */
export function setSound(on: boolean): void {
  enabled = on;
}

function audio(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  // A page may only make sound once it has been touched. Before that, asking is an error in the console.
  const touched = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
  if (touched === false) return null;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

/** One note: a pitch that can slide, with a soft start and a fade. */
function note(ctx: AudioContext, at: number, from: number, to: number, length: number, volume: number, shape: OscillatorType = 'sine'): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = shape;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

/** A breath of noise through a moving filter: paper, or a thud. */
function hiss(ctx: AudioContext, at: number, length: number, volume: number, from: number, to: number): void {
  const frames = Math.ceil(ctx.sampleRate * length);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + length * 0.2);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(at);
}

const SCORES: Record<Sound, (ctx: AudioContext, at: number) => void> = {
  // Wax pressed onto paper: a low thud and a short crackle.
  stamp: (ctx, at) => {
    note(ctx, at, 150, 55, 0.16, 0.22);
    hiss(ctx, at, 0.07, 0.07, 900, 300);
  },
  // The flap lifting.
  open: (ctx, at) => hiss(ctx, at, 0.28, 0.06, 500, 2600),
  right: (ctx, at) => {
    note(ctx, at, 660, 660, 0.12, 0.1, 'triangle');
    note(ctx, at + 0.09, 880, 880, 0.2, 0.1, 'triangle');
  },
  // "Got you": two notes going down, with a wink at the end.
  caught: (ctx, at) => {
    note(ctx, at, 520, 520, 0.11, 0.1, 'triangle');
    note(ctx, at + 0.1, 390, 390, 0.14, 0.1, 'triangle');
    note(ctx, at + 0.26, 780, 900, 0.09, 0.06);
  },
  // The cross becomes a tick.
  patched: (ctx, at) => {
    [523, 659, 784, 1047].forEach((pitch, i) => note(ctx, at + i * 0.085, pitch, pitch, i === 3 ? 0.42 : 0.14, 0.1, 'triangle'));
  },
  poke: (ctx, at) => note(ctx, at, 420, 640, 0.08, 0.07),
  key: (ctx, at) => note(ctx, at, 300, 260, 0.035, 0.03, 'triangle'),
};

export function play(sound: Sound, delayMs = 0): void {
  const ctx = audio();
  if (!ctx) return;
  try {
    SCORES[sound](ctx, ctx.currentTime + delayMs / 1000);
  } catch {
    // A sound that cannot be made is not worth an error.
  }
}
