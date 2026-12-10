import { keyOf, q } from '../engine/rational';
import { int, pickWeighted, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr, tx } from '../i18n/tr';

// Primary school (ages 8–11): column addition, column subtraction, multiplying by one digit and
// rounding whole numbers. Every bug works column by column, the way a child does it on paper:
// columns are numbered from the right (0 = ones, 1 = tens, 2 = hundreds).

const whole = (value: number): Out => ({ key: keyOf(q(value)), show: String(value) });
const n = (p: Problem, name: string): number => p.data[name] as number;
const ab = (p: Problem) => ({ a: n(p, 'a'), b: n(p, 'b') });
/** Digits from the ones up: 256 → [6, 5, 2]. */
const digitsOf = (value: number): number[] => String(value).split('').reverse().map(Number);
/** What a child writes, column results from the ones up, read as one number: ["5", "15"] → 155. */
const written = (cols: string[]): number => Number([...cols].reverse().join(''));
const ones = (value: number): number => value % 10;
const tens = (value: number): number => Math.floor(value / 10) % 10;

/** Column names, as headings in worked steps and in lower case inside a bug's working. */
const COLUMN = ['Ones', 'Tens', 'Hundreds', 'Thousands'] as const;
const COLUMN_LOWER = ['ones', 'tens', 'hundreds', 'thousands'] as const;
const col = (i: number): string => tx(COLUMN[i]);
const colLow = (i: number): string => tx(COLUMN_LOWER[i]);

// ---------- Adding with carrying ----------

type AddTpl = 'two-digit' | 'two-digit-over' | 'three-digit' | 'three-plus-two';
type AddMode = 'right' | 'no-carry' | 'both-digits' | 'swap-carry';

interface Column {
  /** Index from the right. */
  i: number;
  /** The sum written as a child would, e.g. "7 + 8 + 1". */
  expr: string;
  sum: number;
  /** What gets written under this column. */
  write: string;
  carryOut: number;
  last: boolean;
}

/** Column addition, done right or with one of the classic carrying bugs. */
function addColumns(a: number, b: number, mode: AddMode): { cols: Column[]; value: number } {
  const da = digitsOf(a);
  const db = digitsOf(b);
  const width = Math.max(da.length, db.length);
  const cols: Column[] = [];
  let carry = 0;
  for (let i = 0; i < width; i++) {
    const terms = [da[i], db[i]].filter((d): d is number => d !== undefined);
    const carryIn = mode === 'right' || mode === 'swap-carry' ? carry : 0;
    if (carryIn) terms.push(carryIn);
    const sum = terms.reduce((s, d) => s + d, 0);
    const last = i === width - 1;
    let write: string;
    let carryOut = 0;
    if (last || mode === 'both-digits') write = String(sum);
    else if (mode === 'swap-carry' && sum >= 10) {
      write = String(Math.floor(sum / 10));
      carryOut = sum % 10;
    } else {
      write = String(sum % 10);
      carryOut = mode === 'right' ? Math.floor(sum / 10) : 0;
    }
    carry = carryOut;
    cols.push({ i, expr: terms.join(' + '), sum, write, carryOut, last });
  }
  return { cols, value: written(cols.map((c) => c.write)) };
}

/** "7 + 8 = 15", or just "3" when the column has a single digit. */
const calc = (c: Column): string => (c.expr.includes(' ') ? `${c.expr} = ${c.sum}` : String(c.sum));
/** True when some column other than the last adds up to 10 or more, i.e. there is something to carry. */
const hasCarry = (a: number, b: number): boolean => addColumns(a, b, 'no-carry').cols.some((c) => !c.last && c.sum >= 10);

