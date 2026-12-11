/**
 * Blind set of student mistakes, written independently of the app's own
 * mistake library: each entry is a wrong procedure a teacher sees every year,
 * applied consistently to the numbers or words in the prompt.
 *
 * Every answer is filtered through the independent oracle: where the wrong
 * procedure happens to give the right answer (or cannot be applied), the
 * student is taken to answer correctly and `answer` returns null.
 */
import { oracle, _lib, type Rational } from './oracle';

const { q, add, sub, mul, div, neg, fmt, gcd, pow10, powQ } = _lib;

export interface BlindBug {
  /** A short name of your own, in English. */
  name: string;
  /** One sentence: what the student does. */
  describe: string;
  /** The answer this student writes for an exercise, in the same format the oracle returns.
   *  null when the mistake does not arise in this exercise: the student then answers correctly. */
  answer: (prompt: string) => string | null;
}

type Raw = (prompt: string) => string | null;

function bug(skill: string, name: string, describe: string, raw: Raw): BlindBug {
  return {
    name,
    describe,
    answer: (prompt) => {
      let wrong: string | null;
      try {
        wrong = raw(prompt);
      } catch {
        return null;
      }
      if (wrong === null) return null;
      const right = oracle[skill]?.(prompt) ?? null;
      if (right === null || right === wrong) return null;
      return wrong;
    },
  };
}

// ---------------------------------------------------------------- helpers

const I = (n: number | bigint): Rational => q(BigInt(n));
const big = (s: string): bigint => BigInt(s);
const lcm = (a: bigint, b: bigint): bigint => (a / gcd(a, b)) * b;
const norm = (p: string): string => _lib.normaliseMath(p).replace(/\s+/g, ' ').trim();
const num = (s: string): Rational | null => _lib.parseQuantity(s);

/** "3/10 + 1/2", "8 × 1/3", "1/8 ÷ 3" → two fractions (whole numbers as n/1) and the operator. */
function fracPair(p: string): { a: bigint; b: bigint; c: bigint; d: bigint; op: string; whole1: boolean; whole2: boolean } | null {
  const m = /^(-?\d+)(?:\/(\d+))? ?([+\-*÷]) ?(-?\d+)(?:\/(\d+))?$/.exec(norm(p));
  if (!m) return null;
  return {
    a: big(m[1]), b: big(m[2] ?? '1'), op: m[3], c: big(m[4]), d: big(m[5] ?? '1'),
    whole1: m[2] === undefined, whole2: m[5] === undefined,
  };
}

/** Two decimals around the comparison circle, as strings. */
function decPair(p: string, sep: RegExp): [string, string] | null {
  const parts = p.split(sep).map((s) => s.trim());
  if (parts.length !== 2 || !parts.every((s) => /^\d+(\.\d+)?$/.test(s))) return null;
  return [parts[0], parts[1]];
}

const splitDec = (s: string): { w: bigint; f: string } => {
  const [w, f = ''] = s.split('.');
  return { w: big(w), f };
};

/** Decimal digit string → exact value. */
const decVal = (s: string): Rational => num(s) as Rational;

/** Column digits of a non-negative integer string, units first. */
const digitsRev = (s: string): number[] => [...s].reverse().map(Number);

function verbFromArrow(p: string): string | null {
  return _lib.readVerb(p);
}

// ------------------------------------------------------- participle table

const PARTICIPLE: Record<string, string> = {
  be: 'been', begin: 'begun', bite: 'bitten', blow: 'blown', break: 'broken', choose: 'chosen',
  come: 'come', do: 'done', draw: 'drawn', drink: 'drunk', drive: 'driven', eat: 'eaten',
  fall: 'fallen', fly: 'flown', forget: 'forgotten', forgive: 'forgiven', freeze: 'frozen',
  give: 'given', go: 'gone', grow: 'grown', hide: 'hidden', know: 'known', ride: 'ridden',
  ring: 'rung', rise: 'risen', run: 'run', see: 'seen', shake: 'shaken', shrink: 'shrunk',
  sing: 'sung', sink: 'sunk', speak: 'spoken', spring: 'sprung', steal: 'stolen', swim: 'swum',
  take: 'taken', tear: 'torn', throw: 'thrown', wake: 'woken', wear: 'worn', write: 'written',
  become: 'become', overcome: 'overcome', mistake: 'mistaken', swear: 'sworn', beat: 'beaten',
  forbid: 'forbidden', undertake: 'undertaken', withdraw: 'withdrawn', arise: 'arisen',
  stride: 'stridden', strive: 'striven', weave: 'woven', foresee: 'foreseen', overtake: 'overtaken',
};

