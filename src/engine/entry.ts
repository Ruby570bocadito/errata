import { parseAnswer } from './answers';
import { makeRng } from './rng';
import type { Family, Problem, Rule } from './types';

// "I got this one wrong in class." To look at a mistake the student brings, Errata first has to
// hold that exact exercise. Nothing here is written per skill: each skill's own exercises are
// read as shapes ("□/□ + □/□", "□ m² = ? cm²") whose numbers the student can change.
//
// A shape is only offered when changing its numbers is known to be safe: every number on screen
// must be a value the skill keeps, and everything the skill keeps but does not show must be the
// same for the whole shape. A skill that hides a worked-out value is left out rather than guessed.
//
// The numbers a student types also have to look like the ones the skill was checked with. What
// was true of every exercise the skill makes (this number is never below 2, these two are never
// equal, this one is always smaller than that one) has to be true of the student's too. Only the
// size may grow: a class exercise can have bigger numbers than ours.

/** A number the student can change. Several places can show the same value (2³ × 2²: the base). */
export interface Slot {
  key: string;
  /** Written raised, as an exponent. */
  raised: boolean;
  sample: number;
}

export interface Shape {
  familyId: string;
  /** The exercise with □ where the numbers go. It names the shape. */
  skeleton: string;
  /** Fixed text and slots, in reading order. */
  parts: Array<string | Slot>;
  /** The different numbers to fill in, in reading order. */
  keys: string[];
  /** One real exercise of this shape, as an example. */
  sample: Problem;
  /** What was true of every exercise of this shape, and has to stay true. */
  limits: Limits;
}

export interface Limits {
  /** The smallest value each number may take: what it ever took, and never more than 2. */
  min: Record<string, number>;
  /** The biggest exponent seen, for the numbers written raised. */
  maxRaised: Record<string, number>;
  /** Pairs [x, y] where x was always smaller than y. */
  less: Array<[string, string]>;
  /** Pairs that were never equal. */
  differ: Array<[string, string]>;
}

/** A shape needs this many exercises behind it before anything is concluded from them. */
const ENOUGH = 25;

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const TOKEN = /[⁰¹²³⁴⁵⁶⁷⁸⁹]+|\d+(?:\.\d+)?/g;
const raisedValue = (text: string): number => Number([...text].map((ch) => SUPER.indexOf(ch)).join(''));
const raise = (value: number): string => [...String(value)].map((ch) => SUPER[Number(ch)]).join('');

interface Token {
  text: string;
  value: number;
  raised: boolean;
}
function tokens(prompt: string): { fixed: string[]; found: Token[] } {
  const fixed: string[] = [];
  const found: Token[] = [];
  let last = 0;
  for (const match of prompt.matchAll(TOKEN)) {
    const raised = SUPER.includes(match[0][0]);
    fixed.push(prompt.slice(last, match.index));
    found.push({ text: match[0], value: raised ? raisedValue(match[0]) : Number(match[0]), raised });
    last = match.index + match[0].length;
  }
  fixed.push(prompt.slice(last));
  return { fixed, found };
}
export const skeletonOf = (prompt: string): string => prompt.replace(TOKEN, (text) => (SUPER.includes(text[0]) ? '▫' : '□'));

const cache = new Map<string, Shape[]>();

/** The shapes of a number skill whose numbers can be changed safely. Text skills have none. */
export function shapesOf(family: Family): Shape[] {
  const known = cache.get(family.id);
  if (known) return known;
  const shapes: Shape[] = [];
  if (family.answerKind === 'number') {
    const rng = makeRng(20261210);
    const groups = new Map<string, Problem[]>();
    for (let i = 0; i < 1500; i++) {
      const problem = family.generate(rng);
      const group = groups.get(`${problem.tpl}|${skeletonOf(problem.prompt)}`);
      if (group) group.push(problem);
      else groups.set(`${problem.tpl}|${skeletonOf(problem.prompt)}`, [problem]);
    }
    for (const samples of groups.values()) {
      const shape = samples.length >= ENOUGH ? readShape(family, samples) : null;
      if (shape) shapes.push(shape);
    }
  }
  cache.set(family.id, shapes);
  return shapes;
}

