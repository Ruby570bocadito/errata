import { keyOf, q, showQ, type Q } from '../engine/rational';
import { int, pick, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

const num = (value: Q): Out => ({ key: keyOf(value), show: showQ(value, true) });
const dec = (value: Q): string => showQ(value, true);
const n = (p: Problem, name: string): number => p.data[name] as number;
const s = (p: Problem, name: string): string => p.data[name] as string;

// ---------- Converting area units ----------
// `linear` is how many small units fit in one big unit along a line (1 m = 100 cm → 100).

const AREA_PAIRS: Array<[from: string, to: string, linear: number]> = [
  ['m²', 'cm²', 100],
  ['cm²', 'mm²', 10],
  ['m²', 'dm²', 10],
  ['dm²', 'cm²', 10],
  ['km²', 'm²', 1000],
  ['dm²', 'mm²', 100],
];
const plainUnit = (unit: string): string => unit.replace('²', '');

export const areaUnits: Family = {
  id: 'area-units',
  pack: 'science',
  title: 'Converting area units',
  instruction: 'Convert the area.',
  answerKind: 'number',
  synth: { consts: [2, 10], decimal: true },
  generate(rng: Rng): Problem {
    const [from, to, linear] = pick(rng, AREA_PAIRS);
    const v = int(rng, 2, 9);
    return { family: 'area-units', tpl: 'big-to-small', prompt: `${v} ${from} = ? ${to}`, data: { v, from, to, linear } };
  },
  correct: (p) => num(q(n(p, 'v') * n(p, 'linear') ** 2)),
  solve(p) {
    const [v, k] = [n(p, 'v'), n(p, 'linear')];
    return [
      tr`1 ${plainUnit(s(p, 'from'))} = ${k} ${plainUnit(s(p, 'to'))}, and an area has two sides: 1 ${s(p, 'from')} = ${k} × ${k} = ${k * k} ${s(p, 'to')}`,
      tr`${v} × ${k * k} = ${v * k * k} ${s(p, 'to')}`,
    ];
  },
  rules: [
    {
      id: 'area-units/line-factor',
      name: 'Flat-liner',
      plain: 'You use the factor for lengths, but an area needs that factor twice.',
      code: 'v * k',
      prevalence: 0.55,
      apply: (p) => num(q(n(p, 'v') * n(p, 'linear'))),
      working: (p) => tr`${n(p, 'v')} × ${n(p, 'linear')} = ${n(p, 'v') * n(p, 'linear')}`,
      fix: 'An area has two dimensions, so the length factor counts twice: once for each side.',
    },
    {
      id: 'area-units/double-factor',
      name: 'Square doubler',
      plain: 'You read “squared” as “times two” and double the factor.',
      code: 'v * (k * 2)',
      prevalence: 0.15,
      apply: (p) => num(q(n(p, 'v') * n(p, 'linear') * 2)),
      working: (p) => tr`${n(p, 'v')} × (${n(p, 'linear')} × 2) = ${n(p, 'v') * n(p, 'linear') * 2}`,
      fix: 'Squared means the factor times itself, not the factor times 2.',
    },
    {
      id: 'area-units/divide-instead',
      name: 'Wrong-way converter',
      plain: 'You divide when going to a smaller unit, but smaller units need a bigger number.',
      code: 'v / k²',
      prevalence: 0.2,
      apply: (p) => num(q(n(p, 'v'), n(p, 'linear') ** 2)),
      working: (p) => tr`${n(p, 'v')} ÷ ${n(p, 'linear') ** 2} = ${dec(q(n(p, 'v'), n(p, 'linear') ** 2))}`,
      fix: 'Smaller units fit more times in the same space, so the number has to get bigger: multiply.',
    },
    {
      id: 'area-units/divide-line-factor',
      name: 'Wrong-way flat-liner',
      plain: 'You divide by the factor for lengths.',
      code: 'v / k',
      prevalence: 0.1,
      apply: (p) => num(q(n(p, 'v'), n(p, 'linear'))),
      working: (p) => tr`${n(p, 'v')} ÷ ${n(p, 'linear')} = ${dec(q(n(p, 'v'), n(p, 'linear')))}`,
      fix: 'Going to a smaller unit you multiply, and for an area you multiply by the length factor twice.',
    },
  ],
};

// ---------- km/h to m/s ----------

export const speedUnits: Family = {
  id: 'speed-units',
  pack: 'science',
  title: 'Converting speed',
  instruction: 'Convert the speed.',
  answerKind: 'number',
  synth: { consts: [10, 60, 1000, 3600, { code: '3.6', value: q(18, 5) }], decimal: true },
  generate(rng: Rng): Problem {
    const v = 18 * int(rng, 1, 10);
    return { family: 'speed-units', tpl: 'kmh-to-ms', prompt: `${v} km/h = ? m/s`, data: { v } };
  },
  correct: (p) => num(q(n(p, 'v') * 5, 18)),
  solve: (p) => [
    tr`1 km = 1000 m and 1 h = 3600 s`,
    tr`${n(p, 'v')} × 1000 ÷ 3600, which is the same as ${n(p, 'v')} ÷ 3.6`,
    tr`= ${dec(q(n(p, 'v') * 5, 18))} m/s`,
  ],
  rules: [
    {
      id: 'speed-units/multiply-3-6',
      name: 'Upside-down 3.6',
      plain: 'You multiply by 3.6, but from km/h to m/s you divide by 3.6.',
      code: 'v * 3.6',
      prevalence: 0.45,
      apply: (p) => num(q(n(p, 'v') * 18, 5)),
      working: (p) => tr`${n(p, 'v')} × 3.6 = ${dec(q(n(p, 'v') * 18, 5))}`,
      fix: 'A metre per second is faster than a kilometre per hour, so the number in m/s is smaller: divide by 3.6.',
    },
    {
      id: 'speed-units/only-metres',
      name: 'Hour forgetter',
      plain: 'You turn kilometres into metres and forget to turn hours into seconds.',
      code: 'v * 1000',
      prevalence: 0.2,
      apply: (p) => num(q(n(p, 'v') * 1000)),
      working: (p) => tr`${n(p, 'v')} × 1000 = ${n(p, 'v') * 1000}`,
      fix: 'Both units change. Kilometres become metres (× 1000) and hours become seconds (÷ 3600).',
    },
    {
      id: 'speed-units/hour-is-60',
      name: 'Sixty-second hour',
      plain: 'You divide by 60, as if an hour had 60 seconds. It has 3600.',
      code: 'v * 1000 / 60',
      prevalence: 0.25,
      apply: (p) => num(q(n(p, 'v') * 1000, 60)),
      working: (p) => tr`${n(p, 'v')} × 1000 ÷ 60 = ${dec(q(n(p, 'v') * 1000, 60))}`,
      fix: 'An hour is 60 minutes of 60 seconds each: 3600 seconds, not 60.',
    },
    {
      id: 'speed-units/only-time',
      name: 'Kilometre forgetter',
      plain: 'You only divide by 60 and forget the kilometres.',
      code: 'v / 60',
      prevalence: 0.1,
      apply: (p) => num(q(n(p, 'v'), 60)),
      working: (p) => tr`${n(p, 'v')} ÷ 60 = ${dec(q(n(p, 'v'), 60))}`,
      fix: 'Both units change. Kilometres become metres (× 1000) and hours become seconds (÷ 3600).',
    },
  ],
};

export const scienceFamilies: Family[] = [areaUnits, speedUnits];
