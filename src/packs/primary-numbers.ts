import { add, gcd, keyOf, lcm, q, showQ, type Q } from '../engine/rational';
import { int, pick, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

// Primary school (ages 8–11): comparing and adding decimals, comparing fractions, and the
// perimeter and area of a rectangle.
//
// The two "which is bigger" skills have only two possible answers, so a bug either picks the
// right number or the other one. A bug there returns an answer only where its pick is the wrong
// one; where its rule picks the bigger number anyway it returns null ("answers correctly"),
// which is exactly what the student would write.

const num = (value: Q, show?: string): Out => ({ key: keyOf(value), show: show ?? showQ(value) });
const n = (p: Problem, name: string): number => p.data[name] as number;
const fr = (p: Problem) => ({ a: n(p, 'a'), b: n(p, 'b'), c: n(p, 'c'), d: n(p, 'd') });
const dec = (value: Q): string => showQ(value, true);
const placesOf = (power: number): number => Math.round(Math.log10(power));

/** Writes `digits` with `places` decimal places, keeping trailing zeros: (30, 2) → "0.30". */
function withPlaces(digits: number, places: number): string {
  if (places === 0) return String(digits);
  const s = String(digits).padStart(places + 1, '0');
  return `${s.slice(0, -places)}.${s.slice(-places)}`;
}

/** A decimal stored as top / 10^places, split the way a child reads it. */
interface Dec {
  top: number;
  power: number;
  places: number;
  whole: number;
  /** The digits after the point, as written ("07" for 0.07, "" for a whole number). */
  after: string;
  text: string;
  value: Q;
}
function decOf(top: number, power: number): Dec {
  const places = placesOf(power);
  const text = withPlaces(top, places);
  const [w, after = ''] = text.split('.');
  return { top, power, places, whole: Number(w), after, text, value: q(top, power) };
}
const decs = (p: Problem): [Dec, Dec] => [decOf(n(p, 'a'), n(p, 'b')), decOf(n(p, 'c'), n(p, 'd'))];
/** A decimal from its whole part and the digits after the point. */
const build = (whole: number, after: string): { top: number; power: number } => ({
  top: Number(`${whole}${after}`),
  power: 10 ** after.length,
});
/** n-digit string with no leading or trailing zero, between lo and hi as a whole number. */
function digitsBetween(rng: Rng, lo: number, hi: number): string {
  for (;;) {
    const v = int(rng, lo, hi);
    if (v % 10 !== 0) return String(v);
  }
}
const less = (x: Q, y: Q): boolean => x.n * y.d < y.n * x.d;

// ---------- Which decimal is bigger ----------

type DecCmpTpl = 'longer-smaller' | 'longer-bigger' | 'zero' | 'same-length';

/** Index (0 or 1) of the bigger number. */
const biggerDec = (p: Problem): 0 | 1 => {
  const [x, y] = decs(p);
  return less(x.value, y.value) ? 1 : 0;
};
/** The bug's answer if it picks the smaller number; null when its pick is the right one. */
function decPick(p: Problem, choice: 0 | 1 | null): Out | null {
  if (choice === null || choice === biggerDec(p)) return null;
  const d = decs(p)[choice];
  return num(d.value, d.text);
}

/** Whole-number rule: the digits after the point compared as whole numbers. */
function wholeNumberPick(p: Problem): 0 | 1 | null {
  const [x, y] = decs(p);
  if (x.whole !== y.whole) return x.whole > y.whole ? 0 : 1;
  const [ix, iy] = [Number(x.after || '0'), Number(y.after || '0')];
  return ix === iy ? null : ix > iy ? 0 : 1;
}
function shorterPick(p: Problem): 0 | 1 | null {
  const [x, y] = decs(p);
  if (x.whole !== y.whole || x.places === y.places) return null;
  return x.places < y.places ? 0 : 1;
}
/** The decimal as read by someone who skips the zeros straight after the point: 0.07 → 0.7. */
function zeroless(d: Dec): Dec | null {
  if (!d.after.startsWith('0')) return null;
  const after = d.after.replace(/^0+/, '');
  const b = build(d.whole, after);
  return decOf(b.top, b.power);
}
function zeroPick(p: Problem): 0 | 1 | null {
  const [x, y] = decs(p);
  const [rx, ry] = [zeroless(x), zeroless(y)];
  if (!rx && !ry) return null;
  const vx = (rx ?? x).value;
  const vy = (ry ?? y).value;
  if (keyOf(vx) === keyOf(vy)) return null;
  return less(vx, vy) ? 1 : 0;
}

export const decimalCompare: Family = {
  id: 'dec-compare',
  pack: 'math',
  title: 'Which decimal is bigger',
  instruction: 'Write the bigger number.',
  answerKind: 'number',
  synth: { decimal: true },
  generate(rng: Rng): Problem {
    const r = rng();
    const tpl: DecCmpTpl = r < 0.32 ? 'longer-smaller' : r < 0.6 ? 'longer-bigger' : r < 0.85 ? 'zero' : 'same-length';
    const whole = rng() < 0.6 ? 0 : int(rng, 1, 3);
    let first: string;
    let second: string;
    if (tpl === 'longer-smaller') {
      // 0.5 and 0.25: the longer one is smaller, but its digits make a bigger whole number.
      const s = int(rng, 2, 9);
      first = String(s);
      second = rng() < 0.75 ? digitsBetween(rng, 11, 10 * s - 1) : digitsBetween(rng, 101, 100 * s - 1);
    } else if (tpl === 'longer-bigger') {
      // 0.3 and 0.45: the longer one is bigger.
      const s = int(rng, 1, 8);
      first = String(s);
      second = rng() < 0.8 ? digitsBetween(rng, 10 * s + 1, 99) : digitsBetween(rng, 100 * s + 1, 999);
    } else if (tpl === 'zero') {
      // 0.07 against 0.45 or 0.3: read without its zero, 0.07 would win.
      const x = int(rng, 2, 9);
      first = `0${x}`;
      second = rng() < 0.6 ? digitsBetween(rng, 11, 10 * x - 1) : String(int(rng, 1, x - 1));
    } else {
      const len = rng() < 0.5 ? 1 : 2;
      first = len === 1 ? String(int(rng, 1, 9)) : digitsBetween(rng, 11, 99);
      second = first;
      while (second === first) second = len === 1 ? String(int(rng, 1, 9)) : digitsBetween(rng, 11, 99);
    }
    if (rng() < 0.5) [first, second] = [second, first];
    const x = build(whole, first);
    const y = build(whole, second);
    const prompt = `${decOf(x.top, x.power).text} ○ ${decOf(y.top, y.power).text}`;
    return { family: 'dec-compare', tpl, prompt, data: { a: x.top, b: x.power, c: y.top, d: y.power } };
  },
  correct(p) {
    const d = decs(p)[biggerDec(p)];
    return num(d.value, d.text);
  },
  solve(p) {
    const [x, y] = decs(p);
    const places = Math.max(x.places, y.places);
    const padX = withPlaces(x.top * 10 ** (places - x.places), places);
    const padY = withPlaces(y.top * 10 ** (places - y.places), places);
    const [tx, ty] = [padX.split('.')[1], padY.split('.')[1]];
    const big = biggerDec(p) === 0 ? [x, Number(tx)] : [y, Number(ty)];
    const small = Number(biggerDec(p) === 0 ? ty : tx);
    const steps: string[] = [];
    if (x.places !== y.places) steps.push(tr`Give both the same number of decimal places: ${padX} and ${padY}`);
    steps.push(tr`Same whole part, so compare the digits after the point: ${big[1]} > ${small}`);
    steps.push(tr`The bigger number is ${(big[0] as Dec).text}`);
    return steps;
  },
  rules: [
    // Resnick et al. (1989), "whole number rule"; Sackur-Grisvard & Léonard (1985).
    {
      id: 'dec-compare/longer-is-larger',
      name: 'Long-tail fan',
      plain: 'You read the digits after the point as a whole number, so 0.25 beats 0.5 because 25 is more than 5.',
      code: 'compare digits after the point as whole numbers',
      prevalence: 0.5,
      apply: (p) => decPick(p, wholeNumberPick(p)),
      working: (p) => {
        const [x, y] = decs(p);
        const choice = wholeNumberPick(p) ?? 0;
        const [win, lose] = choice === 0 ? [x, y] : [y, x];
        return tr`after the point ${Number(win.after)} > ${Number(lose.after)} → ${win.text}`;
      },
      fix: 'Line the numbers up by adding zeros at the end: 0.5 = 0.50, and 50 hundredths is more than 25 hundredths.',
    },
    // Resnick et al. (1989), "fraction rule"; Stacey & Steinle (1998), "shorter-is-larger".
    {
      id: 'dec-compare/shorter-is-larger',
      name: 'Short-and-sweet',
      plain: 'You think more digits after the point means smaller pieces, so the shorter number always wins.',
      code: 'fewer decimal places → bigger',
      prevalence: 0.3,
      apply: (p) => decPick(p, shorterPick(p)),
      working: (p) => {
        const [x, y] = decs(p);
        const [short, long] = x.places < y.places ? [x, y] : [y, x];
        return tr`${short.text} has fewer digits after the point than ${long.text} → ${short.text}`;
      },
      fix: 'The number of digits does not decide. Add zeros so both have the same length, then compare: 0.3 = 0.30, which is less than 0.45.',
    },
    // plausible: not sourced (skipping the zero after the point; zero-related errors are discussed in Resnick et al. 1989)
    {
      id: 'dec-compare/zero-ignored',
      name: 'Zero skipper',
      plain: 'You skip the zero straight after the point, so you read 0.07 as 0.7.',
      code: '0.0x → 0.x',
      prevalence: 0.2,
      apply: (p) => decPick(p, zeroPick(p)),
      working: (p) => {
        const [x, y] = decs(p);
        const zero = zeroless(x) ? x : y;
        const other = zero === x ? y : x;
        const read = zeroless(zero) ?? zero;
        return tr`${zero.text} read as ${read.text}, and ${read.text} > ${other.text} → ${zero.text}`;
      },
      fix: 'A zero after the point matters: 0.07 is 7 hundredths, much less than 0.7, which is 7 tenths.',
    },
  ],
};

// ---------- Adding decimals ----------

type DecAddTpl = 'tenths-hundredths' | 'mixed' | 'whole' | 'carry';

/** The sum of the two decimals, as a fraction. */
const decSum = (p: Problem): Q => {
  const [x, y] = decs(p);
  return add(x.value, y.value);
};

function rightAligned(p: Problem): { out: Out; working: string } | null {
  const [x, y] = decs(p);
  if (x.places === y.places) return null;
  const places = Math.max(x.places, y.places);
  const text = withPlaces(x.top + y.top, places);
  return {
    out: num(q(x.top + y.top, 10 ** places), text),
    working: tr`last digits lined up: ${x.top} + ${y.top} = ${x.top + y.top}, so ${x.text} + ${y.text} = ${text}`,
  };
}

function splitAtPoint(p: Problem): { out: Out; working: string } | null {
  const [x, y] = decs(p);
  if (!x.after || !y.after) return null;
  const whole = x.whole + y.whole;
  const after = Number(x.after) + Number(y.after);
  const text = `${whole}.${after}`;
  const b = build(whole, String(after));
  return {
    out: num(q(b.top, b.power), text),
    working: tr`whole parts ${x.whole} + ${y.whole} = ${whole}, after the point ${Number(x.after)} + ${Number(y.after)} = ${after} → ${text}`,
  };
}

export const decimalAddition: Family = {
  id: 'dec-add',
  pack: 'math',
  title: 'Adding decimals',
  instruction: 'Add.',
  answerKind: 'number',
  synth: { consts: [10], decimal: true },
  generate(rng: Rng): Problem {
    const r = rng();
    const tpl: DecAddTpl = r < 0.3 ? 'tenths-hundredths' : r < 0.6 ? 'mixed' : r < 0.8 ? 'whole' : 'carry';
    let x: { top: number; power: number };
    let y: { top: number; power: number };
    if (tpl === 'tenths-hundredths') {
      // 0.5 + 0.25
      x = build(0, String(int(rng, 1, 9)));
      y = build(0, digitsBetween(rng, 11, 99));
    } else if (tpl === 'mixed') {
      // 1.2 + 0.35
      x = build(int(rng, 1, 5), String(int(rng, 1, 9)));
      y = build(int(rng, 0, 2), digitsBetween(rng, 11, 99));
    } else if (tpl === 'whole') {
      // 3 + 0.4
      x = build(int(rng, 2, 9), '');
      y = build(0, rng() < 0.6 ? String(int(rng, 1, 9)) : digitsBetween(rng, 11, 99));
    } else {
      // 1.8 + 0.5: the tenths add up to more than 10.
      const t = int(rng, 2, 9);
      const u = int(rng, 11 - t, 9);
      x = build(int(rng, 1, 5), String(t));
      y = build(int(rng, 0, 3), String(u));
    }
    if (rng() < 0.5) [x, y] = [y, x];
    const prompt = `${decOf(x.top, x.power).text} + ${decOf(y.top, y.power).text}`;
    return { family: 'dec-add', tpl, prompt, data: { a: x.top, b: x.power, c: y.top, d: y.power } };
  },
  correct: (p) => num(decSum(p), dec(decSum(p))),
  solve(p) {
    const [x, y] = decs(p);
    const places = Math.max(x.places, y.places);
    const steps: string[] = [];
    if (x.places === y.places) steps.push(tr`The points are already under each other: ${x.text} and ${y.text}`);
    else {
      const [short, long] = x.places < y.places ? [x, y] : [y, x];
      const padded = withPlaces(short.top * 10 ** (places - short.places), places);
      steps.push(tr`Put point under point. Fill the gap with zeros: ${short.text} = ${padded}, under ${long.text}`);
    }
    steps.push(tr`Add each column from the right, carrying as usual: ${x.text} + ${y.text} = ${dec(decSum(p))}`);
    return steps;
  },
  rules: [
    // Hiebert & Wearne (1985): lining decimals up on the right, like whole numbers.
    {
      id: 'dec-add/right-aligned',
      name: 'Right-edge liner',
      plain: 'You line the numbers up on the right, like whole numbers, instead of point under point.',
      code: '(a + c) / 10^max(places)',
      prevalence: 0.45,
      apply: (p) => rightAligned(p)?.out ?? null,
      working: (p) => rightAligned(p)?.working ?? '',
      fix: 'Put point under point, not last digit under last digit. Write 0.5 as 0.50 so both have the same number of decimals.',
    },
    // plausible: not sourced (whole parts and decimal parts added as two separate whole numbers)
    {
      id: 'dec-add/split-at-point',
      name: 'Point splitter',
      plain: 'You add the parts before the point and the parts after the point as two separate whole numbers.',
      code: '(W + V) . (t + u)',
      prevalence: 0.35,
      apply: (p) => splitAtPoint(p)?.out ?? null,
      working: (p) => splitAtPoint(p)?.working ?? '',
      fix: 'A decimal is one number. Ten tenths make a whole, so 0.8 + 0.5 = 1.3: the extra ten tenths carry over the point.',
    },
    // plausible: not sourced (the right digits, but the decimal point left out of the answer)
    {
      id: 'dec-add/point-dropped',
      name: 'Point dropper',
      plain: 'You add the digits correctly but forget to put the decimal point in the answer.',
      code: 'sum without the point',
      prevalence: 0.2,
      apply: (p) => num(q(Number(dec(decSum(p)).replace('.', '')))),
      working: (p) => {
        const [x, y] = decs(p);
        const right = dec(decSum(p));
        return tr`${x.text} + ${y.text} gives ${right}, written without the point → ${Number(right.replace('.', ''))}`;
      },
      fix: 'After adding, bring the point straight down into the answer, under the other points.',
    },
  ],
};

// ---------- Which fraction is bigger ----------

type FracCmpTpl = 'same-top' | 'same-bottom' | 'smaller-numbers-bigger' | 'top-wins' | 'bigger-bottom-bigger';

const fracText = (top: number, bottom: number): string => `${top}/${bottom}`;
const biggerFrac = (p: Problem): 0 | 1 => {
  const { a, b, c, d } = fr(p);
  return a * d > c * b ? 0 : 1;
};
function fracPick(p: Problem, choice: 0 | 1 | null): Out | null {
  if (choice === null || choice === biggerFrac(p)) return null;
  const { a, b, c, d } = fr(p);
  return choice === 0 ? num(q(a, b), fracText(a, b)) : num(q(c, d), fracText(c, d));
}
const side = (p: Problem, i: 0 | 1): string => {
  const { a, b, c, d } = fr(p);
  return i === 0 ? fracText(a, b) : fracText(c, d);
};
const biggerBottomPick = (p: Problem): 0 | 1 | null => {
  const { b, d } = fr(p);
  return b === d ? null : b > d ? 0 : 1;
};
const smallerBottomPick = (p: Problem): 0 | 1 | null => {
  const { b, d } = fr(p);
  return b === d ? null : b < d ? 0 : 1;
};
/** The fraction whose top and bottom are both at least as big as the other's. */
const biggerNumbersPick = (p: Problem): 0 | 1 | null => {
  const { a, b, c, d } = fr(p);
  if (a >= c && b >= d && (a > c || b > d)) return 0;
  if (c >= a && d >= b && (c > a || d > b)) return 1;
  return null;
};

export const fractionCompare: Family = {
  id: 'frac-compare',
  pack: 'math',
  title: 'Which fraction is bigger',
  instruction: 'Write the bigger fraction.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const r = rng();
    const tpl: FracCmpTpl =
      r < 0.22 ? 'same-top' : r < 0.35 ? 'same-bottom' : r < 0.55 ? 'smaller-numbers-bigger' : r < 0.8 ? 'top-wins' : 'bigger-bottom-bigger';
    let a: number;
    let b: number;
    let c: number;
    let d: number;
    for (;;) {
      if (tpl === 'same-top') {
        a = pick(rng, [1, 1, 1, 2, 3]);
        b = int(rng, a + 1, 10);
        d = int(rng, a + 1, 10);
        c = a;
        if (b === d || gcd(a, b) !== 1 || gcd(c, d) !== 1) continue;
      } else if (tpl === 'same-bottom') {
        b = int(rng, 3, 10);
        d = b;
        a = int(rng, 1, b - 1);
        c = int(rng, 1, b - 1);
        if (a === c) continue;
      } else {
        b = int(rng, 2, 10);
        d = int(rng, 2, 10);
        a = int(rng, 1, b - 1);
        c = int(rng, 1, d - 1);
        if (b >= d || a === c || gcd(a, b) !== 1 || gcd(c, d) !== 1) continue;
        // a/b has the smaller bottom. The gap must be easy to see: at least 1/15.
        const gap = Math.abs(a * d - c * b) / (b * d);
        if (gap < 1 / 15) continue;
        const firstBigger = a * d > c * b;
        if (tpl === 'smaller-numbers-bigger' && !(firstBigger && a < c)) continue; // 2/3 and 3/5
        if (tpl === 'top-wins' && !(a > c)) continue; // 3/4 and 1/5
        if (tpl === 'bigger-bottom-bigger' && !(!firstBigger && a < c)) continue; // 1/3 and 3/5
      }
      break;
    }
    if (rng() < 0.5) [a, b, c, d] = [c, d, a, b];
    return { family: 'frac-compare', tpl, prompt: `${a}/${b} ○ ${c}/${d}`, data: { a, b, c, d } };
  },
  correct(p) {
    const { a, b, c, d } = fr(p);
    return biggerFrac(p) === 0 ? num(q(a, b), side(p, 0)) : num(q(c, d), side(p, 1));
  },
  solve(p) {
    const { a, b, c, d } = fr(p);
    const big = biggerFrac(p);
    const [bigText, smallText] = [side(p, big), side(p, big === 0 ? 1 : 0)];
    if (a === c) {
      const [few, many] = b < d ? [b, d] : [d, b];
      return [
        tr`Same top, ${a}. A whole cut into ${few} gives bigger pieces than one cut into ${many}`,
        tr`The bigger fraction is ${bigText}`,
      ];
    }
    if (b === d) {
      return [tr`Same bottom: the pieces are the same size, so more pieces is more`, tr`The bigger fraction is ${bigText}`];
    }
    const L = lcm(b, d);
    const [ta, tc] = [(a * L) / b, (c * L) / d];
    const [tBig, tSmall] = big === 0 ? [ta, tc] : [tc, ta];
    const rewrite = b === L ? tr`${c}/${d} = ${tc}/${L}` : d === L ? tr`${a}/${b} = ${ta}/${L}` : tr`${a}/${b} = ${ta}/${L} and ${c}/${d} = ${tc}/${L}`;
    return [
      tr`Give both the same bottom, ${L}: ${rewrite}`,
      tr`Compare the tops: ${tBig} > ${tSmall}, so ${bigText} > ${smallText}`,
      tr`The bigger fraction is ${bigText}`,
    ];
  },
  rules: [
    // Ni & Zhou (2005): whole number bias, a bigger denominator read as a bigger fraction.
    {
      id: 'frac-compare/bigger-bottom',
      name: 'Big-bottom backer',
      plain: 'You think the fraction with the bigger bottom number is bigger, so 1/5 beats 1/3.',
      code: 'bigger bottom → bigger',
      prevalence: 0.45,
      apply: (p) => fracPick(p, biggerBottomPick(p)),
      working: (p) => {
        const { b, d } = fr(p);
        const choice = biggerBottomPick(p) ?? 0;
        return tr`${Math.max(b, d)} is bigger than ${Math.min(b, d)} → ${side(p, choice)}`;
      },
      fix: 'The bottom says how many pieces the whole is cut into. More pieces means smaller pieces, so 1/5 is less than 1/3.',
    },
    // Stafylidou & Vosniadou (2004): "the larger the numbers, the larger the fraction".
    {
      id: 'frac-compare/bigger-numbers',
      name: 'Big-number believer',
      plain: 'You think the fraction made of bigger numbers is the bigger fraction.',
      code: 'top and bottom both bigger → bigger',
      prevalence: 0.3,
      apply: (p) => fracPick(p, biggerNumbersPick(p)),
      working: (p) => {
        const choice = biggerNumbersPick(p) ?? 0;
        const other = choice === 0 ? 1 : 0;
        return tr`${side(p, choice)} is made of bigger numbers than ${side(p, other)} → ${side(p, choice)}`;
      },
      fix: 'A fraction is a top shared out by a bottom, not two numbers. Give both the same bottom and compare the tops: 2/3 = 10/15 and 3/5 = 9/15.',
    },
    // Behr, Wachsmuth, Post & Lesh (1984): "fewer pieces are bigger" applied even when the tops differ.
    {
      id: 'frac-compare/smaller-bottom-always',
      name: 'Few-pieces fan',
      plain: 'You always pick the fraction with the smaller bottom, even when the tops are different.',
      code: 'smaller bottom → bigger, tops ignored',
      prevalence: 0.25,
      apply: (p) => fracPick(p, smallerBottomPick(p)),
      working: (p) => {
        const { b, d } = fr(p);
        const choice = smallerBottomPick(p) ?? 0;
        return tr`${Math.min(b, d)} is the smaller bottom, so bigger pieces → ${side(p, choice)}`;
      },
      fix: '“Fewer pieces are bigger” only works when the tops are the same. Otherwise give both the same bottom: 1/3 = 5/15 is less than 3/5 = 9/15.',
    },
  ],
};