function readShape(family: Family, samples: Problem[]): Shape | null {
  // The example shown is one a student could type: whole numbers, when the shape has such exercises.
  const whole = (p: Problem): boolean => Object.values(p.data).every((value) => typeof value !== 'number' || Number.isInteger(value));
  const first = samples.find(whole) ?? samples[0];
  const { fixed, found } = tokens(first.prompt);
  const numberKeys = Object.keys(first.data).filter((key) => typeof first.data[key] === 'number');
  const read = samples.map((p) => tokens(p.prompt).found);

  // Which stored value each number on screen is: the one that matches it in every sample.
  const keyOfToken: Array<string | null> = found.map((_, i) => {
    const fits = numberKeys.filter((key) => samples.every((p, s) => p.data[key] === read[s][i].value));
    const varies = read.some((list) => list[i].value !== found[i].value);
    // A number that never changes is part of the wording (the ² of −3², the ⁰ of 7⁰).
    if (!varies) return null;
    if (fits.length === 1) return fits[0];
    return undefined as unknown as string; // ambiguous, or a number the skill worked out: unsafe
  });
  if (keyOfToken.some((key) => key === undefined)) return null;

  // Everything the skill keeps and does not show has to be the same across the shape.
  const shown = new Set(keyOfToken.filter((key): key is string => key !== null));
  for (const key of Object.keys(first.data)) {
    if (shown.has(key)) continue;
    if (samples.some((p) => p.data[key] !== first.data[key])) return null;
  }
  if (shown.size === 0) return null;
  // The boxes take whole numbers: a shape with a number that is never whole (0.00045 = 4.5 × 10^?)
  // cannot be typed into yet. One that is only sometimes a decimal (a density of 2 or of 2.5) can.
  if ([...shown].some((key) => samples.every((p) => !Number.isInteger(p.data[key])))) return null;

  const parts: Array<string | Slot> = [];
  found.forEach((token, i) => {
    const key = keyOfToken[i];
    if (key === null) parts.push(fixed[i] + token.text);
    else parts.push(fixed[i], { key, raised: token.raised, sample: token.value });
  });
  parts.push(fixed[fixed.length - 1]);
  const merged = parts.reduce<Array<string | Slot>>((list, part) => {
    if (typeof part === 'string' && typeof list[list.length - 1] === 'string') list[list.length - 1] += part;
    else if (part !== '') list.push(part);
    return list;
  }, []);
  const slots = merged.filter((part): part is Slot => typeof part !== 'string');
  const keys = [...new Set(slots.map((slot) => slot.key))];
  const value = (p: Problem, key: string): number => p.data[key] as number;
  const limits: Limits = { min: {}, maxRaised: {}, less: [], differ: [] };
  for (const key of keys) {
    // Below 2 a number changes what the exercise is (1x, a bottom of 1); above it only its size.
    limits.min[key] = Math.min(2, ...samples.map((p) => value(p, key)));
    if (slots.some((slot) => slot.key === key && slot.raised)) limits.maxRaised[key] = Math.max(...samples.map((p) => value(p, key)));
  }
  for (const x of keys) {
    for (const y of keys) {
      if (x === y) continue;
      if (samples.every((p) => value(p, x) < value(p, y))) limits.less.push([x, y]);
      else if (x < y && samples.every((p) => value(p, x) !== value(p, y))) limits.differ.push([x, y]);
    }
  }
  return { familyId: family.id, skeleton: skeletonOf(first.prompt), parts: merged, keys, sample: first, limits };
}

/** Biggest number a student may type into a shape; exponents stay small so nothing explodes. */
export const MAX_NUMBER = 9999;
export const MAX_RAISED = 9;

/**
 * The exercise of this shape with the student's numbers, or null when it is not one the skill
 * can stand behind: a number out of range, or anything that makes the skill or one of its bugs
 * trip (a zero at the bottom of a fraction, an answer too long to write).
 */
