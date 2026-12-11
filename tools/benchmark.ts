// Benchmark with simulated students. Run: npm run bench
//
// Each simulated student holds one bug of a family and answers 8 problems. Before every answer the
// diagnoser states what it expects. We count how often it had sealed the exact wrong answer.
//
// What this does and does not show:
//  - The students follow rules from our own library, so this is an upper bound, not a field result.
//  - The "left-out" run removes the student's bug from the library, to see whether the diagnoser
//    stays quiet instead of sealing a wrong guess.
//  - Rule prevalences are our own priors, so the simple baseline depends on them.
//  - Two baselines: "the most common bug", which never looks at the student, and a baseline that
//    learns: the rule that explains the most of this student's answers so far. The second is the
//    one the engine has to beat for its Bayesian reasoning to be worth anything (asked for by a
//    reviewer, December 11, 2026).
//  - Calibration: when the engine says it is 70% sure, is it right 70% of the time?
//  - "Mismatched" students break the engine's own assumptions: bugs drawn uniformly instead of
//    from its priors, slips that repeat instead of random ones, and a third of the students
//    switching to another bug halfway. Its setup was fixed before it was first run, and no
//    parameter was changed after. It shows robustness, not validity: the bugs still come from
//    the library.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORRECT, Diagnoser, UNKNOWN } from '../src/engine/diagnoser';
import { fromKey, keyOf, q } from '../src/engine/rational';
import { makeRng, pick, pickWeighted, type Rng } from '../src/engine/rng';
import type { Family, Problem, Rule } from '../src/engine/types';
import { families } from '../src/packs/index';
import { provenance } from './provenance';

const ANSWERS_PER_STUDENT = 8;
const CANDIDATES_PER_STEP = 12;
const STUDENTS_PER_FAMILY = 1500;
const AFTER = 3; // "after three answers"
const BINS = 10;
// Optional: try other diagnoser parameters without touching the defaults (ERRATA_PARAMS='{"eps":0.15}').
const OVERRIDE: Record<string, number> = process.env.ERRATA_PARAMS ? JSON.parse(process.env.ERRATA_PARAMS) : {};
const SWEEP = Object.keys(OVERRIDE).length > 0;

/** A slip that lands near the intended answer: off by one, or a dropped letter. */
function nearMiss(key: string, rng: Rng): string {
  const value = fromKey(key);
  if (value) return keyOf(q(value.n + (rng() < 0.5 ? 1 : -1), value.d));
  return key.length > 2 ? key.slice(0, -1) : `${key}x`;
}

/** A slip a student makes the same way every time: always one more (or one less), or always the last letter dropped. */
function habitSlip(key: string, direction: 1 | -1): string {
  const value = fromKey(key);
  if (value) return keyOf(q(value.n + direction, value.d));
  return key.length > 2 ? key.slice(0, -1) : `${key}x`;
}

interface Tally {
  wrong: number; // wrong answers given after AFTER observations
  exact: number; // ...that had been sealed exactly
  baseline: number; // ...that "the most common bug" would have matched
  learner: number; // ...that the learning baseline bet on exactly
  sealedBug: number; // times a wrong answer was sealed
  sealedBugRight: number; // ...and the student wrote exactly that
  sealedBugConfidence: number; // sum of the engine's stated probability on those seals
  learnerBugBets: number; // times the learning baseline bet on a wrong answer
  learnerBugBetsRight: number; // ...and the student wrote exactly that
  strict: number; // wrong answers the counter that keeps quiet bet on exactly
  strictBugBets: number; // times it bet on a wrong answer
  strictBugBetsRight: number; // ...and the student wrote exactly that
  strictQuiet: number; // answers on which it kept quiet
  answers: number; // all answers after AFTER observations
  nextRight: number; // sealed prediction (right or wrong answer) matched
  unsure: number; // times it refused to commit
  // Calibration, over every answer after AFTER observations: the engine's probability for its
  // most likely answer against whether that answer came.
  binCount: number[];
  binConfidence: number[];
  binHits: number[];
  brier: number;
}
const emptyTally = (): Tally => ({
  wrong: 0, exact: 0, baseline: 0, learner: 0, sealedBug: 0, sealedBugRight: 0, sealedBugConfidence: 0,
  learnerBugBets: 0, learnerBugBetsRight: 0, strict: 0, strictBugBets: 0, strictBugBetsRight: 0, strictQuiet: 0, answers: 0, nextRight: 0, unsure: 0,
  binCount: Array(BINS).fill(0), binConfidence: Array(BINS).fill(0), binHits: Array(BINS).fill(0), brier: 0,
});
function addTally(into: Tally, from: Tally): void {
  for (const key of Object.keys(into) as Array<keyof Tally>) {
    const a = into[key];
    const b = from[key];
    if (Array.isArray(a) && Array.isArray(b)) a.forEach((_, i) => (a[i] += b[i]));
    else (into[key] as number) += b as number;
  }
}

