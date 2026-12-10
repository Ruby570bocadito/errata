import { div, gcd, keyOf, lcm, mul, q, showQ, sub, type Q } from '../engine/rational';
import { int, pick, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

// Fractions and decimals beyond adding: subtracting, multiplying and dividing fractions, and
// multiplying decimals. Right answers are shown reduced (as frac-add does); a bug's answer is
// shown the way a student applying that bug would write it, usually unreduced.

const num = (value: Q, show?: string): Out => ({ key: keyOf(value), show: show ?? showQ(value) });
const n = (p: Problem, name: string): number => p.data[name] as number;
const fr = (p: Problem) => ({ a: n(p, 'a'), b: n(p, 'b'), c: n(p, 'c'), d: n(p, 'd') });
/** A fraction as a student writes it, unreduced; "6/1" is written "6". */
const frac = (top: number, bottom: number): string => (bottom === 1 ? String(top) : `${top}/${bottom}`);
/** An answer written unreduced, as the student would. */
const raw = (top: number, bottom: number): Out => num(q(top, bottom), frac(top, bottom));
/** A top for the bottom `b` that makes a fraction already in lowest terms, between 1 and b − 1. */
function properTop(rng: Rng, b: number): number {
  let a = int(rng, 1, b - 1);
  while (gcd(a, b) !== 1) a = int(rng, 1, b - 1);
  return a;
}
/** "Simplify: 3/4" when the worked fraction reduces, nothing otherwise. */
function simplify(top: number, bottom: number): string[] {
  const reduced = showQ(q(top, bottom));
  return reduced === frac(top, bottom) ? [] : [tr`Simplify: ${reduced}`];
}

// ---------- Subtracting fractions ----------

const DENOMINATORS = [2, 3, 4, 5, 6, 8, 9, 10, 12];
const MULTIPLE_PAIRS: Array<[small: number, big: number]> = [
  [2, 4], [2, 6], [2, 8], [2, 10], [2, 12], [3, 6], [3, 9], [3, 12], [4, 8], [4, 12], [5, 10], [6, 12],
];
type SubTpl = 'unlike' | 'multiple' | 'like';

export const fractionSubtraction: Family = {
  id: 'frac-sub',
  pack: 'math',
  title: 'Subtracting fractions',
  instruction: 'Subtract the fractions.',
  answerKind: 'number',
  synth: { atoms: [{ code: 'lcm(b, d)', fn: (e) => lcm(e.b, e.d) }, { code: 'max(b, d)', fn: (e) => Math.max(e.b, e.d) }] },
  generate(rng: Rng): Problem {
    const r = rng();
    const tpl: SubTpl = r < 0.45 ? 'unlike' : r < 0.8 ? 'multiple' : 'like';
    for (;;) {
      let b: number;
      let d: number;
      if (tpl === 'like') {
        b = pick(rng, [3, 4, 5, 6, 7, 8, 9, 10, 12]);
        d = b;
      } else {
        if (tpl === 'multiple') [d, b] = pick(rng, MULTIPLE_PAIRS);
        else {
          b = pick(rng, DENOMINATORS);
          d = pick(rng, DENOMINATORS);
          if (b === d || b % d === 0 || d % b === 0) continue;
          if (b < d) [b, d] = [d, b];
        }
        // Mostly the bigger bottom first (5/6 − 1/3), sometimes the other way (1/2 − 1/6).
        if (rng() < 0.25) [b, d] = [d, b];
      }
      const a = properTop(rng, b);
      const c = properTop(rng, d);
      if (a * d <= c * b) continue; // the result must be positive
      return { family: 'frac-sub', tpl, prompt: `${a}/${b} − ${c}/${d}`, data: { a, b, c, d } };
    }
  },
  correct: (p) => num(sub(q(n(p, 'a'), n(p, 'b')), q(n(p, 'c'), n(p, 'd')))),
  solve(p) {
    const { a, b, c, d } = fr(p);
    if (b === d) {
      return [tr`Same bottom already: ${b}`, tr`Subtract only the tops: ${a} − ${c} = ${a - c}, so ${a - c}/${b}`, ...simplify(a - c, b)];
    }
    const common = lcm(b, d);
    const [top1, top2] = [(a * common) / b, (c * common) / d];
    return [
      tr`Same bottom for both: ${common}`,
      tr`${a}/${b} = ${top1}/${common} and ${c}/${d} = ${top2}/${common}`,
      tr`Subtract only the tops: ${top1} − ${top2} = ${top1 - top2}, so ${top1 - top2}/${common}`,
      ...simplify(top1 - top2, common),
    ];
  },
  rules: [
    // Siegler, Thompson & Schneider (2011): "independent whole numbers" errors on fraction addition and subtraction.
    {
      id: 'frac-sub/tops-and-bottoms',
      name: 'Top-and-bottom subtractor',
      plain: 'You subtract the tops from each other and the bottoms from each other.',
      code: '(a - c) / (b - d)',
      prevalence: 0.45,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return b > d && a > c ? raw(a - c, b - d) : null;
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        return tr`(${a} − ${c}) / (${b} − ${d}) = ${frac(a - c, b - d)}`;
      },
      fix: 'Fractions need the same bottom before you can subtract them. Give both the same bottom, then subtract only the tops.',
    },
    // plausible: not sourced
    {
      id: 'frac-sub/common-bottom-same-tops',
      name: 'Bottom fixer',
      plain: 'You find the common bottom, but you subtract the old tops without changing them.',
      code: '(a - c) / lcm(b, d)',
      prevalence: 0.3,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return b !== d && a > c ? raw(a - c, lcm(b, d)) : null;
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        return tr`common bottom ${lcm(b, d)}, tops left as they were: (${a} − ${c}) / ${lcm(b, d)} = ${frac(a - c, lcm(b, d))}`;
      },
      fix: 'When a bottom changes, its top has to change by the same amount. If the bottom is multiplied by 3, so is the top.',
    },
    // plausible: not sourced
    {
      id: 'frac-sub/multiply-bottoms-same-tops',
      name: 'Bottom multiplier',
      plain: 'You multiply the bottoms, but you subtract the old tops without changing them.',
      code: '(a - c) / (b * d)',
      prevalence: 0.25,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return a > c ? raw(a - c, b * d) : null;
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        return tr`(${a} − ${c}) / (${b} × ${d}) = ${frac(a - c, b * d)}`;
      },
      fix: 'Multiplying the bottoms only works if each top is multiplied by the other fraction’s bottom too. With the same bottom, keep it as it is.',
    },
  ],
};

