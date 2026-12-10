// Exact fractions. Every numeric answer in Errata is a rational, so 4/6 and 2/3 compare equal
// and 0.5 is the same answer as 1/2.

export interface Q {
  n: number;
  d: number;
}

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
}

export function lcm(a: number, b: number): number {
  return Math.abs(a * b) / gcd(a, b);
}

export function q(n: number, d = 1): Q {
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) throw new Error(`bad rational ${n}/${d}`);
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

export const add = (x: Q, y: Q): Q => q(x.n * y.d + y.n * x.d, x.d * y.d);
export const sub = (x: Q, y: Q): Q => q(x.n * y.d - y.n * x.d, x.d * y.d);
export const mul = (x: Q, y: Q): Q => q(x.n * y.n, x.d * y.d);
export const div = (x: Q, y: Q): Q => q(x.n * y.d, x.d * y.n);

/** Canonical key used to compare answers. */
export function keyOf(x: Q): string {
  return `${x.n}/${x.d}`;
}

export function fromKey(key: string): Q | null {
  const m = /^(-?\d+)\/(\d+)$/.exec(key);
  return m ? q(Number(m[1]), Number(m[2])) : null;
}

/** True when the fraction has a finite decimal expansion (denominator only has factors 2 and 5). */
function isTerminating(d: number): boolean {
  while (d % 2 === 0) d /= 2;
  while (d % 5 === 0) d /= 5;
  return d === 1;
}

/** Human form: whole numbers as "12", finite decimals as "0.03" when asked, otherwise "5/4". */
export function showQ(x: Q, preferDecimal = false): string {
  if (x.d === 1) return String(x.n);
  if (preferDecimal && isTerminating(x.d)) {
    let digits = 0;
    let d = x.d;
    while (d !== 1 && digits < 12) {
      d = d / gcd(d, 10);
      digits++;
    }
    return (x.n / x.d).toFixed(Math.max(digits, 1)).replace(/0+$/, '').replace(/\.$/, '');
  }
  return `${x.n}/${x.d}`;
}
