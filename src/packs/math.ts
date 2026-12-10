import { add, keyOf, lcm, q, showQ, type Q } from '../engine/rational';
import { int, pick, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

const num = (value: Q, show?: string): Out => ({ key: keyOf(value), show: show ?? showQ(value) });
const n = (p: Problem, name: string): number => p.data[name] as number;
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (value: number): string => String(value).split('').map((c) => SUP[c] ?? c).join('');
/** Minus sign for text shown to people. */
const neg = (value: number): string => (value < 0 ? `−${-value}` : String(value));

// ---------- Adding fractions with different denominators ----------

const DENOMINATORS = [2, 3, 4, 5, 6, 8, 10, 12];
const fr = (p: Problem) => ({ a: n(p, 'a'), b: n(p, 'b'), c: n(p, 'c'), d: n(p, 'd') });

export const fractionAddition: Family = {
  id: 'frac-add',
  pack: 'math',
  title: 'Adding fractions',
  instruction: 'Add the fractions.',
  answerKind: 'number',
  synth: { atoms: [{ code: 'lcm(b, d)', fn: (e) => lcm(e.b, e.d) }, { code: 'max(b, d)', fn: (e) => Math.max(e.b, e.d) }] },
  generate(rng: Rng): Problem {
    const b = pick(rng, DENOMINATORS);
    let d = pick(rng, DENOMINATORS);
    while (d === b) d = pick(rng, DENOMINATORS);
    const a = int(rng, 1, b - 1);
    const c = int(rng, 1, d - 1);
    return { family: 'frac-add', tpl: 'unlike', prompt: `${a}/${b} + ${c}/${d}`, data: { a, b, c, d } };
  },
  correct: (p) => num(add(q(n(p, 'a'), n(p, 'b')), q(n(p, 'c'), n(p, 'd')))),
  solve(p) {
    const { a, b, c, d } = fr(p);
    const common = lcm(b, d);
    const [top1, top2] = [(a * common) / b, (c * common) / d];
    const sum = q(top1 + top2, common);
    const steps = [
      tr`Same bottom for both: ${common}`,
      tr`${a}/${b} = ${top1}/${common} and ${c}/${d} = ${top2}/${common}`,
      tr`Add only the tops: ${top1} + ${top2} = ${top1 + top2}, so ${top1 + top2}/${common}`,
    ];
    if (showQ(sum) !== tr`${top1 + top2}/${common}`) steps.push(tr`Simplify: ${showQ(sum)}`);
    return steps;
  },
  rules: [
    {
      id: 'frac-add/tops-and-bottoms',
      name: 'Top-and-bottom adder',
      plain: 'You add the tops together and the bottoms together.',
      code: '(a + c) / (b + d)',
      prevalence: 0.5,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return num(q(a + c, b + d), `${a + c}/${b + d}`);
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        return tr`(${a} + ${c}) / (${b} + ${d}) = ${a + c}/${b + d}`;
      },
      fix: 'Fractions need the same bottom before you can add them. Give both the same bottom, then add only the tops.',
    },
    {
      id: 'frac-add/common-bottom-same-tops',
      name: 'Bottom fixer',
      plain: 'You find the common bottom, but you add the old tops without changing them.',
      code: '(a + c) / lcm(b, d)',
      prevalence: 0.2,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return num(q(a + c, lcm(b, d)), `${a + c}/${lcm(b, d)}`);
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        return tr`common bottom ${lcm(b, d)}, tops left as they were: (${a} + ${c}) / ${lcm(b, d)} = ${a + c}/${lcm(b, d)}`;
      },
      fix: 'When the bottom changes, the top has to change by the same amount. If the bottom is multiplied by 2, so is the top.',
    },
    {
      id: 'frac-add/multiply-bottoms-same-tops',
      name: 'Bottom multiplier',
      plain: 'You multiply the bottoms, but you add the old tops without changing them.',
      code: '(a + c) / (b * d)',
      prevalence: 0.2,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return num(q(a + c, b * d), `${a + c}/${b * d}`);
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        return tr`(${a} + ${c}) / (${b} × ${d}) = ${a + c}/${b * d}`;
      },
      fix: 'Multiplying the bottoms is fine, but each top must be multiplied by the other fraction’s bottom too.',
    },
    {
      id: 'frac-add/bigger-bottom',
      name: 'Bigger-bottom keeper',
      plain: 'You add the tops and keep the bigger bottom.',
      code: '(a + c) / max(b, d)',
      prevalence: 0.1,
      apply: (p) => {
        const { a, b, c, d } = fr(p);
        return num(q(a + c, Math.max(b, d)), `${a + c}/${Math.max(b, d)}`);
      },
      working: (p) => {
        const { a, b, c, d } = fr(p);
        return tr`(${a} + ${c}) over the bigger bottom = ${a + c}/${Math.max(b, d)}`;
      },
      fix: 'Both fractions have to be rewritten with the same bottom. You cannot keep one bottom and leave its top alone.',
    },
  ],
};