/** What a rule writes for a problem; a rule that does not apply writes the right answer. */
const answerOf = (family: Family, rule: Rule, p: Problem): string => rule.apply(p)?.key ?? family.correct(p).key;

function mostCommonBugAnswer(family: Family, p: Problem, rules: Rule[] = family.rules): string | null {
  const right = family.correct(p).key;
  const ordered = [...rules].sort((a, b) => b.prevalence - a.prevalence);
  for (const rule of ordered) {
    const out = rule.apply(p);
    if (out && out.key !== right) return out.key;
  }
  return null;
}

/**
 * The baseline that learns. It sees what the engine sees (the same questions and the student's
 * earlier answers) and gives each candidate, "knows it" and each rule of the library, one point
 * per earlier answer it reproduces exactly. It bets on the answer of the candidate with the most
 * points. Ties: "knows it" first, then a rule that writes a wrong answer here, then the more
 * common rule, then the library's order. With no points at all it bets like the simple baseline.
 * It never abstains.
 */
function learnerBet(family: Family, rules: Rule[], history: Array<{ problem: Problem; answer: string }>, problem: Problem): string {
  const right = family.correct(problem).key;
  const knows = history.filter((h) => h.answer === family.correct(h.problem).key).length;
  const scored = rules.map((rule, index) => ({
    rule,
    index,
    points: history.filter((h) => answerOf(family, rule, h.problem) === h.answer).length,
    here: answerOf(family, rule, problem),
  }));
  const best = Math.max(knows, ...scored.map((s) => s.points));
  if (best === 0) return mostCommonBugAnswer(family, problem, rules) ?? right;
  if (knows === best) return right;
  const top = scored
    .filter((s) => s.points === best)
    .sort((a, b) => (a.here !== right ? 0 : 1) - (b.here !== right ? 0 : 1) || b.rule.prevalence - a.rule.prevalence || a.index - b.index)[0];
  return top.here;
}

/**
 * The same counter, made to keep quiet like the engine (a reviewer's fair comparison for "knowing
 * when it does not know"): it bets only on a candidate that reproduces every earlier answer
 * exactly, with the same ties, and abstains otherwise.
 */
function strictBet(family: Family, rules: Rule[], history: Array<{ problem: Problem; answer: string }>, problem: Problem): string | null {
  if (history.length === 0) return null;
  const right = family.correct(problem).key;
  if (history.every((h) => h.answer === family.correct(h.problem).key)) return right;
  const all = rules
    .map((rule, index) => ({ rule, index, here: answerOf(family, rule, problem) }))
    .filter((s) => history.every((h) => answerOf(family, s.rule, h.problem) === h.answer));
  if (!all.length) return null;
  return all.sort((a, b) => (a.here !== right ? 0 : 1) - (b.here !== right ? 0 : 1) || b.rule.prevalence - a.rule.prevalence || a.index - b.index)[0].here;
}

interface Students {
  label: string;
  /** Each question taken as it comes, instead of the one the engine picks to tell rules apart. */
  randomQuestions?: boolean;
  /** Bugs drawn by the engine's priors, or uniformly. */
  uniform: boolean;
  /** Slips that repeat the same way, instead of random ones and answers from another bug. */
  habits: boolean;
  /** A third of the students switch to another bug after their fourth answer. */
  switchers: boolean;
}
const MATCHED: Students = { label: 'matched', uniform: false, habits: false, switchers: false };
const MISMATCHED: Students = { label: 'mismatched', uniform: true, habits: true, switchers: true };
// The same students with questions taken as they come: what choosing the questions is worth,
// for the engine and for the baseline that learns, which sees the same questions.
const RANDOM_QUESTIONS: Students = { ...MATCHED, label: 'random questions', randomQuestions: true };

