import { useEffect, useMemo, useRef, useState } from 'react';
import { families } from '../packs/index';
import { play } from './sound';

// Erra, the mascot: a red × that turns into a green ✓ when a bug is patched.
// It is drawn and animated in code so it looks the same everywhere and every app state
// can have its own pose.

export type ErraShape = 'x' | 'check';
/** `draw`: Erra draws itself, stroke by stroke. `point`: it points at what is below it. */
/** `stamp`: it brings a stamp down, once, on the envelope beside it. */
/** `sleep`: eyes shut and a few z's, until someone pokes it. */
export type ErraPose = 'idle' | 'wave' | 'think' | 'smug' | 'cheer' | 'oops' | 'draw' | 'surprise' | 'point' | 'stamp' | 'sleep';

/**
 * What Erra's face says. A face is not movement: with "reduce motion" or calm mode on, Erra
 * still has every expression, it just does not travel to get there.
 */
export type ErraFace = 'neutral' | 'smirk' | 'open' | 'worried' | 'grin' | 'flat';

/** The face each pose wears unless it is told otherwise. */
const FACE_OF: Record<ErraPose, ErraFace> = {
  idle: 'neutral', wave: 'grin', think: 'flat', smug: 'smirk', cheer: 'grin', oops: 'worried', draw: 'neutral', surprise: 'open', point: 'smirk', stamp: 'smirk', sleep: 'neutral',
};