// ---------- Multiplying fractions ----------
// A whole number w is stored as the fraction w/1 (a = w, b = 1), so every problem is a/b × c/d.

type MultTpl = 'unlike' | 'like' | 'whole';

export const fractionMultiplication: Family = {
  id: 'frac-mult',
  pack: 'math',
  title: 'Multiplying fractions',
  instruction: 'Multiply.',
  answerKind: 'number',
  synth: { atoms: [{ code: 'lcm(b, d)', fn: (e) => lcm(e.b, e.d) }] },
  generate(rng: Rng): Problem {
    const r = rng();
    const tpl: MultTpl = r < 0.4 ? 'unlike' : r < 0.65 ? 'like' : 'whole';
    if (tpl === 'whole') {
      const w = int(rng, 2, 9);
      const d = pick(rng, [3, 4, 5, 6, 7, 8, 9, 10]);
      const c = properTop(rng, d);
      return { family: 'frac-mult', tpl, prompt: `${w} × ${c}/${d}`, data: { a: w, b: 1, c, d } };
    }
    const b = pick(rng, [2, 3, 4, 5, 6, 7, 8, 9, 10]);
    let d = b;
    if (tpl === 'unlike') while (d === b) d = pick(rng, [2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const a = properTop(rng, b);
    const c = properTop(rng, d);
    return { family: 'frac-mult', tpl, prompt: `${a}/${b} × ${c}/${d}`, data: { a, b, c, d } };
  },
  correct: (p) => num(mul(q(n(p, 'a'), n(p, 'b')), q(n(p, 'c'), n(p, 'd')))),
  solve(p) {
    const { a, b, c, d } = fr(p);
    if (b === 1) {
      return [
        tr`A whole number is a fraction over 1: ${a} = ${a}/1`,
        tr`Multiply the tops and the bottoms: (${a} × ${c}) / (1 × ${d}) = ${frac(a * c, d)}`,
        ...simplify(a * c, d),
      ];
    }
    return [
      tr`No common bottom needed: multiply top by top and bottom by bottom`,
      tr`(${a} × ${c}) / (${b} × ${d}) = ${frac(a * c, b * d)}`,
      ...simplify(a * c, b * d),
    ];
  },
  rules: [
    // Siegler, Thompson & Schneider (2011): keeping the common denominator when multiplying fractions.
    {
      id: 'frac-mult/keep-common-bottom',
      name: 'Bottom keeper',
      plain: 'You give both fractions the same bottom, as for adding, then multiply only the tops and keep that bottom.',
      code: '(a·L/b) * (c·L/d) / L,  L = lcm(b, d)',
      prevalence: 0.45,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        if (b === 1) return null;
        const L = lcm(b, d);
        return raw(((a * L) / b) * ((c * L) / d), L);
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        const L = lcm(b, d);
        const [t1, t2] = [(a * L) / b, (c * L) / d];
        return b === d
          ? tr`same bottom ${b}, so multiply the tops and keep it: (${a} × ${c}) / ${b} = ${frac(t1 * t2, L)}`
          : tr`${t1}/${L} × ${t2}/${L}, multiply the tops and keep ${L}: (${t1} × ${t2}) / ${L} = ${frac(t1 * t2, L)}`;
      },
      fix: 'Multiplying needs no common bottom. Multiply the tops together and the bottoms together.',
    },
    // plausible: not sourced
    {
      id: 'frac-mult/flip-second',
      name: 'Needless flipper',
      plain: 'You flip the second fraction before multiplying, as if it were a division.',
      code: '(a * d) / (b * c)',
      prevalence: 0.3,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return raw(a * d, b * c);
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        const first = b === 1 ? String(a) : `${a}/${b}`;
        return tr`flip ${c}/${d} to ${d}/${c}: ${first} × ${d}/${c} = ${frac(a * d, b * c)}`;
      },
      fix: 'Flipping is only for dividing. To multiply, multiply the tops together and the bottoms together, as they are.',
    },
    // plausible: not sourced
    {
      id: 'frac-mult/whole-times-both',
      name: 'Double multiplier',
      plain: 'You multiply both the top and the bottom of the fraction by the whole number.',
      code: '(w * c) / (w * d)',
      prevalence: 0.25,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return b === 1 ? raw(a * c, a * d) : null;
      },
      working: (p) => {
        const { a, c, d } = fr(p);
        return tr`(${a} × ${c}) / (${a} × ${d}) = ${frac(a * c, a * d)}`;
      },
      fix: 'A whole number is that number over 1, so only the top gets multiplied: 3 × 2/5 = 6/5.',
    },
  ],
};