// ---------- Perimeter and area of a rectangle ----------

type RectTpl = 'perimeter' | 'area' | 'square-perimeter' | 'square-area';
const isPerimeter = (p: Problem): boolean => p.tpl === 'perimeter' || p.tpl === 'square-perimeter';
const sides = (p: Problem) => ({ a: n(p, 'a'), b: n(p, 'b') });

export const rectangleMeasure: Family = {
  id: 'rect-measure',
  pack: 'math',
  title: 'Perimeter and area',
  instruction: 'Write just the number, without the unit.',
  answerKind: 'number',
  synth: { consts: [2] },
  generate(rng: Rng): Problem {
    const r = rng();
    const tpl: RectTpl = r < 0.38 ? 'perimeter' : r < 0.76 ? 'area' : r < 0.88 ? 'square-perimeter' : 'square-area';
    const unit = rng() < 0.75 ? 'cm' : 'm';
    let a: number;
    let b: number;
    for (;;) {
      if (tpl === 'square-perimeter' || tpl === 'square-area') {
        a = int(rng, 3, 12);
        b = a;
      } else {
        a = int(rng, 2, 12);
        b = int(rng, 2, 12);
        if (a === b) continue;
      }
      // a × b = 2 × (a + b) would make perimeter and area the same number (3 by 6, 4 by 4).
      if (a * b === 2 * (a + b) || a * b === a + b) continue;
      break;
    }
    const prompt = tpl === 'perimeter' || tpl === 'square-perimeter' ? tr`Perimeter: ${a} ${unit} by ${b} ${unit}` : tr`Area: ${a} ${unit} by ${b} ${unit}`;
    return { family: 'rect-measure', tpl, prompt, data: { a, b, unit } };
  },
  correct(p) {
    const { a, b } = sides(p);
    return num(q(isPerimeter(p) ? 2 * (a + b) : a * b));
  },
  solve(p) {
    const { a, b } = sides(p);
    const unit = String(p.data.unit);
    if (isPerimeter(p)) {
      return [tr`Perimeter is the distance all the way round: four sides`, tr`Add all four sides: ${a} + ${b} + ${a} + ${b} = ${2 * (a + b)}`];
    }
    return [tr`Area is how many squares of 1 ${unit} by 1 ${unit} fit inside`, tr`${a} rows of ${b} squares: ${a} × ${b} = ${a * b}`];
  },
  rules: [
    // Woodward & Byrd (1983): perimeter and area confused with each other.
    {
      id: 'rect-measure/swapped',
      name: 'Formula swapper',
      plain: 'You mix up perimeter and area: you multiply for the perimeter and add the sides for the area.',
      code: 'perimeter ↔ area',
      prevalence: 0.4,
      apply: (p) => {
        const { a, b } = sides(p);
        return num(q(isPerimeter(p) ? a * b : 2 * (a + b)));
      },
      working: (p) => {
        const { a, b } = sides(p);
        return isPerimeter(p) ? tr`${a} × ${b} = ${a * b}` : tr`all the way round: ${a} + ${b} + ${a} + ${b} = ${2 * (a + b)}`;
      },
      fix: 'Perimeter is the fence around the outside: add the sides. Area is the floor inside: multiply the sides.',
    },
    // plausible: not sourced (only the two sides that are written down are added)
    {
      id: 'rect-measure/two-sides',
      name: 'Half-fencer',
      plain: 'For the perimeter you add only the two sides you can see written down.',
      code: 'perimeter = a + b',
      prevalence: 0.25,
      apply: (p) => {
        const { a, b } = sides(p);
        return isPerimeter(p) ? num(q(a + b)) : null;
      },
      working: (p) => {
        const { a, b } = sides(p);
        return tr`two sides: ${a} + ${b} = ${a + b}`;
      },
      fix: 'A rectangle has four sides, two long and two short. Go all the way round: a + b + a + b.',
    },
    // plausible: not sourced (perimeter and area formulas blended into 2 × a × b)
    {
      id: 'rect-measure/multiply-and-double',
      name: 'Double multiplier',
      plain: 'For the perimeter you multiply the two sides and then double the answer.',
      code: 'perimeter = 2 * a * b',
      prevalence: 0.15,
      apply: (p) => {
        const { a, b } = sides(p);
        return isPerimeter(p) ? num(q(2 * a * b)) : null;
      },
      working: (p) => {
        const { a, b } = sides(p);
        return tr`${a} × ${b} = ${a * b}, doubled = ${2 * a * b}`;
      },
      fix: 'For the perimeter you add the sides, you never multiply them: 2 × (a + b), not 2 × a × b.',
    },
    // Wilkening (1979): young children judge area by adding length and width.
    {
      id: 'rect-measure/area-by-adding',
      name: 'Side adder',
      plain: 'For the area you add the two sides instead of multiplying them.',
      code: 'area = a + b',
      prevalence: 0.2,
      apply: (p) => {
        const { a, b } = sides(p);
        return isPerimeter(p) ? null : num(q(a + b));
      },
      working: (p) => {
        const { a, b } = sides(p);
        return tr`${a} + ${b} = ${a + b}`;
      },
      fix: 'Area counts the squares inside. There are a rows of b squares, so multiply: a × b.',
    },
  ],
};

export const primaryNumberFamilies: Family[] = [decimalCompare, decimalAddition, fractionCompare, rectangleMeasure];
