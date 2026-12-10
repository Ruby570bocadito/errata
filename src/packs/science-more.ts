import { div, keyOf, mul, q, showQ, type Q } from '../engine/rational';
import { int, pick, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

const num = (value: Q): Out => ({ key: keyOf(value), show: showQ(value, true) });
const dec = (value: Q): string => showQ(value, true);
const n = (p: Problem, name: string): number => p.data[name] as number;
const s = (p: Problem, name: string): string => p.data[name] as string;

// ---------- Converting volume units ----------
// `linear` is how many small units fit in one big unit along a line (1 m = 10 dm → 10).
// A litre is a cubic decimetre, so litres behave like dm³.

const DOWN_PAIRS: Array<[from: string, to: string, linear: number]> = [
  ['m³', 'dm³', 10],
  ['dm³', 'cm³', 10],
  ['cm³', 'mm³', 10],
  ['m³', 'cm³', 100],
];
const UP_PAIRS: Array<[from: string, to: string, linear: number]> = [
  ['dm³', 'm³', 10],
  ['cm³', 'dm³', 10],
  ['mm³', 'cm³', 10],
];
const LITRE_DOWN: Array<[from: string, to: string, linear: number]> = [
  ['m³', 'L', 10],
  ['L', 'cm³', 10],
];
const LITRE_UP: Array<[from: string, to: string, linear: number]> = [
  ['cm³', 'L', 10],
  ['L', 'm³', 10],
];
const toBigger = (p: Problem): boolean => p.tpl.endsWith('small-to-big');
const cubeQ = (p: Problem): Q => q(n(p, 'linear') ** 3);
const vQ = (p: Problem): Q => q(n(p, 'v'));
/** Multiplies when going to a smaller unit, divides when going to a bigger one. */
const convert = (p: Problem, factor: Q, flip = false): Q => (toBigger(p) !== flip ? div(vQ(p), factor) : mul(vQ(p), factor));
const sign = (p: Problem, flip = false): string => (toBigger(p) !== flip ? '÷' : '×');
/** The unit written as a plain length (m³ → m); a litre is a dm³. */
const lengthOf = (unit: string): string => (unit === 'L' ? 'dm' : unit.replace('³', ''));

function volumeProblem(tpl: string, pair: [string, string, number], v: number): Problem {
  const [from, to, linear] = pair;
  return { family: 'volume-units', tpl, prompt: `${v} ${from} = ? ${to}`, data: { v, from, to, linear } };
}

export const volumeUnits: Family = {
  id: 'volume-units',
  pack: 'science',
  title: 'Converting volume units',
  instruction: 'Convert the volume.',
  answerKind: 'number',
  synth: { consts: [3, 10, 100, 1000], decimal: true },
  generate(rng: Rng): Problem {
    const which = int(rng, 0, 3);
    // Going up, the start value is a multiple of 500 so the answer is a whole number or a half.
    if (which === 0) return volumeProblem('big-to-small', pick(rng, DOWN_PAIRS), int(rng, 2, 9));
    if (which === 1) return volumeProblem('small-to-big', pick(rng, UP_PAIRS), 500 * int(rng, 1, 19));
    if (which === 2) return volumeProblem('litres-big-to-small', pick(rng, LITRE_DOWN), int(rng, 2, 9));
    return volumeProblem('litres-small-to-big', pick(rng, LITRE_UP), 500 * int(rng, 1, 19));
  },
  correct: (p) => num(convert(p, cubeQ(p))),
  solve(p) {
    const [v, k] = [n(p, 'v'), n(p, 'linear')];
    const [from, to] = [s(p, 'from'), s(p, 'to')];
    const [big, small] = toBigger(p) ? [to, from] : [from, to];
    const steps: string[] = [];
    if (from === 'L' || to === 'L') steps.push(tr`1 L = 1 dm³`);
    steps.push(
      tr`1 ${lengthOf(big)} = ${k} ${lengthOf(small)}, and a volume has three sides: 1 ${big} = ${k} × ${k} × ${k} = ${k ** 3} ${small}`,
    );
    steps.push(
      toBigger(p)
        ? tr`Going to a bigger unit, divide: ${v} ÷ ${k ** 3} = ${dec(convert(p, cubeQ(p)))} ${to}`
        : tr`Going to a smaller unit, multiply: ${v} × ${k ** 3} = ${dec(convert(p, cubeQ(p)))} ${to}`,
    );
    return steps;
  },
  rules: [
    // plausible: not sourced
    {
      id: 'volume-units/line-factor',
      name: 'One-sider',
      plain: 'You use the factor for lengths, but a volume needs that factor three times.',
      code: 'v * k  (or v / k)',
      prevalence: 0.45,
      apply: (p) => num(convert(p, q(n(p, 'linear')))),
      working: (p) => tr`${n(p, 'v')} ${sign(p)} ${n(p, 'linear')} = ${dec(convert(p, q(n(p, 'linear'))))}`,
      fix: 'A volume has three dimensions (length, width, height), so the length factor counts three times.',
    },
    // plausible: not sourced
    {
      id: 'volume-units/area-factor',
      name: 'Stuck in 2D',
      plain: 'You use the factor for areas (squared), but a volume is cubed.',
      code: 'v * k²  (or v / k²)',
      prevalence: 0.2,
      apply: (p) => num(convert(p, q(n(p, 'linear') ** 2))),
      working: (p) => tr`${n(p, 'v')} ${sign(p)} ${n(p, 'linear') ** 2} = ${dec(convert(p, q(n(p, 'linear') ** 2)))}`,
      fix: 'Squares are for areas. A volume has a third side, so multiply the length factor by itself three times.',
    },
    // plausible: not sourced
    {
      id: 'volume-units/wrong-way',
      name: 'Backwards cuber',
      plain: 'You have the right factor but multiply when you should divide, and divide when you should multiply.',
      code: 'v / k³  (or v * k³)',
      prevalence: 0.2,
      apply: (p) => num(convert(p, cubeQ(p), true)),
      working: (p) => tr`${n(p, 'v')} ${sign(p, true)} ${n(p, 'linear') ** 3} = ${dec(convert(p, cubeQ(p), true))}`,
      fix: 'Smaller units fit more times in the same space, so going to a smaller unit the number gets bigger (multiply); going to a bigger unit it gets smaller (divide).',
    },
    // plausible: not sourced
    {
      id: 'volume-units/triple-factor',
      name: 'Cube tripler',
      plain: 'You read “cubed” as “times three” and triple the factor.',
      code: 'v * (k * 3)',
      prevalence: 0.15,
      apply: (p) => (toBigger(p) ? null : num(q(n(p, 'v') * n(p, 'linear') * 3))),
      working: (p) => tr`${n(p, 'v')} × (${n(p, 'linear')} × 3) = ${n(p, 'v') * n(p, 'linear') * 3}`,
      fix: 'Cubed means the factor times itself three times (10 × 10 × 10 = 1000), not the factor times 3.',
    },
  ],
};

// ---------- Decimal hours and minutes ----------
// h-to-min problems store the hours as `centi` = hours × 100 (1.5 h → 150), so data stays whole.
// Hours are multiples of 0.15 (3/20), so that even the wrong-way answer h ÷ 60 is a finite decimal.

const hoursQ = (p: Problem): Q => q(n(p, 'centi'), 100);
const minQ = (p: Problem): Q => q(n(p, 'min'));
const isHoursToMin = (p: Problem): boolean => p.tpl !== 'min-to-h';
/** What a student who reads the decimals as minutes gets: 1.5 h → 1 h 50 min; 90 min → 1 h 30 min → 1.30. */
const clockReading = (p: Problem): Q => {
  if (isHoursToMin(p)) {
    const c = n(p, 'centi');
    return q(Math.floor(c / 100) * 60 + (c % 100));
  }
  const m = n(p, 'min');
  return q(Math.floor(m / 60) * 100 + (m % 60), 100);
};
const two = (x: number): string => String(x).padStart(2, '0');

function hoursProblem(tpl: string, j: number): Problem {
  const centi = 15 * j;
  return { family: 'time-units', tpl, prompt: `${dec(q(centi, 100))} h = ? min`, data: { centi } };
}

export const timeUnits: Family = {
  id: 'time-units',
  pack: 'science',
  title: 'Hours and minutes',
  instruction: 'Convert the time.',
  answerKind: 'number',
  synth: { consts: [60, 100], decimal: true },
  generate(rng: Rng): Problem {
    const which = int(rng, 0, 2);
    // j even: one decimal (1.2, 1.5, 2.4 h); j odd: two decimals (1.35, 2.25, 3.45 h). Never whole hours, and
    // the decimals stay under .60 so that reading them as minutes (1.5 h → 1 h 50 min) is a real-looking mistake.
    if (which === 0) return hoursProblem('h-to-min', pick(rng, [8, 10, 14, 16, 22, 30, 36, 42, 50]));
    if (which === 1) return hoursProblem('h-to-min-2dp', pick(rng, [7, 9, 15, 17, 21, 23, 27, 29, 35, 37]));
    // Minutes: a multiple of 3 (so the hours are a finite decimal), mostly over an hour, never whole hours.
    let min = 0;
    while (min === 0 || min % 60 === 0) min = rng() < 0.5 ? 15 * int(rng, 3, 11) : 3 * int(rng, 15, 59);
    return { family: 'time-units', tpl: 'min-to-h', prompt: `${min} min = ? h`, data: { min } };
  },
  correct: (p) => num(isHoursToMin(p) ? mul(hoursQ(p), q(60)) : div(minQ(p), q(60))),
  solve(p) {
    if (isHoursToMin(p)) {
      const h = dec(hoursQ(p));
      return [tr`1 h = 60 min, not 100`, tr`${h} × 60 = ${dec(mul(hoursQ(p), q(60)))} min`];
    }
    return [tr`1 h = 60 min, so divide by 60`, tr`${n(p, 'min')} ÷ 60 = ${dec(div(minQ(p), q(60)))} h`];
  },
  rules: [
    // Standard misconception: treating time as a base-ten quantity (decimal vs sexagesimal confusion).
    {
      id: 'time-units/hundred-minutes',
      name: 'Metric clock',
      plain: 'You treat an hour as if it had 100 minutes.',
      code: 'h * 100  (or min / 100)',
      prevalence: 0.4,
      apply: (p) => num(isHoursToMin(p) ? q(n(p, 'centi')) : div(minQ(p), q(100))),
      working: (p) =>
        isHoursToMin(p)
          ? tr`${dec(hoursQ(p))} × 100 = ${n(p, 'centi')}`
          : tr`${n(p, 'min')} ÷ 100 = ${dec(div(minQ(p), q(100)))}`,
      fix: 'An hour has 60 minutes, so multiply or divide by 60. The decimals of an hour are tenths and hundredths of an hour, not minutes.',
    },
    // Standard misconception: reading a decimal hour as hours:minutes (1.5 h read as 1 h 50 min).
    {
      id: 'time-units/clock-reading',
      name: 'Clock-face reader',
      plain: 'You read the digits after the point as minutes, as if 1.5 h were 1 h 50 min.',
      code: 'whole * 60 + decimals  (or h.mm)',
      prevalence: 0.4,
      apply: (p) => num(clockReading(p)),
      working(p) {
        if (isHoursToMin(p)) {
          const c = n(p, 'centi');
          const [h, mm] = [Math.floor(c / 100), c % 100];
          return tr`${dec(hoursQ(p))} h read as ${h} h ${mm} min: ${h * 60} + ${mm} = ${h * 60 + mm}`;
        }
        const m = n(p, 'min');
        const [h, mm] = [Math.floor(m / 60), m % 60];
        const written = `${h}.${two(mm)}`;
        const answer = dec(clockReading(p));
        // "1.30 = 1.3" is worth saying; "1.18 = 1.18" is not.
        return written === answer ? tr`${m} min = ${h} h ${mm} min, written ${answer}` : tr`${m} min = ${h} h ${mm} min, written ${written} = ${answer}`;
      },
      fix: '0.5 h is half an hour, which is 30 minutes, not 50. Multiply the hours by 60 to get minutes; divide minutes by 60 to get hours.',
    },
    // plausible: not sourced
    {
      id: 'time-units/wrong-way',
      name: 'Upside-down sixty',
      plain: 'You divide by 60 when you should multiply, or multiply when you should divide.',
      code: 'h / 60  (or min * 60)',
      prevalence: 0.2,
      apply: (p) => num(isHoursToMin(p) ? div(hoursQ(p), q(60)) : mul(minQ(p), q(60))),
      working: (p) =>
        isHoursToMin(p)
          ? tr`${dec(hoursQ(p))} ÷ 60 = ${dec(div(hoursQ(p), q(60)))}`
          : tr`${n(p, 'min')} × 60 = ${n(p, 'min') * 60}`,
      fix: 'Minutes are smaller than hours, so there are more of them: hours to minutes, multiply by 60; minutes to hours, divide by 60.',
    },
  ],
};

// ---------- Density, mass and volume ----------
// Densities are all exact in binary (0.5, 2.5, …) so data numbers stay exact; volumes are 2/5-smooth
// so every bug's answer is a finite decimal.

const DENSITIES = [0.5, 2, 2.5, 4, 5, 8];
const VOLUMES = [10, 20, 25, 40, 50, 100, 200];
/** Exact rational of a data number that is a multiple of 1/8. */
const exact = (x: number): Q => q(Math.round(x * 8), 8);
const D = (p: Problem): Q => exact(n(p, 'd'));
const M = (p: Problem): Q => exact(n(p, 'm'));
const V = (p: Problem): Q => exact(n(p, 'V'));

export const density: Family = {
  id: 'density',
  pack: 'science',
  title: 'Density, mass and volume',
  instruction: 'Find the missing quantity.',
  answerKind: 'number',
  synth: { decimal: true },
  generate(rng: Rng): Problem {
    const d = pick(rng, DENSITIES);
    const vol = pick(rng, VOLUMES);
    const mass = dec(mul(exact(d), q(vol)));
    const m = Number(mass);
    const which = int(rng, 0, 2);
    if (which === 0) return { family: 'density', tpl: 'find-d', prompt: `m = ${mass} g, V = ${vol} cm³ → d = ? g/cm³`, data: { m, V: vol } };
    if (which === 1) return { family: 'density', tpl: 'find-m', prompt: `d = ${d} g/cm³, V = ${vol} cm³ → m = ? g`, data: { d, V: vol } };
    return { family: 'density', tpl: 'find-V', prompt: `d = ${d} g/cm³, m = ${mass} g → V = ? cm³`, data: { d, m } };
  },
  correct(p) {
    if (p.tpl === 'find-d') return num(div(M(p), V(p)));
    if (p.tpl === 'find-m') return num(mul(D(p), V(p)));
    return num(div(M(p), D(p)));
  },
  solve(p) {
    if (p.tpl === 'find-d') return [tr`d = m ÷ V`, tr`d = ${dec(M(p))} ÷ ${dec(V(p))} = ${dec(div(M(p), V(p)))} g/cm³`];
    if (p.tpl === 'find-m') return [tr`d = m ÷ V, so m = d × V`, tr`m = ${dec(D(p))} × ${dec(V(p))} = ${dec(mul(D(p), V(p)))} g`];
    return [tr`d = m ÷ V, so V = m ÷ d`, tr`V = ${dec(M(p))} ÷ ${dec(D(p))} = ${dec(div(M(p), D(p)))} cm³`];
  },
  rules: [
    // plausible: not sourced
    {
      id: 'density/upside-down',
      name: 'Upside-down density',
      plain: 'You use d = V ÷ m, volume over mass, the wrong way round.',
      code: 'd = V / m',
      prevalence: 0.45,
      apply(p) {
        if (p.tpl === 'find-d') return num(div(V(p), M(p)));
        if (p.tpl === 'find-m') return num(div(V(p), D(p)));
        return num(mul(D(p), M(p)));
      },
      working(p) {
        if (p.tpl === 'find-d') return tr`d = V ÷ m = ${dec(V(p))} ÷ ${dec(M(p))} = ${dec(div(V(p), M(p)))}`;
        if (p.tpl === 'find-m') return tr`m = V ÷ d = ${dec(V(p))} ÷ ${dec(D(p))} = ${dec(div(V(p), D(p)))}`;
        return tr`V = d × m = ${dec(D(p))} × ${dec(M(p))} = ${dec(mul(D(p), M(p)))}`;
      },
      fix: 'Density is mass per unit of volume: d = m ÷ V, with the mass on top. Check the unit, g/cm³: grams on top, cm³ below.',
    },
    // plausible: not sourced
    {
      id: 'density/times-volume',
      name: 'Multiplier',
      plain: 'You think density is mass times volume, d = m × V.',
      code: 'd = m * V',
      prevalence: 0.3,
      apply(p) {
        if (p.tpl === 'find-d') return num(mul(M(p), V(p)));
        if (p.tpl === 'find-m') return num(div(D(p), V(p)));
        return num(div(D(p), M(p)));
      },
      working(p) {
        if (p.tpl === 'find-d') return tr`d = m × V = ${dec(M(p))} × ${dec(V(p))} = ${dec(mul(M(p), V(p)))}`;
        if (p.tpl === 'find-m') return tr`m = d ÷ V = ${dec(D(p))} ÷ ${dec(V(p))} = ${dec(div(D(p), V(p)))}`;
        return tr`V = d ÷ m = ${dec(D(p))} ÷ ${dec(M(p))} = ${dec(div(D(p), M(p)))}`;
      },
      fix: 'Density is mass divided by volume, d = m ÷ V. The unit g/cm³ says it: grams divided by cubic centimetres.',
    },
    // plausible: not sourced
    {
      id: 'density/always-multiply',
      name: 'Times-everything',
      plain: 'Whatever is missing, you multiply the two numbers you are given.',
      code: 'answer = a * b',
      prevalence: 0.25,
      // Finding the mass, multiplying is right, so this bug only shows itself on d and V.
      apply(p) {
        if (p.tpl === 'find-d') return num(mul(M(p), V(p)));
        if (p.tpl === 'find-V') return num(mul(D(p), M(p)));
        return null;
      },
      working(p) {
        if (p.tpl === 'find-d') return tr`d = ${dec(M(p))} × ${dec(V(p))} = ${dec(mul(M(p), V(p)))}`;
        return tr`V = ${dec(D(p))} × ${dec(M(p))} = ${dec(mul(D(p), M(p)))}`;
      },
      fix: 'Only the mass is a product (m = d × V). Density and volume come from dividing: d = m ÷ V and V = m ÷ d.',
    },
  ],
};

export const moreScienceFamilies: Family[] = [volumeUnits, timeUnits, density];
