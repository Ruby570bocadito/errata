import { fromKey, keyOf, q, showQ, type Q } from './rational';
import { tr, tx } from '../i18n/tr';
import type { Family, Out, Problem, Rule } from './types';

// Working out a bug nobody wrote down.
//
// When a student's answers fit no rule in the library, Errata searches for one: it builds every
// small formula over the numbers of the question (smallest first), runs each on the questions
// already answered, and keeps the first that reproduces every answer. No AI and no network: it
// is a plain search, so it runs on the device and its result can be checked by hand.
//
// Limits, stated plainly: formulas use at most four numbers, one kind of exercise at a time.
// A formula that fits three answers is still a guess; that is why the next step is always a
// sealed prediction.

/** What a family lets the search use besides the numbers in the question. */
export interface SynthProfile {
  /** Extra constants, e.g. 2 or 1000. `code` is how they are written, `value` what they are. */
  consts?: Array<number | { code: string; value: Q }>;
  /** Ready-made pieces such as lcm(b, d). */
  atoms?: Array<{ code: string; fn: (env: Record<string, number>) => number | null }>;
  /** Also try the negative of every formula. */
  signed?: boolean;
  /** Show results as decimals (0.03) rather than fractions. */
  decimal?: boolean;
}

export interface SynthExample {
  problem: Problem;
  /** Key of what the student wrote. */
  key: string;
}

export interface SynthOutcome {
  rule: Rule | null;
  /** How many candidate rules were run. */
  tried: number;
}

export const MAX_NUMBERS = 4;
const MAX_CANDIDATES = 700_000;
const TOO_BIG = 1e12;

type Env = Record<string, number>;
type Op = '+' | '-' | '*' | '/';
const PRECEDENCE: Record<Op, number> = { '+': 1, '-': 1, '*': 2, '/': 2 };
const SHOWN: Record<Op, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

/** Lower is easier to read: a division costs most, so a * c / (b * d) beats a / (b / (c / d)). */
const OP_COST: Record<Op, number> = { '+': 1, '*': 1, '-': 2, '/': 4 };

interface Node {
  code: string;
  prec: number;
  cost: number;
  vals: Q[];
  evaluate(env: Env): Q | null;
  /** The same formula with the question's numbers in place of the letters. */
  withNumbers(env: Env): string;
  /** Set for a division of two whole expressions: lets the result be shown as "4/6", unreduced. */
  ratio?: { top: Node; bottom: Node };
}

/** The numbers of a question, by letter. `linear` (the unit factor) is shown as k. */
export function envOf(p: Problem): Env {
  const env: Env = {};
  for (const [name, value] of Object.entries(p.data)) if (typeof value === 'number') env[name === 'linear' ? 'k' : name] = value;
  return env;
}

function apply(op: Op, x: Q, y: Q): Q | null {
  let n: number;
  let d: number;
  if (op === '+') [n, d] = [x.n * y.d + y.n * x.d, x.d * y.d];
  else if (op === '-') [n, d] = [x.n * y.d - y.n * x.d, x.d * y.d];
  else if (op === '*') [n, d] = [x.n * y.n, x.d * y.d];
  else [n, d] = [x.n * y.d, x.d * y.n];
  if (d === 0 || Math.abs(n) > TOO_BIG || Math.abs(d) > TOO_BIG) return null;
  return q(n, d);
}

const wrap = (text: string, needed: boolean): string => (needed ? `(${text})` : text);

function combine(op: Op, l: Node, r: Node): Node | null {
  const vals: Q[] = [];
  for (let i = 0; i < l.vals.length; i++) {
    const value = apply(op, l.vals[i], r.vals[i]);
    if (!value) return null;
    vals.push(value);
  }
  const prec = PRECEDENCE[op];
  const leftParens = l.prec < prec;
  const rightParens = r.prec < prec || (r.prec === prec && (op === '-' || op === '/'));
  return {
    code: `${wrap(l.code, leftParens)} ${op} ${wrap(r.code, rightParens)}`,
    prec,
    // A division tucked inside another operation reads worse than one fraction bar on top.
    cost: l.cost + r.cost + OP_COST[op] + (l.ratio ? 1 : 0) + (r.ratio ? 1 : 0),
    vals,
    evaluate(env) {
      const [x, y] = [l.evaluate(env), r.evaluate(env)];
      return x && y ? apply(op, x, y) : null;
    },
    withNumbers: (env) => `${wrap(l.withNumbers(env), leftParens)} ${SHOWN[op]} ${wrap(r.withNumbers(env), rightParens)}`,
    ratio: op === '/' ? { top: l, bottom: r } : undefined,
  };
}

