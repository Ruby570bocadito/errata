import { gcd, keyOf, q, showQ, type Q } from '../engine/rational';
import { int, pick, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

const num = (value: Q): Out => ({ key: keyOf(value), show: showQ(value) });
const numDec = (value: Q): Out => ({ key: keyOf(value), show: showQ(value, true) });
const n = (p: Problem, name: string): number => p.data[name] as number;
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (value: number): string => String(value).split('').map((c) => SUP[c] ?? c).join('');
/** Minus sign for text shown to people. */
const neg = (value: number): string => (value < 0 ? `−${-value}` : String(value));
/** A rational as shown in text (same digits as showQ, typographic minus). */
const sh = (value: Q): string => showQ(value).replace(/^-/, '−');
const shDec = (value: Q): string => showQ(value, true).replace(/^-/, '−');
/** "3x", or "x" when the coefficient is 1. */
const xTerm = (coef: number): string => (coef === 1 ? 'x' : `${coef}x`);

// ---------- Rules of powers ----------

type PowTpl = 'product' | 'power' | 'quotient';
const pw = (p: Problem) => ({ a: n(p, 'a'), m: n(p, 'm'), e: n(p, 'n') });
/** The exponent of the right answer, as a single power of a. */
const rightExp = (p: Problem): number => {
  const { m, e } = pw(p);
  return p.tpl === 'product' ? m + e : p.tpl === 'power' ? m * e : m - e;
};

export const powerRules: Family = {
  id: 'pow-product',
  pack: 'math',
  title: 'Rules of powers',
  instruction: 'Work out the result.',
  answerKind: 'number',
  synth: { consts: [1, 2], atoms: [{ code: 'a ** m', fn: (e) => e.a ** e.m }, { code: 'a ** n', fn: (e) => e.a ** e.n }] },
  generate(rng: Rng): Problem {
    const tpl = pick<PowTpl>(rng, ['product', 'power', 'quotient']);
    for (;;) {
      const a = int(rng, 2, 5);
      if (tpl === 'product') {
        const [m, e] = [int(rng, 2, 5), int(rng, 2, 5)];
        // (m − 2)(n − 2) = 4 makes m·n = 2(m + n): two bugs would agree. m = n = 2 makes m·n = m + n: the bug would be right.
        // The bugs' answers stay below ten million, so they look like something a student might write.
        if (a ** (m + e) > 100_000 || (m - 2) * (e - 2) === 4 || (m === 2 && e === 2) || a ** (m * e) > 1e7 || (a * a) ** (m + e) > 1e7) continue;
        return { family: 'pow-product', tpl, prompt: `${a}${sup(m)} × ${a}${sup(e)}`, data: { a, m, n: e } };
      }
      if (tpl === 'power') {
        const [m, e] = [int(rng, 2, 4), int(rng, 2, 4)];
        // (a²)² = a⁴ = a^(2 + 2) would hide the exponent adder.
        if (a ** (m * e) > 100_000 || (m === 2 && e === 2)) continue;
        return { family: 'pow-product', tpl, prompt: `(${a}${sup(m)})${sup(e)}`, data: { a, m, n: e } };
      }
      const e = int(rng, 2, 5);
      const m = e + int(rng, 2, 4);
      return { family: 'pow-product', tpl, prompt: `${a}${sup(m)} ÷ ${a}${sup(e)}`, data: { a, m, n: e } };
    }
  },
  correct: (p) => num(q(n(p, 'a') ** rightExp(p))),
  solve(p) {
    const { a, m, e } = pw(p);
    const k = rightExp(p);
    const head =
      p.tpl === 'product'
        ? tr`Same base, multiplied: add the exponents, ${m} + ${e} = ${k}. ${a}${sup(m)} × ${a}${sup(e)} = ${a}${sup(k)}`
        : p.tpl === 'power'
          ? tr`A power of a power: multiply the exponents, ${m} × ${e} = ${k}. (${a}${sup(m)})${sup(e)} = ${a}${sup(k)}`
          : tr`Same base, divided: subtract the exponents, ${m} − ${e} = ${k}. ${a}${sup(m)} ÷ ${a}${sup(e)} = ${a}${sup(k)}`;
    return [head, tr`${a}${sup(k)} = ${Array(k).fill(a).join(' × ')} = ${a ** k}`];
  },
  rules: [
    {
      // standard misconception: confusing the product rule with the power-of-a-power rule (aᵐ × aⁿ = aᵐⁿ)
      id: 'pow-product/multiply-exponents',
      name: 'Exponent multiplier',
      plain: 'When you multiply two powers of the same number, you multiply their exponents.',
      code: 'aᵐ × aⁿ → a^(m × n)',
      prevalence: 0.35,
      apply: (p) => (p.tpl === 'product' ? num(q(n(p, 'a') ** (n(p, 'm') * n(p, 'n')))) : null),
      working: (p) => {
        const { a, m, e } = pw(p);
        return tr`exponents multiplied: ${m} × ${e} = ${m * e}, so ${a}${sup(m * e)} = ${a ** (m * e)}`;
      },
      fix: 'Multiplying powers of the same base adds the exponents: 2³ × 2² is 2 × 2 × 2 × 2 × 2, which is 2⁵.',
    },
    {
      // standard misconception: confusing the power-of-a-power rule with the product rule ((aᵐ)ⁿ = aᵐ⁺ⁿ)
      id: 'pow-product/add-exponents-power',
      name: 'Exponent stacker',
      plain: 'When a power is raised to another power, you add the two exponents.',
      code: '(aᵐ)ⁿ → a^(m + n)',
      prevalence: 0.3,
      apply: (p) => (p.tpl === 'power' ? num(q(n(p, 'a') ** (n(p, 'm') + n(p, 'n')))) : null),
      working: (p) => {
        const { a, m, e } = pw(p);
        return tr`exponents added: ${m} + ${e} = ${m + e}, so ${a}${sup(m + e)} = ${a ** (m + e)}`;
      },
      fix: '(2²)³ means 2² three times: 2² × 2² × 2², so the exponent is 2 × 3 = 6, not 2 + 3.',
    },
    {
      // standard misconception: operating on the bases as well as the exponents (2³ × 2² = 4⁵, 3⁵ ÷ 3³ = 1²)
      id: 'pow-product/combine-bases',
      name: 'Base smasher',
      plain: 'You multiply or divide the bases too, as well as working out the exponents.',
      code: 'aᵐ × aⁿ → (a × a)^(m + n), aᵐ ÷ aⁿ → (a ÷ a)^(m − n)',
      prevalence: 0.2,
      apply: (p) => {
        const { a, m, e } = pw(p);
        if (p.tpl === 'product') return num(q((a * a) ** (m + e)));
        if (p.tpl === 'quotient') return num(q(1));
        return null;
      },
      working: (p) => {
        const { a, m, e } = pw(p);
        if (p.tpl === 'quotient') return tr`${a} ÷ ${a} = 1 and ${m} − ${e} = ${m - e}, so 1${sup(m - e)} = 1`;
        return tr`${a} × ${a} = ${a * a} and ${m} + ${e} = ${m + e}, so ${a * a}${sup(m + e)} = ${(a * a) ** (m + e)}`;
      },
      fix: 'The base stays the same: only the exponent changes. 2³ × 2² is still a power of 2.',
    },
    {
      // standard misconception: reading a power as base × exponent (aᵏ = a × k), here after combining the exponents
      id: 'pow-product/times-exponent',
      name: 'Last-step multiplier',
      plain: 'You get the exponent right, then multiply the base by it instead of raising it to that power.',
      code: 'a ** k → a * k',
      prevalence: 0.15,
      apply: (p) => num(q(n(p, 'a') * rightExp(p))),
      working: (p) => {
        const { a } = pw(p);
        const k = rightExp(p);
        return tr`${a}${sup(k)}, then ${a} × ${k} = ${a * k}`;
      },
      fix: 'The exponent says how many times to multiply the base by itself, not what to multiply it by.',
    },
  ],
};

// ---------- Equations with brackets ----------
// a(kx ± b) = c. k is 1 in the plain templates.

type BracketTpl = 'plus' | 'minus' | 'coef-plus' | 'coef-minus';
const br = (p: Problem) => {
  const [a, b, c, k] = [n(p, 'a'), n(p, 'b'), n(p, 'c'), n(p, 'k')];
  const s = p.tpl === 'plus' || p.tpl === 'coef-plus' ? 1 : -1;
  return { a, b, c, k, s, op: s > 0 ? '+' : '−', flip: s > 0 ? '−' : '+' };
};

export const bracketEquations: Family = {
  id: 'eq-brackets',
  pack: 'math',
  title: 'Equations with brackets',
  instruction: 'Find x.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const tpl = pick<BracketTpl>(rng, ['plus', 'minus', 'coef-plus', 'coef-minus']);
    const coef = tpl === 'coef-plus' || tpl === 'coef-minus';
    const minus = tpl === 'minus' || tpl === 'coef-minus';
    const a = int(rng, 2, 6);
    const k = coef ? int(rng, 2, 4) : 1;
    const b = int(rng, 1, 9);
    let x = int(rng, 1, 9);
    // Keep the right-hand side positive: k·x − b > 0.
    if (minus && k * x - b <= 0) x = Math.floor(b / k) + int(rng, 1, 4);
    const c = a * (k * x + (minus ? -b : b));
    return { family: 'eq-brackets', tpl, prompt: `${a}(${xTerm(k)} ${minus ? '−' : '+'} ${b}) = ${c}`, data: { a, b, c, k } };
  },
  correct: (p) => {
    const { a, b, c, k, s } = br(p);
    return num(q(c - s * a * b, a * k));
  },
  solve(p) {
    const { a, b, c, k, s, op, flip } = br(p);
    const moved = c - s * a * b;
    return [
      tr`Multiply ${a} by both terms in the bracket: ${xTerm(a * k)} ${op} ${a * b} = ${c}`,
      tr`Move the ${op} ${a * b} across; its sign flips: ${xTerm(a * k)} = ${c} ${flip} ${a * b} = ${moved}`,
      tr`Divide by ${a * k}: x = ${moved} ÷ ${a * k} = ${sh(q(moved, a * k))}`,
    ];
  },
  rules: [
    {
      // standard misconception: partial distribution, a(x + b) = ax + b
      id: 'eq-brackets/first-term-only',
      name: 'Half distributor',
      plain: 'You multiply only the x term by the number outside the bracket.',
      code: 'a(kx + b) → akx + b',
      prevalence: 0.4,
      apply: (p) => {
        const { a, b, c, k, s } = br(p);
        return num(q(c - s * b, a * k));
      },
      working: (p) => {
        const { a, b, c, k, s, op, flip } = br(p);
        return tr`${xTerm(a * k)} ${op} ${b} = ${c}, so ${xTerm(a * k)} = ${c} ${flip} ${b} = ${c - s * b}, x = ${sh(q(c - s * b, a * k))}`;
      },
      fix: 'The number outside multiplies everything inside the bracket: 3(x + 2) is 3x + 6, not 3x + 2.',
    },
    {
      // plausible: not sourced (partial distribution to the number only, a(x + b) = x + ab)
      id: 'eq-brackets/number-only',
      name: 'Number-only multiplier',
      plain: 'You multiply only the number inside the bracket and leave the x term as it was.',
      code: 'a(kx + b) → kx + ab',
      prevalence: 0.15,
      apply: (p) => {
        const { a, b, c, k, s } = br(p);
        return num(q(c - s * a * b, k));
      },
      working: (p) => {
        const { a, b, c, k, s, op, flip } = br(p);
        const moved = c - s * a * b;
        if (k === 1) return tr`x ${op} ${a * b} = ${c}, so x = ${c} ${flip} ${a * b} = ${neg(moved)}`;
        return tr`${xTerm(k)} ${op} ${a * b} = ${c}, so ${xTerm(k)} = ${c} ${flip} ${a * b} = ${neg(moved)}, x = ${sh(q(moved, k))}`;
      },
      fix: 'The number outside multiplies every term inside, the x term too: 3(x + 2) is 3x + 6.',
    },
    {
      // standard misconception: transposing a term across the equals sign without changing its sign
      id: 'eq-brackets/no-sign-flip',
      name: 'Sign carrier',
      plain: 'You open the bracket correctly, then move the number across without changing its sign.',
      code: 'akx = c + ab',
      prevalence: 0.3,
      apply: (p) => {
        const { a, b, c, k, s } = br(p);
        return num(q(c + s * a * b, a * k));
      },
      working: (p) => {
        const { a, b, c, k, s, op } = br(p);
        const moved = c + s * a * b;
        return tr`${xTerm(a * k)} = ${c} ${op} ${a * b} = ${neg(moved)}, x = ${neg(moved)} ÷ ${a * k} = ${sh(q(moved, a * k))}`;
      },
      fix: 'When a number crosses the equals sign, its sign flips: + becomes −, and − becomes +.',
    },
    {
      // standard misconception: undoing a multiplication by subtracting (inverse-operation error)
      id: 'eq-brackets/subtract-coefficient',
      name: 'Coefficient subtractor',
      plain: 'At the end you subtract the number next to x instead of dividing by it.',
      code: '(c - ab) - ak',
      prevalence: 0.15,
      apply: (p) => {
        const { a, b, c, k, s } = br(p);
        return num(q(c - s * a * b - a * k));
      },
      working: (p) => {
        const { a, b, c, k, s } = br(p);
        const moved = c - s * a * b;
        return tr`${xTerm(a * k)} = ${moved}, so x = ${moved} − ${a * k} = ${neg(moved - a * k)}`;
      },
      fix: 'A number stuck to x is multiplying it. You undo a multiplication by dividing, not by subtracting.',
    },
  ],
};