// ---------- Order of operations ----------

type OrderTpl = 'add-mul' | 'sub-mul' | 'add-div' | 'sub-div' | 'mul-add-mul';
const OPS: Record<Exclude<OrderTpl, 'mul-add-mul'>, [first: string, second: string]> = {
  'add-mul': ['+', '×'], 'sub-mul': ['−', '×'], 'add-div': ['+', '÷'], 'sub-div': ['−', '÷'],
};
const calc = (x: number, op: string, y: number): number => (op === '+' ? x + y : op === '−' ? x - y : op === '×' ? x * y : x / y);

function leftToRight(p: Problem): { out: Out; working: string } {
  const [a, b, c, d] = [n(p, 'a'), n(p, 'b'), n(p, 'c'), n(p, 'd')];
  if (p.tpl === 'mul-add-mul') {
    const value = (a * b + c) * d;
    return { out: num(q(value)), working: tr`${a} × ${b} = ${a * b}, then + ${c} = ${a * b + c}, then × ${d} = ${value}` };
  }
  const [op1, op2] = OPS[p.tpl as Exclude<OrderTpl, 'mul-add-mul'>];
  const first = calc(a, op1, b);
  const value = op2 === '×' ? q(first * c) : q(first, c);
  return { out: num(value), working: tr`${a} ${op1} ${b} = ${neg(first)}, then ${op2} ${c} = ${showQ(value)}` };
}

