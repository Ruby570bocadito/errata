// Upper secondary (ages 16–18: 4.º ESO and Bachillerato): exponents, logarithms, the square of a
// binomial and scientific notation.

import { keyOf, q, showQ, type Q } from '../engine/rational';
import { int, pick, pickWeighted, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

const num = (value: Q): Out => ({ key: keyOf(value), show: showQ(value) });
const n = (p: Problem, name: string): number => p.data[name] as number;
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (value: number): string => String(value).split('').map((c) => SUP[c] ?? c).join('');
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
const sub = (value: number): string => String(value).split('').map((c) => SUB[c] ?? c).join('');
/** Minus sign for text shown to people. */
const neg = (value: number): string => (value < 0 ? `−${-value}` : String(value));
/** A rational as shown in text (same digits as showQ, typographic minus). */
const sh = (value: Q): string => showQ(value).replace(/^-/, '−');
/** "3x", or "x" when the coefficient is 1. */
const xTerm = (coef: number): string => (coef === 1 ? 'x' : `${coef}x`);

/** The whole number k with base^k = value (value a positive rational), or an error when there is none. */
function exactLog(base: number, value: Q): number {
  let k = 0;
  let [top, bottom] = [value.n, value.d];
  if (top <= 0) throw new Error(`no logarithm of ${top}/${bottom}`);
  while (bottom === 1 && top > 1 && top % base === 0) {
    top /= base;
    k++;
  }
  while (top === 1 && bottom > 1 && bottom % base === 0) {
    bottom /= base;
    k--;
  }
  if (top !== 1 || bottom !== 1) throw new Error(`${value.n}/${value.d} is not a power of ${base}`);
  return k;
}

/** For the search for unlisted bugs: a value, or null when it cannot be worked out exactly. */
const orNull = (fn: () => number): number | null => {
  try {
    return fn();
  } catch {
    return null;
  }
};

/** The whole number r with r^k = a, or an error when there is none. */
function exactRoot(a: number, k: number): number {
  for (let r = 1; r ** k <= a; r++) if (r ** k === a) return r;
  throw new Error(`${a} has no whole ${k}-th root`);
}

// ---------- Negative and fractional exponents ----------
// a⁻ᵉ (data a, e), (1/b)⁻ᵉ (data b, e), a^(1/k) (data a, k). The minus and the 1 are wording.

type ExpTpl = 'neg-int' | 'neg-frac' | 'root';
const ex = (p: Problem) => ({ a: n(p, 'a'), b: n(p, 'b'), e: n(p, 'e'), k: n(p, 'k') });

export const negativeExponents: Family = {
  id: 'exp-negative',
  pack: 'math',
  title: 'Negative and fractional exponents',
  instruction: 'Work out the value. Give a fraction if it is not whole.',
  answerKind: 'number',
  synth: {
    consts: [1, 2],
    signed: true,
    atoms: [
      { code: 'a ** e', fn: (e) => ('a' in e && 'e' in e ? e.a ** e.e : null) },
      { code: 'b ** e', fn: (e) => ('b' in e && 'e' in e ? e.b ** e.e : null) },
      { code: 'root(a, k)', fn: (e) => ('a' in e && 'k' in e ? orNull(() => exactRoot(e.a, e.k)) : null) },
    ],
  },
  generate(rng: Rng): Problem {
    const tpl = pick<ExpTpl>(rng, ['neg-int', 'neg-frac', 'root']);
    for (;;) {
      if (tpl === 'neg-int') {
        const [a, e] = [int(rng, 2, 5), int(rng, 2, 4)];
        // 2⁻²: −2² and 2 × (−2) are both −4, so two bugs would agree.
        if (a ** e > 256 || (a === 2 && e === 2)) continue;
        return { family: 'exp-negative', tpl, prompt: `${a}⁻${sup(e)}`, data: { a, e } };
      }
      if (tpl === 'neg-frac') {
        const [b, e] = [int(rng, 2, 5), int(rng, 2, 3)];
        if (b ** e > 125) continue;
        return { family: 'exp-negative', tpl, prompt: `(1/${b})⁻${sup(e)}`, data: { b, e } };
      }
      const [r, k] = [int(rng, 2, 6), int(rng, 2, 4)];
      // 4^(1/2): 4 ÷ 2 = 2 is also the right answer, so the exponent multiplier would hide.
      if (r ** k > 625 || (r === 2 && k === 2)) continue;
      const a = r ** k;
      return { family: 'exp-negative', tpl, prompt: `${a}^(1/${k})`, data: { a, k } };
    }
  },
  correct(p) {
    const { a, b, e, k } = ex(p);
    if (p.tpl === 'neg-int') return num(q(1, a ** e));
    if (p.tpl === 'neg-frac') return num(q(b ** e));
    return num(q(exactRoot(a, k)));
  },
  solve(p) {
    const { a, b, e, k } = ex(p);
    if (p.tpl === 'neg-int') {
      return [
        tr`A negative exponent means one over the power: ${a}⁻${sup(e)} = 1/${a}${sup(e)}`,
        tr`${a}${sup(e)} = ${a ** e}, so ${a}⁻${sup(e)} = 1/${a ** e}`,
      ];
    }
    if (p.tpl === 'neg-frac') {
      return [
        tr`A negative exponent flips the fraction: (1/${b})⁻${sup(e)} = ${b}${sup(e)}`,
        tr`${b}${sup(e)} = ${Array(e).fill(b).join(' × ')} = ${b ** e}`,
      ];
    }
    const r = exactRoot(a, k);
    return [
      tr`An exponent of 1/${k} asks for the number that, raised to the power ${k}, gives ${a}`,
      tr`${r}${sup(k)} = ${a}, so ${a}^(1/${k}) = ${r}`,
    ];
  },
  rules: [
    {
      // standard misconception: reading a negative exponent as a negative number (2⁻³ = −8)
      id: 'exp-negative/negative-result',
      name: 'Minus maker',
      plain: 'You treat the minus in the exponent as a minus sign on the answer.',
      code: 'a⁻ᵉ → −(aᵉ)',
      prevalence: 0.35,
      apply: (p) => {
        const { a, b, e } = ex(p);
        if (p.tpl === 'neg-int') return num(q(-(a ** e)));
        if (p.tpl === 'neg-frac') return num(q(-1, b ** e));
        return null;
      },
      working: (p) => {
        const { a, b, e } = ex(p);
        if (p.tpl === 'neg-frac') return tr`minus read as a sign: −(1/${b})${sup(e)} = −1/${b ** e}`;
        return tr`minus read as a sign: −${a}${sup(e)} = −${a ** e}`;
      },
      fix: 'A negative exponent never makes the answer negative: it means one over. 2⁻³ = 1/2³ = 1/8.',
    },
    {
      // standard misconception: reading a power as base × exponent, carried over to negative and fractional exponents
      id: 'exp-negative/times-exponent',
      name: 'Exponent multiplier',
      plain: 'You multiply the base by the exponent, whatever the exponent is.',
      code: 'a ** e → a * e',
      prevalence: 0.3,
      apply: (p) => {
        const { a, b, e, k } = ex(p);
        if (p.tpl === 'neg-int') return num(q(-a * e));
        if (p.tpl === 'neg-frac') return num(q(-e, b));
        return num(q(a, k));
      },
      working: (p) => {
        const { a, b, e, k } = ex(p);
        if (p.tpl === 'neg-int') return tr`${a} × (−${e}) = −${a * e}`;
        if (p.tpl === 'neg-frac') return tr`1/${b} × (−${e}) = ${sh(q(-e, b))}`;
        return tr`${a} × 1/${k} = ${a} ÷ ${k} = ${sh(q(a, k))}`;
      },
      fix: 'The exponent is not a factor. A negative exponent means one over the power, and 1/k as an exponent means the k-th root.',
    },
    {
      // plausible: not sourced (the reciprocal is applied to the wrong part: a fraction base is left unflipped)
      id: 'exp-negative/no-flip-fraction',
      name: 'Flip skipper',
      plain: 'You think a negative exponent just means "make it a fraction", so a fraction stays as it is.',
      code: '(1/b)⁻ᵉ → 1/bᵉ',
      prevalence: 0.15,
      apply: (p) => (p.tpl === 'neg-frac' ? num(q(1, n(p, 'b') ** n(p, 'e'))) : null),
      working: (p) => {
        const { b, e } = ex(p);
        return tr`already a fraction, so no flip: (1/${b})${sup(e)} = 1/${b ** e}`;
      },
      fix: 'A negative exponent flips whatever is there: one over 1/2 is 2. So (1/2)⁻³ = 2³ = 8.',
    },
    {
      // plausible: not sourced (the 1/ of a fractional exponent read as "one over" the root)
      id: 'exp-negative/flip-root',
      name: 'Root flipper',
      plain: 'You take the root correctly, then put it under 1 because the exponent has a 1/ in it.',
      code: 'a^(1/k) → 1/ᵏ√a',
      prevalence: 0.2,
      apply: (p) => (p.tpl === 'root' ? num(q(1, exactRoot(n(p, 'a'), n(p, 'k')))) : null),
      working: (p) => {
        const { a, k } = ex(p);
        const r = exactRoot(a, k);
        return tr`${r}${sup(k)} = ${a}, then flipped because of the 1/ → 1/${r}`;
      },
      fix: 'A fractional exponent is a root, not a flip: 8^(1/3) = 2. Only a minus in the exponent means one over.',
    },
  ],
};

// ---------- Logarithms ----------
// log_b x (data b, x), log_b (1/x) (data b, x), log_b (m × n) (data b, m, n). Every x, m, n is a power of b.

type LogTpl = 'pos' | 'frac' | 'product';
const lg = (p: Problem) => ({ b: n(p, 'b'), x: n(p, 'x'), m: n(p, 'm'), nn: n(p, 'n') });
const LOG_BASES = [2, 3, 5, 10];
/** Highest power used for each base. */
const LOG_TOP: Record<number, number> = { 2: 6, 3: 4, 5: 3, 10: 4 };
const logText = (b: number): string => `log${sub(b)}`;

export const logarithms: Family = {
  id: 'log-basic',
  pack: 'math',
  title: 'Logarithms',
  instruction: 'Work out the value.',
  answerKind: 'number',
  synth: {
    consts: [1],
    signed: true,
    atoms: [
      { code: 'log_b(x)', fn: (e) => ('x' in e ? orNull(() => exactLog(e.b, q(e.x))) : null) },
      { code: 'log_b(m)', fn: (e) => ('m' in e ? orNull(() => exactLog(e.b, q(e.m))) : null) },
      { code: 'log_b(n)', fn: (e) => ('n' in e ? orNull(() => exactLog(e.b, q(e.n))) : null) },
    ],
  },
  generate(rng: Rng): Problem {
    const tpl: LogTpl = (['pos', 'frac', 'product'] as const)[pickWeighted(rng, [0.4, 0.3, 0.3])];
    for (;;) {
      const b = pick(rng, LOG_BASES);
      if (tpl === 'pos') {
        const k = int(rng, 2, LOG_TOP[b]);
        // log₂ 4: 4 ÷ 2 = 2 is also the right answer.
        if (b === 2 && k === 2) continue;
        const x = b ** k;
        return { family: 'log-basic', tpl, prompt: `${logText(b)} ${x}`, data: { b, x } };
      }
      if (tpl === 'frac') {
        const k = int(rng, 2, b === 2 ? 5 : b === 3 ? 3 : b === 5 ? 2 : 3);
        const x = b ** k;
        return { family: 'log-basic', tpl, prompt: `${logText(b)} (1/${x})`, data: { b, x } };
      }
      const [i, j] = [int(rng, 1, 4), int(rng, 1, 4)];
      // 2 × 2 = 2 + 2 would hide the product-of-logs bug; log₂ (2 × 2) would hide the divider.
      if ((i === 2 && j === 2) || (b === 2 && i + j === 2) || b ** (i + j) > (b === 10 ? 10_000 : b === 2 ? 128 : 729)) continue;
      const [m, nn] = [b ** i, b ** j];
      return { family: 'log-basic', tpl, prompt: `${logText(b)} (${m} × ${nn})`, data: { b, m, n: nn } };
    }
  },
  correct(p) {
    const { b, x, m, nn } = lg(p);
    if (p.tpl === 'pos') return num(q(exactLog(b, q(x))));
    if (p.tpl === 'frac') return num(q(exactLog(b, q(1, x))));
    return num(q(exactLog(b, q(m * nn))));
  },
  solve(p) {
    const { b, x, m, nn } = lg(p);
    const L = logText(b);
    if (p.tpl === 'pos') {
      const k = exactLog(b, q(x));
      return [tr`${L} ${x} asks: ${b} to what power gives ${x}?`, tr`${b}${sup(k)} = ${x}, so ${L} ${x} = ${k}`];
    }
    if (p.tpl === 'frac') {
      const k = exactLog(b, q(x));
      return [
        tr`${L} (1/${x}) asks: ${b} to what power gives 1/${x}?`,
        tr`1/${x} = 1/${b}${sup(k)} = ${b}⁻${sup(k)}, so ${L} (1/${x}) = −${k}`,
      ];
    }
    const [i, j] = [exactLog(b, q(m)), exactLog(b, q(nn))];
    return [
      tr`The log of a product is the sum of the logs: ${L} (${m} × ${nn}) = ${L} ${m} + ${L} ${nn}`,
      tr`${L} ${m} = ${i} and ${L} ${nn} = ${j}, so ${i} + ${j} = ${i + j}`,
    ];
  },
  rules: [
    {
      // plausible: not sourced (reading log_b x as x divided by b)
      id: 'log-basic/divide',
      name: 'Log divider',
      plain: 'You work out a logarithm by dividing the number by the base.',
      code: 'log_b x → x / b',
      prevalence: 0.35,
      apply: (p) => {
        const { b, x, m, nn } = lg(p);
        if (p.tpl === 'pos') return num(q(x, b));
        if (p.tpl === 'frac') return num(q(1, x * b));
        return num(q(m * nn, b));
      },
      working: (p) => {
        const { b, x, m, nn } = lg(p);
        if (p.tpl === 'pos') return tr`${x} ÷ ${b} = ${sh(q(x, b))}`;
        if (p.tpl === 'frac') return tr`1/${x} ÷ ${b} = 1/${x * b}`;
        return tr`${m} × ${nn} = ${m * nn}, then ${m * nn} ÷ ${b} = ${sh(q(m * nn, b))}`;
      },
      fix: 'A logarithm is an exponent: log₂ 8 asks "2 to what power gives 8?". 2³ = 8, so log₂ 8 = 3.',
    },
    {
      // plausible: not sourced (reading log_b x as the product b × x)
      id: 'log-basic/multiply',
      name: 'Log multiplier',
      plain: 'You read the logarithm as the base times the number.',
      code: 'log_b x → b * x',
      prevalence: 0.15,
      apply: (p) => {
        const { b, x, m, nn } = lg(p);
        if (p.tpl === 'pos') return num(q(b * x));
        if (p.tpl === 'frac') return num(q(b, x));
        return num(q(b * m * nn));
      },
      working: (p) => {
        const { b, x, m, nn } = lg(p);
        if (p.tpl === 'pos') return tr`${b} × ${x} = ${b * x}`;
        if (p.tpl === 'frac') return tr`${b} × 1/${x} = ${sh(q(b, x))}`;
        return tr`${b} × ${m} × ${nn} = ${b * m * nn}`;
      },
      fix: 'The base is not multiplied by anything: it is the number you raise to a power. log₂ 8 = 3 because 2³ = 8.',
    },
    {
      // standard misconception: log(xy) = log x · log y (product rule confused with multiplying the logs)
      id: 'log-basic/product-of-logs',
      name: 'Log-product mixer',
      plain: 'You think the log of a product is the product of the logs.',
      code: 'log(m × n) → log m × log n',
      prevalence: 0.3,
      apply: (p) => {
        if (p.tpl !== 'product') return null;
        const { b, m, nn } = lg(p);
        return num(q(exactLog(b, q(m)) * exactLog(b, q(nn))));
      },
      working: (p) => {
        const { b, m, nn } = lg(p);
        const [i, j] = [exactLog(b, q(m)), exactLog(b, q(nn))];
        return tr`${logText(b)} ${m} × ${logText(b)} ${nn} = ${i} × ${j} = ${i * j}`;
      },
      fix: 'Multiplying inside the log adds outside: log₂ (4 × 8) = log₂ 4 + log₂ 8 = 2 + 3 = 5, since 4 × 8 = 32 = 2⁵.',
    },
    {
      // standard misconception: log(1/x) = 1/log x (the reciprocal taken outside the log instead of a minus sign)
      id: 'log-basic/one-over-log',
      name: 'Log flipper',
      plain: 'You think the log of a fraction 1/x is 1 over the log of x.',
      code: 'log(1/x) → 1 / log x',
      prevalence: 0.2,
      apply: (p) => (p.tpl === 'frac' ? num(q(1, exactLog(n(p, 'b'), q(n(p, 'x'))))) : null),
      working: (p) => {
        const { b, x } = lg(p);
        const k = exactLog(b, q(x));
        return tr`${logText(b)} (1/${x}) = 1/${logText(b)} ${x} = 1/${k}`;
      },
      fix: 'One over a power is a negative exponent: 1/9 = 3⁻², so log₃ (1/9) = −2. The log of 1/x is minus the log of x.',
    },
  ],
};

// ---------- Square of a binomial ----------
// (ax ± b)² = a²x² + ?x + b². Data a, b, d = a², c = b² (all on screen); a is 1 (and not shown) in the plain templates.

type BinTpl = 'plus' | 'minus' | 'coef-plus' | 'coef-minus';
const bn = (p: Problem) => {
  const coef = p.tpl === 'coef-plus' || p.tpl === 'coef-minus';
  const a = coef ? n(p, 'a') : 1;
  const [b, c] = [n(p, 'b'), n(p, 'c')];
  if (c !== b * b || (coef && n(p, 'd') !== a * a)) throw new Error('the square terms do not match the bracket');
  const s = p.tpl === 'plus' || p.tpl === 'coef-plus' ? 1 : -1;
  return { a, b, s, coef, op: s > 0 ? '+' : '−' };
};

export const binomialSquare: Family = {
  id: 'binomial-square',
  pack: 'math',
  title: 'Square of a binomial',
  instruction: 'Find the number that goes in place of ?.',
  answerKind: 'number',
  synth: { consts: [2], signed: true },
  generate(rng: Rng): Problem {
    const tpl = pick<BinTpl>(rng, ['plus', 'minus', 'coef-plus', 'coef-minus']);
    const op = tpl === 'plus' || tpl === 'coef-plus' ? '+' : '−';
    if (tpl === 'plus' || tpl === 'minus') {
      const b = int(rng, 2, 9);
      return { family: 'binomial-square', tpl, prompt: `(x ${op} ${b})² = x² + ?x + ${b * b}`, data: { b, c: b * b } };
    }
    const a = int(rng, 2, 5);
    let b = int(rng, 1, 7);
    if (b === a) b = a + 1;
    return { family: 'binomial-square', tpl, prompt: `(${a}x ${op} ${b})² = ${a * a}x² + ?x + ${b * b}`, data: { a, b, d: a * a, c: b * b } };
  },
  correct(p) {
    const { a, b, s } = bn(p);
    return num(q(2 * a * b * s));
  },
  solve(p) {
    const { a, b, s, op } = bn(p);
    const mid = 2 * a * b * s;
    return [
      tr`(${xTerm(a)} ${op} ${b})² = (${xTerm(a)} ${op} ${b})(${xTerm(a)} ${op} ${b}): the two cross products give the middle term twice`,
      tr`2 × ${xTerm(a)} × ${s > 0 ? b : `(−${b})`} = ${neg(mid)}x, so ? = ${neg(mid)}`,
    ];
  },
  rules: [
    {
      // standard misconception: the "freshman's dream", (a + b)² = a² + b² (overgeneralised linearity)
      id: 'binomial-square/no-middle-term',
      name: "Freshman's dreamer",
      plain: 'You square each term in the bracket and think there is no middle term at all.',
      code: '(a + b)² → a² + b²',
      prevalence: 0.4,
      apply: () => num(q(0)),
      working: (p) => {
        const { a, b, op } = bn(p);
        return tr`(${xTerm(a)} ${op} ${b})² = ${a === 1 ? 'x' : `${a * a}x`}² + ${b * b}, no x term, so ? = 0`;
      },
      fix: 'Squaring a bracket means multiplying it by itself: (x + 3)(x + 3) = x² + 3x + 3x + 9. The cross terms give the middle term.',
    },
    {
      // plausible: not sourced (only one of the two cross products counted)
      id: 'binomial-square/not-doubled',
      name: 'Half middle',
      plain: 'You remember the middle term but forget to double it.',
      code: '(a + b)² → a² + ab + b²',
      prevalence: 0.25,
      apply: (p) => {
        const { a, b, s } = bn(p);
        return num(q(a * b * s));
      },
      working: (p) => {
        const { a, b, s } = bn(p);
        return tr`${xTerm(a)} × ${s > 0 ? b : `(−${b})`} = ${neg(a * b * s)}x, not doubled, so ? = ${neg(a * b * s)}`;
      },
      fix: 'There are two cross products, x times 3 and 3 times x, so the middle term is twice the product: 2 × x × 3 = 6x.',
    },
    {
      // plausible: not sourced (the minus inside the bracket is dropped when building the middle term)
      id: 'binomial-square/sign-lost',
      name: 'Sign dropper',
      plain: 'You work out the middle term as if the bracket had a plus, even when it has a minus.',
      code: '(a − b)² → a² + 2ab + b²',
      prevalence: 0.2,
      apply: (p) => {
        const { a, b, s } = bn(p);
        return s < 0 ? num(q(2 * a * b)) : null;
      },
      working: (p) => {
        const { a, b } = bn(p);
        return tr`2 × ${xTerm(a)} × ${b} = ${2 * a * b}x, sign dropped, so ? = ${2 * a * b}`;
      },
      fix: 'With a minus the middle term is negative: (x − 4)² = x² − 8x + 16, because x times (−4) is −4x, twice.',
    },
    {
      // plausible: not sourced (the coefficient of x is left out of the middle term)
      id: 'binomial-square/coefficient-ignored',
      name: 'Coefficient skipper',
      plain: 'You build the middle term from x and the number only, leaving out the number in front of x.',
      code: '(ax + b)² → a²x² + 2bx + b²',
      prevalence: 0.15,
      apply: (p) => {
        const { b, s, coef } = bn(p);
        return coef ? num(q(2 * b * s)) : null;
      },
      working: (p) => {
        const { a, b, s } = bn(p);
        return tr`2 × x × ${s > 0 ? b : `(−${b})`} = ${neg(2 * b * s)}x, the ${a} left out, so ? = ${neg(2 * b * s)}`;
      },
      fix: 'The first term is the whole 2x, not just x: the middle term of (2x + 3)² is 2 × 2x × 3 = 12x.',
    },
  ],
};

// ---------- Scientific notation ----------
// x = m × 10^? (data x, m: the numbers as written), and (a × 10ᵖ) × (b × 10ʳ) = c × 10^? (data a, p, b, r, c).

type SciTpl = 'small' | 'large' | 'product';

/** The digits of a number as written (no exponent form): whole part, decimal part. */
function written(value: number): { whole: string; frac: string } {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(String(value));
  if (!m) throw new Error(`cannot write ${value} in plain decimals`);
  return { whole: m[1], frac: m[2] ?? '' };
}
/** The significant digits, without leading or trailing zeros. */
const significant = (value: number): string => {
  const { whole, frac } = written(value);
  return (whole + frac).replace(/^0+/, '').replace(/0+$/, '');
};
/** For x = m × 10^k: k, how many zeros x has (after the point when small, at the end when large), and how many digits. */
function sciParts(p: Problem) {
  const [x, m] = [n(p, 'x'), n(p, 'm')];
  const { whole, frac } = written(x);
  const mm = written(m);
  if (mm.whole.length !== 1 || mm.whole === '0' || significant(m) !== significant(x)) throw new Error(`${m} is not the leading part of ${x}`);
  if (p.tpl === 'small') {
    if (whole !== '0') throw new Error(`${x} is not below 1`);
    const zeros = frac.length - frac.replace(/^0+/, '').length;
    return { k: -(zeros + 1), zeros, digits: frac.length, moved: zeros + 1 };
  }
  if (frac !== '') throw new Error(`${x} is not whole`);
  const zeros = whole.length - whole.replace(/0+$/, '').length;
  return { k: whole.length - 1, zeros, digits: whole.length, moved: whole.length - 1 };
}
/** Zeros after the point of a number below 1, or at the end of a whole number. */
function zerosOf(value: number): number {
  const { whole, frac } = written(value);
  return whole === '0' ? frac.length - frac.replace(/^0+/, '').length : frac ? 0 : whole.length - whole.replace(/0+$/, '').length;
}
/** Digits after the point of a number below 1, or all the digits of a whole number. */
function digitsOf(value: number): number {
  const { whole, frac } = written(value);
  return whole === '0' ? frac.length : whole.length + frac.length;
}
const prod = (p: Problem) => ({ a: n(p, 'a'), pe: n(p, 'p'), b: n(p, 'b'), re: n(p, 'r'), c: n(p, 'c') });

export const scientificNotation: Family = {
  id: 'sci-notation',
  pack: 'math',
  title: 'Scientific notation',
  instruction: 'Find the exponent that goes in place of ?.',
  answerKind: 'number',
  synth: {
    consts: [1],
    signed: true,
    atoms: [
      { code: 'zeros(x)', fn: (e) => ('x' in e ? orNull(() => zerosOf(e.x)) : null) },
      { code: 'digits(x)', fn: (e) => ('x' in e ? orNull(() => digitsOf(e.x)) : null) },
    ],
  },
  generate(rng: Rng): Problem {
    const tpl: SciTpl = (['small', 'large', 'product'] as const)[pickWeighted(rng, [0.4, 0.3, 0.3])];
    if (tpl === 'product') {
      for (;;) {
        const [a, b] = [int(rng, 2, 4), int(rng, 2, 4)];
        const [pe, re] = [int(rng, 2, 9), int(rng, 2, 9)];
        // 10² × 10²: 2 × 2 = 2 + 2 would hide the exponent multiplier.
        if (a * b > 9 || (pe === 2 && re === 2)) continue;
        const prompt = `(${a} × 10${sup(pe)}) × (${b} × 10${sup(re)}) = ${a * b} × 10^?`;
        return { family: 'sci-notation', tpl, prompt, data: { a, p: pe, b, r: re, c: a * b } };
      }
    }
    // Two or three significant digits, none of them zero: with one digit, counting zeros or digits would be right.
    const digits = Array.from({ length: int(rng, 2, 3) }, () => String(int(rng, 1, 9))).join('');
    const mantissa = `${digits[0]}.${digits.slice(1)}`;
    const zeros = int(rng, 1, 4);
    const text = tpl === 'small' ? `0.${'0'.repeat(zeros)}${digits}` : `${digits}${'0'.repeat(zeros)}`;
    const [x, m] = [Number(text), Number(mantissa)];
    return { family: 'sci-notation', tpl, prompt: `${String(x)} = ${String(m)} × 10^?`, data: { x, m } };
  },
  correct(p) {
    if (p.tpl === 'product') {
      const { a, pe, b, re, c } = prod(p);
      if (a * b !== c) throw new Error('the leading numbers do not match');
      return num(q(pe + re));
    }
    return num(q(sciParts(p).k));
  },
  solve(p) {
    if (p.tpl === 'product') {
      const { a, pe, b, re, c } = prod(p);
      return [
        tr`Multiply the numbers: ${a} × ${b} = ${c}`,
        tr`Multiply the powers of ten by adding their exponents: 10${sup(pe)} × 10${sup(re)} = 10${sup(pe + re)}`,
        tr`So the exponent is ${pe + re}`,
      ];
    }
    const { moved } = sciParts(p);
    const [x, m] = [String(n(p, 'x')), String(n(p, 'm'))];
    if (p.tpl === 'small') {
      return [
        tr`Move the point right until one digit that is not zero stands before it: ${x} → ${m}`,
        tr`The point moved ${moved} places to the right, so the exponent is negative: −${moved}`,
      ];
    }
    return [
      tr`Move the point left until one digit stands before it: ${x} → ${m}`,
      tr`The point moved ${moved} places to the left, so the exponent is ${moved}`,
    ];
  },
  rules: [
    {
      // standard misconception: counting the zeros instead of the places the point moves
      id: 'sci-notation/count-zeros',
      name: 'Zero counter',
      plain: 'You count the zeros in the number and use that as the exponent.',
      code: 'exponent = number of zeros',
      prevalence: 0.35,
      apply: (p) => {
        if (p.tpl === 'product') return null;
        const { zeros } = sciParts(p);
        return num(q(p.tpl === 'small' ? -zeros : zeros));
      },
      working: (p) => {
        const { zeros } = sciParts(p);
        const x = String(n(p, 'x'));
        if (p.tpl === 'small') return tr`zeros after the point in ${x}: ${zeros} → −${zeros}`;
        return tr`zeros at the end of ${x}: ${zeros} → ${zeros}`;
      },
      fix: 'Count how many places the point moves, not how many zeros there are. In 32000 the point moves 4 places to sit after the 3.',
    },
    {
      // standard misconception: the sign of the exponent reversed (large numbers given negative powers and vice versa)
      id: 'sci-notation/sign-flipped',
      name: 'Sign swapper',
      plain: 'You count the places right, but give small numbers a positive exponent and big ones a negative one.',
      code: 'exponent = −(places moved, with sign)',
      prevalence: 0.3,
      apply: (p) => (p.tpl === 'product' ? null : num(q(-sciParts(p).k))),
      working: (p) => {
        const { moved } = sciParts(p);
        if (p.tpl === 'small') return tr`the point moved ${moved} places → ${moved}`;
        return tr`the point moved ${moved} places, so it is negative → −${moved}`;
      },
      fix: 'A number below 1 has a negative exponent; a number above 10 has a positive one. 0.00045 = 4.5 × 10⁻⁴.',
    },
    {
      // plausible: not sourced (counting every digit of the number instead of the places moved)
      id: 'sci-notation/count-digits',
      name: 'Digit counter',
      plain: 'You count all the digits of the number (after the point, for small numbers) and use that as the exponent.',
      code: 'exponent = number of digits',
      prevalence: 0.15,
      apply: (p) => {
        if (p.tpl === 'product') return null;
        const { digits } = sciParts(p);
        return num(q(p.tpl === 'small' ? -digits : digits));
      },
      working: (p) => {
        const { digits } = sciParts(p);
        const x = String(n(p, 'x'));
        if (p.tpl === 'small') return tr`digits after the point in ${x}: ${digits} → −${digits}`;
        return tr`digits in ${x}: ${digits} → ${digits}`;
      },
      fix: 'The exponent is how far the point moves so that one digit stands before it, which is one less than the digits of a whole number.',
    },
    {
      // standard misconception: confusing the product rule with the power-of-a-power rule (10ᵐ × 10ⁿ = 10ᵐⁿ)
      id: 'sci-notation/multiply-exponents',
      name: 'Exponent multiplier',
      plain: 'When you multiply two powers of ten, you multiply their exponents.',
      code: '10ᵐ × 10ⁿ → 10^(m × n)',
      prevalence: 0.2,
      apply: (p) => (p.tpl === 'product' ? num(q(n(p, 'p') * n(p, 'r'))) : null),
      working: (p) => {
        const { pe, re } = prod(p);
        return tr`exponents multiplied: ${pe} × ${re} = ${pe * re}`;
      },
      fix: 'Multiplying powers of ten adds the exponents: 10³ × 10⁵ = 10⁸, because that is 3 zeros and then 5 more.',
    },
  ],
};

export const upperMathsFamilies: Family[] = [negativeExponents, logarithms, binomialSquare, scientificNotation];
