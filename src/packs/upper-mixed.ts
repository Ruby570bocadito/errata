import { div, keyOf, mul, q, showQ, type Q } from '../engine/rational';
import { int, pick, pickWeighted, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

// Four micro-skills for ages 16–18 (4.º ESO and Bachillerato): derivatives of powers, moles,
// the second conditional and verb patterns (-ing or to). Same shapes as math.ts, science-more.ts
// and english-more.ts: every number on screen is a value in `data`, nothing hidden varies, and a
// bug returns null where it would write the right answer.

const n = (p: Problem, name: string): number => p.data[name] as number;
const s = (p: Problem, name: string): string => p.data[name] as string;
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (value: number): string => String(value).split('').map((c) => SUP[c] ?? c).join('');
/** Minus sign for text shown to people. */
const neg = (value: number): string => (value < 0 ? `−${-value}` : String(value));
const whole = (value: number): Out => ({ key: keyOf(q(value)), show: String(value) });
const word = (text: string): Out => ({ key: text.toLowerCase(), show: text.toLowerCase() });

// =====================================================================================
// Derivative of a power or a short polynomial, at a point
// =====================================================================================
// mono:        f(x) = a·xᵉ            data { a, e, x }
// poly:        f(x) = xᵉ + b·x        data { e, b, x }
// const-plus:  f(x) = a·xᵉ + c        data { a, e, c, x }
// const-minus: f(x) = a·xᵉ − c        data { a, e, c, x }
// The point x is never 1 (there xᵉ = xᵉ⁻¹ and two bugs would hide) and the generator rejects any
// problem where two answers (right or buggy) coincide, e.g. f(2) = f′(2) for 3x².

type DerTpl = 'mono' | 'poly' | 'const-plus' | 'const-minus';

/** "6x²", "6x", "6", "x²" (coefficient 1), as written by hand. */
function term(coef: number, exp: number): string {
  if (exp === 0) return String(coef);
  const c = coef === 1 ? '' : String(coef);
  return exp === 1 ? `${c}x` : `${c}x${sup(exp)}`;
}
/** "2³", or just "2" for the first power. */
const pw = (base: number, exp: number): string => (exp === 1 ? String(base) : `${base}${sup(exp)}`);

interface DerAnswers {
  right: number;
  keep: number;
  noMul: number;
  evalF: number;
  /** Only for the templates with a constant. */
  constKeep: number | null;
}

function derAnswers(tpl: string, d: Record<string, number | string>): DerAnswers {
  const e = d.e as number;
  const x = d.x as number;
  if (tpl === 'poly') {
    const b = d.b as number;
    return {
      right: e * x ** (e - 1) + b,
      keep: e * x ** e + b * x,
      noMul: x ** (e - 1) + b,
      evalF: x ** e + b * x,
      constKeep: null,
    };
  }
  const a = d.a as number;
  const sign = tpl === 'const-minus' ? -1 : 1;
  const c = tpl === 'mono' ? 0 : sign * (d.c as number);
  const right = a * e * x ** (e - 1);
  return {
    right,
    keep: a * e * x ** e,
    noMul: a * x ** (e - 1),
    evalF: a * x ** e + c,
    constKeep: tpl === 'mono' ? null : right + c,
  };
}
const der = (p: Problem): DerAnswers => derAnswers(p.tpl, p.data);
/** " + 3" or " − 3" for the constant of the const templates. */
const constText = (p: Problem): string => (p.tpl === 'const-minus' ? ` − ${n(p, 'c')}` : ` + ${n(p, 'c')}`);

function derProblem(tpl: DerTpl, data: Record<string, number>): Problem {
  const { a, e, b, x } = data;
  let f: string;
  if (tpl === 'mono') f = term(a, e);
  else if (tpl === 'poly') f = `${term(1, e)} + ${term(b, 1)}`;
  else f = `${term(a, e)}${tpl === 'const-minus' ? ' − ' : ' + '}${data.c}`;
  return { family: 'derivative-power', tpl, prompt: `f(x) = ${f}, f′(${x}) = ?`, data };
}

export const derivativePower: Family = {
  id: 'derivative-power',
  pack: 'math',
  title: 'Derivatives of powers',
  instruction: 'Differentiate, then work out the value at the point.',
  answerKind: 'number',
  synth: {
    consts: [1],
    atoms: [
      { code: 'x ** e', fn: (env) => (env.x === undefined || env.e === undefined ? null : env.x ** env.e) },
      { code: 'x ** (e - 1)', fn: (env) => (env.x === undefined || env.e === undefined ? null : env.x ** (env.e - 1)) },
    ],
  },
  generate(rng: Rng): Problem {
    const tpl = (['mono', 'poly', 'const-plus', 'const-minus'] as const)[pickWeighted(rng, [0.3, 0.3, 0.2, 0.2])];
    for (;;) {
      let data: Record<string, number>;
      if (tpl === 'mono') {
        const [a, e, x] = [int(rng, 2, 6), int(rng, 2, 4), int(rng, 2, 5)];
        if (x ** e > 81) continue;
        data = { a, e, x };
      } else if (tpl === 'poly') {
        const [e, b, x] = [int(rng, 2, 3), int(rng, 2, 9), int(rng, 2, 4)];
        data = { e, b, x };
      } else {
        const [a, e, c, x] = [int(rng, 2, 5), int(rng, 2, 3), int(rng, 1, 9), int(rng, 2, 4)];
        data = { a, e, c, x };
      }
      const ans = derAnswers(tpl, data);
      const all = [ans.right, ans.keep, ans.noMul, ans.evalF, ...(ans.constKeep === null ? [] : [ans.constKeep])];
      if (new Set(all).size !== all.length) continue;
      return derProblem(tpl, data);
    }
  },
  correct: (p) => whole(der(p).right),
  solve(p) {
    const { e, x } = { e: n(p, 'e'), x: n(p, 'x') };
    const right = der(p).right;
    if (p.tpl === 'poly') {
      const b = n(p, 'b');
      return [
        tr`Term by term: (${term(1, e)})′ = ${term(e, e - 1)} and (${term(b, 1)})′ = ${b}`,
        tr`f′(x) = ${term(e, e - 1)} + ${b}`,
        tr`f′(${x}) = ${e} × ${pw(x, e - 1)} + ${b} = ${right}`,
      ];
    }
    const a = n(p, 'a');
    const steps = [tr`Bring the exponent down and lower it by one: (${term(a, e)})′ = ${a} × ${e}${term(1, e - 1)} = ${term(a * e, e - 1)}`];
    if (p.tpl !== 'mono') steps.push(tr`A constant does not change, so its derivative is 0: f′(x) = ${term(a * e, e - 1)}`);
    steps.push(tr`f′(${x}) = ${a * e} × ${pw(x, e - 1)} = ${right}`);
    return steps;
  },
  rules: [
    // plausible: not sourced
    {
      id: 'derivative-power/keep-exponent',
      name: 'Exponent hoarder',
      plain: 'You bring the exponent down in front, but you leave it up there too.',
      code: '(a·xⁿ)′ = a·n·xⁿ',
      prevalence: 0.3,
      apply: (p) => whole(der(p).keep),
      working(p) {
        const [e, x, ans] = [n(p, 'e'), n(p, 'x'), der(p).keep];
        if (p.tpl === 'poly') {
          const b = n(p, 'b');
          return tr`${term(1, e)} + ${term(b, 1)} → ${term(e, e)} + ${term(b, 1)}, so f′(${x}) = ${e} × ${pw(x, e)} + ${b} × ${x} = ${ans}`;
        }
        const a = n(p, 'a');
        return tr`${term(a, e)} → ${term(a * e, e)}, so f′(${x}) = ${a * e} × ${pw(x, e)} = ${ans}`;
      },
      fix: 'The exponent comes down as a factor and the power drops by one: 3x² becomes 6x, not 6x².',
    },
    // plausible: not sourced
    {
      id: 'derivative-power/no-multiply',
      name: 'Silent exponent',
      plain: 'You lower the exponent by one but forget to multiply by it.',
      code: '(a·xⁿ)′ = a·xⁿ⁻¹',
      prevalence: 0.3,
      apply: (p) => whole(der(p).noMul),
      working(p) {
        const [e, x, ans] = [n(p, 'e'), n(p, 'x'), der(p).noMul];
        if (p.tpl === 'poly') {
          const b = n(p, 'b');
          return tr`${term(1, e)} + ${term(b, 1)} → ${term(1, e - 1)} + ${b}, so f′(${x}) = ${pw(x, e - 1)} + ${b} = ${ans}`;
        }
        const a = n(p, 'a');
        return tr`${term(a, e)} → ${term(a, e - 1)}, so f′(${x}) = ${a} × ${pw(x, e - 1)} = ${ans}`;
      },
      fix: 'Two moves, not one: multiply by the exponent, then lower it by one. 3x² → 3 × 2x = 6x.',
    },
    // plausible: not sourced
    {
      id: 'derivative-power/constant-stays',
      name: 'Constant clinger',
      plain: 'You leave the constant in the derivative, as if it were a number times x.',
      code: '(c)′ = c',
      prevalence: 0.2,
      apply: (p) => {
        const k = der(p).constKeep;
        return k === null ? null : whole(k);
      },
      working(p) {
        const [a, e, x] = [n(p, 'a'), n(p, 'e'), n(p, 'x')];
        const ans = der(p).constKeep as number;
        const op = p.tpl === 'const-minus' ? '−' : '+';
        return tr`${term(a, e)}${constText(p)} → ${term(a * e, e - 1)}${constText(p)}, so f′(${x}) = ${a * e} × ${pw(x, e - 1)} ${op} ${n(p, 'c')} = ${neg(ans)}`;
      },
      fix: 'A constant never changes, so its derivative is 0: it simply disappears. (5x² − 3)′ = 10x.',
    },
    // plausible: not sourced
    {
      id: 'derivative-power/evaluate-f',
      name: 'Wrong function',
      plain: 'You put the number into f itself instead of into its derivative.',
      code: 'f′(x₀) → f(x₀)',
      prevalence: 0.2,
      apply: (p) => whole(der(p).evalF),
      working(p) {
        const [e, x, ans] = [n(p, 'e'), n(p, 'x'), der(p).evalF];
        if (p.tpl === 'poly') return tr`f(${x}) = ${pw(x, e)} + ${n(p, 'b')} × ${x} = ${ans}`;
        const op = p.tpl === 'const-minus' ? ' − ' : ' + ';
        const tail = p.tpl === 'mono' ? '' : `${op}${n(p, 'c')}`;
        return tr`f(${x}) = ${n(p, 'a')} × ${pw(x, e)}${tail} = ${neg(ans)}`;
      },
      fix: 'f′(2) asks for the slope at 2, not the height. Differentiate first, then put the number in.',
    },
  ],
};

// =====================================================================================
// Amount of substance: n = m ÷ M
// =====================================================================================
// Every data number has at most three decimals, so q(round(x·1000), 1000) is exact. The pools
// below are filtered at load time so that the right answer and every bug's answer is a finite
// decimal of at most six characters (0.0625, 12800), and no two of them coincide.

const AMOUNTS = [0.2, 0.25, 0.5, 2, 2.5, 4, 5];
const MOLAR = [2, 4, 16, 17, 18, 28, 32, 40, 44, 64, 80, 100];
const exact = (x: number): Q => q(Math.round(x * 1000), 1000);
const dec = (value: Q): string => showQ(value, true);
const decOut = (value: Q): Out => ({ key: keyOf(value), show: dec(value) });

type MoleTpl = 'find-n' | 'find-m' | 'find-M';
/** Right, upside-down (n = M ÷ m), times (n = m × M) and always-multiply answers for an amount and a molar mass. */
function moleAnswers(tpl: MoleTpl, amount: Q, molar: Q): { right: Q; upside: Q; times: Q; always: Q | null } {
  const mass = mul(amount, molar);
  if (tpl === 'find-n') return { right: amount, upside: div(molar, mass), times: mul(mass, molar), always: mul(mass, molar) };
  if (tpl === 'find-m') return { right: mass, upside: div(molar, amount), times: div(amount, molar), always: null };
  return { right: molar, upside: mul(amount, mass), times: div(amount, mass), always: mul(mass, amount) };
}
const shortDecimal = (x: Q): boolean => !dec(x).includes('/') && dec(x).length <= 6;
const MOLE_POOL: Record<MoleTpl, Array<[amount: number, molar: number]>> = { 'find-n': [], 'find-m': [], 'find-M': [] };
for (const tpl of ['find-n', 'find-m', 'find-M'] as const) {
  for (const amount of AMOUNTS) {
    for (const molar of MOLAR) {
      const r = moleAnswers(tpl, exact(amount), q(molar));
      const all = [r.right, r.upside, r.times, ...(r.always ? [r.always] : []), mul(exact(amount), q(molar))];
      if (!all.every(shortDecimal)) continue;
      const keys = [r.right, r.upside, r.times].map(keyOf);
      if (new Set(keys).size !== 3 || (r.always && keyOf(r.always) === keyOf(r.right))) continue;
      MOLE_POOL[tpl].push([amount, molar]);
    }
  }
}

const mN = (p: Problem): Q => exact(n(p, 'n'));
const mM = (p: Problem): Q => exact(n(p, 'M'));
const mMass = (p: Problem): Q => exact(n(p, 'm'));
/** The amount and molar mass of a problem, whichever two are shown. */
function moleOf(p: Problem): { amount: Q; molar: Q } {
  if (p.tpl === 'find-n') return { amount: div(mMass(p), mM(p)), molar: mM(p) };
  if (p.tpl === 'find-m') return { amount: mN(p), molar: mM(p) };
  return { amount: mN(p), molar: div(mMass(p), mN(p)) };
}
const mole = (p: Problem) => {
  const { amount, molar } = moleOf(p);
  return moleAnswers(p.tpl as MoleTpl, amount, molar);
};

export const moleCalc: Family = {
  id: 'mole-calc',
  pack: 'science',
  title: 'Moles, mass and molar mass',
  instruction: 'Find the missing quantity.',
  answerKind: 'number',
  synth: { decimal: true },
  generate(rng: Rng): Problem {
    const tpl = pick<MoleTpl>(rng, ['find-n', 'find-m', 'find-M']);
    const [amount, molar] = pick(rng, MOLE_POOL[tpl]);
    const mass = dec(mul(exact(amount), q(molar)));
    const m = Number(mass);
    if (tpl === 'find-n') return { family: 'mole-calc', tpl, prompt: `m = ${mass} g, M = ${molar} g/mol → n = ? mol`, data: { m, M: molar } };
    if (tpl === 'find-m') return { family: 'mole-calc', tpl, prompt: `n = ${amount} mol, M = ${molar} g/mol → m = ? g`, data: { n: amount, M: molar } };
    return { family: 'mole-calc', tpl, prompt: `m = ${mass} g, n = ${amount} mol → M = ? g/mol`, data: { m, n: amount } };
  },
  correct: (p) => decOut(mole(p).right),
  solve(p) {
    const right = dec(mole(p).right);
    if (p.tpl === 'find-n') return [tr`n = m ÷ M`, tr`n = ${dec(mMass(p))} ÷ ${dec(mM(p))} = ${right} mol`];
    if (p.tpl === 'find-m') return [tr`n = m ÷ M, so m = n × M`, tr`m = ${dec(mN(p))} × ${dec(mM(p))} = ${right} g`];
    return [tr`n = m ÷ M, so M = m ÷ n`, tr`M = ${dec(mMass(p))} ÷ ${dec(mN(p))} = ${right} g/mol`];
  },
  rules: [
    // plausible: not sourced
    {
      id: 'mole-calc/upside-down',
      name: 'Upside-down mole',
      plain: 'You use n = M ÷ m, molar mass over mass, the wrong way round.',
      code: 'n = M / m',
      prevalence: 0.45,
      apply: (p) => decOut(mole(p).upside),
      working(p) {
        const ans = dec(mole(p).upside);
        if (p.tpl === 'find-n') return tr`n = M ÷ m = ${dec(mM(p))} ÷ ${dec(mMass(p))} = ${ans}`;
        if (p.tpl === 'find-m') return tr`m = M ÷ n = ${dec(mM(p))} ÷ ${dec(mN(p))} = ${ans}`;
        return tr`M = n × m = ${dec(mN(p))} × ${dec(mMass(p))} = ${ans}`;
      },
      fix: 'Moles are mass shared out into molar masses: n = m ÷ M, with the grams on top. Check the units: g ÷ (g/mol) = mol.',
    },
    // plausible: not sourced
    {
      id: 'mole-calc/times',
      name: 'Mole multiplier',
      plain: 'You think the moles are the mass times the molar mass, n = m × M.',
      code: 'n = m * M',
      prevalence: 0.3,
      apply: (p) => decOut(mole(p).times),
      working(p) {
        const ans = dec(mole(p).times);
        if (p.tpl === 'find-n') return tr`n = m × M = ${dec(mMass(p))} × ${dec(mM(p))} = ${ans}`;
        if (p.tpl === 'find-m') return tr`m = n ÷ M = ${dec(mN(p))} ÷ ${dec(mM(p))} = ${ans}`;
        return tr`M = n ÷ m = ${dec(mN(p))} ÷ ${dec(mMass(p))} = ${ans}`;
      },
      fix: 'n = m ÷ M: you divide the mass by the molar mass. Only the mass is a product, m = n × M.',
    },
    // plausible: not sourced
    {
      id: 'mole-calc/always-multiply',
      name: 'Times-everything',
      plain: 'Whatever is missing, you multiply the two numbers you are given.',
      code: 'answer = a * b',
      prevalence: 0.25,
      // Finding the mass, multiplying is right, so this bug only shows itself on n and M.
      apply(p) {
        const always = mole(p).always;
        return always ? decOut(always) : null;
      },
      working(p) {
        const ans = dec(mole(p).always ?? q(0));
        if (p.tpl === 'find-n') return tr`n = ${dec(mMass(p))} × ${dec(mM(p))} = ${ans}`;
        return tr`M = ${dec(mMass(p))} × ${dec(mN(p))} = ${ans}`;
      },
      fix: 'Only the mass is a product (m = n × M). Moles and molar mass come from dividing: n = m ÷ M and M = m ÷ n.',
    },
  ],
};

// =====================================================================================
// Second conditional: the verb in the if-clause
// =====================================================================================
// Only verbs with one clear past simple, never "be" (was and were are both accepted there),
// never verbs whose past equals the base form (put, cut), never verbs with two spellings
// (learnt/learned, travelled/traveled). "plan" and "learn" are left out of the to-verbs on purpose:
// "planning on visiting" and "learning how to ride" are right too, and a right answer must never be marked wrong. The sentences are English content: not translated.

/** base → [past simple, he/she/it present, regularised past]. */
const IRREGULAR: Record<string, [past: string, third: string, regular: string]> = {
  have: ['had', 'has', 'haved'],
  know: ['knew', 'knows', 'knowed'],
  win: ['won', 'wins', 'winned'],
  speak: ['spoke', 'speaks', 'speaked'],
  find: ['found', 'finds', 'finded'],
  go: ['went', 'goes', 'goed'],
  eat: ['ate', 'eats', 'eated'],
  see: ['saw', 'sees', 'seed'],
  get: ['got', 'gets', 'getted'],
  buy: ['bought', 'buys', 'buyed'],
  take: ['took', 'takes', 'taked'],
  leave: ['left', 'leaves', 'leaved'],
  write: ['wrote', 'writes', 'writed'],
  spend: ['spent', 'spends', 'spended'],
  come: ['came', 'comes', 'comed'],
  give: ['gave', 'gives', 'gived'],
  do: ['did', 'does', 'doed'],
  sell: ['sold', 'sells', 'selled'],
  tell: ['told', 'tells', 'telled'],
  run: ['ran', 'runs', 'runned'],
};
/** base → [past simple, he/she/it present]. */
const REGULAR: Record<string, [past: string, third: string]> = {
  live: ['lived', 'lives'],
  work: ['worked', 'works'],
  study: ['studied', 'studies'],
  play: ['played', 'plays'],
  own: ['owned', 'owns'],
  listen: ['listened', 'listens'],
  save: ['saved', 'saves'],
  need: ['needed', 'needs'],
  cook: ['cooked', 'cooks'],
  want: ['wanted', 'wants'],
  earn: ['earned', 'earns'],
  use: ['used', 'uses'],
  call: ['called', 'calls'],
  stay: ['stayed', 'stays'],
  rain: ['rained', 'rains'],
  try: ['tried', 'tries'],
  watch: ['watched', 'watches'],
  exercise: ['exercised', 'exercises'],
  open: ['opened', 'opens'],
};

/** [sentence, verb]: the subject is I, you, we or they. */
const COND_IRREGULAR_PLURAL: Array<[string, string]> = [
  ['If I ___ (have) more time, I would learn Japanese.', 'have'],
  ['If we ___ (win) the lottery, we would buy a house by the sea.', 'win'],
  ['If you ___ (know) the answer, would you tell me?', 'know'],
  ['If they ___ (speak) English, they would find a job in London more easily.', 'speak'],
  ['If I ___ (find) a wallet in the street, I would take it to the police.', 'find'],
  ['If we ___ (go) to bed earlier, we wouldn’t be so tired.', 'go'],
  ['If you ___ (eat) more vegetables, you would feel better.', 'eat'],
  ['If I ___ (see) a ghost, I would scream.', 'see'],
  ['If they ___ (get) better marks, their parents would be happy.', 'get'],
  ['If I ___ (buy) a new phone, I would give you my old one.', 'buy'],
  ['If you ___ (take) the train, you would arrive on time.', 'take'],
  ['If we ___ (leave) now, we would catch the last bus.', 'leave'],
  ['If I ___ (write) a book, it would be about my grandmother.', 'write'],
  ['If you ___ (spend) less money on clothes, you could save for a trip.', 'spend'],
  ['If they ___ (come) to the party, we would have a great time.', 'come'],
];
/** [sentence, verb]: the subject is he, she, it or a noun. */
const COND_IRREGULAR_SINGULAR: Array<[string, string]> = [
  ['If she ___ (have) a car, she would drive to school.', 'have'],
  ['If he ___ (know) her address, he would send her a postcard.', 'know'],
  ['If my brother ___ (win) the race, he would get a medal.', 'win'],
  ['If she ___ (speak) French, she would apply for the job in Paris.', 'speak'],
  ['If he ___ (go) to the gym, he would be much fitter.', 'go'],
  ['If it ___ (get) any colder, the lake would freeze.', 'get'],
  ['If Maria ___ (find) a cheaper flat, she would move tomorrow.', 'find'],
  ['If he ___ (eat) less sugar, he would sleep better.', 'eat'],
  ['If my sister ___ (give) me her bike, I would cycle to school.', 'give'],
  ['If she ___ (take) the job, she would earn twice as much.', 'take'],
  ['If he ___ (do) his homework, he would pass the exam.', 'do'],
  ['If the teacher ___ (see) us, she would be angry.', 'see'],
  ['If my dad ___ (sell) his old car, he would buy an electric one.', 'sell'],
  ['If she ___ (tell) the truth, everyone would trust her.', 'tell'],
  ['If he ___ (run) every morning, he would feel much better.', 'run'],
];
const COND_REGULAR_PLURAL: Array<[string, string]> = [
  ['If I ___ (live) in London, I would go to the theatre every week.', 'live'],
  ['If we ___ (work) together, we would finish sooner.', 'work'],
  ['If you ___ (study) harder, you would pass all your exams.', 'study'],
  ['If they ___ (play) better, they would win more matches.', 'play'],
  ['If I ___ (own) a dog, I would walk it every day.', 'own'],
  ['If you ___ (listen) to me, you wouldn’t make so many mistakes.', 'listen'],
  ['If we ___ (save) some money, we could go on holiday.', 'save'],
  ['If I ___ (need) help, I would ask you first.', 'need'],
  ['If they ___ (cook) at home, they would eat more healthily.', 'cook'],
  ['If you ___ (want) to come, I would get you a ticket.', 'want'],
  ['If I ___ (earn) more money, I would travel round the world.', 'earn'],
  ['If we ___ (use) public transport, there would be less pollution.', 'use'],
  ['If you ___ (call) her, she would be really happy.', 'call'],
  ['If they ___ (stay) longer, they would see the whole city.', 'stay'],
];
const COND_REGULAR_SINGULAR: Array<[string, string]> = [
  ['If she ___ (live) closer, she would walk to school.', 'live'],
  ['If he ___ (work) less, he would have more free time.', 'work'],
  ['If my cousin ___ (study) medicine, he would become a doctor.', 'study'],
  ['If she ___ (play) the guitar, she could join our band.', 'play'],
  ['If he ___ (listen) in class, he would understand the lesson.', 'listen'],
  ['If it ___ (rain) less here, we would spend more time outside.', 'rain'],
  ['If my mum ___ (cook) paella, the whole family would come.', 'cook'],
  ['If she ___ (want) to help, she would call us.', 'want'],
  ['If he ___ (save) more money, he could buy a motorbike.', 'save'],
  ['If Tom ___ (try) harder, he would get into the team.', 'try'],
  ['If she ___ (watch) less TV, she would read more.', 'watch'],
  ['If my friend ___ (need) money, I would lend him some.', 'need'],
  ['If he ___ (exercise) more, he would feel healthier.', 'exercise'],
  ['If the shop ___ (open) on Sundays, I would go there more often.', 'open'],
];

const COND_TEMPLATES = [
  { tpl: 'irregular-plural', weight: 0.3, items: COND_IRREGULAR_PLURAL },
  { tpl: 'irregular-singular', weight: 0.3, items: COND_IRREGULAR_SINGULAR },
  { tpl: 'regular-plural', weight: 0.2, items: COND_REGULAR_PLURAL },
  { tpl: 'regular-singular', weight: 0.2, items: COND_REGULAR_SINGULAR },
] as const;
const isIrregularTpl = (p: Problem): boolean => p.tpl.startsWith('irregular');

/** Every form of a verb for one template. */
function condForms(tpl: string, verb: string): { past: string; present: string; regular: string } {
  const singular = tpl.endsWith('singular');
  const irr = IRREGULAR[verb];
  if (tpl.startsWith('irregular')) {
    if (!irr) throw new Error(`no irregular forms for ${verb}`);
    return { past: irr[0], present: singular ? irr[1] : verb, regular: irr[2] };
  }
  const reg = REGULAR[verb];
  if (!reg) throw new Error(`no regular forms for ${verb}`);
  return { past: reg[0], present: singular ? reg[1] : verb, regular: reg[0] };
}

export const secondConditional: Family = {
  id: 'eng-second-conditional',
  pack: 'english',
  title: 'Second conditional: the if-clause',
  instruction: 'Write the missing verb form, in lowercase.',
  answerKind: 'text',
  generate(rng: Rng): Problem {
    const t = COND_TEMPLATES[pickWeighted(rng, COND_TEMPLATES.map((x) => x.weight))];
    const [sentence, verb] = pick(rng, t.items);
    const { past, present, regular } = condForms(t.tpl, verb);
    return { family: 'eng-second-conditional', tpl: t.tpl, prompt: sentence, data: { verb, past, present, regular } };
  },
  correct: (p) => word(s(p, 'past')),
  solve(p) {
    const [verb, past] = [s(p, 'verb'), s(p, 'past')];
    return [
      tr`Second conditional: if + past simple, and would + verb in the other half`,
      isIrregularTpl(p)
        ? tr`“${verb}” is irregular: its past simple is ${past}`
        : tr`“${verb}” is regular: its past simple is ${past}`,
    ];
  },
  rules: [
    // L1 transfer, the standard name for interlingual errors (Richards 1971; Dulay, Burt & Krashen 1982).
    // That "would" in the if-clause comes from Spanish in particular: plausible, not sourced.
    {
      id: 'eng-second-conditional/would-in-if',
      name: 'Double would',
      plain: 'You put “would” in the if-clause too, so both halves have it.',
      code: '"would " + verb',
      prevalence: 0.45,
      apply: (p) => word(`would ${s(p, 'verb')}`),
      working: (p) => tr`would in both halves: would + ${s(p, 'verb')} = would ${s(p, 'verb')}`,
      fix: '“Would” goes only in the result half. After “if” use the past simple: If I had more time, I would…',
    },
    // Intralingual error: the first-conditional pattern carried over to the second (Richards 1971); this exact swap: plausible.
    {
      id: 'eng-second-conditional/present',
      name: 'Stuck in the first',
      plain: 'You use the present after “if”, as in the first conditional.',
      code: 'present(verb)',
      prevalence: 0.3,
      apply: (p) => word(s(p, 'present')),
      working: (p) => tr`present simple after if: ${s(p, 'verb')} → ${s(p, 'present')}`,
      fix: 'When the other half says “would”, the situation is imaginary, and the if-half goes back one tense: the past simple.',
    },
    // Overgeneralisation of the regular -ed past (Richards 1971; "regularization" in Dulay, Burt & Krashen 1982).
    {
      id: 'eng-second-conditional/regularise',
      name: 'Ed-sticker',
      plain: 'You know it needs the past, but you add -ed to irregular verbs too.',
      code: 'verb + "ed"',
      prevalence: 0.25,
      apply: (p) => (isIrregularTpl(p) ? word(s(p, 'regular')) : null),
      working: (p) => tr`past simple with -ed: ${s(p, 'verb')} → ${s(p, 'regular')}`,
      fix: 'Common verbs are often irregular and have their own past: have → had, know → knew, go → went, buy → bought.',
    },
  ],
};

// =====================================================================================
// Verb patterns: -ing or to + verb
// =====================================================================================
// Only verbs whose pattern is not disputed. Left out on purpose: like, love, hate, start, begin,
// prefer, try, remember, stop, forget, help (they take both, or change meaning), and every
// preposition "to" (look forward to), where "to + -ing" would be right.

/** base → -ing form, each spelled out by hand. */
const ING: Record<string, string> = {
  swim: 'swimming', write: 'writing', eat: 'eating', open: 'opening', forget: 'forgetting', read: 'reading',
  dance: 'dancing', wait: 'waiting', make: 'making', clean: 'cleaning', cry: 'crying', take: 'taking',
  sit: 'sitting', paint: 'painting', share: 'sharing', run: 'running', draw: 'drawing', learn: 'learning',
  help: 'helping', say: 'saying', move: 'moving', finish: 'finishing', fly: 'flying', go: 'going',
  tell: 'telling', watch: 'watching', play: 'playing', fail: 'failing', have: 'having', win: 'winning',
  drive: 'driving', leave: 'leaving', see: 'seeing', buy: 'buying', visit: 'visiting', call: 'calling',
  ride: 'riding', meet: 'meeting', study: 'studying', become: 'becoming', drink: 'drinking', lend: 'lending',
  cook: 'cooking',
};

/** [sentence, verb, trigger]: the trigger is the word the pattern depends on. */
const PAT_ING: Array<[string, string, string]> = [
  ['I enjoy ___ (swim) in the sea.', 'swim', 'enjoy'],
  ['We finished ___ (write) the report at midnight.', 'write', 'finish'],
  ['She avoids ___ (eat) junk food.', 'eat', 'avoid'],
  ['Would you mind ___ (open) the window?', 'open', 'mind'],
  ['He keeps ___ (forget) his keys.', 'forget', 'keep'],
  ['My teacher suggested ___ (read) the book in English.', 'read', 'suggest'],
  ['They enjoy ___ (dance) at parties.', 'dance', 'enjoy'],
  ['I don’t mind ___ (wait) for you.', 'wait', 'mind'],
  ['You should avoid ___ (make) the same mistake twice.', 'make', 'avoid'],
  ['She finished ___ (clean) her room before dinner.', 'clean', 'finish'],
  ['The baby kept ___ (cry) all night.', 'cry', 'keep'],
  ['He suggested ___ (take) a taxi to the airport.', 'take', 'suggest'],
  ['My grandparents enjoy ___ (sit) in the garden.', 'sit', 'enjoy'],
  ['We finished ___ (paint) the kitchen yesterday.', 'paint', 'finish'],
  ['Do you mind ___ (share) a table?', 'share', 'mind'],
  ['Keep ___ (run)! You’re almost there.', 'run', 'keep'],
  ['He avoids ___ (drive) at night.', 'drive', 'avoid'],
];
const PAT_TO: Array<[string, string, string]> = [
  ['She wants ___ (go) home.', 'go', 'want'],
  ['He decided ___ (leave) early.', 'leave', 'decide'],
  ['I hope ___ (see) you soon.', 'see', 'hope'],
  ['We need ___ (buy) some bread.', 'buy', 'need'],
  ['He promised ___ (call) me after the match.', 'call', 'promise'],
  ['They agreed ___ (meet) at six.', 'meet', 'agree'],
  ['I want ___ (study) medicine at university.', 'study', 'want'],
  ['She decided ___ (become) a vegetarian.', 'become', 'decide'],
  ['We hope ___ (win) the final.', 'win', 'hope'],
  ['You need ___ (drink) more water.', 'drink', 'need'],
  ['He promised ___ (help) me with my homework.', 'help', 'promise'],
  ['My parents agreed ___ (lend) me the car.', 'lend', 'agree'],
];
const PAT_PREP: Array<[string, string, string]> = [
  ['I’m good at ___ (draw).', 'draw', 'at'],
  ['She’s interested in ___ (learn) Chinese.', 'learn', 'in'],
  ['I’m tired of ___ (wait) for the bus.', 'wait', 'of'],
  ['Thank you for ___ (help) me.', 'help', 'for'],
  ['He left without ___ (say) goodbye.', 'say', 'without'],
  ['We’re thinking about ___ (move) to Valencia.', 'move', 'about'],
  ['After ___ (finish) my homework, I went out.', 'finish', 'after'],
  ['She’s afraid of ___ (fly).', 'fly', 'of'],
  ['Before ___ (go) to bed, I always read.', 'go', 'before'],
  ['He’s very good at ___ (tell) jokes.', 'tell', 'at'],
  ['Instead of ___ (watch) TV, let’s go for a walk.', 'watch', 'instead of'],
  ['I’m not interested in ___ (play) video games.', 'play', 'in'],
  ['She’s worried about ___ (fail) the exam.', 'fail', 'about'],
  ['How about ___ (have) a pizza tonight?', 'have', 'about'],
  ['He’s proud of ___ (win) the competition.', 'win', 'of'],
];

const PAT_TEMPLATES = [
  { tpl: 'ing-verb', weight: 0.35, items: PAT_ING },
  { tpl: 'to-verb', weight: 0.35, items: PAT_TO },
  { tpl: 'preposition', weight: 0.3, items: PAT_PREP },
] as const;
const ingOf = (verb: string): string => {
  const form = ING[verb];
  if (!form) throw new Error(`no -ing form for ${verb}`);
  return form;
};
const wantsTo = (p: Problem): boolean => p.tpl === 'to-verb';

export const verbPatterns: Family = {
  id: 'eng-verb-patterns',
  pack: 'english',
  title: 'Verb patterns: -ing or to',
  instruction: 'Write the verb in brackets in the right form, in lowercase.',
  answerKind: 'text',
  generate(rng: Rng): Problem {
    const t = PAT_TEMPLATES[pickWeighted(rng, PAT_TEMPLATES.map((x) => x.weight))];
    const [sentence, verb, trigger] = pick(rng, t.items);
    const ing = ingOf(verb);
    return { family: 'eng-verb-patterns', tpl: t.tpl, prompt: sentence, data: { verb, ing, trigger } };
  },
  correct: (p) => word(wantsTo(p) ? `to ${s(p, 'verb')}` : s(p, 'ing')),
  solve(p) {
    const [verb, ing, trigger] = [s(p, 'verb'), s(p, 'ing'), s(p, 'trigger')];
    if (p.tpl === 'ing-verb') return [tr`“${trigger}” is followed by the -ing form`, tr`${verb} → ${ing}`];
    if (p.tpl === 'to-verb') return [tr`“${trigger}” is followed by to + verb`, tr`${verb} → to ${verb}`];
    return [tr`“${trigger}” is a preposition, and after a preposition a verb takes the -ing form`, tr`${verb} → ${ing}`];
  },
  rules: [
    // L1 transfer: Spanish puts an infinitive after verbs and prepositions, "disfruto nadar", "bueno en dibujar" (Richards 1971; Dulay, Burt & Krashen 1982).
    {
      id: 'eng-verb-patterns/always-to',
      name: 'To-for-all',
      plain: 'You put “to” + verb after every verb and every preposition.',
      code: '"to " + verb',
      prevalence: 0.4,
      apply: (p) => (wantsTo(p) ? null : word(`to ${s(p, 'verb')}`)),
      working: (p) => tr`always to + verb: ${s(p, 'verb')} → to ${s(p, 'verb')}`,
      fix: 'Some verbs (enjoy, finish, avoid, mind, keep, suggest) and every preposition (at, of, in, without…) take the -ing form: I enjoy swimming.',
    },
    // Overgeneralisation (Richards 1971): the -ing pattern spread to verbs that take to.
    {
      id: 'eng-verb-patterns/always-ing',
      name: 'Ing-for-all',
      plain: 'You use the -ing form after every verb.',
      code: 'verb + "ing"',
      prevalence: 0.25,
      apply: (p) => (wantsTo(p) ? word(s(p, 'ing')) : null),
      working: (p) => tr`always -ing: ${s(p, 'verb')} → ${s(p, 'ing')}`,
      fix: 'Verbs about wishes, plans and decisions (want, decide, hope, need, promise, agree) take to + verb: She wants to go.',
    },
    // Omission error: the marker is left out (Dulay, Burt & Krashen 1982).
    {
      id: 'eng-verb-patterns/bare',
      name: 'Naked verb',
      plain: 'You leave the verb exactly as it is in the brackets.',
      code: 'verb',
      prevalence: 0.2,
      apply: (p) => word(s(p, 'verb')),
      working: (p) => tr`verb as it is: ${s(p, 'verb')} → ${s(p, 'verb')}`,
      fix: 'Here the verb always needs a marker: either -ing (enjoy swimming, good at drawing) or to (want to go).',
    },
    // Double marking, an addition error (Dulay, Burt & Krashen 1982).
    {
      id: 'eng-verb-patterns/to-ing',
      name: 'Belt and braces',
      plain: 'You use both markers at once: “to” and -ing.',
      code: '"to " + verb + "ing"',
      prevalence: 0.15,
      apply: (p) => word(`to ${s(p, 'ing')}`),
      working: (p) => tr`to + -ing: ${s(p, 'verb')} → to ${s(p, 'ing')}`,
      fix: 'Pick one marker, never both: either -ing (enjoy swimming) or to + verb (want to go).',
    },
  ],
};

export const upperMixedFamilies: Family[] = [derivativePower, moleCalc, secondConditional, verbPatterns];