export const orderOfOperations: Family = {
  id: 'order-ops',
  pack: 'math',
  title: 'Order of operations',
  instruction: 'Work out the result.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const tpl = pick<OrderTpl>(rng, ['add-mul', 'sub-mul', 'add-div', 'sub-div', 'mul-add-mul']);
    if (tpl === 'add-mul') {
      const [a, b, c] = [int(rng, 2, 9), int(rng, 2, 6), int(rng, 2, 6)];
      return { family: 'order-ops', tpl, prompt: `${a} + ${b} × ${c}`, data: { a, b, c } };
    }
    if (tpl === 'sub-mul') {
      const [b, c] = [int(rng, 2, 5), int(rng, 2, 5)];
      const a = b * c + int(rng, 1, 9);
      return { family: 'order-ops', tpl, prompt: `${a} − ${b} × ${c}`, data: { a, b, c } };
    }
    if (tpl === 'add-div') {
      const c = int(rng, 2, 5);
      const [a, b] = [c * int(rng, 1, 4), c * int(rng, 2, 6)];
      return { family: 'order-ops', tpl, prompt: `${a} + ${b} ÷ ${c}`, data: { a, b, c } };
    }
    if (tpl === 'sub-div') {
      const c = int(rng, 2, 5);
      const j = int(rng, 1, 4);
      const [a, b] = [c * (j + int(rng, 1, 4)), c * j];
      return { family: 'order-ops', tpl, prompt: `${a} − ${b} ÷ ${c}`, data: { a, b, c } };
    }
    const [a, b, c, d] = [int(rng, 2, 5), int(rng, 2, 5), int(rng, 2, 5), int(rng, 2, 5)];
    return { family: 'order-ops', tpl, prompt: `${a} × ${b} + ${c} × ${d}`, data: { a, b, c, d } };
  },
  correct(p) {
    const [a, b, c, d] = [n(p, 'a'), n(p, 'b'), n(p, 'c'), n(p, 'd')];
    if (p.tpl === 'mul-add-mul') return num(q(a * b + c * d));
    const [op1, op2] = OPS[p.tpl as Exclude<OrderTpl, 'mul-add-mul'>];
    return num(q(calc(a, op1, calc(b, op2, c))));
  },
  solve(p) {
    const [a, b, c, d] = [n(p, 'a'), n(p, 'b'), n(p, 'c'), n(p, 'd')];
    if (p.tpl === 'mul-add-mul') {
      return [tr`× first, both of them: ${a} × ${b} = ${a * b} and ${c} × ${d} = ${c * d}`, tr`Then +: ${a * b} + ${c * d} = ${a * b + c * d}`];
    }
    const [op1, op2] = OPS[p.tpl as Exclude<OrderTpl, 'mul-add-mul'>];
    const inner = calc(b, op2, c);
    return [tr`${op2} goes first: ${b} ${op2} ${c} = ${inner}`, tr`Then ${op1}: ${a} ${op1} ${inner} = ${calc(a, op1, inner)}`];
  },
  rules: [
    {
      id: 'order-ops/left-to-right',
      name: 'Left-to-right reader',
      plain: 'You calculate from left to right, like reading, instead of doing × and ÷ first.',
      code: '((a op1 b) op2 c)',
      prevalence: 0.8,
      apply: (p) => leftToRight(p).out,
      working: (p) => leftToRight(p).working,
      fix: '× and ÷ always go before + and −, wherever they are in the line.',
    },
    {
      id: 'order-ops/addition-first',
      name: 'Addition-first fan',
      plain: 'You do + and − before × and ÷.',
      code: 'a * (b + c) * d',
      prevalence: 0.2,
      apply(p) {
        if (p.tpl !== 'mul-add-mul') return leftToRight(p).out;
        return num(q(n(p, 'a') * (n(p, 'b') + n(p, 'c')) * n(p, 'd')));
      },
      working(p) {
        if (p.tpl !== 'mul-add-mul') return leftToRight(p).working;
        const [a, b, c, d] = [n(p, 'a'), n(p, 'b'), n(p, 'c'), n(p, 'd')];
        return tr`${b} + ${c} = ${b + c} first, then ${a} × ${b + c} × ${d} = ${a * (b + c) * d}`;
      },
      fix: '+ and − wait until every × and ÷ is done.',
    },
  ],
};

// ---------- Squares of negative numbers ----------

export const negativeSquares: Family = {
  id: 'neg-sq',
  pack: 'math',
  title: 'Squares and minus signs',
  instruction: 'Work out the result.',
  answerKind: 'number',
  synth: { consts: [2], signed: true },
  generate(rng: Rng): Problem {
    const a = int(rng, 2, 9);
    return rng() < 0.6
      ? { family: 'neg-sq', tpl: 'neg', prompt: `−${a}²`, data: { a } }
      : { family: 'neg-sq', tpl: 'paren', prompt: `(−${a})²`, data: { a } };
  },
  correct: (p) => num(q(p.tpl === 'neg' ? -(n(p, 'a') ** 2) : n(p, 'a') ** 2)),
  solve(p) {
    const a = n(p, 'a');
    return p.tpl === 'neg'
      ? [tr`No brackets: the square belongs only to the ${a}. ${a}² = ${a * a}`, tr`The minus is put in front afterwards: −${a * a}`]
      : [tr`Brackets: the minus is squared too. (−${a}) × (−${a})`, tr`Minus times minus is plus: ${a * a}`];
  },
  rules: [
    {
      id: 'neg-sq/minus-inside',
      name: 'Minus swallower',
      plain: 'You square the minus sign too, even when there are no brackets.',
      code: '-a² → (-a)²',
      prevalence: 0.55,
      apply: (p) => (p.tpl === 'neg' ? num(q(n(p, 'a') ** 2)) : null),
      working: (p) => tr`(−${n(p, 'a')}) × (−${n(p, 'a')}) = ${n(p, 'a') ** 2}`,
      fix: 'Without brackets the square belongs only to the number. −3² means −(3²), which is −9.',
    },
    {
      id: 'neg-sq/always-negative',
      name: 'Minus keeper',
      plain: 'You keep the minus sign after squaring, even when it is inside the brackets.',
      code: '(-a)² → -(a²)',
      prevalence: 0.25,
      apply: (p) => (p.tpl === 'paren' ? num(q(-(n(p, 'a') ** 2))) : null),
      working: (p) => tr`${n(p, 'a')} × ${n(p, 'a')} = ${n(p, 'a') ** 2}, and the minus stays: −${n(p, 'a') ** 2}`,
      fix: 'Brackets mean the minus is squared as well. (−3) × (−3) is positive: 9.',
    },
    {
      id: 'neg-sq/double',
      name: 'Doubler',
      plain: 'You multiply by 2 instead of squaring.',
      code: '-(a * 2)',
      prevalence: 0.2,
      apply: (p) => num(q(-2 * n(p, 'a'))),
      working: (p) => tr`${n(p, 'a')} × 2 = ${2 * n(p, 'a')}, with the minus: −${2 * n(p, 'a')}`,
      fix: 'Squaring means multiplying the number by itself, not by 2.',
    },
  ],
};