// ---------- x on both sides ----------
// ax ± b = cx ± d with a > c.

type BothTpl = 'plus-plus' | 'minus-plus' | 'minus-minus';
const bs = (p: Problem) => {
  const [a, b, c, d] = [n(p, 'a'), n(p, 'b'), n(p, 'c'), n(p, 'd')];
  const s1 = p.tpl === 'plus-plus' ? 1 : -1;
  const s2 = p.tpl === 'minus-minus' ? -1 : 1;
  /** Right-hand number minus left-hand number: what the x terms equal once the numbers are moved right. */
  return { a, b, c, d, s1, s2, op1: s1 > 0 ? '+' : '−', flip1: s1 > 0 ? '−' : '+', right: s2 * d, moved: s2 * d - s1 * b };
};

export const bothSidesEquations: Family = {
  id: 'eq-both-sides',
  pack: 'math',
  title: 'x on both sides',
  instruction: 'Find x.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const tpl = pick<BothTpl>(rng, ['plus-plus', 'minus-plus', 'minus-minus']);
    for (;;) {
      const c = int(rng, 1, 5);
      const k = int(rng, 1, 4);
      const a = c + k;
      const x = int(rng, 1, 9);
      let b: number;
      let d: number;
      if (tpl === 'plus-plus') {
        b = int(rng, 1, 12);
        d = k * x + b;
      } else if (tpl === 'minus-plus') {
        b = int(rng, 1, 12);
        d = k * x - b;
        if (d < 1 || d === b) continue;
      } else {
        d = int(rng, 1, 12);
        b = k * x + d;
      }
      const prompt = `${xTerm(a)} ${tpl === 'plus-plus' ? '+' : '−'} ${b} = ${xTerm(c)} ${tpl === 'minus-minus' ? '−' : '+'} ${d}`;
      return { family: 'eq-both-sides', tpl, prompt, data: { a, b, c, d } };
    }
  },
  correct: (p) => {
    const { a, c, moved } = bs(p);
    return num(q(moved, a - c));
  },
  solve(p) {
    const { a, b, c, op1, flip1, right, moved } = bs(p);
    const k = a - c;
    const steps = [
      tr`Take ${xTerm(c)} from both sides: ${xTerm(a)} − ${xTerm(c)} = ${xTerm(k)}, so ${xTerm(k)} ${op1} ${b} = ${neg(right)}`,
      tr`Move the ${op1} ${b} across; its sign flips: ${xTerm(k)} = ${neg(right)} ${flip1} ${b} = ${moved}`,
    ];
    if (k !== 1) steps.push(tr`Divide by ${k}: x = ${moved} ÷ ${k} = ${sh(q(moved, k))}`);
    return steps;
  },
  rules: [
    {
      // standard misconception: transposing a term without changing its sign (here the x term: ax = cx becomes (a + c)x)
      id: 'eq-both-sides/add-x-terms',
      name: 'x collector',
      plain: 'You bring the x terms together by adding them, even though one of them changed sides.',
      code: '(a + c)x = d - b',
      prevalence: 0.35,
      apply: (p) => {
        const { a, c, moved } = bs(p);
        return num(q(moved, a + c));
      },
      working: (p) => {
        const { a, b, c, op1, flip1, right, moved } = bs(p);
        return tr`${xTerm(a)} + ${xTerm(c)} = ${xTerm(a + c)}, and ${neg(right)} ${flip1} ${b} = ${moved}, so ${xTerm(a + c)} = ${moved}, x = ${sh(q(moved, a + c))}`;
      },
      fix: 'A term that crosses the equals sign changes sign: + 2x on the right becomes − 2x on the left, so you subtract the x terms.',
    },
    {
      // standard misconception: transposing a term without changing its sign (the number term)
      id: 'eq-both-sides/no-sign-flip',
      name: 'Sign carrier',
      plain: 'You collect the x terms correctly, but move the number across without changing its sign.',
      code: '(a - c)x = d + b',
      prevalence: 0.3,
      apply: (p) => {
        const { a, c, s1, b, right } = bs(p);
        return num(q(right + s1 * b, a - c));
      },
      working: (p) => {
        const { a, b, c, s1, op1, right } = bs(p);
        const k = a - c;
        const moved = right + s1 * b;
        if (k === 1) return tr`x = ${neg(right)} ${op1} ${b} = ${neg(moved)}`;
        return tr`${xTerm(k)} = ${neg(right)} ${op1} ${b} = ${neg(moved)}, x = ${sh(q(moved, k))}`;
      },
      fix: 'When a number crosses the equals sign, its sign flips: + becomes −, and − becomes +.',
    },
    {
      // standard misconception: transposing terms without changing sign, applied to every term
      id: 'eq-both-sides/no-flip-at-all',
      name: 'Total sign carrier',
      plain: 'You move both the x term and the number to the other side without changing either sign.',
      code: '(a + c)x = d + b',
      prevalence: 0.2,
      apply: (p) => {
        const { a, c, s1, b, right } = bs(p);
        return num(q(right + s1 * b, a + c));
      },
      working: (p) => {
        const { a, b, c, s1, op1, right } = bs(p);
        const moved = right + s1 * b;
        return tr`${xTerm(a)} + ${xTerm(c)} = ${xTerm(a + c)}, ${neg(right)} ${op1} ${b} = ${neg(moved)}, x = ${sh(q(moved, a + c))}`;
      },
      fix: 'Every term that crosses the equals sign changes its sign, the x terms and the numbers alike.',
    },
    {
      // standard misconception: undoing a multiplication by subtracting (inverse-operation error)
      id: 'eq-both-sides/subtract-coefficient',
      name: 'Coefficient subtractor',
      plain: 'At the end you subtract the number next to x instead of dividing by it.',
      code: '(d - b) - (a - c)',
      prevalence: 0.15,
      // With a single x left there is no coefficient to undo: this bug has nothing to say.
      apply: (p) => {
        const { a, c, moved } = bs(p);
        return a - c === 1 ? null : num(q(moved - (a - c)));
      },
      working: (p) => {
        const { a, c, moved } = bs(p);
        const k = a - c;
        return tr`${xTerm(k)} = ${moved}, so x = ${moved} − ${k} = ${neg(moved - k)}`;
      },
      fix: 'A number stuck to x is multiplying it. You undo a multiplication by dividing, not by subtracting.',
    },
  ],
};

