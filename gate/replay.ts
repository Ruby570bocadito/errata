// Shared by the test page and the report tool: the fixed 16-question quiz, and how a session is
// replayed through the diagnoser. A session only stores what the person typed; every prediction is
// recomputed from it, so the numbers in a report can always be reproduced.

import { parseAnswer } from '../src/engine/answers';
import { Diagnoser, type Prediction } from '../src/engine/diagnoser';
import type { Family, Out, Problem } from '../src/engine/types';
import { familyById } from '../src/packs/index';

const frac = (a: number, b: number, c: number, d: number): Problem => ({
  family: 'frac-add', tpl: 'unlike', prompt: `${a}/${b} + ${c}/${d}`, data: { a, b, c, d },
});
const area = (v: number, from: string, to: string, linear: number): Problem => ({
  family: 'area-units', tpl: 'big-to-small', prompt: `${v} ${from} = ? ${to}`, data: { v, from, to, linear },
});
const verb = (base: string, past: string): Problem => ({
  family: 'eng-irregular-past', tpl: 'irregular', prompt: `${base} →`, data: { base, past },
});

/** Four micro-skills, four questions each, interleaved so the pattern is not obvious. */
export const QUIZ: Problem[] = [
  frac(3, 4, 1, 2),
  { family: 'order-ops', tpl: 'add-mul', prompt: '2 + 3 × 4', data: { a: 2, b: 3, c: 4 } },
  area(3, 'm²', 'cm²', 100),
  verb('buy', 'bought'),
  frac(2, 5, 1, 3),
  { family: 'order-ops', tpl: 'sub-mul', prompt: '10 − 2 × 3', data: { a: 10, b: 2, c: 3 } },
  area(5, 'cm²', 'mm²', 10),
  verb('catch', 'caught'),
  frac(1, 6, 3, 4),
  { family: 'order-ops', tpl: 'add-div', prompt: '6 + 12 ÷ 3', data: { a: 6, b: 12, c: 3 } },
  area(2, 'km²', 'm²', 1000),
  verb('teach', 'taught'),
  frac(2, 3, 1, 4),
  { family: 'order-ops', tpl: 'mul-add-mul', prompt: '3 × 2 + 4 × 5', data: { a: 3, b: 2, c: 4, d: 5 } },
  area(4, 'm²', 'dm²', 10),
  verb('bring', 'brought'),
];

/** Micro-skills offered in the "follow a false rule" challenge. */
export const ROLE_FAMILIES = ['frac-add', 'order-ops', 'neg-sq', 'int-sub-neg', 'linear-eq', 'area-units', 'eng-irregular-past', 'pow-basic'];

export interface QuizSession {
  v: 1;
  t: 'quiz';
  age: string;
  /** What the person typed for each question, in order. Empty string = "I don't know". */
  a: string[];
}
export interface RoleItem {
  tpl: string;
  prompt: string;
  data: Record<string, number | string>;
  raw: string;
}
export interface RoleSession {
  v: 1;
  t: 'role';
  age: string;
  f: string;
  /** The false rule the person was asked to follow. */
  r: string;
  i: RoleItem[];
}
export type Session = QuizSession | RoleSession;

export interface Row {
  problem: Problem;
  raw: string;
  key: string;
  right: Out;
  isRight: boolean;
  skipped: boolean;
  /** What the diagnoser expected before seeing this answer. */
  prediction: Prediction;
  /** Answers already seen in this micro-skill when it predicted. */
  seen: number;
  /** Whether "always bet on the most common bug" would have matched this answer. */
  baselineHit: boolean;
}

function mostCommonBugAnswer(family: Family, p: Problem): string | null {
  const right = family.correct(p).key;
  for (const rule of [...family.rules].sort((a, b) => b.prevalence - a.prevalence)) {
    const out = rule.apply(p);
    if (out && out.key !== right) return out.key;
  }
  return null;
}

export function replayQuiz(answers: string[]): Row[] {
  const diagnosers = new Map<string, Diagnoser>();
  const rows: Row[] = [];
  QUIZ.slice(0, answers.length).forEach((problem, index) => {
    const family = familyById(problem.family);
    let diagnoser = diagnosers.get(family.id);
    if (!diagnoser) diagnosers.set(family.id, (diagnoser = new Diagnoser(family)));
    const raw = answers[index] ?? '';
    const prediction = diagnoser.predict(problem);
    const seen = diagnoser.history.length;
    const observation = diagnoser.observe(problem, parseAnswer(raw, family.answerKind));
    const right = family.correct(problem);
    rows.push({
      problem, raw, key: observation.key, right,
      isRight: observation.key === right.key,
      skipped: raw.trim() === '',
      prediction, seen,
      baselineHit: mostCommonBugAnswer(family, problem) === observation.key,
    });
  });
  return rows;
}

export interface QuizStats {
  answered: number;
  wrong: number; // wrong answers, not counting "I don't know"
  skipped: number;
  exact: number; // wrong answers the diagnoser had sealed exactly
  wrongAfterOne: number; // wrong answers given when it had already seen ≥ 1 answer of that skill
  exactAfterOne: number;
  baselineAfterOne: number;
  sealedBug: number; // times it sealed a wrong answer
  sealedBugRight: number;
}

export function quizStats(rows: Row[]): QuizStats {
  const wrong = rows.filter((r) => !r.isRight && !r.skipped);
  const hit = (r: Row) => r.prediction.kind === 'bug' && r.prediction.answer.key === r.key;
  const afterOne = wrong.filter((r) => r.seen >= 1);
  const sealed = rows.filter((r) => r.prediction.kind === 'bug');
  return {
    answered: rows.length,
    wrong: wrong.length,
    skipped: rows.filter((r) => r.skipped).length,
    exact: wrong.filter(hit).length,
    wrongAfterOne: afterOne.length,
    exactAfterOne: afterOne.filter(hit).length,
    baselineAfterOne: afterOne.filter((r) => r.baselineHit).length,
    sealedBug: sealed.length,
    sealedBugRight: sealed.filter(hit).length,
  };
}

export interface RoleResult {
  guess: string;
  prob: number;
  identified: boolean;
  /** How many of the answers actually followed the false rule. */
  followed: number;
}

export function replayRole(session: RoleSession): RoleResult {
  const family = familyById(session.f);
  const rule = family.rules.find((r) => r.id === session.r);
  const diagnoser = new Diagnoser(family);
  let followed = 0;
  for (const item of session.i) {
    const problem: Problem = { family: family.id, tpl: item.tpl, prompt: item.prompt, data: item.data };
    const observation = diagnoser.observe(problem, parseAnswer(item.raw, family.answerKind));
    if ((rule?.apply(problem) ?? family.correct(problem)).key === observation.key) followed++;
  }
  const top = diagnoser.top();
  return { guess: top.id, prob: top.prob, identified: top.id === session.r, followed };
}

// ---------- codes people can copy and send ----------

const PREFIX = 'ERRATA1:';

export function encodeSession(session: Session): string {
  const bytes = new TextEncoder().encode(JSON.stringify(session));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSession(code: string): Session | null {
  const text = code.trim();
  if (!text.startsWith(PREFIX)) return null;
  try {
    const b64 = text.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const session = JSON.parse(new TextDecoder().decode(bytes)) as Session;
    return session && session.v === 1 && (session.t === 'quiz' || session.t === 'role') ? session : null;
  } catch {
    return null;
  }
}
