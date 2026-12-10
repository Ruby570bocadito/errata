import { useEffect, useMemo, useRef, useState } from 'react';

// Erra, the mascot: a red × that turns into a green ✓ when a bug is patched.
// It is drawn and animated in code so it looks the same everywhere and every app state
// can have its own pose.

export type ErraShape = 'x' | 'check';
/** `draw`: Erra draws itself, stroke by stroke. `point`: it points at what is below it. */
export type ErraPose = 'idle' | 'wave' | 'think' | 'smug' | 'cheer' | 'oops' | 'draw' | 'surprise' | 'point';

// Each stroke keeps its direction between the two shapes, so the change reads as one movement.
const X = { a: [70, 50, 170, 150], b: [170, 50, 70, 150], left: [104, 84], right: [136, 84], rgb: [232, 55, 44] };
const CHECK = { a: [74, 112, 104, 144], b: [178, 56, 104, 144], left: [135, 107], right: [154, 84], rgb: [18, 176, 118] };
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
  label?: string;
}

export function Erra({ shape = 'x', pose = 'idle', size = 200, hop = 0, label = 'Erra' }: Props) {
  const strokeA = useRef<SVGLineElement>(null);
  const strokeB = useRef<SVGLineElement>(null);
  const body = useRef<SVGGElement>(null);
  const eyeLeft = useRef<SVGGElement>(null);
  const eyeRight = useRef<SVGGElement>(null);
  const position = useRef(shape === 'check' ? 1 : 0);
  const [hopping, setHopping] = useState(false);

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
      body.current?.setAttribute('stroke', `rgb(${X.rgb.map((v, i) => Math.round(lerp(v, CHECK.rgb[i], c))).join(',')})`);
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
  }, [shape]);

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

  const className = ['erra', `pose-${pose}`, shape === 'check' ? 'is-check' : '', hopping ? 'hopping' : ''].filter(Boolean).join(' ');

  return (
    <svg className={className} viewBox="0 0 240 236" width={size} height={(size * 236) / 240} role="img" aria-label={label}>
      <ellipse className="shadow" cx="120" cy="216" rx="56" ry="8" fill="#1E1B22" opacity=".13" />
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
            </g>
            <g ref={body} stroke="#E8372C" strokeWidth="34" strokeLinecap="round">
              <line className="stroke-a" ref={strokeA} pathLength={1} x1="70" y1="50" x2="170" y2="150" />
              <line className="stroke-b" ref={strokeB} pathLength={1} x1="170" y1="50" x2="70" y2="150" />
            </g>
            <g className="eyes">
              <g ref={eyeLeft} transform="translate(104 84)">
                <circle className="dot" r="5.4" fill="#1E1B22" />
                <path className="arc" d="M-6 2Q0 -7 6 2" />
              </g>
              <g ref={eyeRight} transform="translate(136 84)">
                <circle className="dot" r="5.4" fill="#1E1B22" />
                <path className="arc" d="M-6 2Q0 -7 6 2" />
              </g>
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}

/** A burst of paper pieces for the moment a bug is patched. */
export function Confetti({ burst }: { burst: number }) {
  const pieces = useMemo(() => {
    const colors = ['#E8372C', '#12B076', '#FFC83D', '#1E1B22'];
    return Array.from({ length: 30 }, (_, i) => ({
      color: colors[i % colors.length],
      dx: Math.round(Math.random() * 300 - 150),
      dy: -Math.round(70 + Math.random() * 110),
      r: Math.round(Math.random() * 720 - 360),
      delay: Math.round(Math.random() * 120),
    }));
    // A new burst gets new pieces.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burst]);
  if (!burst) return null;
  return (
    <div className="confetti" aria-hidden="true" key={burst}>
      {pieces.map((piece, i) => (
        <i
          key={i}
          style={{
            background: piece.color,
            animationDelay: `${piece.delay}ms`,
            ['--dx' as string]: `${piece.dx}px`,
            ['--dy' as string]: `${piece.dy}px`,
            ['--r' as string]: `${piece.r}deg`,
          }}
        />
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