function atoms(profile: SynthProfile, envs: Env[]): Node[] {
  const list: Node[] = [];
  for (const name of Object.keys(envs[0])) {
    list.push({ code: name, prec: 3, cost: 0, vals: envs.map((e) => q(e[name])), evaluate: (e) => (name in e ? q(e[name]) : null), withNumbers: (e) => String(e[name]) });
  }
  for (const piece of profile.atoms ?? []) {
    const raw = envs.map((e) => piece.fn(e));
    if (raw.some((v) => v === null || !Number.isFinite(v))) continue;
    list.push({
      code: piece.code,
      prec: 3,
      cost: 1,
      vals: raw.map((v) => q(v as number)),
      evaluate: (e) => {
        const v = piece.fn(e);
        return v === null || !Number.isFinite(v) ? null : q(v);
      },
      withNumbers: (e) => String(piece.fn(e)),
    });
  }
  for (const c of profile.consts ?? []) {
    const constant = typeof c === 'number' ? { code: String(c), value: q(c) } : c;
    list.push({ code: constant.code, prec: 3, cost: 1, vals: envs.map(() => constant.value), evaluate: () => constant.value, withNumbers: () => constant.code });
  }
  return list;
}

const vectorKey = (vals: Q[]): string => vals.map(keyOf).join('|');
/** How many different numbers of the question a formula uses (its one-letter names). */
const numbersIn = (code: string): number => new Set(code.match(/\b[a-z]\b/g) ?? []).size;

interface Found {
  node: Node;
  negated: boolean;
}

/**
 * Smallest formula first. Many formulas give the same results (a * c / (b * d) and a / (b / (c / d))
 * are the same rule), so among those of the same size the easiest to read is kept.
 * Yields the running count so the screen can show the search.
 */
function* search(envs: Env[], targets: Q[], profile: SynthProfile): Generator<number, { found: Found | null; tried: number }> {
  const want = vectorKey(targets);
  const wantNegated = profile.signed ? vectorKey(targets.map((t) => q(-t.n, t.d))) : null;
  /** For every result seen: the size it first appeared at and where it sits in that size's list. */
  const seen = new Map<string, { size: number; index: number }>();
  const levels: Node[][] = [[], []];
  let tried = 0;
  let best: Found | null = null;

  const consider = (node: Node, size: number): void => {
    tried++;
    const key = vectorKey(node.vals);
    const known = seen.get(key);
    if (known) {
      // Same results as an earlier formula: keep the new one only if it is as small and reads
      // better, or reads as well and uses more of the question's numbers. On exercises whose two
      // bottoms are equal, "b + b" and "b + d" give the same results; a tester was shown the
      // first, which reads like a different rule.
      const current = levels[size][known.index];
      if (known.size !== size) return;
      if (!(node.cost < current.cost || (node.cost === current.cost && numbersIn(node.code) > numbersIn(current.code)))) return;
      levels[size][known.index] = node;
    } else {
      seen.set(key, { size, index: levels[size].length });
      levels[size].push(node);
    }
    if (key === want) best = { node, negated: false };
    else if (key === wantNegated && (!best || best.negated)) best = { node, negated: true };
  };

  for (const atom of atoms(profile, envs)) consider(atom, 1);
  if (best) return { found: best, tried };

  for (let size = 2; size <= MAX_NUMBERS; size++) {
    levels.push([]);
    for (let leftSize = 1; leftSize < size; leftSize++) {
      const lefts = levels[leftSize];
      const rights = levels[size - leftSize];
      const leftCount = lefts.length;
      const rightCount = rights.length;
      for (let i = 0; i < leftCount; i++) {
        for (let j = 0; j < rightCount; j++) {
          for (const op of ['+', '*', '-', '/'] as Op[]) {
            // a + b and b + a are the same rule: build it once.
            if ((op === '+' || op === '*') && (leftSize > size - leftSize || (leftSize === size - leftSize && i > j))) continue;
            const node = combine(op, lefts[i], rights[j]);
            if (!node) continue;
            consider(node, size);
            if (tried % 4096 === 0) yield tried;
            if (tried >= MAX_CANDIDATES) return { found: best, tried };
          }
        }
      }
    }
    // The whole size is finished before answering, so the easiest formula of that size wins.
    if (best) return { found: best, tried };
  }
  return { found: best, tried };
}

let counter = 0;

function numericRule(family: Family, tpl: string, found: Found, profile: SynthProfile): Rule {
  const { node, negated } = found;
  const code = negated ? `-${wrap(node.code, node.prec < 3)}` : node.code;
  const value = (p: Problem): Q | null => {
    if (p.tpl !== tpl) return null;
    const v = node.evaluate(envOf(p));
    return v && negated ? q(-v.n, v.d) : v;
  };
  const show = (p: Problem, v: Q): string => {
    if (!negated && !profile.decimal && node.ratio) {
      const env = envOf(p);
      const [top, bottom] = [node.ratio.top.evaluate(env), node.ratio.bottom.evaluate(env)];
      if (top && bottom && top.d === 1 && bottom.d === 1 && bottom.n > 0) return `${top.n}/${bottom.n}`;
    }
    return showQ(v, profile.decimal);
  };
  const applyRule = (p: Problem): Out | null => {
    const v = value(p);
    return v ? { key: keyOf(v), show: show(p, v) } : null;
  };
  return {
    id: `${family.id}/custom-${++counter}`,
    name: 'Unlisted bug',
    get plain() {
      return tr`You calculate ${code}.`;
    },
    code,
    prevalence: 0,
    apply: applyRule,
    working(p) {
      const v = value(p);
      const numbers = node.withNumbers(envOf(p));
      return `${negated ? `−${wrap(numbers, node.prec < 3)}` : numbers} = ${v ? show(p, v) : '?'}`;
    },
    get fix() {
      return tx('That rule gives an answer every time, but it is not how this works. Here is the right way.');
    },
  };
}