// ------------------------------------------------------------- the set

export const blindBugs: Record<string, BlindBug[]> = {
  // ---------------------------------------------------------- fractions
  'frac-add': [
    bug('frac-add', 'add across', 'Adds the numerators and adds the denominators.', (p) => {
      const f = fracPair(p);
      if (!f || f.op !== '+') return null;
      return fmt(q(f.a + f.c, f.b + f.d));
    }),
    bug('frac-add', 'common denominator, unscaled numerators',
      'Finds the common denominator but keeps the original numerators and just adds them.', (p) => {
        const f = fracPair(p);
        if (!f || f.op !== '+') return null;
        return fmt(q(f.a + f.c, lcm(f.b, f.d)));
      }),
  ],
  'frac-sub': [
    bug('frac-sub', 'subtract across', 'Subtracts the numerators and subtracts the denominators.', (p) => {
      const f = fracPair(p);
      if (!f || f.op !== '-' || f.b === f.d) return null;
      return fmt(q(f.a - f.c, f.b - f.d));
    }),
    bug('frac-sub', 'common denominator, unscaled numerators',
      'Finds the common denominator but subtracts the original numerators without scaling them.', (p) => {
        const f = fracPair(p);
        if (!f || f.op !== '-') return null;
        return fmt(q(f.a - f.c, lcm(f.b, f.d)));
      }),
  ],
  'frac-mult': [
    bug('frac-mult', 'cross-multiplies', 'Cross-multiplies as if dividing: numerator × other denominator over denominator × other numerator.', (p) => {
      const f = fracPair(p);
      if (!f || f.op !== '*' || f.c === 0n) return null;
      return fmt(q(f.a * f.d, f.b * f.c));
    }),
    bug('frac-mult', 'whole number scales top and bottom',
      'Multiplies both the numerator and the denominator by the whole number, so the fraction does not change.', (p) => {
        const f = fracPair(p);
        if (!f || f.op !== '*') return null;
        if (f.whole1 && !f.whole2) return fmt(q(f.c, f.d));
        if (f.whole2 && !f.whole1) return fmt(q(f.a, f.b));
        return null;
      }),
  ],
  'frac-div': [
    bug('frac-div', 'multiplies without inverting', 'Multiplies straight across instead of multiplying by the reciprocal.', (p) => {
      const f = fracPair(p);
      if (!f || f.op !== '÷') return null;
      return fmt(q(f.a * f.c, f.b * f.d));
    }),
    bug('frac-div', 'inverts the wrong fraction', 'Flips the first fraction instead of the second, then multiplies.', (p) => {
      const f = fracPair(p);
      if (!f || f.op !== '÷' || f.a === 0n) return null;
      return fmt(q(f.b * f.c, f.a * f.d));
    }),
  ],
  'dec-mult': [
    bug('dec-mult', 'decimal places from one factor only',
      'Multiplies the digits and gives the result as many decimal places as the longer factor, not the sum of both.', (p) => {
        const m = /^(\d+(?:\.\d+)?) ?\* ?(\d+(?:\.\d+)?)$/.exec(norm(p));
        if (!m) return null;
        const da = (m[1].split('.')[1] ?? '').length;
        const db = (m[2].split('.')[1] ?? '').length;
        const prod = big(m[1].replace('.', '')) * big(m[2].replace('.', ''));
        return fmt(q(prod, 10n ** BigInt(Math.max(da, db))));
      }),
  ],

  // ----------------------------------------------------- integers, order
  'order-ops': [
    bug('order-ops', 'strictly left to right', 'Works from left to right, ignoring that × and ÷ come before + and −.', (p) => {
      const s = norm(p);
      if (/[()^]/.test(s)) return null;
      const toks = s.match(/\d+|[+\-*÷]/g);
      if (!toks || toks.length < 3 || toks.length % 2 === 0) return null;
      let acc = I(big(toks[0]));
      for (let i = 1; i < toks.length; i += 2) {
        const v = I(big(toks[i + 1]));
        const op = toks[i];
        acc = op === '+' ? add(acc, v) : op === '-' ? sub(acc, v) : op === '*' ? mul(acc, v) : div(acc, v);
      }
      return fmt(acc);
    }),
  ],
  'neg-sq': [
    bug('neg-sq', 'doubles instead of squaring', 'Reads the little 2 as "times 2": (−3)² = −6 and −3² = −6.', (p) => {
      const m = /^\(?-(\d+)\)?\^2$/.exec(norm(p));
      return m ? fmt(I(-2n * big(m[1]))) : null;
    }),
    bug('neg-sq', 'squares the minus too', 'Squares the minus sign along with the number even without brackets: −3² = 9.', (p) => {
      const m = /^-(\d+)\^2$/.exec(norm(p));
      return m ? fmt(I(big(m[1]) ** 2n)) : null;
    }),
  ],
  'pow-basic': [
    bug('pow-basic', 'base times exponent', 'Multiplies the base by the exponent: 5² = 10, 4⁰ = 0.', (p) => {
      const m = /^(\d+)\^(\d+)$/.exec(norm(p));
      return m ? fmt(I(big(m[1]) * big(m[2]))) : null;
    }),
  ],
  'int-sub-neg': [
    bug('int-sub-neg', 'drops the double minus', 'Treats subtracting a negative as subtracting: 7 − (−8) = −1.', (p) => {
      const m = /^(-?\d+) ?- ?\(-(\d+)\)$/.exec(norm(p));
      return m ? fmt(I(big(m[1]) - big(m[2]))) : null;
    }),
  ],
  'int-mult': [
    bug('int-mult', 'negative times negative is negative', 'Thinks any product with a minus sign is negative, even with two negatives.', (p) => {
      const m = /^\(?(-?\d+)\)? ?\* ?\(?(-?\d+)\)?$/.exec(norm(p));
      if (!m) return null;
      const a = big(m[1]);
      const b = big(m[2]);
      if (a >= 0n && b >= 0n) return null;
      const abs = (a < 0n ? -a : a) * (b < 0n ? -b : b);
      return fmt(I(-abs));
    }),
  ],

  // ------------------------------------------------------------ equations
  'linear-eq': [
    bug('linear-eq', 'moves the number without changing sign', 'Takes the constant to the other side keeping its sign: 5x + 2 = 42 → 5x = 44.', (p) => {
      const m = /^(-?)(\d*)x ?([+-]) ?(\d+) ?= ?(-?\d+)$/.exec(norm(p));
      if (!m) return null;
      const a = I(big(m[2] || '1') * (m[1] ? -1n : 1n));
      const s = I(big(m[4]) * (m[3] === '-' ? -1n : 1n));
      return fmt(div(add(I(big(m[5])), s), a));
    }),
    bug('linear-eq', 'divides only the right-hand side', 'Divides the right side by the coefficient first, then subtracts the constant: x = c ÷ a − b.', (p) => {
      const m = /^(-?)(\d*)x ?([+-]) ?(\d+) ?= ?(-?\d+)$/.exec(norm(p));
      if (!m) return null;
      const a = I(big(m[2] || '1') * (m[1] ? -1n : 1n));
      const s = I(big(m[4]) * (m[3] === '-' ? -1n : 1n));
      return fmt(sub(div(I(big(m[5])), a), s));
    }),
  ],
  'eq-brackets': [
    bug('eq-brackets', 'multiplies only the first term', 'Expands k(ax + b) as kax + b, forgetting to multiply the second term.', (p) => {
      const m = /^(-?\d+)\((\d*)x ?([+-]) ?(\d+)\) ?= ?(-?\d+)$/.exec(norm(p));
      if (!m) return null;
      const k = big(m[1]);
      const a = big(m[2] || '1');
      const s = big(m[4]) * (m[3] === '-' ? -1n : 1n);
      return fmt(q(big(m[5]) - s, k * a));
    }),
    bug('eq-brackets', 'minus becomes plus when expanding', 'Expands k(ax − b) as kax + kb, losing the minus sign.', (p) => {
      const m = /^(-?\d+)\((\d*)x ?- ?(\d+)\) ?= ?(-?\d+)$/.exec(norm(p));
      if (!m) return null;
      const k = big(m[1]);
      const a = big(m[2] || '1');
      return fmt(q(big(m[4]) - k * big(m[3]), k * a));
    }),
  ],
  'eq-both-sides': [
    bug('eq-both-sides', 'moves the x term without changing sign', 'Brings cx to the left as +cx: ax + b = cx + d → (a + c)x = d − b.', (p) => {
      const m = /^(\d*)x ?([+-]) ?(\d+) ?= ?(\d*)x ?([+-]) ?(\d+)$/.exec(norm(p));
      if (!m) return null;
      const a = big(m[1] || '1');
      const b = big(m[3]) * (m[2] === '-' ? -1n : 1n);
      const c = big(m[4] || '1');
      const d = big(m[6]) * (m[5] === '-' ? -1n : 1n);
      return fmt(q(d - b, a + c));
    }),
    bug('eq-both-sides', 'moves the constant without changing sign', 'Brings b to the right keeping its sign: ax + b = cx + d → (a − c)x = d + b.', (p) => {
      const m = /^(\d*)x ?([+-]) ?(\d+) ?= ?(\d*)x ?([+-]) ?(\d+)$/.exec(norm(p));
      if (!m) return null;
      const a = big(m[1] || '1');
      const b = big(m[3]) * (m[2] === '-' ? -1n : 1n);
      const c = big(m[4] || '1');
      const d = big(m[6]) * (m[5] === '-' ? -1n : 1n);
      if (a === c) return null;
      return fmt(q(d + b, a - c));
    }),
  ],

  // ---------------------------------------------------------- percentages
  'percent-change': [
    bug('percent-change', 'adds the percentage as a number', 'Increases or decreases by the percentage figure itself: increase 80 by 25 % → 105.', (p) => {
      const m = /^(increase|decrease) (\d+(?:\.\d+)?) by (\d+(?:\.\d+)?) ?%$/i.exec(norm(p));
      if (!m) return null;
      const n = decVal(m[2]);
      const pc = decVal(m[3]);
      return fmt(m[1].toLowerCase() === 'increase' ? add(n, pc) : sub(n, pc));
    }),
    bug('percent-change', 'gives only the change', 'Works out the percentage of the number but stops there, without adding or subtracting it.', (p) => {
      const m = /^(increase|decrease) (\d+(?:\.\d+)?) by (\d+(?:\.\d+)?) ?%$/i.exec(norm(p));
      if (!m) return null;
      return fmt(div(mul(decVal(m[2]), decVal(m[3])), I(100)));
    }),
  ],

  // ----------------------------------------------------------------- units
  'area-units': [
    bug('area-units', 'length factor for area', 'Uses ×10 per step between units, as for lengths, instead of ×100.', (p) => {
      const c = _lib.splitConversion(p);
      const E: Record<string, number> = { 'mm²': -3, 'cm²': -2, 'dm²': -1, 'm²': 0, 'dam²': 1, 'hm²': 2, 'km²': 3 };
      if (!c || E[c.from] === undefined || E[c.to] === undefined) return null;
      return fmt(mul(c.value, pow10(E[c.from] - E[c.to])));
    }),
    bug('area-units', 'converts the wrong way', 'Uses the right factor but divides when going to a smaller unit (and multiplies when going to a bigger one).', (p) => {
      const c = _lib.splitConversion(p);
      const E: Record<string, number> = { 'mm²': -3, 'cm²': -2, 'dm²': -1, 'm²': 0, 'dam²': 1, 'hm²': 2, 'km²': 3 };
      if (!c || E[c.from] === undefined || E[c.to] === undefined) return null;
      return fmt(mul(c.value, pow10(2 * (E[c.to] - E[c.from]))));
    }),
  ],
  'volume-units': [
    bug('volume-units', 'length factor for volume', 'Uses ×10 per step between cubic units (and litres as dm³) instead of ×1000.', (p) => {
      const c = _lib.splitConversion(p);
      const E: Record<string, number> = { 'mm³': -3, 'cm³': -2, 'dm³': -1, 'm³': 0, L: -1, l: -1, mL: -2, ml: -2 };
      if (!c || E[c.from] === undefined || E[c.to] === undefined) return null;
      return fmt(mul(c.value, pow10(E[c.from] - E[c.to])));
    }),
  ],
  'speed-units': [
    bug('speed-units', '3.6 the wrong way', 'Multiplies by 3.6 to go from km/h to m/s (and divides to go back).', (p) => {
      const c = _lib.splitConversion(p);
      if (!c) return null;
      const f = q(18n, 5n);
      if (c.from === 'km/h' && c.to === 'm/s') return fmt(mul(c.value, f));
      if (c.from === 'm/s' && c.to === 'km/h') return fmt(div(c.value, f));
      return null;
    }),
    bug('speed-units', 'divides by 60 only', 'Converts km to m with ×1000 but hours to seconds with only 60.', (p) => {
      const c = _lib.splitConversion(p);
      if (!c) return null;
      if (c.from === 'km/h' && c.to === 'm/s') return fmt(div(mul(c.value, I(1000)), I(60)));
      if (c.from === 'm/s' && c.to === 'km/h') return fmt(div(mul(c.value, I(60)), I(1000)));
      return null;
    }),
  ],
  'time-units': [
    bug('time-units', 'decimal hours read as h.mm', 'Reads the digits after the point as minutes: 3.45 h = 3 h 45 min, and 141 min = 2 h 21 min = 2.21 h.', (p) => {
      const s = norm(p);
      const h = /^(\d+)(?:\.(\d{1,2}))? h = \? min$/.exec(s);
      if (h) {
        const mins = h[2] === undefined ? 0n : big(h[2].padEnd(2, '0'));
        return fmt(I(big(h[1]) * 60n + mins));
      }
      const m = /^(\d+) min = \? h$/.exec(s);
      if (m) {
        const t = big(m[1]);
        return fmt(add(I(t / 60n), q(t % 60n, 100n)));
      }
      return null;
    }),
    bug('time-units', '100 minutes in an hour', 'Converts with 100 instead of 60: 1.5 h = 150 min, 90 min = 0.9 h.', (p) => {
      const c = _lib.splitConversion(p);
      if (!c) return null;
      if (c.from === 'h' && c.to === 'min') return fmt(mul(c.value, I(100)));
      if (c.from === 'min' && c.to === 'h') return fmt(div(c.value, I(100)));
      return null;
    }),
  ],

  // --------------------------------------------------------- science
  density: [
    bug('density', 'density = volume ÷ mass', 'Learns the formula upside down (d = V ÷ m) and rearranges that.', (p) => {
      const k = readSymbols(p, { m: 'g', V: 'cm³', d: 'g/cm³' });
      if (!k) return null;
      const { known, target } = k;
      if (target === 'd' && known.m && known.V) return fmt(div(known.V, known.m));
      if (target === 'm' && known.d && known.V) return fmt(div(known.V, known.d));
      if (target === 'V' && known.d && known.m) return fmt(mul(known.d, known.m));
      return null;
    }),
  ],
  'mole-calc': [
    bug('mole-calc', 'n = m × M', 'Multiplies mass by molar mass to get moles, and rearranges that.', (p) => {
      const k = readSymbols(p, { m: 'g', n: 'mol', M: 'g/mol' });
      if (!k) return null;
      const { known, target } = k;
      if (target === 'n' && known.m && known.M) return fmt(mul(known.m, known.M));
      if (target === 'm' && known.n && known.M) return fmt(div(known.n, known.M));
      if (target === 'M' && known.n && known.m) return fmt(div(known.n, known.m));
      return null;
    }),
  ],

  // ------------------------------------------------------- English verbs
  'eng-irregular-past': [
    bug('eng-irregular-past', 'regularises', 'Adds -ed to irregular verbs: tell → telled, eat → eated.', (p) => {
      const v = verbFromArrow(p);
      return v ? _lib.regularPast(v) : null;
    }),
    bug('eng-irregular-past', 'uses the past participle', 'Writes the third-column form: drink → drunk, give → given.', (p) => {
      const v = verbFromArrow(p);
      return v ? PARTICIPLE[v] ?? null : null;
    }),
  ],
  'eng-doubling': [
    bug('eng-doubling', 'never doubles', 'Just adds -ed without doubling the final consonant: stop → stoped.', (p) => {
      const v = verbFromArrow(p);
      if (!v) return null;
      return v.endsWith('e') ? v + 'd' : v + 'ed';
    }),
  ],
  'eng-y-past': [
    bug('eng-y-past', 'keeps the y', 'Adds -ed straight after a final y: try → tryed.', (p) => {
      const v = verbFromArrow(p);
      return v && v.endsWith('y') ? v + 'ed' : null;
    }),
  ],
  'eng-plural': [
    bug('eng-plural', 'just adds -s', 'Adds -s to every noun: babys, lunchs, sheeps.', (p) => {
      const w = verbFromArrow(p);
      return w ? w + 's' : null;
    }),
  ],
  'eng-third-person': [
    bug('eng-third-person', 'just adds -s', 'Adds -s to every verb: copys, catchs, finishs.', (p) => {
      const w = verbFromArrow(p);
      return w ? w + 's' : null;
    }),
  ],
  'eng-comparative': [
    bug('eng-comparative', 'just adds -er', 'Adds -er (or -r after e) to every adjective as written: boringer, hoter, uglyer.', (p) => {
      const w = verbFromArrow(p);
      if (!w) return null;
      return w.endsWith('e') ? w + 'r' : w + 'er';
    }),
    bug('eng-comparative', 'double comparative', 'Puts "more" in front of an -er form: more bigger, more happier.', (p) => {
      const w = verbFromArrow(p);
      if (!w) return null;
      const right = _lib.comparativeOf(w);
      return right.startsWith('more ') ? null : 'more ' + right;
    }),
  ],

  // ------------------------------------------------------- primary school
  'add-carry': [
    bug('add-carry', 'forgets to carry', 'Writes only the units digit of each column sum and drops the carry.', (p) => {
      const m = /^(\d+) ?\+ ?(\d+)$/.exec(norm(p));
      if (!m) return null;
      const a = digitsRev(m[1]);
      const b = digitsRev(m[2]);
      const n = Math.max(a.length, b.length);
      let out = '';
      for (let i = 0; i < n; i++) {
        const s = (a[i] ?? 0) + (b[i] ?? 0);
        out = (i === n - 1 ? String(s) : String(s % 10)) + out;
      }
      return fmt(I(big(out)));
    }),
    bug('add-carry', 'writes whole column sums', 'Writes each column total in full instead of carrying: 582 + 238 → 7|11|10.', (p) => {
      const m = /^(\d+) ?\+ ?(\d+)$/.exec(norm(p));
      if (!m) return null;
      const a = digitsRev(m[1]);
      const b = digitsRev(m[2]);
      const n = Math.max(a.length, b.length);
      let out = '';
      for (let i = 0; i < n; i++) out = String((a[i] ?? 0) + (b[i] ?? 0)) + out;
      return fmt(I(big(out)));
    }),
  ],
  'sub-borrow': [
    bug('sub-borrow', 'smaller from larger', 'In each column takes the smaller digit from the larger, whichever is on top.', (p) => {
      const m = /^(\d+) ?- ?(\d+)$/.exec(norm(p));
      if (!m) return null;
      const a = digitsRev(m[1]);
      const b = digitsRev(m[2]);
      let out = '';
      for (let i = 0; i < a.length; i++) out = String(Math.abs(a[i] - (b[i] ?? 0))) + out;
      return fmt(I(big(out)));
    }),
    bug('sub-borrow', 'borrows without paying back', 'Adds 10 to the top digit when it is too small but does not reduce the next digit.', (p) => {
      const m = /^(\d+) ?- ?(\d+)$/.exec(norm(p));
      if (!m) return null;
      const a = digitsRev(m[1]);
      const b = digitsRev(m[2]);
      let out = '';
      for (let i = 0; i < a.length; i++) {
        const top = a[i];
        const bot = b[i] ?? 0;
        out = String(top < bot ? top + 10 - bot : top - bot) + out;
      }
      return fmt(I(big(out)));
    }),
  ],
  'mult-carry': [
    bug('mult-carry', 'forgets to carry', 'Writes only the units digit of each partial product (the last column in full), dropping the carries.', (p) => {
      const m = /^(\d+) ?\* ?(\d)$/.exec(norm(p));
      if (!m) return null;
      const a = digitsRev(m[1]);
      const k = Number(m[2]);
      let out = '';
      for (let i = 0; i < a.length; i++) {
        const s = a[i] * k;
        out = (i === a.length - 1 ? String(s) : String(s % 10)) + out;
      }
      return fmt(I(big(out)));
    }),
    bug('mult-carry', 'adds the carry before multiplying', 'Adds the carried digit to the next digit and then multiplies, instead of multiplying first.', (p) => {
      const m = /^(\d+) ?\* ?(\d)$/.exec(norm(p));
      if (!m) return null;
      const a = digitsRev(m[1]);
      const k = Number(m[2]);
      let out = '';
      let carry = 0;
      for (let i = 0; i < a.length; i++) {
        const s = (a[i] + carry) * k;
        if (i === a.length - 1) out = String(s) + out;
        else {
          out = String(s % 10) + out;
          carry = Math.floor(s / 10);
        }
      }
      return fmt(I(big(out)));
    }),
  ],
  'round-whole': [
    bug('round-whole', 'always rounds down', 'Cuts off the digits instead of rounding: 385 → 380.', (p) => {
      const m = /^round (\d+) to the nearest (\d+)$/i.exec(norm(p));
      if (!m) return null;
      const n = big(m[1]);
      const k = big(m[2]);
      return fmt(I((n / k) * k));
    }),
  ],
  'dec-compare': [
    bug('dec-compare', 'longer is bigger', 'Compares the digits after the point as whole numbers, so 3.46 beats 3.7.', (p) => {
      const d = decPair(p, /\s*[○◯]\s*/);
      if (!d) return null;
      const [x, y] = d.map(splitDec);
      if (x.w !== y.w) return null;
      const fx = big(x.f || '0');
      const fy = big(y.f || '0');
      if (fx === fy) return null;
      return fmt(decVal(fx > fy ? d[0] : d[1]));
    }),
  ],
  'dec-add': [
    bug('dec-add', 'lines up the last digits', 'Ignores the points and lines the digits up on the right, then puts the point back by the longer number.', (p) => {
      const m = /^(\d+(?:\.\d+)?) ?\+ ?(\d+(?:\.\d+)?)$/.exec(norm(p));
      if (!m) return null;
      const da = (m[1].split('.')[1] ?? '').length;
      const db = (m[2].split('.')[1] ?? '').length;
      const s = big(m[1].replace('.', '')) + big(m[2].replace('.', ''));
      return fmt(q(s, 10n ** BigInt(Math.max(da, db))));
    }),
    bug('dec-add', 'adds whole and decimal parts separately', 'Adds the whole parts and the decimal parts as separate whole numbers: 1.4 + 2.7 = 3.11.', (p) => {
      const m = /^(\d+)\.(\d+) ?\+ ?(\d+)\.(\d+)$/.exec(norm(p));
      if (!m) return null;
      const w = big(m[1]) + big(m[3]);
      const f = (big(m[2]) + big(m[4])).toString();
      return fmt(add(I(w), q(big(f), 10n ** BigInt(f.length))));
    }),
  ],
  'frac-compare': [
    bug('frac-compare', 'bigger denominator is bigger', 'Picks the fraction with the bigger denominator, as if bigger numbers meant a bigger fraction.', (p) => {
      const m = /^(\d+)\/(\d+)\s*[○◯]\s*(\d+)\/(\d+)$/.exec(p.trim());
      if (!m) return null;
      const b = big(m[2]);
      const d = big(m[4]);
      if (b === d) return null;
      return b > d ? fmt(q(big(m[1]), b)) : fmt(q(big(m[3]), d));
    }),
  ],
  'rect-measure': [
    bug('rect-measure', 'swaps area and perimeter', 'Multiplies the sides when asked for the perimeter and adds all four when asked for the area.', (p) => {
      const m = /^(perimeter|area): (\d+) ?[a-z]* by (\d+) ?[a-z]*$/i.exec(p.replace(/\s+/g, ' ').trim());
      if (!m) return null;
      const a = big(m[2]);
      const b = big(m[3]);
      return fmt(I(m[1].toLowerCase() === 'area' ? 2n * (a + b) : a * b));
    }),
    bug('rect-measure', 'perimeter of two sides', 'Adds only the two given sides for the perimeter.', (p) => {
      const m = /^perimeter: (\d+) ?[a-z]* by (\d+) ?[a-z]*$/i.exec(p.replace(/\s+/g, ' ').trim());
      return m ? fmt(I(big(m[1]) + big(m[2]))) : null;
    }),
  ],

  // ---------------------------------------------------------- secondary
  'pow-product': [
    bug('pow-product', 'swaps the exponent rules',
      'Multiplies the exponents when multiplying powers (and divides them when dividing), but adds them for a power of a power.', (p) => {
      const s = norm(p);
      let m = /^(\d+)\^(\d+) ?([*÷]) ?(\d+)\^(\d+)$/.exec(s);
      if (m && m[1] === m[4]) {
        const base = I(big(m[1]));
        const e = m[3] === '*' ? q(big(m[2]) * big(m[5])) : q(big(m[2]), big(m[5]));
        if (e.d !== 1n) return null;
        return fmt(powQ(base, e));
      }
      m = /^\((\d+)\^(\d+)\)\^(\d+)$/.exec(s);
      if (m) return fmt(powQ(I(big(m[1])), I(big(m[2]) + big(m[3]))));
      return null;
    }),
  ],
  'exp-negative': [
    bug('exp-negative', 'negative exponent makes it negative', 'Reads a⁻ⁿ as −aⁿ.', (p) => {
      const m = /^\(?(\d+)(?:\/(\d+))?\)?\^-(\d+)$/.exec(norm(p));
      if (!m) return null;
      return fmt(neg(powQ(q(big(m[1]), big(m[2] ?? '1')), I(big(m[3])))));
    }),
    bug('exp-negative', 'ignores the minus in the exponent', 'Works out a⁻ⁿ as aⁿ.', (p) => {
      const m = /^\(?(\d+)(?:\/(\d+))?\)?\^-(\d+)$/.exec(norm(p));
      if (!m) return null;
      return fmt(powQ(q(big(m[1]), big(m[2] ?? '1')), I(big(m[3]))));
    }),
  ],
  'log-basic': [
    bug('log-basic', 'divides by the base', 'Reads log_b(a) as a ÷ b: log₃ 27 = 9.', (p) => {
      const s = p.replace(/[₀-₉]+/g, (r) => '_' + [...r].map((c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).join('')).trim();
      const m = /^log_(\d+)\s*(.+)$/.exec(s);
      if (!m) return null;
      const arg = _lib.evalArithmetic(m[2]);
      const v = arg === null ? null : num(arg);
      return v ? fmt(div(v, I(big(m[1])))) : null;
    }),
  ],
  'binomial-square': [
    bug('binomial-square', 'no middle term', 'Squares each term only: (a + b)² = a² + b², so the x term is 0.', (p) => {
      return /^\(\d*x ?[+-] ?\d+\)\^2 ?=/.test(norm(p)) ? '0' : null;
    }),
    bug('binomial-square', 'middle term without the 2', 'Writes the middle term as a·b instead of 2·a·b.', (p) => {
      const m = /^\((\d*)x ?([+-]) ?(\d+)\)\^2 ?=/.exec(norm(p));
      if (!m) return null;
      return fmt(I(big(m[1] || '1') * big(m[3]) * (m[2] === '-' ? -1n : 1n)));
    }),
  ],
  'sci-notation': [
    bug('sci-notation', 'counts digits or zeros, off by one',
      'For a big number uses the number of digits as the exponent; for a small one counts only the zeros after the point.', (p) => {
        const m = /^(\d+)(?:\.(\d+))? ?= ?[\d.]+ ?\* ?10 ?\^ ?\?$/.exec(norm(p));
        if (!m) return null;
        if (m[1] !== '0') return String(m[1].length);
        const zeros = /^0*/.exec(m[2] ?? '')![0].length;
        return String(-zeros);
      }),
  ],
  'derivative-power': [
    bug('derivative-power', 'keeps the exponent', 'Brings the power down but does not lower it: 5x² → 10x².', (p) => {
      const d = derivParts(p);
      if (!d) return null;
      let r = q(0n);
      d.f.forEach((c, i) => {
        if (i >= 1) r = add(r, mul(mul(c, I(i)), powQ(d.x0, I(i))));
      });
      return fmt(r);
    }),
    bug('derivative-power', 'lowers the exponent only', 'Lowers the power by one but does not multiply by it: 5x² → 5x.', (p) => {
      const d = derivParts(p);
      if (!d) return null;
      let r = q(0n);
      d.f.forEach((c, i) => {
        if (i >= 1) r = add(r, mul(c, powQ(d.x0, I(i - 1))));
      });
      return fmt(r);
    }),
  ],
  'eng-second-conditional': [
    bug('eng-second-conditional', 'would in the if-clause', 'Puts "would" in both clauses: If I would earn more money…', (p) => {
      const v = _lib.bracketVerb(p);
      return v ? 'would ' + v : null;
    }),
    bug('eng-second-conditional', 'present simple in the if-clause', 'Uses the present simple, as in the first conditional: If she takes the job…', (p) => {
      const v = _lib.bracketVerb(p);
      const m = /^if\s+(.+?)\s*_{2,}/i.exec(p.trim());
      if (!v || !m) return null;
      const subj = m[1].toLowerCase();
      if (v === 'be') return ['i'].includes(subj) ? 'am' : ['you', 'we', 'they'].includes(subj) ? 'are' : 'is';
      return ['i', 'you', 'we', 'they'].includes(subj) ? v : _lib.thirdOf(v);
    }),
  ],
  'eng-verb-patterns': [
    bug('eng-verb-patterns', 'always to + verb', 'Uses to + infinitive after every verb, adjective or preposition.', (p) => {
      const v = _lib.bracketVerb(p);
      return v ? 'to ' + v : null;
    }),
    bug('eng-verb-patterns', 'bare infinitive', 'Leaves the verb in its base form: interested in play, decided become.', (p) => {
      return _lib.bracketVerb(p);
    }),
  ],
};

// ------------------------------------------------- shared prompt readers

/** "m = 500 g, V = 100 cm³ → d = ? g/cm³" with fixed expected units; null if units differ. */
function readSymbols(
  p: string,
  units: Record<string, string>,
): { known: Record<string, Rational>; target: string } | null {
  const halves = p.split(/→|->/);
  if (halves.length !== 2) return null;
  const known: Record<string, Rational> = {};
  for (const part of halves[0].split(/,\s+/)) {
    const m = /^\s*(\w)\s*=\s*(\d+(?:\.\d+)?)\s*(\S+)\s*$/.exec(part);
    if (!m || units[m[1]] !== m[3]) return null;
    known[m[1]] = decVal(m[2]);
  }
  const t = /^\s*(\w)\s*=\s*\?\s*(\S+)\s*$/.exec(halves[1]);
  if (!t || units[t[1]] !== t[2]) return null;
  return { known, target: t[1] };
}

function derivParts(p: string): { f: Rational[]; x0: Rational } | null {
  const m = /^\s*f\s*\(x\)\s*=\s*(.+?)\s*,\s*f\s*[′']\s*\((.+?)\)\s*=\s*\?\s*$/.exec(p);
  if (!m) return null;
  const f = _lib.polyOf(m[1]);
  const x = _lib.evalArithmetic(m[2]);
  const x0 = x === null ? null : num(x);
  return f && x0 ? { f, x0 } : null;
}