export function fillShape(family: Family, shape: Shape, values: Record<string, number>): Problem | null {
  const data = { ...shape.sample.data };
  const { limits } = shape;
  for (const key of shape.keys) {
    const value = values[key];
    const top = key in limits.maxRaised ? Math.min(MAX_RAISED, limits.maxRaised[key] + 2) : MAX_NUMBER;
    if (!Number.isInteger(value) || value < limits.min[key] || value > top) return null;
    data[key] = value;
  }
  if (limits.less.some(([x, y]) => !(values[x] < values[y])) || limits.differ.some(([x, y]) => values[x] === values[y])) return null;
  const prompt = shape.parts.map((part) => (typeof part === 'string' ? part : part.raised ? raise(data[part.key] as number) : String(data[part.key]))).join('');
  const problem: Problem = { family: family.id, tpl: shape.sample.tpl, prompt, data };
  return standsBehind(family, problem) ? problem : null;
}

const BAD = /NaN|Infinity|undefined/;
function standsBehind(family: Family, problem: Problem): boolean {
  try {
    const right = family.correct(problem);
    if (!right.key || BAD.test(right.key + right.show) || right.show.length > 12) return false;
    if (!parseAnswer(right.show, family.answerKind).includes(right.key)) return false;
    if (family.solve(problem).some((line) => BAD.test(line))) return false;
    for (const rule of family.rules) {
      const out = rule.apply(problem);
      if (out && (BAD.test(out.key + out.show) || BAD.test(rule.working(problem)))) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** The different ways an exercise of this skill can look, each with the shapes behind it. */
export function looksOf(family: Family): Array<{ skeleton: string; shapes: Shape[] }> {
  const looks = new Map<string, Shape[]>();
  // What tells two looks apart is what the student sees: the fixed text and where the boxes go.
  // "Round □ to the nearest 10" and "Round □ to the nearest 100" are two looks, not one.
  const seen = (shape: Shape): string => shape.parts.map((part) => (typeof part === 'string' ? part : part.raised ? '▫' : '□')).join('');
  for (const shape of shapesOf(family)) looks.set(seen(shape), [...(looks.get(seen(shape)) ?? []), shape]);
  return [...looks].map(([skeleton, shapes]) => ({ skeleton, shapes }));
}

/**
 * The exercise that looks like this with the numbers typed into its boxes, in reading order.
 * Two shapes can look the same (fractions with any bottoms, and with one bottom a multiple of
 * the other): the first one the numbers fit is used.
 */
export function fillLook(family: Family, shapes: Shape[], typed: number[]): Problem | null {
  for (const shape of shapes) {
    const slots = shape.parts.filter((part): part is Slot => typeof part !== 'string');
    if (slots.length !== typed.length) continue;
    const values: Record<string, number> = {};
    let consistent = true;
    slots.forEach((slot, i) => {
      // The same value shown twice (the base of 2³ × 2²) has to be typed the same both times.
      if (slot.key in values && values[slot.key] !== typed[i]) consistent = false;
      values[slot.key] = typed[i];
    });
    const problem = consistent ? fillShape(family, shape, values) : null;
    if (problem) return problem;
  }
  return null;
}

/** For a word skill: the exercise about this word, when the skill has it. */
export function findWord(family: Family, typed: string): Problem | null {
  if (family.answerKind !== 'text') return null;
  const wanted = typed.trim().toLowerCase();
  if (!wanted) return null;
  const rng = makeRng(20261210);
  for (let i = 0; i < 3000; i++) {
    const problem = family.generate(rng);
    if (wordOf(problem) === wanted) return problem;
  }
  return null;
}
/** The word an exercise of a word skill asks about ("baby →" is about "baby"). */
export const wordOf = (problem: Problem): string => problem.prompt.replace(/[→?=:]/g, ' ').trim().toLowerCase();

// ---------- one mistake, read ----------

export interface Reading {
  /** What the student wrote was right after all. */
  right: boolean;
  /** The bugs that give exactly what the student wrote, most common first. One mistake cannot tell them apart. */
  suspects: Rule[];
}

export function readMistake(family: Family, problem: Problem, raw: string): Reading {
  const written = parseAnswer(raw, family.answerKind);
  const right = family.correct(problem);
  if (written.includes(right.key)) return { right: true, suspects: [] };
  const suspects = family.rules
    .filter((rule) => {
      const out = rule.apply(problem);
      return !!out && out.key !== right.key && written.includes(out.key);
    })
    .sort((a, b) => b.prevalence - a.prevalence);
  return { right: false, suspects };
}