function simulateStudent(family: Family, firstBug: Rule | null, noise: number, rng: Rng, tally: Tally, leaveOut: boolean, kind: Students): { unknownBelief: number } {
  const diagnoser = new Diagnoser(family, { params: OVERRIDE, excludeRules: leaveOut && firstBug ? [firstBug.id] : [] });
  const library = leaveOut && firstBug ? family.rules.filter((r) => r !== firstBug) : family.rules;
  const history: Array<{ problem: Problem; answer: string }> = [];
  // Drawn only for mismatched students, so the matched runs use the same random numbers as before.
  const direction: 1 | -1 = kind.habits ? (rng() < 0.5 ? 1 : -1) : 1;
  const switches = kind.switchers && firstBug !== null && rng() < 1 / 3;
  let bug = firstBug;

  for (let k = 0; k < ANSWERS_PER_STUDENT; k++) {
    if (switches && k === 4 && bug) {
      const others = family.rules.filter((r) => r !== bug);
      if (others.length) bug = pick(rng, others);
    }
    const others = family.rules.filter((r) => r !== bug);
    const candidates = Array.from({ length: CANDIDATES_PER_STEP }, () => family.generate(rng));
    const problem = k === 0 || kind.randomQuestions ? candidates[0] : diagnoser.pickNext(candidates);
    const right = family.correct(problem).key;
    const intended = bug?.apply(problem)?.key ?? right;

    // What the student writes: mostly the bug, sometimes the right answer, sometimes a slip.
    let answer = intended;
    const r = rng();
    if (kind.habits) {
      if (r < noise) answer = habitSlip(intended, direction);
      else if (r < noise * 2) answer = right;
    } else {
      if (r < noise / 2) answer = nearMiss(intended, rng);
      else if (r < noise && others.length) answer = pick(rng, others).apply(problem)?.key ?? right; // a different bug today
      else if (r < noise * 2) answer = right;
    }

    const prediction = diagnoser.predict(problem);
    const bet = learnerBet(family, library, history, problem);
    const strict = strictBet(family, library, history, problem);
    if (k >= AFTER) {
      tally.answers++;
      if (prediction.kind === 'unsure') tally.unsure++;
      else if (prediction.answer.key === answer) tally.nextRight++;
      if (prediction.kind === 'bug') {
        tally.sealedBug++;
        tally.sealedBugConfidence += prediction.prob;
        if (prediction.answer.key === answer) tally.sealedBugRight++;
      }
      if (bet !== right) {
        tally.learnerBugBets++;
        if (bet === answer) tally.learnerBugBetsRight++;
      }
      if (strict === null) tally.strictQuiet++;
      else if (strict !== right) {
        tally.strictBugBets++;
        if (strict === answer) tally.strictBugBetsRight++;
      }
      if (answer !== right) {
        tally.wrong++;
        if (prediction.kind === 'bug' && prediction.answer.key === answer) tally.exact++;
        if (mostCommonBugAnswer(family, problem) === answer) tally.baseline++;
        if (bet === answer) tally.learner++;
        if (strict === answer) tally.strict++;
      }
      // Calibration: the probability the engine gives its most likely answer, sealed or not.
      const hit = prediction.answer.key === answer ? 1 : 0;
      const bin = Math.min(BINS - 1, Math.floor(prediction.prob * BINS));
      tally.binCount[bin]++;
      tally.binConfidence[bin] += prediction.prob;
      tally.binHits[bin] += hit;
      tally.brier += (prediction.prob - hit) ** 2;
    }
    diagnoser.observe(problem, [answer]);
    history.push({ problem, answer });
  }
  return { unknownBelief: diagnoser.posterior()[UNKNOWN] };
}

const pct = (a: number, b: number): number => (b ? Math.round((1000 * a) / b) / 10 : 0);
const round3 = (x: number): number => Math.round(x * 1000) / 1000;

function run(noise: number, leaveOut: boolean, seed: number, kind: Students = MATCHED) {
  const perFamily: Record<string, ReturnType<typeof summarise>> = {};
  const total = emptyTally();
  const knowers = emptyTally();
  let unknownBelief = 0;
  let students = 0;

  for (const family of families) {
    const rng = makeRng(seed + family.id.length * 7919);
    const tally = emptyTally();
    for (let i = 0; i < STUDENTS_PER_FAMILY; i++) {
      const bug = kind.uniform ? pick(rng, family.rules) : family.rules[pickWeighted(rng, family.rules.map((r) => r.prevalence))];
      unknownBelief += simulateStudent(family, bug, noise, rng, tally, leaveOut, kind).unknownBelief;
      students++;
    }
    // Students who know the procedure: how often does it wrongly announce a bug?
    if (!leaveOut) for (let i = 0; i < STUDENTS_PER_FAMILY / 3; i++) simulateStudent(family, null, noise, rng, knowers, false, kind);
    perFamily[family.id] = summarise(tally);
    addTally(total, tally);
  }
  return {
    noise,
    leaveOut,
    students: kind.label,
    all: summarise(total),
    calibration: calibration(total),
    perFamily,
    meanUnknownBelief: Math.round((1000 * unknownBelief) / students) / 1000,
    studentsWhoKnowIt: leaveOut
      ? null
      : {
          answers: knowers.answers,
          bugSealedPct: pct(knowers.sealedBug, knowers.answers),
          learnerBugBetPct: pct(knowers.learnerBugBets, knowers.answers),
          strictBugBetPct: pct(knowers.strictBugBets, knowers.answers),
        },
  };
}