const PALE = [242, 164, 158];
const rgbOf = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// Each stroke keeps its direction between the two shapes, so the change reads as one movement.
const X = { a: [70, 50, 170, 150], b: [170, 50, 70, 150], left: [104, 84], right: [136, 84], mouth: [120, 104, 0], rgb: [232, 55, 44] };
const CHECK = { a: [74, 112, 104, 144], b: [178, 56, 104, 144], left: [135, 107], right: [154, 84], mouth: [125, 120, -40], rgb: [18, 176, 118] };
const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;
const backOut = (p: number): number => {
  const s = 1.7;
  const x = p - 1;
  return x * x * ((s + 1) * x + s) + 1;
};
/** The device asks for less movement, or the student chose calm mode. */
const prefersReducedMotion = (): boolean =>
  (typeof document !== 'undefined' && document.documentElement.dataset.calm === '1') ||
  (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

interface Props {
  shape?: ErraShape;
  pose?: ErraPose;
  size?: number;
  /** Change this number to make Erra hop. */
  hop?: number;
  /** Where the eyes glance for a moment, in the drawing's own units. */
  look?: [number, number] | null;
  /** The expression, when the pose's own is not the one wanted. */
  face?: ErraFace;
  /** The colour of the bug Erra is being right now, instead of its own red. */
  tint?: string;
  /** How much of the bug is left, from 1 down to 0: it pales as it goes. */
  strength?: number;
  /** A drop of sweat: things are not going Erra's way. */
  sweat?: boolean;
  /** One arm has come off. */
  lostArm?: boolean;
  /** Called when Erra is poked. */
  onPoke?: () => void;
  label?: string;
}

export function Erra({ shape = 'x', pose = 'idle', size = 200, hop = 0, look = null, face, tint, strength = 1, sweat = false, lostArm = false, onPoke, label = 'Erra' }: Props) {
  const mouth = useRef<SVGGElement>(null);
  // Its own red, or the bug's colour, washed out as the bug loses strength.
  const base = (tint ? rgbOf(tint) : X.rgb).map((v, i) => Math.round(lerp(PALE[i], v, Math.max(0, Math.min(1, strength)))));
  const baseKey = base.join(',');
  const strokeA = useRef<SVGLineElement>(null);
  const strokeB = useRef<SVGLineElement>(null);
  const body = useRef<SVGGElement>(null);
  const eyeLeft = useRef<SVGGElement>(null);
  const eyeRight = useRef<SVGGElement>(null);
  const position = useRef(shape === 'check' ? 1 : 0);
  const [hopping, setHopping] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const taps = useRef<number[]>([]);
  const [poked, setPoked] = useState(0);
  const pokeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Erra can be poked: it hops, and the fifth poke in a row makes it spin.
  const poke = () => {
    onPoke?.();
    play('poke');
    if (prefersReducedMotion()) return;
    const now = performance.now();
    taps.current = [...taps.current.filter((time) => now - time < 2500), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      setSpinning(true);
      setTimeout(() => setSpinning(false), 700);
      return;
    }
    // Two names for the same hop: changing the name is what restarts it on a second poke.
    setPoked((n) => n + 1);
    setHopping(true);
    clearTimeout(pokeTimer.current);
    pokeTimer.current = setTimeout(() => setHopping(false), 800);
  };

  useEffect(() => {
    const draw = (t: number) => {
      const line = (el: SVGLineElement | null, from: number[], to: number[]) =>
        ['x1', 'y1', 'x2', 'y2'].forEach((name, i) => el?.setAttribute(name, lerp(from[i], to[i], t).toFixed(1)));
      line(strokeA.current, X.a, CHECK.a);
      line(strokeB.current, X.b, CHECK.b);
      const eye = (el: SVGGElement | null, from: number[], to: number[]) =>
        el?.setAttribute('transform', `translate(${lerp(from[0], to[0], t).toFixed(1)} ${lerp(from[1], to[1], t).toFixed(1)})`);
      eye(eyeLeft.current, X.left, CHECK.left);
      eye(eyeRight.current, X.right, CHECK.right);
      const c = Math.max(0, Math.min(1, t));
      body.current?.setAttribute('stroke', `rgb(${base.map((v, i) => Math.round(lerp(v, CHECK.rgb[i], c))).join(',')})`);
      const m = X.mouth.map((v, i) => lerp(v, CHECK.mouth[i], c));
      mouth.current?.setAttribute('transform', `translate(${m[0].toFixed(1)} ${m[1].toFixed(1)}) rotate(${m[2].toFixed(1)})`);
    };

    const target = shape === 'check' ? 1 : 0;
    const from = position.current;
    const finish = () => {
      position.current = target;
      draw(target);
    };
    if (from === target || prefersReducedMotion()) {
      finish();
      return;
    }
    const duration = 520;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const p = Math.min(1, (now - start) / duration);
      position.current = lerp(from, target, backOut(p));
      draw(position.current);
      if (p < 1) frame = requestAnimationFrame(step);
      else finish();
    });
    // A hidden tab gets no frames: the shape still ends where it should.
    const guard = setTimeout(() => {
      cancelAnimationFrame(frame);
      finish();
    }, duration + 150);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(guard);
      finish();
    };
    // The colour is part of what is drawn, so a new colour redraws.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, baseKey]);

  useEffect(() => {
    if (!hop || prefersReducedMotion()) return;
    setHopping(false);
    const start = requestAnimationFrame(() => setHopping(true));
    const stop = setTimeout(() => setHopping(false), 800);
    return () => {
      cancelAnimationFrame(start);
      clearTimeout(stop);
    };
  }, [hop]);

  // Whatever happens to Erra starts its breathing again (see erra.css).
  const happening = `${pose}|${face ?? ''}|${shape}|${sweat}|${poked}|${hop}`;
  const beat = useRef({ happening, count: 0 });
  if (beat.current.happening !== happening) beat.current = { happening, count: beat.current.count + 1 };

  const className = [
    'erra', `pose-${pose}`, beat.current.count % 2 ? 'beat-b' : '', `face-${shape === 'check' ? 'grin' : face ?? FACE_OF[pose]}`,
    shape === 'check' ? 'is-check' : '', hopping ? (poked % 2 ? 'hopping again' : 'hopping') : '', spinning ? 'spinning' : '',
    sweat ? 'sweating' : '', lostArm ? 'lost-arm' : '',
  ].filter(Boolean).join(' ');

  return (
    <svg className={className} viewBox="0 0 240 236" width={size} height={(size * 236) / 240} role="img" aria-label={label} onClick={poke}>
      <ellipse className="shadow" cx="120" cy="216" rx="56" ry="8" fill="#1E1B22" opacity=".13" />
      <circle className="ring" cx="120" cy="104" r="62" fill="none" stroke="#12B076" strokeWidth="8" />
      <g className="jump">
        <g className="bob">
          <g className="tilt">
            <g className="legs" stroke="#1E1B22" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M104 120V208H88" />
              <path d="M136 120V208H152" />
            </g>
            <g className="arm-l">
              <path d="M92 110Q66 94 42 102" stroke="#1E1B22" strokeWidth="9" strokeLinecap="round" fill="none" />
              <circle cx="40" cy="102" r="7.5" fill="#1E1B22" />
            </g>
            <g className="arm-r">
              <path d="M148 108Q174 94 198 102" stroke="#1E1B22" strokeWidth="9" strokeLinecap="round" fill="none" />
              <circle cx="200" cy="102" r="7.5" fill="#1E1B22" />
              <g className="stamp-tool">
                <rect x="192" y="84" width="16" height="22" rx="5" fill="#1E1B22" />
                <rect x="183" y="104" width="34" height="13" rx="4" fill="#B8261D" stroke="#1E1B22" strokeWidth="3" />
              </g>
            </g>
            <g ref={body} stroke="#E8372C" strokeWidth="34" strokeLinecap="round">
              <line className="stroke-a" ref={strokeA} pathLength={1} x1="70" y1="50" x2="170" y2="150" />
              <line className="stroke-b" ref={strokeB} pathLength={1} x1="170" y1="50" x2="70" y2="150" />
            </g>
            <g className="look" style={look ? { transform: `translate(${look[0]}px, ${look[1]}px)` } : undefined}>
            <g className="eyes">
              <g ref={eyeLeft} transform="translate(104 84)">
                <circle className="dot" r="5.4" fill="#1E1B22" />
                <path className="arc" d="M-6 2Q0 -7 6 2" />
                <path className="brow brow-l" d="M-7 -11H6" />
              </g>
              <g ref={eyeRight} transform="translate(136 84)">
                <circle className="dot" r="5.4" fill="#1E1B22" />
                <path className="arc" d="M-6 2Q0 -7 6 2" />
                <path className="brow brow-r" d="M-6 -11H7" />
              </g>
            </g>
            <g ref={mouth} className="mouth" transform="translate(120 104)">
              <path className="m-neutral" d="M-7 -1Q0 4 7 -1" />
              <path className="m-smirk" d="M-8 1Q3 7 9 -4" />
              <ellipse className="m-open" rx="4.6" ry="5.4" />
              <path className="m-worried" d="M-9 1l4.5 -4l4.5 4l4.5 -4l4.5 4" />
              <path className="m-grin" d="M-10 -4Q0 12 10 -4Z" />
              <path className="m-flat" d="M-8 0H8" />
            </g>
            </g>
            <g className="zzz" fill="#1E1B22" fontWeight="800" fontFamily="inherit" aria-hidden="true">
              <text x="176" y="52" fontSize="22">z</text>
              <text x="192" y="34" fontSize="16">z</text>
              <text x="204" y="20" fontSize="12">z</text>
            </g>
            <path className="sweat" d="M178 52q7 10 0 15q-7 -5 0 -15z" fill="#8CCBF7" stroke="#1E1B22" strokeWidth="2.5" strokeLinejoin="round" />
          </g>
        </g>
      </g>
    </svg>
  );
}