export const additionWithCarrying: Family = {
  id: 'add-carry',
  pack: 'math',
  title: 'Adding with carrying',
  instruction: 'Add the numbers.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const tpl = (['two-digit', 'two-digit-over', 'three-digit', 'three-plus-two'] as const)[pickWeighted(rng, [0.3, 0.25, 0.25, 0.2])];
    for (;;) {
      const a = tpl === 'three-digit' || tpl === 'three-plus-two' ? int(rng, 101, 899) : int(rng, 12, 98);
      const b = tpl === 'three-digit' ? int(rng, 101, 899) : int(rng, 12, 98);
      if (a % 10 === 0 || b % 10 === 0) continue;
      const onesCarry = ones(a) + ones(b) >= 10;
      const tensSum = tens(a) + tens(b) + (onesCarry ? 1 : 0);
      if (!onesCarry) continue;
      if (tpl === 'two-digit' && tensSum >= 10) continue;
      if (tpl !== 'two-digit' && tensSum < 10) continue;
      if ((tpl === 'three-digit' || tpl === 'three-plus-two') && a + b >= 1000) continue;
      return { family: 'add-carry', tpl, prompt: `${a} + ${b}`, data: { a, b } };
    }
  },
  correct: (p) => whole(n(p, 'a') + n(p, 'b')),
  solve(p) {
    const { a, b } = ab(p);
    const { cols } = addColumns(a, b, 'right');
    const steps = cols.map((c) =>
      c.carryOut ? tr`${col(c.i)}: ${calc(c)}, write ${c.write} and carry ${c.carryOut}` : tr`${col(c.i)}: ${calc(c)}, write ${c.write}`,
    );
    return [...steps, tr`So ${a} + ${b} = ${a + b}`];
  },
  rules: [
    // plausible: not sourced (the forgotten carry is a textbook column-addition error)
    {
      id: 'add-carry/no-carry',
      name: 'Carry dropper',
      plain: 'You write down the ones of each column total and forget to carry the ten.',
      code: 'each column: (x + y) mod 10, no carry',
      prevalence: 0.5,
      apply: (p) => {
        const { a, b } = ab(p);
        return hasCarry(a, b) ? whole(addColumns(a, b, 'no-carry').value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { cols, value } = addColumns(a, b, 'no-carry');
        const parts = cols.map((c) => (c.sum >= 10 && !c.last ? tr`${colLow(c.i)} ${calc(c)}, write ${c.write}, the 1 is lost` : `${colLow(c.i)} ${calc(c)}`));
        return `${parts.join('; ')} → ${value}`;
      },
      fix: 'When a column adds up to 10 or more, write the ones and carry the ten to the next column. Add it in there.',
    },
    // plausible: not sourced (writing each column's whole total side by side)
    {
      id: 'add-carry/both-digits',
      name: 'Whole-total writer',
      plain: 'You write the whole total of each column, both digits, under that column.',
      code: 'each column: write (x + y) in full',
      prevalence: 0.3,
      apply: (p) => {
        const { a, b } = ab(p);
        return hasCarry(a, b) ? whole(addColumns(a, b, 'both-digits').value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { cols, value } = addColumns(a, b, 'both-digits');
        const parts = [...cols].reverse().map((c) => `${colLow(c.i)} ${calc(c)}`);
        return tr`${parts.join(', ')}, written side by side → ${value}`;
      },
      fix: 'Only one digit fits under each column. Write the ones there and carry the ten to the next column.',
    },
    // plausible: not sourced (the two digits of a column total swapped: the tens written, the ones carried)
    {
      id: 'add-carry/swap-carry',
      name: 'Backwards carrier',
      plain: 'When a column makes 10 or more, you write the tens digit and carry the ones digit.',
      code: 'column s ≥ 10: write s div 10, carry s mod 10',
      prevalence: 0.2,
      apply: (p) => {
        const { a, b } = ab(p);
        return hasCarry(a, b) ? whole(addColumns(a, b, 'swap-carry').value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { cols, value } = addColumns(a, b, 'swap-carry');
        const parts = cols.map((c) => (!c.last && c.sum >= 10 ? tr`${colLow(c.i)} ${calc(c)}, write ${c.write} and carry ${c.carryOut}` : `${colLow(c.i)} ${calc(c)}`));
        return `${parts.join('; ')} → ${value}`;
      },
      fix: 'In 15, the 5 is ones and the 1 is a ten. The ones stay in the column; the ten is what you carry.',
    },
  ],
};

// ---------- Subtracting with borrowing ----------

type SubTpl = 'two-digit' | 'three-digit' | 'zero-across' | 'zero-top';
type SubMode = 'right' | 'borrow-from-zero' | 'zero-n-n';

interface SubCol {
  i: number;
  /** The top digit as first written. */
  orig: number;
  /** The top digit after earlier columns borrowed from it, before this column borrows. */
  now: number;
  /** The bottom digit, or undefined when the bottom number has no digit here. */
  bot: number | undefined;
  /** Where this column borrowed from: undefined when it did not borrow. */
  from?: number;
  /** The top digit actually used (now, or now + 10 after a borrow). */
  used: number;
  result: number;
  /** For 0-N=N: the bottom digit was copied down. */
  copied?: boolean;
}

/**
 * Column subtraction by decomposition ("borrowing"), done right or with a bug that changes how a
 * borrow is paid back. `bugHit` says whether the bug ever changed anything.
 */
function subColumns(a: number, b: number, mode: SubMode): { cols: SubCol[]; value: number; bugHit: boolean } {
  const top = digitsOf(a);
  const orig = [...top];
  const bot = digitsOf(b);
  const cols: SubCol[] = [];
  let bugHit = false;
  for (let i = 0; i < top.length; i++) {
    const now = top[i];
    const bd = bot[i] ?? 0;
    if (mode === 'zero-n-n' && orig[i] === 0 && now === 0 && bd > 0) {
      bugHit = true;
      cols.push({ i, orig: orig[i], now, bot: bot[i], used: now, result: bd, copied: true });
      continue;
    }
    let from: number | undefined;
    if (now < bd) {
      let j = i + 1;
      if (mode === 'borrow-from-zero' && top[j] === 0) {
        top[j] = 9; // the 0 becomes 9, and nothing is taken from the column after it
        bugHit = true;
      } else {
        while (top[j] === 0) j++;
        top[j] -= 1;
        for (let k = i + 1; k < j; k++) top[k] = 9;
      }
      from = j;
      top[i] += 10;
    }
    cols.push({ i, orig: orig[i], now, bot: bot[i], from, used: top[i], result: top[i] - bd });
  }
  return { cols, value: written(cols.map((c) => String(c.result))), bugHit };
}

/** True when some column has a smaller digit on top than below, i.e. something must be borrowed. */
const needsBorrow = (a: number, b: number): boolean => {
  const [da, db] = [digitsOf(a), digitsOf(b)];
  return da.some((d, i) => d < (db[i] ?? 0));
};
/** "8 − 3 = 5", or just "4" when the bottom number has no digit in this column. */
const minus = (top: number, bot: number | undefined, result: number): string => (bot === undefined ? String(top) : `${top} − ${bot} = ${result}`);
const subStep = (c: SubCol): string => {
  const lent = c.now !== c.orig;
  if (c.from === undefined) {
    if (!lent) return c.bot === undefined ? tr`${col(c.i)}: nothing to take away, so ${c.result}` : tr`${col(c.i)}: ${minus(c.used, c.bot, c.result)}`;
    if (c.orig === 0) return tr`${col(c.i)}: the 0 became 9, so ${minus(c.used, c.bot, c.result)}`;
    return c.bot === undefined
      ? tr`${col(c.i)}: ${c.orig} became ${c.now} after lending, so ${c.result}`
      : tr`${col(c.i)}: ${c.orig} became ${c.now} after lending, so ${minus(c.used, c.bot, c.result)}`;
  }
  if (c.from > c.i + 1) {
    return tr`${col(c.i)}: ${c.now} is less than ${c.bot ?? 0} and the ${colLow(c.i + 1)} have 0, so borrow from the ${colLow(c.from)}: the 0 becomes 9 and ${minus(c.used, c.bot, c.result)}`;
  }
  return lent
    ? tr`${col(c.i)}: ${c.orig} became ${c.now} after lending, and ${c.now} is less than ${c.bot ?? 0}, so borrow 1 from the ${colLow(c.from)}: ${minus(c.used, c.bot, c.result)}`
    : tr`${col(c.i)}: ${c.now} is less than ${c.bot ?? 0}, so borrow 1 from the ${colLow(c.from)}: ${minus(c.used, c.bot, c.result)}`;
};
const subParts = (cols: SubCol[]): string => cols.map((c) => `${colLow(c.i)} ${minus(c.used, c.bot, c.result)}`).join(', ');

/** Smaller-from-larger: every column takes the smaller digit from the larger. */
function smallerFromLarger(a: number, b: number): { value: number; parts: string } {
  const [da, db] = [digitsOf(a), digitsOf(b)];
  const results = da.map((d, i) => Math.abs(d - (db[i] ?? 0)));
  const parts = da.map((d, i) => {
    const bd = db[i];
    if (bd === undefined) return `${colLow(i)} ${d}`;
    return d < bd ? `${colLow(i)} ${bd} − ${d} = ${results[i]}` : `${colLow(i)} ${d} − ${bd} = ${results[i]}`;
  });
  return { value: written(results.map(String)), parts: parts.join(', ') };
}

/** Borrow-no-decrement: a column that needs it adds 10, and nothing is ever taken from the next column. */
function borrowNoDecrement(a: number, b: number): { value: number; parts: string } {
  const [da, db] = [digitsOf(a), digitsOf(b)];
  const used = da.map((d, i) => (d < (db[i] ?? 0) ? d + 10 : d));
  const results = used.map((u, i) => u - (db[i] ?? 0));
  const parts = used.map((u, i) => `${colLow(i)} ${minus(u, db[i], results[i])}`);
  return { value: written(results.map(String)), parts: parts.join(', ') };
}

export const subtractionWithBorrowing: Family = {
  id: 'sub-borrow',
  pack: 'math',
  title: 'Subtracting with borrowing',
  instruction: 'Subtract.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const tpl = (['two-digit', 'three-digit', 'zero-across', 'zero-top'] as const)[pickWeighted(rng, [0.25, 0.25, 0.3, 0.2])];
    const nonZero = (lo: number, hi: number, digitsCount: number): number => {
      for (;;) {
        const x = int(rng, lo, hi);
        if (digitsOf(x).length === digitsCount && !digitsOf(x).includes(0)) return x;
      }
    };
    for (;;) {
      let a: number;
      let b: number;
      if (tpl === 'two-digit') {
        a = nonZero(21, 98, 2);
        b = nonZero(11, 89, 2);
        if (ones(a) >= ones(b)) continue;
      } else if (tpl === 'three-digit') {
        a = nonZero(211, 999, 3);
        b = rng() < 0.4 ? nonZero(11, 99, 2) : nonZero(111, 899, 3);
        if (!needsBorrow(a, b)) continue;
      } else if (tpl === 'zero-across') {
        // h0u − (h′)t′u′ with u < u′: the ones must borrow across the 0 in the tens (403 − 158).
        const h = int(rng, 2, 9);
        const u = int(rng, 1, 8);
        a = h * 100 + u;
        const bu = int(rng, u + 1, 9);
        const bt = int(rng, 1, 9);
        const bh = rng() < 0.25 ? 0 : int(rng, 1, h - 1);
        b = bh * 100 + bt * 10 + bu;
      } else if (rng() < 0.5) {
        // A 0 in the top tens that nothing borrows across (405 − 162).
        const h = int(rng, 2, 9);
        const u = int(rng, 1, 9);
        a = h * 100 + u;
        b = int(rng, 1, h - 1) * 100 + int(rng, 1, 9) * 10 + int(rng, 0, u);
      } else {
        // A 0 in the top ones (520 − 248).
        a = nonZero(21, 99, 2) * 10;
        b = rng() < 0.3 ? nonZero(11, 99, 2) : nonZero(111, 999, 3);
      }
      if (b >= a || (ones(b) === 0 && tpl !== 'zero-top')) continue;
      if (a - b < 10) continue;
      return { family: 'sub-borrow', tpl, prompt: `${a} − ${b}`, data: { a, b } };
    }
  },
  correct: (p) => whole(n(p, 'a') - n(p, 'b')),
  solve(p) {
    const { a, b } = ab(p);
    const { cols } = subColumns(a, b, 'right');
    const steps = cols.map(subStep);
    return [...steps, tr`So ${a} − ${b} = ${a - b}`];
  },
  rules: [
    // Brown & Burton (1978): SMALLER-FROM-LARGER.
    {
      id: 'sub-borrow/smaller-from-larger',
      name: 'Small-from-big',
      plain: 'In each column you take the smaller digit from the bigger one, whichever is on top.',
      code: 'each column: |top − bottom|',
      prevalence: 0.4,
      apply: (p) => {
        const { a, b } = ab(p);
        return needsBorrow(a, b) ? whole(smallerFromLarger(a, b).value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { value, parts } = smallerFromLarger(a, b);
        return tr`bigger digit minus smaller in each column: ${parts} → ${value}`;
      },
      fix: 'The top number is the one you take from. If its digit is too small, borrow 1 from the next column: it is worth 10 here.',
    },
    // Brown & Burton (1978): BORROW-NO-DECREMENT.
    {
      id: 'sub-borrow/borrow-no-decrement',
      name: 'Free borrower',
      plain: 'You borrow 10 for a column, but you never take the 1 away from the column you borrowed from.',
      code: 'top < bottom: top + 10, next column unchanged',
      prevalence: 0.3,
      apply: (p) => {
        const { a, b } = ab(p);
        return needsBorrow(a, b) ? whole(borrowNoDecrement(a, b).value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { value, parts } = borrowNoDecrement(a, b);
        return tr`borrow 10 but leave the next column as it was: ${parts} → ${value}`;
      },
      fix: 'A borrow is a swap: the next column gives up 1 and your column gets 10. Cross out that digit and write it 1 smaller.',
    },
    // Brown & Burton (1978): BORROW-FROM-ZERO (e.g. 103 − 45 = 158).
    {
      id: 'sub-borrow/borrow-from-zero',
      name: 'Zero stopper',
      plain: 'When you have to borrow from a 0, you change the 0 to 9 and stop there, without taking 1 from the column after it.',
      code: 'borrow from 0: 0 → 9, next column unchanged',
      prevalence: 0.2,
      apply: (p) => {
        const { a, b } = ab(p);
        const r = subColumns(a, b, 'borrow-from-zero');
        return r.bugHit ? whole(r.value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { cols, value } = subColumns(a, b, 'borrow-from-zero');
        return tr`the 0 becomes 9, but nothing is taken from the next column: ${subParts(cols)} → ${value}`;
      },
      fix: 'A 0 has nothing to lend, so it borrows first: the next column gives up 1, the 0 becomes 10, then 9 after it lends.',
    },
    // Brown & Burton (1978): 0-N=N.
    {
      id: 'sub-borrow/zero-minus-n',
      name: 'Zero copier',
      plain: 'When the top digit is 0, you just write the bottom digit.',
      code: '0 − n = n',
      prevalence: 0.1,
      apply: (p) => {
        const { a, b } = ab(p);
        const r = subColumns(a, b, 'zero-n-n');
        return r.bugHit ? whole(r.value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { cols, value } = subColumns(a, b, 'zero-n-n');
        const parts = cols.map((c) => (c.copied ? tr`${colLow(c.i)} 0 − ${c.bot ?? 0} written as ${c.result}` : `${colLow(c.i)} ${minus(c.used, c.bot, c.result)}`));
        return `${parts.join(', ')} → ${value}`;
      },
      fix: 'You cannot take something from 0. Borrow 1 from the next column so the 0 becomes 10, then subtract.',
    },
  ],
};

// ---------- Multiplying by one digit, with carrying ----------

type MultTpl = 'two-digit' | 'two-digit-big' | 'three-digit';
type MultMode = 'right' | 'no-carry' | 'both-digits' | 'carry-first';

interface MultCol {
  i: number;
  expr: string;
  product: number;
  write: string;
  carryOut: number;
  last: boolean;
}

function multColumns(a: number, b: number, mode: MultMode): { cols: MultCol[]; value: number } {
  const da = digitsOf(a);
  const cols: MultCol[] = [];
  let carry = 0;
  for (let i = 0; i < da.length; i++) {
    const d = da[i];
    const last = i === da.length - 1;
    let product: number;
    let expr: string;
    if (mode === 'carry-first' && carry) {
      product = (d + carry) * b;
      expr = `(${d} + ${carry}) × ${b}`;
    } else if (mode === 'right' && carry) {
      product = d * b + carry;
      expr = `${d} × ${b} + ${carry}`;
    } else {
      product = d * b;
      expr = `${d} × ${b}`;
    }
    let write: string;
    let carryOut = 0;
    if (last || mode === 'both-digits') write = String(product);
    else {
      write = String(product % 10);
      carryOut = mode === 'no-carry' ? 0 : Math.floor(product / 10);
    }
    carry = carryOut;
    cols.push({ i, expr, product, write, carryOut, last });
  }
  return { cols, value: written(cols.map((c) => c.write)) };
}

const multHasCarry = (a: number, b: number): boolean => multColumns(a, b, 'no-carry').cols.some((c) => !c.last && c.product >= 10);

export const multiplicationWithCarrying: Family = {
  id: 'mult-carry',
  pack: 'math',
  title: 'Multiplying with carrying',
  instruction: 'Multiply.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const tpl = (['two-digit', 'two-digit-big', 'three-digit'] as const)[pickWeighted(rng, [0.35, 0.35, 0.3])];
    for (;;) {
      const a = tpl === 'three-digit' ? int(rng, 102, 499) : int(rng, 12, 98);
      const b = int(rng, 2, 9);
      if (a % 10 === 0 || ones(a) * b < 10) continue;
      if (tpl === 'two-digit' && a * b >= 100) continue;
      if (tpl === 'two-digit-big' && a * b < 100) continue;
      // Three digits: the tens must carry too, so every column but the first gets a carry.
      if (tpl === 'three-digit' && tens(a) * b + Math.floor((ones(a) * b) / 10) < 10) continue;
      return { family: 'mult-carry', tpl, prompt: `${a} × ${b}`, data: { a, b } };
    }
  },
  correct: (p) => whole(n(p, 'a') * n(p, 'b')),
  solve(p) {
    const { a, b } = ab(p);
    const { cols } = multColumns(a, b, 'right');
    const steps = cols.map((c) =>
      c.carryOut ? tr`${col(c.i)}: ${c.expr} = ${c.product}, write ${c.write} and carry ${c.carryOut}` : tr`${col(c.i)}: ${c.expr} = ${c.product}, write ${c.write}`,
    );
    return [...steps, tr`So ${a} × ${b} = ${a * b}`];
  },
  rules: [
    // plausible: not sourced (the forgotten carry in multiplication)
    {
      id: 'mult-carry/no-carry',
      name: 'Lost carry',
      plain: 'You write the ones of each product and forget to carry the tens.',
      code: 'each digit: (d × b) mod 10, no carry',
      prevalence: 0.35,
      apply: (p) => {
        const { a, b } = ab(p);
        return multHasCarry(a, b) ? whole(multColumns(a, b, 'no-carry').value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { cols, value } = multColumns(a, b, 'no-carry');
        const parts = cols.map((c) => (!c.last && c.product >= 10 ? tr`${colLow(c.i)} ${c.expr} = ${c.product}, write ${c.write}, the ${Math.floor(c.product / 10)} is lost` : `${colLow(c.i)} ${c.expr} = ${c.product}`));
        return `${parts.join('; ')} → ${value}`;
      },
      fix: 'Write only the ones of each product and carry the tens. Add the carry after you multiply the next digit.',
    },
    // plausible: not sourced (adding the carried digit before multiplying instead of after)
    {
      id: 'mult-carry/carry-first',
      name: 'Early adder',
      plain: 'You add the carried number to the next digit first, then multiply.',
      code: '(d + carry) × b',
      prevalence: 0.25,
      apply: (p) => {
        const { a, b } = ab(p);
        return multHasCarry(a, b) ? whole(multColumns(a, b, 'carry-first').value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { cols, value } = multColumns(a, b, 'carry-first');
        const parts = cols.map((c) => (c.carryOut ? tr`${colLow(c.i)} ${c.expr} = ${c.product}, write ${c.write} and carry ${c.carryOut}` : `${colLow(c.i)} ${c.expr} = ${c.product}`));
        return `${parts.join('; ')} → ${value}`;
      },
      fix: 'Multiply first, then add the carry: in 27 × 3 the tens are 2 × 3 + 2, not (2 + 2) × 3.',
    },
    // plausible: not sourced (each product written in full, side by side)
    {
      id: 'mult-carry/both-digits',
      name: 'Digit stacker',
      plain: 'You write each whole product, both digits, side by side.',
      code: 'each digit: write d × b in full',
      prevalence: 0.2,
      apply: (p) => {
        const { a, b } = ab(p);
        return multHasCarry(a, b) ? whole(multColumns(a, b, 'both-digits').value) : null;
      },
      working: (p) => {
        const { a, b } = ab(p);
        const { cols, value } = multColumns(a, b, 'both-digits');
        const parts = [...cols].reverse().map((c) => `${c.expr} = ${c.product}`);
        return tr`${parts.join(', ')}, written side by side → ${value}`;
      },
      fix: 'Only one digit fits in each column. Write the ones and carry the tens to the next column.',
    },
    // plausible: not sourced (multiplying only the ones digit and copying the rest down)
    {
      id: 'mult-carry/ones-only',
      name: 'Ones-only',
      plain: 'You multiply only the ones digit and copy the other digits down as they are.',
      code: 'copy (a div 10), then write ones(a) × b',
      prevalence: 0.2,
      apply: (p) => {
        const { a, b } = ab(p);
        return whole(Number(`${Math.floor(a / 10)}${ones(a) * b}`));
      },
      working: (p) => {
        const { a, b } = ab(p);
        const rest = Math.floor(a / 10);
        return tr`${ones(a)} × ${b} = ${ones(a) * b}, copy ${rest} in front → ${rest}${ones(a) * b}`;
      },
      fix: 'Every digit gets multiplied, not just the ones. Multiply the tens (and hundreds) by the same number.',
    },
  ],
};

// ---------- Rounding whole numbers ----------

type RoundTpl = 'ten' | 'ten-five' | 'hundred' | 'hundred-five' | 'hundred-chain';

/** Rounds to the nearest unit, a 5 going up. */
const roundTo = (value: number, unit: number): number => Math.floor((value + unit / 2) / unit) * unit;
/** The digit that decides: the ones for tens, the tens for hundreds. */
const decider = (value: number, unit: number): number => Math.floor(value / (unit / 10)) % 10;
const ru = (p: Problem) => ({ v: n(p, 'n'), u: n(p, 'u') });

export const roundingWholeNumbers: Family = {
  id: 'round-whole',
  pack: 'math',
  title: 'Rounding',
  instruction: 'Round the number.',
  answerKind: 'number',
  synth: {},
  generate(rng: Rng): Problem {
    const tpl = (['ten', 'ten-five', 'hundred', 'hundred-five', 'hundred-chain'] as const)[pickWeighted(rng, [0.2, 0.15, 0.3, 0.15, 0.2])];
    let v: number;
    let u: number;
    if (tpl === 'ten' || tpl === 'ten-five') {
      u = 10;
      const o = tpl === 'ten-five' ? 5 : rng() < 0.8 ? int(rng, 6, 9) : int(rng, 1, 4);
      v = int(rng, 1, 99) * 10 + o;
    } else {
      u = 100;
      const h = int(rng, 1, 49);
      let t: number;
      let o: number;
      if (tpl === 'hundred-five') [t, o] = [5, int(rng, 0, 9)];
      else if (tpl === 'hundred-chain') [t, o] = [4, int(rng, 5, 9)];
      else if (rng() < 0.8) {
        t = int(rng, 6, 9);
        o = t === 9 ? int(rng, 1, 4) : int(rng, 1, 9);
      } else [t, o] = [int(rng, 1, 3), int(rng, 1, 9)];
      v = h * 100 + t * 10 + o;
    }
    return { family: 'round-whole', tpl, prompt: tr`Round ${v} to the nearest ${u}`, data: { n: v, u } };
  },
  correct: (p) => {
    const { v, u } = ru(p);
    return whole(roundTo(v, u));
  },
  solve(p) {
    const { v, u } = ru(p);
    const d = decider(v, u);
    const look = u === 10 ? tr`Nearest ${u}: look at the ones digit, ${d}` : tr`Nearest ${u}: look at the tens digit, ${d}`;
    const end = d >= 5 ? tr`${d} is 5 or more, so round up: ${v} → ${roundTo(v, u)}` : tr`${d} is less than 5, so round down: ${v} → ${roundTo(v, u)}`;
    return [look, end];
  },
  rules: [
    // plausible: not sourced (rounding by cutting the digits off, i.e. truncating)
    {
      id: 'round-whole/always-down',
      name: 'Chopper',
      plain: 'You always round down: you just turn the last digits into zeros.',
      code: 'floor(n / u) × u',
      prevalence: 0.35,
      apply: (p) => {
        const { v, u } = ru(p);
        return whole(Math.floor(v / u) * u);
      },
      working: (p) => {
        const { v, u } = ru(p);
        return tr`turn the last digits into zeros: ${v} → ${Math.floor(v / u) * u}`;
      },
      fix: 'Look at the digit just after the one you round to. 5 or more: round up. Less than 5: round down.',
    },
    // plausible: not sourced (treating 5 as "less than half")
    {
      id: 'round-whole/five-down',
      name: 'Five-ducker',
      plain: 'When the digit you look at is exactly 5, you round down.',
      code: 'digit 5 → round down',
      prevalence: 0.25,
      apply: (p) => {
        const { v, u } = ru(p);
        return decider(v, u) === 5 ? whole(Math.floor(v / u) * u) : null;
      },
      working: (p) => {
        const { v, u } = ru(p);
        return tr`the digit is 5, so round down: ${v} → ${Math.floor(v / u) * u}`;
      },
      fix: '5 always rounds up. 45 is exactly halfway between 40 and 50, and halfway goes up to 50.',
    },
    // plausible: not sourced (rounding at the wrong place value)
    {
      id: 'round-whole/wrong-place',
      name: 'Wrong-column rounder',
      plain: 'When you are asked for the nearest hundred, you round to the nearest ten.',
      code: 'u = 100 → round to 10',
      prevalence: 0.2,
      apply: (p) => {
        const { v, u } = ru(p);
        return u === 100 ? whole(roundTo(v, 10)) : null;
      },
      working: (p) => {
        const { v } = ru(p);
        return tr`round to the nearest 10 instead: ${v} → ${roundTo(v, 10)}`;
      },
      fix: 'For the nearest hundred, look at the tens digit and turn the tens and the ones into zeros.',
    },
    // plausible: not sourced (rounding in a chain, one place at a time, from the ones up)
    {
      id: 'round-whole/chain',
      name: 'Domino rounder',
      plain: 'You round one place at a time from the right, first to the ten, then that answer to the hundred.',
      code: 'round(round(n, 10), 100)',
      prevalence: 0.2,
      apply: (p) => {
        const { v, u } = ru(p);
        // It only gives a different answer when the tens are 4 and the ones are 5 or more.
        return u === 100 && tens(v) === 4 && ones(v) >= 5 ? whole(roundTo(roundTo(v, 10), 100)) : null;
      },
      working: (p) => {
        const { v } = ru(p);
        const mid = roundTo(v, 10);
        return tr`${v} → ${mid} first, then ${mid} → ${roundTo(mid, 100)}`;
      },
      fix: 'Round in one go: look only at the tens digit. The ones do not matter for the nearest hundred.',
    },
  ],
};

export const primaryArithmeticFamilies: Family[] = [
  additionWithCarrying,
  subtractionWithBorrowing,
  multiplicationWithCarrying,
  roundingWholeNumbers,
];
