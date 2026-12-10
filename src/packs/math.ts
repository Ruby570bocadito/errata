import { add, keyOf, lcm, q, showQ, type Q } from '../engine/rational';
import { int, pick, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';

const num = (value: Q, show?: string): Out => ({ key: keyOf(value), show: show ?? showQ(value) });
const n = (p: Problem, name: string): number => p.data[name] as number;
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (value: number): string => String(value).split('').map((c) => SUP[c] ?? c).join('');

// ---------- Adding fractions with different denominators ----------

const DENOMINATORS = [2, 3, 4, 5, 6, 8, 10, 12];

export const fractionAddition: Family = {
  id: 'frac-add',
  pack: 'math',
  title: 'Adding fractions',
  instruction: 'Add the fractions.',
  answerKind: 'number',
  generate(rng: Rng): Problem {
    const b = pick(rng, DENOMINATORS);
    let d = pick(rng, DENOMINATORS);
    while (d === b) d = pick(rng, DENOMINATORS);
    const a = int(rng, 1, b - 1);
    const c = int(rng, 1, d - 1);
    return { family: 'frac-add', tpl: 'unlike', prompt: `${a}/${b} + ${c}/${d}`, data: { a, b, c, d } };
  },
  correct: (p) => num(add(q(n(p, 'a'), n(p, 'b')), q(n(p, 'c'), n(p, 'd')))),
  rules: [
    {
      id: 'frac-add/tops-and-bottoms',
      name: 'Top-and-bottom adder',
      plain: 'You add the tops together and the bottoms together.',
      code: '(a + c) / (b + d)',
      prevalence: 0.5,
      apply: (p) => {
        const top = n(p, 'a') + n(p, 'c');
        const bottom = n(p, 'b') + n(p, 'd');
        return num(q(top, bottom), `${top}/${bottom}`);
      },
    },
    {
      id: 'frac-add/common-bottom-same-tops',
      name: 'Bottom fixer',
      plain: 'You find the common denominator, but you add the old tops without converting them.',
      code: '(a + c) / lcm(b, d)',
      prevalence: 0.2,
      apply: (p) => {
        const top = n(p, 'a') + n(p, 'c');
        const bottom = lcm(n(p, 'b'), n(p, 'd'));
        return num(q(top, bottom), `${top}/${bottom}`);
      },
    },
    {
      id: 'frac-add/multiply-bottoms-same-tops',
      name: 'Bottom multiplier',
      plain: 'You multiply the bottoms, but you add the old tops without converting them.',
      code: '(a + c) / (b * d)',
      prevalence: 0.2,
      apply: (p) => {
        const top = n(p, 'a') + n(p, 'c');
        const bottom = n(p, 'b') * n(p, 'd');
        return num(q(top, bottom), `${top}/${bottom}`);
      },
    },
    {
      id: 'frac-add/bigger-bottom',
      name: 'Bigger-bottom keeper',
      plain: 'You add the tops and keep the bigger bottom.',
      code: '(a + c) / max(b, d)',
      prevalence: 0.1,
      apply: (p) => {
        const top = n(p, 'a') + n(p, 'c');
        const bottom = Math.max(n(p, 'b'), n(p, 'd'));
        return num(q(top, bottom), `${top}/${bottom}`);
      },
    },
  ],
};

// ---------- Order of operations ----------

type OrderTpl = 'add-mul' | 'sub-mul' | 'add-div' | 'sub-div' | 'mul-add-mul';

export const orderOfOperations: Family = {
  id: 'order-ops',
  pack: 'math',
  title: 'Order of operations',
  instruction: 'Work out the result.',
  answerKind: 'number',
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
    switch (p.tpl as OrderTpl) {
      case 'add-mul': return num(q(a + b * c));
      case 'sub-mul': return num(q(a - b * c));
      case 'add-div': return num(add(q(a), q(b, c)));
      case 'sub-div': return num(add(q(a), q(-b, c)));
      case 'mul-add-mul': return num(q(a * b + c * d));
    }
  },
  rules: [
    {
      id: 'order-ops/left-to-right',
      name: 'Left-to-right reader',
      plain: 'You calculate from left to right, like reading, instead of doing × and ÷ first.',
      code: '((a op1 b) op2 c)',
      prevalence: 0.8,
      apply(p) {
        const [a, b, c, d] = [n(p, 'a'), n(p, 'b'), n(p, 'c'), n(p, 'd')];
        switch (p.tpl as OrderTpl) {
          case 'add-mul': return num(q((a + b) * c));
          case 'sub-mul': return num(q((a - b) * c));
          case 'add-div': return num(q(a + b, c));
          case 'sub-div': return num(q(a - b, c));
          case 'mul-add-mul': return num(q((a * b + c) * d));
        }
      },
    },
    {
      id: 'order-ops/addition-first',
      name: 'Addition-first fan',
      plain: 'You do + and − before × and ÷.',
      code: 'a * (b + c) * d',
      prevalence: 0.2,
      apply(p) {
        const [a, b, c, d] = [n(p, 'a'), n(p, 'b'), n(p, 'c'), n(p, 'd')];
        switch (p.tpl as OrderTpl) {
          case 'add-mul': return num(q((a + b) * c));
          case 'sub-mul': return num(q((a - b) * c));
          case 'add-div': return num(q(a + b, c));
          case 'sub-div': return num(q(a - b, c));
          case 'mul-add-mul': return num(q(a * (b + c) * d));
        }
      },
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
  generate(rng: Rng): Problem {
    const a = int(rng, 2, 9);
    return rng() < 0.6
      ? { family: 'neg-sq', tpl: 'neg', prompt: `−${a}²`, data: { a } }
      : { family: 'neg-sq', tpl: 'paren', prompt: `(−${a})²`, data: { a } };
  },
  correct: (p) => num(q(p.tpl === 'neg' ? -(n(p, 'a') ** 2) : n(p, 'a') ** 2)),
  rules: [
    {
      id: 'neg-sq/minus-inside',
      name: 'Minus swallower',
      plain: 'You square the minus sign too, even when there are no brackets.',
      code: '-a² → (-a)²',
      prevalence: 0.55,
      apply: (p) => (p.tpl === 'neg' ? num(q(n(p, 'a') ** 2)) : null),
    },
    {
      id: 'neg-sq/always-negative',
      name: 'Minus keeper',
      plain: 'You keep the minus sign after squaring, even when it is inside the brackets.',
      code: '(-a)² → -(a²)',
      prevalence: 0.25,
      apply: (p) => (p.tpl === 'paren' ? num(q(-(n(p, 'a') ** 2))) : null),
    },
    {
      id: 'neg-sq/double',
      name: 'Doubler',
      plain: 'You multiply by 2 instead of squaring.',
      code: '-(a * 2)',
      prevalence: 0.2,
      apply: (p) => num(q(-2 * n(p, 'a'))),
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
  rules: [
    {
      id: 'pow-basic/times-exponent',
      name: 'Exponent multiplier',
      plain: 'You multiply the base by the exponent.',
      code: 'a * e',
      prevalence: 0.5,
      apply: (p) => num(q(n(p, 'a') * n(p, 'e'))),
    },
    {
      id: 'pow-basic/zero-is-zero',
      name: 'Zero maker',
      plain: 'You think anything to the power of 0 is 0.',
      code: 'a⁰ → 0',
      prevalence: 0.3,
      apply: (p) => (p.tpl === 'zero' ? num(q(0)) : null),
    },
    {
      id: 'pow-basic/zero-is-base',
      name: 'Zero ignorer',
      plain: 'You think a power of 0 leaves the number as it is.',
      code: 'a⁰ → a',
      prevalence: 0.2,
      apply: (p) => (p.tpl === 'zero' ? num(q(n(p, 'a'))) : null),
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
  generate(rng: Rng): Problem {
    const a = int(rng, 1, 9);
    let b = int(rng, 1, 9);
    if (b === a) b = a === 9 ? 8 : a + 1;
    return { family: 'int-sub-neg', tpl: 'sub-neg', prompt: `${a} − (−${b})`, data: { a, b } };
  },
  correct: (p) => num(q(n(p, 'a') + n(p, 'b'))),
  rules: [
    {
      id: 'int-sub-neg/ignore-double-minus',
      name: 'Double-minus dropper',
      plain: 'You treat “minus a negative” as a normal subtraction.',
      code: 'a - b',
      prevalence: 0.7,
      apply: (p) => num(q(n(p, 'a') - n(p, 'b'))),
    },
    {
      id: 'int-sub-neg/all-negative',
      name: 'Minus spreader',
      plain: 'You add the numbers and make the result negative because you saw two minus signs.',
      code: '-(a + b)',
      prevalence: 0.3,
      apply: (p) => num(q(-(n(p, 'a') + n(p, 'b')))),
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
  generate(rng: Rng): Problem {
    const [a, b] = [int(rng, 2, 9), int(rng, 2, 9)];
    return rng() < 0.6
      ? { family: 'int-mult', tpl: 'neg-neg', prompt: `(−${a}) × (−${b})`, data: { a, b } }
      : { family: 'int-mult', tpl: 'neg-pos', prompt: `(−${a}) × ${b}`, data: { a, b } };
  },
  correct: (p) => num(q(p.tpl === 'neg-neg' ? n(p, 'a') * n(p, 'b') : -n(p, 'a') * n(p, 'b'))),
  rules: [
    {
      id: 'int-mult/negatives-stay-negative',
      name: 'Minus hoarder',
      plain: 'You think negative times negative is still negative.',
      code: '(-a) * (-b) → -(a * b)',
      prevalence: 0.75,
      apply: (p) => (p.tpl === 'neg-neg' ? num(q(-n(p, 'a') * n(p, 'b'))) : null),
    },
    {
      id: 'int-mult/sign-forgetter',
      name: 'Sign forgetter',
      plain: 'You multiply the numbers and leave the sign out.',
      code: '(-a) * b → a * b',
      prevalence: 0.25,
      apply: (p) => (p.tpl === 'neg-pos' ? num(q(n(p, 'a') * n(p, 'b'))) : null),
    },
  ],
};

// ---------- One-step-and-a-half linear equations ----------

export const linearEquations: Family = {
  id: 'linear-eq',
  pack: 'math',
  title: 'Solving equations',
  instruction: 'Find x.',
  answerKind: 'number',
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
    const [a, b, c] = [n(p, 'a'), n(p, 'b'), n(p, 'c')];
    return num(q(p.tpl === 'plus' ? c - b : c + b, a));
  },
  rules: [
    {
      id: 'linear-eq/no-sign-flip',
      name: 'Sign carrier',
      plain: 'You move a number to the other side without changing its sign.',
      code: '(c + b) / a',
      prevalence: 0.45,
      apply: (p) => {
        const [a, b, c] = [n(p, 'a'), n(p, 'b'), n(p, 'c')];
        return num(q(p.tpl === 'plus' ? c + b : c - b, a));
      },
    },
    {
      id: 'linear-eq/subtract-coefficient',
      name: 'Coefficient subtractor',
      plain: 'You subtract the number next to x instead of dividing by it.',
      code: '(c - b) - a',
      prevalence: 0.3,
      apply: (p) => {
        const [a, b, c] = [n(p, 'a'), n(p, 'b'), n(p, 'c')];
        return num(q((p.tpl === 'plus' ? c - b : c + b) - a));
      },
    },
    {
      id: 'linear-eq/divide-one-term',
      name: 'Half divider',
      plain: 'You divide only one number by the coefficient, not the whole side.',
      code: 'c / a - b',
      prevalence: 0.25,
      apply: (p) => {
        const [a, b, c] = [n(p, 'a'), n(p, 'b'), n(p, 'c')];
        return num(p.tpl === 'plus' ? add(q(c, a), q(-b)) : add(q(c, a), q(b)));
      },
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