// ---------- Percentages ----------

type PctTpl = 'of' | 'increase' | 'decrease';
const PERCENTS = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75];
const pc = (p: Problem) => {
  const [pct, a] = [n(p, 'p'), n(p, 'a')];
  return { pct, a, part: q(pct * a, 100) };
};

export const percentChange: Family = {
  id: 'percent-change',
  pack: 'math',
  title: 'Percentages',
  instruction: 'Work out the result.',
  answerKind: 'number',
  synth: { consts: [100], decimal: true },
  generate(rng: Rng): Problem {
    const tpl = pick<PctTpl>(rng, ['of', 'increase', 'decrease']);
    const pct = pick(rng, PERCENTS);
    // Smallest amount whose pct % is a whole number.
    const unit = 100 / gcd(pct, 100);
    let a = 0;
    while (a <= pct || a === 100 || a > 400) a = unit * int(rng, 1, Math.floor(400 / unit));
    const prompt = tpl === 'of' ? tr`${pct} % of ${a}` : tpl === 'increase' ? tr`Increase ${a} by ${pct} %` : tr`Decrease ${a} by ${pct} %`;
    return { family: 'percent-change', tpl, prompt, data: { p: pct, a } };
  },
  correct(p) {
    const { a, part } = pc(p);
    if (p.tpl === 'of') return numDec(part);
    return numDec(p.tpl === 'increase' ? q(a * part.d + part.n, part.d) : q(a * part.d - part.n, part.d));
  },
  solve(p) {
    const { pct, a, part } = pc(p);
    const steps = [
      tr`${pct} % means ${pct} out of every 100: multiply by ${pct}, then divide by 100`,
      tr`${pct} × ${a} = ${pct * a}, and ${pct * a} ÷ 100 = ${shDec(part)}`,
    ];
    if (p.tpl === 'increase') steps.push(tr`Add it on: ${a} + ${shDec(part)} = ${shDec(q(a * part.d + part.n, part.d))}`);
    if (p.tpl === 'decrease') steps.push(tr`Take it off: ${a} − ${shDec(part)} = ${shDec(q(a * part.d - part.n, part.d))}`);
    return steps;
  },
  rules: [
    {
      // plausible: not sourced (treating the percentage as a plain number to add or take away)
      id: 'percent-change/plain-number',
      name: 'Plain adder',
      plain: 'You add or take away the percentage as if it were a plain number.',
      code: 'a ± p',
      prevalence: 0.4,
      apply: (p) => {
        const { pct, a } = pc(p);
        if (p.tpl === 'of') return null;
        return numDec(q(p.tpl === 'increase' ? a + pct : a - pct));
      },
      working: (p) => {
        const { pct, a } = pc(p);
        return p.tpl === 'increase' ? tr`${a} + ${pct} = ${a + pct}` : tr`${a} − ${pct} = ${a - pct}`;
      },
      fix: '25 % is not 25 of anything: it is 25 out of every 100. Work out that part of the amount first, then add it or take it off.',
    },
    {
      // plausible: not sourced (stopping at the percentage part and forgetting to add it to, or take it from, the original)
      id: 'percent-change/part-only',
      name: 'Halfway stopper',
      plain: 'You work out the percentage part and stop there, without adding it on or taking it off.',
      code: 'a * p / 100',
      prevalence: 0.35,
      apply: (p) => (p.tpl === 'of' ? null : numDec(pc(p).part)),
      working: (p) => {
        const { pct, a, part } = pc(p);
        return tr`${pct} × ${a} ÷ 100 = ${shDec(part)}`;
      },
      fix: 'The part is only the change. To increase, add it to the amount; to decrease, take it away from the amount.',
    },
    {
      // plausible: not sourced (dividing by the percentage instead of finding p out of every 100)
      id: 'percent-change/divide-by-percent',
      name: 'Percent divider',
      plain: 'You find the percentage part by dividing the amount by the percentage.',
      code: 'a / p',
      prevalence: 0.25,
      apply: (p) => {
        const { pct, a } = pc(p);
        const wrongPart = q(a, pct);
        if (p.tpl === 'of') return numDec(wrongPart);
        const total = p.tpl === 'increase' ? q(a * wrongPart.d + wrongPart.n, wrongPart.d) : q(a * wrongPart.d - wrongPart.n, wrongPart.d);
        return numDec(total);
      },
      working: (p) => {
        const { pct, a } = pc(p);
        const wrongPart = q(a, pct);
        if (p.tpl === 'of') return tr`${a} ÷ ${pct} = ${shDec(wrongPart)}`;
        const total = p.tpl === 'increase' ? q(a * wrongPart.d + wrongPart.n, wrongPart.d) : q(a * wrongPart.d - wrongPart.n, wrongPart.d);
        return tr`${a} ÷ ${pct} = ${shDec(wrongPart)}, then ${a} ${p.tpl === 'increase' ? '+' : '−'} ${shDec(wrongPart)} = ${shDec(total)}`;
      },
      fix: 'Dividing by the percentage only works for 10 %. For p %, divide by 100 and multiply by p.',
    },
  ],
};

export const algebraFamilies: Family[] = [powerRules, bracketEquations, bothSidesEquations, percentChange];