// ---------- Basic powers ----------

export const basicPowers: Family = {
  id: 'pow-basic',
  pack: 'math',
  title: 'Powers',
  instruction: 'Work out the result.',
  answerKind: 'number',
  synth: { consts: [1, 2], atoms: [{ code: 'a ** e', fn: (e) => e.a ** e.e }] },
  generate(rng: Rng): Problem {
    if (rng() < 0.3) {
      const a = int(rng, 2, 9);
      return { family: 'pow-basic', tpl: 'zero', prompt: `${a}${sup(0)}`, data: { a, e: 0 } };
    }
    let a = int(rng, 2, 5);
    const e = int(rng, 2, 4);
    if (a === 2 && e === 2) a = 3; // 2² = 2 × 2 would hide the bug
    return { family: 'pow-basic', tpl: 'pow', prompt: `${a}${sup(e)}`, data: { a, e } };
  },
  correct: (p) => num(q(n(p, 'a') ** n(p, 'e'))),
  solve(p) {
    const [a, e] = [n(p, 'a'), n(p, 'e')];
    if (p.tpl === 'zero') return [tr`Each step down divides by ${a}: ${a}² = ${a * a}, ${a}¹ = ${a}`, tr`One more step: ${a}⁰ = ${a} ÷ ${a} = 1`];
    return [tr`The exponent says how many times ${a} is multiplied by itself: ${Array(e).fill(a).join(' × ')}`, tr`= ${a ** e}`];
  },
  rules: [
    {
      id: 'pow-basic/times-exponent',
      name: 'Exponent multiplier',
      plain: 'You multiply the base by the exponent.',
      code: 'a * e',
      prevalence: 0.5,
      apply: (p) => num(q(n(p, 'a') * n(p, 'e'))),
      working: (p) => tr`${n(p, 'a')} × ${n(p, 'e')} = ${n(p, 'a') * n(p, 'e')}`,
      fix: 'The exponent is not a factor. It says how many times to multiply the base by itself.',
    },
    {
      id: 'pow-basic/zero-is-zero',
      name: 'Zero maker',
      plain: 'You think anything to the power of 0 is 0.',
      code: 'a⁰ → 0',
      prevalence: 0.3,
      apply: (p) => (p.tpl === 'zero' ? num(q(0)) : null),
      working: (p) => tr`power of 0, so ${n(p, 'a')}${sup(0)} = 0`,
      fix: 'A power of 0 gives 1, not 0. Each step down divides by the base: 7² = 49, 7¹ = 7, 7⁰ = 1.',
    },
    {
      id: 'pow-basic/zero-is-base',
      name: 'Zero ignorer',
      plain: 'You think a power of 0 leaves the number as it is.',
      code: 'a⁰ → a',
      prevalence: 0.2,
      apply: (p) => (p.tpl === 'zero' ? num(q(n(p, 'a'))) : null),
      working: (p) => tr`power of 0 changes nothing, so ${n(p, 'a')}${sup(0)} = ${n(p, 'a')}`,
      fix: 'The number itself is the power of 1. One step lower, the power of 0, is the number divided by itself: 1.',
    },
  ],
};

// ---------- Subtracting a negative ----------