function summarise(t: Tally) {
  return {
    wrongAnswers: t.wrong,
    exactWrongAnswerPct: pct(t.exact, t.wrong),
    baselinePct: pct(t.baseline, t.wrong),
    learnerPct: pct(t.learner, t.wrong),
    sealedBugPredictions: t.sealedBug,
    sealedBugPrecisionPct: pct(t.sealedBugRight, t.sealedBug),
    learnerBugBets: t.learnerBugBets,
    learnerBugPrecisionPct: pct(t.learnerBugBetsRight, t.learnerBugBets),
    strictPct: pct(t.strict, t.wrong),
    strictBugBets: t.strictBugBets,
    strictBugPrecisionPct: pct(t.strictBugBetsRight, t.strictBugBets),
    strictQuietPct: pct(t.strictQuiet, t.answers),
    anyNextAnswerPct: pct(t.nextRight, t.answers),
    unsurePct: pct(t.unsure, t.answers),
  };
}

/** Ten bins of stated probability against how often the answer came; ECE and Brier score. */
function calibration(t: Tally) {
  const n = t.binCount.reduce((a, b) => a + b, 0);
  const bins = t.binCount.map((count, i) => ({
    from: i / BINS,
    to: (i + 1) / BINS,
    answers: count,
    meanConfidencePct: count ? pct(t.binConfidence[i], count) : null,
    cameTruePct: count ? pct(t.binHits[i], count) : null,
  }));
  const ece = t.binCount.reduce((sum, count, i) => (count ? sum + (count / n) * Math.abs(t.binHits[i] / count - t.binConfidence[i] / count) : sum), 0);
  return {
    answers: n,
    bins,
    expectedCalibrationError: round3(ece),
    brier: round3(n ? t.brier / n : 0),
    envelopes: { sealed: t.sealedBug, meanConfidencePct: pct(t.sealedBugConfidence, t.sealedBug), precisionPct: pct(t.sealedBugRight, t.sealedBug) },
  };
}

const SEED = 20261210;
const results = {
  date: new Date().toISOString().slice(0, 10),
  ranOn: provenance(),
  seed: SEED,
  setup: {
    families: families.length,
    rules: families.reduce((s, f) => s + f.rules.length, 0),
    studentsPerFamily: STUDENTS_PER_FAMILY,
    answersPerStudent: ANSWERS_PER_STUDENT,
    countedAfterAnswers: AFTER,
    noiseMeaning: 'noise n: n/2 near-miss slips, n/2 answers from a different bug, n right answers despite the bug',
    mismatchedMeaning: 'bugs drawn uniformly; noise n: n slips that always go the same way for that student (one more, one less, or the last letter dropped), n right answers; a third of the students switch to another bug after their fourth answer',
    learnerMeaning: 'one point per earlier answer reproduced exactly, for "knows it" and each rule; bets the answer of the best; ties: knows it, a rule wrong here, prevalence, library order; no points: the most common bug',
    strictMeaning: 'the same counter, betting only on a candidate that reproduces every earlier answer exactly, and keeping quiet otherwise',
    randomQuestionsMeaning: 'the matched students at 10% noise, each question taken as it comes instead of the one the engine picks',
  },
  libraryBugs: [0.05, 0.1, 0.2].map((noise) => run(noise, false, SEED)),
  leftOutBugs: [0.1].map((noise) => run(noise, true, SEED)),
  mismatchedStudents: [0.1].map((noise) => run(noise, false, SEED, MISMATCHED)),
  randomQuestions: [0.1].map((noise) => run(noise, false, SEED, RANDOM_QUESTIONS)),
};

const here = dirname(fileURLToPath(import.meta.url));
const outFile = join(here, '..', 'benchmarks', `simulated-${results.date}.json`);
if (!SWEEP) {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(results, null, 2));
}