// ---------- words ----------

interface TextRecipe {
  source: string;
  drop: number;
  double: boolean;
  suffix: string;
}
const recipeKey = (r: TextRecipe): string => `${r.source}|${r.drop}|${r.double ? 1 : 0}|${r.suffix}`;

function runRecipe(recipe: TextRecipe, p: Problem): string | null {
  const word = p.data[recipe.source];
  if (typeof word !== 'string' || word.length <= recipe.drop) return null;
  const stem = recipe.drop ? word.slice(0, -recipe.drop) : word;
  return `${stem}${recipe.double ? stem.at(-1) : ''}${recipe.suffix}`;
}

function recipesFor(example: SynthExample): TextRecipe[] {
  const found: TextRecipe[] = [];
  for (const [source, word] of Object.entries(example.problem.data)) {
    if (typeof word !== 'string') continue;
    for (let drop = 0; drop <= 2 && drop < word.length; drop++) {
      const stem = drop ? word.slice(0, -drop) : word;
      for (const double of [false, true]) {
        const start = double ? stem + stem.at(-1) : stem;
        if (example.key.startsWith(start)) found.push({ source, drop, double, suffix: example.key.slice(start.length) });
      }
    }
  }
  return found;
}

function textRule(family: Family, examples: SynthExample[]): { rule: Rule | null; tried: number } {
  let tried = 0;
  const perExample = examples.map((example) => new Map<string, TextRecipe>(recipesFor(example).map((r) => [recipeKey(r), r])));
  let common = perExample[0];
  for (const mine of perExample) {
    tried += mine.size;
    common = new Map<string, TextRecipe>([...common].filter(([key]) => mine.has(key)));
  }
  const options = [...common.values()].sort(
    (a, b) => a.drop - b.drop || Number(a.double) - Number(b.double) || (a.source === 'base' ? -1 : 1) - (b.source === 'base' ? -1 : 1) || a.suffix.length - b.suffix.length,
  );
  const recipe = options[0];
  if (!recipe) return { rule: null, tried };

  const name = recipe.source === 'base' ? 'verb' : recipe.source;
  const stem = recipe.drop ? `${name}.slice(0, -${recipe.drop})` : name;
  const code = `${stem}${recipe.double ? ' + lastLetter' : ''}${recipe.suffix ? ` + "${recipe.suffix}"` : ''}`;
  return {
    tried,
    rule: {
      id: `${family.id}/custom-${++counter}`,
      name: 'Unlisted bug',
      get plain() {
        return tr`You write ${code}.`;
      },
      code,
      prevalence: 0,
      apply: (p) => {
        const text = runRecipe(recipe, p);
        return text ? { key: text, show: text } : null;
      },
      working: (p) => `${code.replace(name, String(p.data[recipe.source]))} = ${runRecipe(recipe, p) ?? '?'}`,
      get fix() {
        return tx('That rule gives an answer every time, but it is not how this works. Here is the right way.');
      },
    },
  };
}

// ---------- entry points ----------

/**
 * Searches for a rule that reproduces every example. Runs in steps so a screen can show progress:
 * each `next()` does a slice of work and yields the number of rules tried so far.
 */
export function* synthesizeSteps(family: Family, examples: SynthExample[]): Generator<number, SynthOutcome> {
  if (examples.length < 3) return { rule: null, tried: 0 };
  const tpl = examples[examples.length - 1].problem.tpl;
  const same = examples.filter((e) => e.problem.tpl === tpl);
  if (same.length < 3) return { rule: null, tried: 0 };
  // Answers that are all right are not a bug.
  if (same.every((e) => family.correct(e.problem).key === e.key)) return { rule: null, tried: 0 };

  if (family.answerKind === 'text') return textRule(family, same);

  const targets = same.map((e) => fromKey(e.key));
  if (targets.some((t) => !t)) return { rule: null, tried: 0 };
  const profile = family.synth ?? {};
  const result = yield* search(same.map((e) => envOf(e.problem)), targets as Q[], profile);
  return { rule: result.found ? numericRule(family, tpl, result.found, profile) : null, tried: result.tried };
}

export function synthesize(family: Family, examples: SynthExample[]): SynthOutcome {
  const steps = synthesizeSteps(family, examples);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}