export const subtractNegative: Family = {
  id: 'int-sub-neg',
  pack: 'math',
  title: 'Subtracting a negative number',
  instruction: 'Work out the result.',
  answerKind: 'number',
  synth: { signed: true },
  generate(rng: Rng): Problem {
    const a = int(rng, 1, 9);
    let b = int(rng, 1, 9);
    if (b === a) b = a === 9 ? 8 : a + 1;
    return { family: 'int-sub-neg', tpl: 'sub-neg', prompt: `${a} − (−${b})`, data: { a, b } };
  },
  correct: (p) => num(q(n(p, 'a') + n(p, 'b'))),
  solve: (p) => [tr`Taking away a negative is the same as adding: ${n(p, 'a')} − (−${n(p, 'b')}) = ${n(p, 'a')} + ${n(p, 'b')}`, tr`= ${n(p, 'a') + n(p, 'b')}`],
  rules: [
    {
      id: 'int-sub-neg/ignore-double-minus',
      name: 'Double-minus dropper',
      plain: 'You treat “minus a negative” as a normal subtraction.',
      code: 'a - b',
      prevalence: 0.7,
      apply: (p) => num(q(n(p, 'a') - n(p, 'b'))),
      working: (p) => tr`${n(p, 'a')} − ${n(p, 'b')} = ${neg(n(p, 'a') - n(p, 'b'))}`,
      fix: 'Two minus signs next to each other turn into a plus.',
    },
    {
      id: 'int-sub-neg/all-negative',
      name: 'Minus spreader',
      plain: 'You add the numbers and make the result negative because you saw two minus signs.',
      code: '-(a + b)',
      prevalence: 0.3,
      apply: (p) => num(q(-(n(p, 'a') + n(p, 'b')))),
      working: (p) => tr`${n(p, 'a')} + ${n(p, 'b')} = ${n(p, 'a') + n(p, 'b')}, two minus signs so −${n(p, 'a') + n(p, 'b')}`,
      fix: 'The two minus signs cancel each other out. They do not make the result negative.',
    },
  ],
};

// ---------- Multiplying with negatives ----------

export const multiplyNegatives: Family = {
  id: 'int-mult',
  pack: 'math',
  title: 'Multiplying negative numbers',
  instruction: 'Work out the result.',
  answerKind: 'number',
  synth: { signed: true },
  generate(rng: Rng): Problem {
    const [a, b] = [int(rng, 2, 9), int(rng, 2, 9)];
    return rng() < 0.6
      ? { family: 'int-mult', tpl: 'neg-neg', prompt: `(−${a}) × (−${b})`, data: { a, b } }
      : { family: 'int-mult', tpl: 'neg-pos', prompt: `(−${a}) × ${b}`, data: { a, b } };
  },
  correct: (p) => num(q(p.tpl === 'neg-neg' ? n(p, 'a') * n(p, 'b') : -n(p, 'a') * n(p, 'b'))),
  solve(p) {
    const product = n(p, 'a') * n(p, 'b');
    return p.tpl === 'neg-neg'
      ? [tr`Multiply the numbers: ${n(p, 'a')} × ${n(p, 'b')} = ${product}`, tr`Two negatives: the signs cancel, so ${product}`]
      : [tr`Multiply the numbers: ${n(p, 'a')} × ${n(p, 'b')} = ${product}`, tr`One negative: the result is negative, so −${product}`];
  },
  rules: [
    {
      id: 'int-mult/negatives-stay-negative',
      name: 'Minus hoarder',
      plain: 'You think negative times negative is still negative.',
      code: '(-a) * (-b) → -(a * b)',
      prevalence: 0.75,
      apply: (p) => (p.tpl === 'neg-neg' ? num(q(-n(p, 'a') * n(p, 'b'))) : null),
      working: (p) => tr`${n(p, 'a')} × ${n(p, 'b')} = ${n(p, 'a') * n(p, 'b')}, both negative so −${n(p, 'a') * n(p, 'b')}`,
      fix: 'Negative times negative is positive: the two minus signs cancel each other out.',
    },
    {
      id: 'int-mult/sign-forgetter',
      name: 'Sign forgetter',
      plain: 'You multiply the numbers and leave the sign out.',
      code: '(-a) * b → a * b',
      prevalence: 0.25,
      apply: (p) => (p.tpl === 'neg-pos' ? num(q(n(p, 'a') * n(p, 'b'))) : null),
      working: (p) => tr`${n(p, 'a')} × ${n(p, 'b')} = ${n(p, 'a') * n(p, 'b')}`,
      fix: 'One negative factor makes the whole result negative.',
    },
  ],
};