console.log(`Families: ${results.setup.families}, rules: ${results.setup.rules}, students per family: ${STUDENTS_PER_FAMILY}`);
console.log('\nBugs in the library — wrong answers after 3 observations');
console.log('noise | wrong answers | exact prediction | baseline (most common bug) | precision when it seals | unsure | bug announced to students who know it');
for (const r of results.libraryBugs) {
  console.log(`${String(r.noise * 100).padStart(4)}% | ${String(r.all.wrongAnswers).padStart(13)} | ${String(r.all.exactWrongAnswerPct).padStart(15)}% | ${String(r.all.baselinePct).padStart(25)}% | ${String(r.all.sealedBugPrecisionPct).padStart(22)}% | ${String(r.all.unsurePct).padStart(5)}% | ${r.studentsWhoKnowIt?.bugSealedPct}%`);
}
console.log('\nAgainst the baseline that learns (the rule that explains most of the answers so far)');
console.log('students        noise | exact: engine / learner / most common | precision on a wrong answer: engine / learner | bets a bug on students who know it: engine / learner');
for (const r of [...results.libraryBugs, ...results.mismatchedStudents, ...results.randomQuestions]) {
  console.log(`${r.students.padEnd(16)} ${String(r.noise * 100).padStart(4)}% | ${r.all.exactWrongAnswerPct}% / ${r.all.learnerPct}% / ${r.all.baselinePct}% | ${r.all.sealedBugPrecisionPct}% / ${r.all.learnerBugPrecisionPct}% | ${r.studentsWhoKnowIt?.bugSealedPct}% / ${r.studentsWhoKnowIt?.learnerBugBetPct}%`);
}
console.log('\nAgainst a counter that keeps quiet unless one candidate explains every earlier answer');
console.log('students          noise | exact: engine / quiet counter | precision on a wrong answer: engine / quiet counter | quiet: engine / quiet counter | bets a bug on students who know it: engine / quiet counter');
for (const r of [...results.libraryBugs, ...results.mismatchedStudents, ...results.leftOutBugs]) {
  console.log(`${(r.leaveOut ? 'bug left out' : r.students).padEnd(16)} ${String(r.noise * 100).padStart(4)}% | ${r.all.exactWrongAnswerPct}% / ${r.all.strictPct}% | ${r.all.sealedBugPrecisionPct}% / ${r.all.strictBugPrecisionPct}% | ${r.all.unsurePct}% / ${r.all.strictQuietPct}% | ${r.studentsWhoKnowIt?.bugSealedPct ?? '-'}% / ${r.studentsWhoKnowIt?.strictBugBetPct ?? '-'}%`);
}
console.log('\nCalibration (every answer after 3: stated probability of the most likely answer vs how often it came)');
for (const r of [...results.libraryBugs, ...results.mismatchedStudents]) {
  const c = r.calibration;
  console.log(`${r.students.padEnd(14)} ${String(r.noise * 100).padStart(4)}% | ECE ${c.expectedCalibrationError} | Brier ${c.brier} | envelopes: stated ${c.envelopes.meanConfidencePct}%, came true ${c.envelopes.precisionPct}%`);
  console.log(`      ${c.bins.filter((b) => b.answers).map((b) => `${Math.round(b.from * 100)}–${Math.round(b.to * 100)}%: ${b.cameTruePct}% (${b.answers})`).join(' · ')}`);
}
console.log('\nPer family at 10% noise (exact / most common / learner)');
for (const [id, s] of Object.entries(results.libraryBugs[1].perFamily)) console.log(`  ${id.padEnd(22)} ${String(s.exactWrongAnswerPct).padStart(5)}% / ${String(s.baselinePct).padStart(5)}% / ${String(s.learnerPct).padStart(5)}%   precision ${s.sealedBugPrecisionPct}%`);
const out = results.leftOutBugs[0];
console.log(`\nBug left out of the library (10% noise): sealed a wrong answer in ${pct(out.all.sealedBugPredictions, out.all.wrongAnswers + 0)} per 100 wrong answers; when it sealed, it was right ${out.all.sealedBugPrecisionPct}% of the time; unsure ${out.all.unsurePct}%; mean belief in "unknown bug" ${out.meanUnknownBelief}. The learner, which never abstains: right ${out.all.learnerBugPrecisionPct}% of its bets on a wrong answer.`);
console.log(SWEEP ? `\nSweep with ${JSON.stringify(OVERRIDE)}: nothing saved.` : `\nSaved: ${outFile}`);
void CORRECT;