// ---------- Dividing fractions ----------
// A whole-number divisor w is stored as w/1 (c = w, d = 1), so every problem is a/b ÷ c/d.

type DivTpl = 'frac' | 'whole';

export const fractionDivision: Family = {
  id: 'frac-div',
  pack: 'math',
  title: 'Dividing fractions',
  instruction: 'Divide.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const tpl: DivTpl = rng() < 0.65 ? 'frac' : 'whole';
    const b = pick(rng, [2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const a = properTop(rng, b);
    if (tpl === 'whole') {
      const w = int(rng, 2, 6);
      return { family: 'frac-div', tpl, prompt: `${a}/${b} ÷ ${w}`, data: { a, b, c: w, d: 1 } };
    }
    for (;;) {
      const d = pick(rng, [2, 3, 4, 5, 6, 7, 8, 9, 10]);
      const c = properTop(rng, d);
      if (a * d === b * c) continue; // equal fractions: flipping the wrong one would give the right answer
      return { family: 'frac-div', tpl, prompt: `${a}/${b} ÷ ${c}/${d}`, data: { a, b, c, d } };
    }
  },
  correct: (p) => num(div(q(n(p, 'a'), n(p, 'b')), q(n(p, 'c'), n(p, 'd')))),
  solve(p) {
    const { a, b, c, d } = fr(p);
    const flip = d === 1
      ? tr`Keep the first, flip the second: ${c} = ${c}/1 becomes 1/${c}`
      : tr`Keep the first, flip the second: ${c}/${d} becomes ${d}/${c}`;
    return [
      flip,
      tr`Multiply: ${a}/${b} × ${d}/${c} = (${a} × ${d}) / (${b} × ${c}) = ${frac(a * d, b * c)}`,
      ...simplify(a * d, b * c),
    ];
  },
  rules: [
    // Tirosh (2000): dividing fractions without inverting the divisor.
    {
      id: 'frac-div/no-flip',
      name: 'Straight-acrosser',
      plain: 'You divide by multiplying straight across, without flipping anything.',
      code: '(a * c) / (b * d)',
      prevalence: 0.45,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return raw(a * c, b * d);
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        return tr`(${a} × ${c}) / (${b} × ${d}) = ${frac(a * c, b * d)}`;
      },
      fix: 'Dividing by a fraction is multiplying by it flipped. Keep the first, flip the second, then multiply.',
    },
    // Tirosh (2000): inverting the dividend instead of the divisor.
    {
      id: 'frac-div/flip-first',
      name: 'Wrong-side flipper',
      plain: 'You flip the first fraction instead of the second, then multiply.',
      code: '(b * c) / (a * d)',
      prevalence: 0.35,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return raw(b * c, a * d);
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        const second = d === 1 ? String(c) : `${c}/${d}`;
        return tr`flip ${a}/${b} to ${b}/${a}: ${b}/${a} × ${second} = ${frac(b * c, a * d)}`;
      },
      fix: 'Only the fraction you divide by gets flipped: the second one. The first stays as it is.',
    },
    // plausible: not sourced
    {
      id: 'frac-div/flip-both',
      name: 'Double flipper',
      plain: 'You flip both fractions, then multiply.',
      code: '(b * d) / (a * c)',
      prevalence: 0.2,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return raw(b * d, a * c);
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        return tr`flip both: ${b}/${a} × ${d}/${c} = ${frac(b * d, a * c)}`;
      },
      fix: 'Flip only the second fraction, the one you divide by. The first one stays as it is.',
    },
  ],
};

