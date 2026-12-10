import { keyOf, q, showQ, type Q } from '../engine/rational';
import { int, pick, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';

const num = (value: Q): Out => ({ key: keyOf(value), show: showQ(value, true) });
const n = (p: Problem, name: string): number => p.data[name] as number;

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

export const areaUnits: Family = {
  id: 'area-units',
  pack: 'science',
  title: 'Converting area units',
  instruction: 'Convert the area.',
  answerKind: 'number',
  generate(rng: Rng): Problem {
    const [from, to, linear] = pick(rng, AREA_PAIRS);
    const v = int(rng, 2, 9);
    return { family: 'area-units', tpl: 'big-to-small', prompt: `${v} ${from} = ? ${to}`, data: { v, from, to, linear } };
  },
  correct: (p) => num(q(n(p, 'v') * n(p, 'linear') ** 2)),
  rules: [
    {
      id: 'area-units/line-factor',
      name: 'Flat-liner',
      plain: 'You use the factor for lengths, but an area needs that factor twice.',
      code: 'v * k',
      prevalence: 0.55,
      apply: (p) => num(q(n(p, 'v') * n(p, 'linear'))),
    },
    {
      id: 'area-units/double-factor',
      name: 'Square doubler',
      plain: 'You read “squared” as “times two” and double the factor.',
      code: 'v * (k * 2)',
      prevalence: 0.15,
      apply: (p) => num(q(n(p, 'v') * n(p, 'linear') * 2)),
    },
    {
      id: 'area-units/divide-instead',
      name: 'Wrong-way converter',
      plain: 'You divide when going to a smaller unit, but smaller units need a bigger number.',
      code: 'v / k²',
      prevalence: 0.2,
      apply: (p) => num(q(n(p, 'v'), n(p, 'linear') ** 2)),
    },
    {
      id: 'area-units/divide-line-factor',
      name: 'Wrong-way flat-liner',
      plain: 'You divide by the factor for lengths.',
      code: 'v / k',
      prevalence: 0.1,
      apply: (p) => num(q(n(p, 'v'), n(p, 'linear'))),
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
  generate(rng: Rng): Problem {
    const v = 18 * int(rng, 1, 10);
    return { family: 'speed-units', tpl: 'kmh-to-ms', prompt: `${v} km/h = ? m/s`, data: { v } };
  },
  correct: (p) => num(q(n(p, 'v') * 5, 18)),
  rules: [
    {
      id: 'speed-units/multiply-3-6',
      name: 'Upside-down 3.6',
      plain: 'You multiply by 3.6, but from km/h to m/s you divide by 3.6.',
      code: 'v * 3.6',
      prevalence: 0.45,
      apply: (p) => num(q(n(p, 'v') * 18, 5)),
    },
    {
      id: 'speed-units/only-metres',
      name: 'Hour forgetter',
      plain: 'You turn kilometres into metres and forget to turn hours into seconds.',
      code: 'v * 1000',
      prevalence: 0.2,
      apply: (p) => num(q(n(p, 'v') * 1000)),
    },
    {
      id: 'speed-units/hour-is-60',
      name: 'Sixty-second hour',
      plain: 'You divide by 60, as if an hour had 60 seconds. It has 3600.',
      code: 'v * 1000 / 60',
      prevalence: 0.25,
      apply: (p) => num(q(n(p, 'v') * 1000, 60)),
    },
    {
      id: 'speed-units/only-time',
      name: 'Kilometre forgetter',
      plain: 'You only divide by 60 and forget the kilometres.',
      code: 'v / 60',
      prevalence: 0.1,
      apply: (p) => num(q(n(p, 'v'), 60)),
    },
  ],
};

export const scienceFamilies: Family[] = [areaUnits, speedUnits];