// ---------- every bug has its own face ----------

const BUG_COLORS = ['#E8372C', '#F0883E', '#8E5BD9', '#2F7DE1', '#E0518F', '#C99A00'];

/** The colour a bug is drawn in, so Erra can wear it when it turns out to be that bug. */
export function bugColor(id: string): string {
  const family = families.find((f) => id.startsWith(`${f.id}/`));
  const place = Math.max(0, family?.rules.findIndex((rule) => rule.id === id) ?? 0);
  return BUG_COLORS[(faceOf(family?.id ?? id) + place) % BUG_COLORS.length];
}

/** A number that is always the same for the same bug, so its face never changes. */
function faceOf(id: string): number {
  let hash = 7;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash;
}

/**
 * A bug, drawn as a small cousin of Erra: a × with its own colour and look. Patched, it is a
 * green tick with happy eyes, whatever it was before.
 */
export function BugFace({ id, patched = false, size = 44 }: { id: string; patched?: boolean; size?: number }) {
  // Bugs of the same skill are told apart at a glance: each takes the next colour and the next eyes.
  const family = families.find((f) => id.startsWith(`${f.id}/`));
  const place = Math.max(0, family?.rules.findIndex((rule) => rule.id === id) ?? 0);
  const face = faceOf(family?.id ?? id);
  const color = BUG_COLORS[(face + place) % BUG_COLORS.length];
  const eyes = ((face >>> 4) + place) % 3;
  if (patched) {
    return (
      <svg className="bug-face" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <path d="M10 26l9 10L38 13" fill="none" stroke="#12B076" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M24.5 25q2-3 4 0M30 18.5q2-3 4 0" fill="none" stroke="#1E1B22" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="bug-face alive" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <path d="M12 12l24 24M36 12L12 36" fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" />
      {/* Each bug blinks in its own time. */}
      <g className="bug-eyes" style={{ animationDelay: `${(face % 37) * 110}ms`, animationDuration: `${3200 + (face % 5) * 600}ms` }}>
      {eyes === 0 && <path d="M20.5 19.5v.1M27.5 19.5v.1" stroke="#1E1B22" strokeWidth="3.6" strokeLinecap="round" />}
      {eyes === 1 && <path d="M18.6 18.2l3.6 1.8M29.4 18.2l-3.6 1.8" stroke="#1E1B22" strokeWidth="2.2" strokeLinecap="round" />}
      {eyes === 2 && (
        <>
          <circle cx="20.3" cy="19.4" r="2.7" fill="#fff" stroke="#1E1B22" strokeWidth="1.4" />
          <circle cx="27.7" cy="19.4" r="2.7" fill="#fff" stroke="#1E1B22" strokeWidth="1.4" />
          <path d="M20.8 19.8v.1M28.2 19.8v.1" stroke="#1E1B22" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
    </g>
    </svg>
  );
}

/** The moment a bug is patched: a burst of red crosses that turn into green ticks as they fall. */
export function Confetti({ burst }: { burst: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 26 }, () => ({
        dx: Math.round(Math.random() * 300 - 150),
        dy: -Math.round(70 + Math.random() * 110),
        r: Math.round(Math.random() * 540 - 270),
        delay: Math.round(Math.random() * 120),
        size: 16 + Math.round(Math.random() * 10),
      })),
    // A new burst gets new pieces.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [burst],
  );
  if (!burst) return null;
  return (
    <div className="confetti" aria-hidden="true" key={burst}>
      {pieces.map((piece, i) => (
        <i
          key={i}
          style={{
            fontSize: piece.size,
            ['--delay' as string]: `${piece.delay}ms`,
            ['--dx' as string]: `${piece.dx}px`,
            ['--dy' as string]: `${piece.dy}px`,
            ['--r' as string]: `${piece.r}deg`,
          }}
        >
          <b className="was">×</b>
          <b className="now">✓</b>
        </i>
      ))}
    </div>
  );
}

/** The small × used in the wordmark. */
export function Mark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 5l14 14M19 5L5 19" stroke="#E8372C" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