// ---------- Multiplying decimals ----------
// Each decimal is stored as a whole number over a power of ten: 0.05 is a = 5, b = 100.

/** Writes `digits` with `places` decimal places, keeping trailing zeros: (20, 3) → "0.020". */
function withPlaces(digits: number, places: number): string {
  if (places === 0) return String(digits);
  const s = String(digits).padStart(places + 1, '0');
  return `${s.slice(0, -places)}.${s.slice(-places)}`;
}
const placesOf = (power: number): number => Math.round(Math.log10(power));
const decimal = (value: Q): string => showQ(value, true);
type DecTpl = 'tenths' | 'hundredths' | 'whole-part';

export const decimalMultiplication: Family = {
  id: 'dec-mult',
  pack: 'math',
  title: 'Multiplying decimals',
  instruction: 'Multiply.',
  answerKind: 'number',
  synth: { consts: [10], decimal: true },
  generate(rng: Rng): Problem {
    const r = rng();
    const tpl: DecTpl = r < 0.3 ? 'tenths' : r < 0.65 ? 'hundredths' : 'whole-part';
    let a: number;
    let b: number;
    let c: number;
    let d: number;
    if (tpl === 'tenths') {
      [a, b, c, d] = [int(rng, 1, 9), 10, int(rng, 1, 9), 10];
    } else if (tpl === 'hundredths') {
      a = int(rng, 1, 9);
      b = 10;
      c = rng() < 0.5 ? int(rng, 1, 9) : int(rng, 11, 99);
      if (c % 10 === 0) c += 1;
      d = 100;
      if (rng() < 0.4) [a, b, c, d] = [c, d, a, b];
    } else {
      // W.t × V.u with t × u ≤ 9, so the decimal digits multiply to one digit.
      const t = int(rng, 1, 9);
      const u = int(rng, 1, Math.floor(9 / t));
      const W = int(rng, 1, 4);
      const V = rng() < 0.5 ? 0 : int(rng, 1, 3);
      [a, b, c, d] = [10 * W + t, 10, 10 * V + u, 10];
    }
    const prompt = `${withPlaces(a, placesOf(b))} × ${withPlaces(c, placesOf(d))}`;
    return { family: 'dec-mult', tpl, prompt, data: { a, b, c, d } };
  },
  correct: (p) => {
    const value = mul(q(n(p, 'a'), n(p, 'b')), q(n(p, 'c'), n(p, 'd')));
    return num(value, decimal(value));
  },
  solve(p) {
    const { a, b, c, d } = fr(p);
    const [pa, pc] = [placesOf(b), placesOf(d)];
    const written = withPlaces(a * c, pa + pc);
    const value = decimal(q(a * c, b * d));
    return [
      tr`Multiply without the points: ${a} × ${c} = ${a * c}`,
      tr`Count the decimal places in both numbers: ${pa} + ${pc} = ${pa + pc}`,
      written === value
        ? tr`Give the answer ${pa + pc} decimal places: ${value}`
        : tr`Give the answer ${pa + pc} decimal places: ${written} = ${value}`,
    ];
  },
  rules: [
    // Hiebert & Wearne (1985): decimal-point rule for addition carried over to multiplication.
    {
      id: 'dec-mult/places-like-adding',
      name: 'Point liner-upper',
      plain: 'You give the answer as many decimal places as the longer number, like when you add.',
      code: '(a * c) / max(b, d)',
      prevalence: 0.5,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        const places = Math.max(placesOf(b), placesOf(d));
        return num(q(a * c, 10 ** places), withPlaces(a * c, places));
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        const places = Math.max(placesOf(b), placesOf(d));
        return places === 1
          ? tr`${a} × ${c} = ${a * c}, keep 1 decimal place as in adding: ${withPlaces(a * c, places)}`
          : tr`${a} × ${c} = ${a * c}, keep ${places} decimal places as in adding: ${withPlaces(a * c, places)}`;
      },
      fix: 'When you multiply, the decimal places add up: tenths × tenths gives hundredths, so 0.3 × 0.2 = 0.06.',
    },
    // plausible: not sourced
    {
      id: 'dec-mult/drop-the-point',
      name: 'Point dropper',
      plain: 'You multiply the digits and forget to put the decimal point back.',
      code: 'a * c',
      prevalence: 0.25,
      apply: (p) => num(q(n(p, 'a') * n(p, 'c'))),
      working: (p) => tr`${n(p, 'a')} × ${n(p, 'c')} = ${n(p, 'a') * n(p, 'c')}, no point`,
      fix: 'After multiplying the digits, count the decimal places in both numbers and give the answer that many.',
    },
    // plausible: not sourced
    {
      id: 'dec-mult/split-at-point',
      name: 'Point splitter',
      plain: 'You multiply the whole parts and the decimal parts separately and glue them back together.',
      code: '(W * V) . (t * u)',
      prevalence: 0.25,
      apply: (p) => {
        if (p.tpl !== 'whole-part') return null;
        const { a, c } = fr(p);
        const [W, t, V, u] = [Math.floor(a / 10), a % 10, Math.floor(c / 10), c % 10];
        return num(q(10 * W * V + t * u, 10), `${W * V}.${t * u}`);
      },
      working: (p) => {
        const { a, c } = fr(p);
        const [W, t, V, u] = [Math.floor(a / 10), a % 10, Math.floor(c / 10), c % 10];
        return tr`whole parts ${W} × ${V} = ${W * V}, decimal parts ${t} × ${u} = ${t * u}: ${W * V}.${t * u}`;
      },
      fix: 'A decimal is one number, not two. Multiply all the digits together, then count the decimal places.',
    },
  ],
};

export const fractionFamilies: Family[] = [fractionSubtraction, fractionMultiplication, fractionDivision, decimalMultiplication];