// ---------- Two-step linear equations ----------

const eq = (p: Problem) => ({ a: n(p, 'a'), b: n(p, 'b'), c: n(p, 'c'), plus: p.tpl === 'plus' });

export const linearEquations: Family = {
  id: 'linear-eq',
  pack: 'math',
  title: 'Solving equations',
  instruction: 'Find x.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const a = int(rng, 2, 6);
    const x = int(rng, 2, 9);
    const b = int(rng, 1, 12);
    if (rng() < 0.6 || a * x - b <= 0) {
      return { family: 'linear-eq', tpl: 'plus', prompt: `${a}x + ${b} = ${a * x + b}`, data: { a, b, c: a * x + b } };
    }
    return { family: 'linear-eq', tpl: 'minus', prompt: `${a}x − ${b} = ${a * x - b}`, data: { a, b, c: a * x - b } };
  },
  correct: (p) => {
    const { a, b, c, plus } = eq(p);
    return num(q(plus ? c - b : c + b, a));
  },
  solve(p) {
    const { a, b, c, plus } = eq(p);
    const moved = plus ? c - b : c + b;
    return [
      tr`Move the ${plus ? '+' : '−'} ${b} across; its sign flips: ${a}x = ${c} ${plus ? '−' : '+'} ${b} = ${moved}`,
      tr`${a}x means ${a} times x, so divide by ${a}: x = ${moved} ÷ ${a} = ${showQ(q(moved, a))}`,
    ];
  },
  rules: [
    {
      id: 'linear-eq/no-sign-flip',
      name: 'Sign carrier',
      plain: 'You move a number to the other side without changing its sign.',
      code: '(c + b) / a',
      prevalence: 0.45,
      apply: (p) => {
        const { a, b, c, plus } = eq(p);
        return num(q(plus ? c + b : c - b, a));
      },
      working: (p) => {
        const { a, b, c, plus } = eq(p);
        const moved = plus ? c + b : c - b;
        return tr`${a}x = ${c} ${plus ? '+' : '−'} ${b} = ${moved}, so x = ${moved} ÷ ${a} = ${showQ(q(moved, a))}`;
      },
      fix: 'When a number crosses the equals sign, its sign flips: + becomes −, and − becomes +.',
    },
    {
      id: 'linear-eq/subtract-coefficient',
      name: 'Coefficient subtractor',
      plain: 'You subtract the number next to x instead of dividing by it.',
      code: '(c - b) - a',
      prevalence: 0.3,
      apply: (p) => {
        const { a, b, c, plus } = eq(p);
        return num(q((plus ? c - b : c + b) - a));
      },
      working: (p) => {
        const { a, b, c, plus } = eq(p);
        const moved = plus ? c - b : c + b;
        return tr`${a}x = ${moved}, so x = ${moved} − ${a} = ${neg(moved - a)}`;
      },
      fix: 'A number stuck to x is multiplying it. You undo a multiplication by dividing, not by subtracting.',
    },
    {
      id: 'linear-eq/divide-one-term',
      name: 'Half divider',
      plain: 'You divide only one number by the number next to x, not the whole side.',
      code: 'c / a - b',
      prevalence: 0.25,
      apply: (p) => {
        const { a, b, c, plus } = eq(p);
        return num(add(q(c, a), q(plus ? -b : b)));
      },
      working: (p) => {
        const { a, b, c, plus } = eq(p);
        return tr`x = ${c} ÷ ${a} ${plus ? '−' : '+'} ${b} = ${showQ(add(q(c, a), q(plus ? -b : b)))}`;
      },
      fix: 'First move the loose number across. Only then divide, and divide everything on that side.',
    },
  ],
};

export const mathFamilies: Family[] = [
  fractionAddition,
  orderOfOperations,
  negativeSquares,
  basicPowers,
  subtractNegative,
  multiplyNegatives,
  linearEquations,
];
