// Benchmark with simulated students. Run: npm run bench
//
// Each simulated student holds one bug of a family and answers 8 problems. Before every answer the
// diagnoser states what it expects. We count how often it had sealed the exact wrong answer.
//
// What this does and does not show:
//  - The students follow rules from our own library, so this is an upper bound, not a field result.
//  - The "left-out" run removes the student's bug from the library, to see whether the diagnoser
//    stays quiet instead of sealing a wrong guess.
//  - Rule prevalences are our own priors, so the baseline depends on them.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORRECT, Diagnoser, UNKNOWN } from '../src/engine/diagnoser';
import { fromKey, keyOf, q } from '../src/engine/rational';
import { makeRng, pick, pickWeighted, type Rng } from '../src/engine/rng';
import type { Family, Problem, Rule } from '../src/engine/types';
import { families } from '../src/packs/index';

const ANSWERS_PER_STUDENT = 8;
const CANDIDATES_PER_STEP = 12;
const STUDENTS_PER_FAMILY = 1500;
const AFTER = 3; // "after three answers"
// Optional: try other diagnoser parameters without touching the defaults (ERRATA_PARAMS='{"eps":0.15}').
const OVERRIDE: Record<string, number> = process.env.ERRATA_PARAMS ? JSON.parse(process.env.ERRATA_PARAMS) : {};
const SWEEP = Object.keys(OVERRIDE).length > 0;

/** A slip that lands near the intended answer: off by one, or a dropped letter. */
function nearMiss(key: string, rng: Rng): string {
  const value = fromKey(key);
  if (value) return keyOf(q(value.n + (rng() < 0.5 ? 1 : -1), value.d));
  return key.length > 2 ? key.slice(0, -1) : `${key}x`;
}

interface Tally {
  wrong: number; // wrong answers given after AFTER observations
  exact: number; // ...that had been sealed exactly
  baseline: number; // ...that "the most common bug" would have matched
  sealedBug: number; // times a wrong answer was sealed
  sealedBugRight: number; // ...and the student wrote exactly that
  answers: number; // all answers after AFTER observations
  nextRight: number; // sealed prediction (right or wrong answer) matched
  unsure: number; // times it refused to commit
}
const emptyTally = (): Tally => ({ wrong: 0, exact: 0, baseline: 0, sealedBug: 0, sealedBugRight: 0, answers: 0, nextRight: 0, unsure: 0 });

function mostCommonBugAnswer(family: Family, p: Problem): string | null {
  const right = family.correct(p).key;
  const ordered = [...family.rules].sort((a, b) => b.prevalence - a.prevalence);
  for (const rule of ordered) {
    const out = rule.apply(p);
    if (out && out.key !== right) return out.key;
  }
  return null;
}

function simulateStudent(family: Family, bug: Rule | null, noise: number, rng: Rng, tally: Tally, leaveOut: boolean): { unknownBelief: number } {
  const diagnoser = new Diagnoser(family, { params: OVERRIDE, excludeRules: leaveOut && bug ? [bug.id] : [] });
  const others = family.rules.filter((r) => r !== bug);

  for (let k = 0; k < ANSWERS_PER_STUDENT; k++) {
    const candidates = Array.from({ length: CANDIDATES_PER_STEP }, () => family.generate(rng));
    const problem = k === 0 ? candidates[0] : diagnoser.pickNext(candidates);
    const right = family.correct(problem).key;
    const intended = bug?.apply(problem)?.key ?? right;

    // What the student writes: mostly the bug, sometimes the right answer, sometimes a slip.
    let answer = intended;
    const r = rng();
    if (r < noise / 2) answer = nearMiss(intended, rng);
    else if (r < noise && others.length) answer = pick(rng, others).apply(problem)?.key ?? right; // a different bug today
    else if (r < noise * 2) answer = right;

    const prediction = diagnoser.predict(problem);
    if (k >= AFTER) {
      tally.answers++;
      if (prediction.kind === 'unsure') tally.unsure++;
      else if (prediction.answer.key === answer) tally.nextRight++;
      if (prediction.kind === 'bug') {
        tally.sealedBug++;
        if (prediction.answer.key === answer) tally.sealedBugRight++;
      }
      if (answer !== right) {
        tally.wrong++;
        if (prediction.kind === 'bug' && prediction.answer.key === answer) tally.exact++;
        if (mostCommonBugAnswer(family, problem) === answer) tally.baseline++;
      }
    }
    diagnoser.observe(problem, [answer]);
  }
  return { unknownBelief: diagnoser.posterior()[UNKNOWN] };
}

const pct = (a: number, b: number): number => (b ? Math.round((1000 * a) / b) / 10 : 0);

function run(noise: number, leaveOut: boolean, seed: number) {
  const perFamily: Record<string, ReturnType<typeof summarise>> = {};
  const total = emptyTally();
  const knowers = emptyTally();
  let unknownBelief = 0;
  let students = 0;

  for (const family of families) {
    const rng = makeRng(seed + family.id.length * 7919);
    const tally = emptyTally();
    for (let i = 0; i < STUDENTS_PER_FAMILY; i++) {
      const bug = family.rules[pickWeighted(rng, family.rules.map((r) => r.prevalence))];
      unknownBelief += simulateStudent(family, bug, noise, rng, tally, leaveOut).unknownBelief;
      students++;
    }
    // Students who know the procedure: how often does it wrongly announce a bug?
    if (!leaveOut) for (let i = 0; i < STUDENTS_PER_FAMILY / 3; i++) simulateStudent(family, null, noise, rng, knowers, false);
    perFamily[family.id] = summarise(tally);
    for (const key of Object.keys(total) as Array<keyof Tally>) total[key] += tally[key];
  }
  return {
    noise,
    leaveOut,
    all: summarise(total),
    perFamily,
    meanUnknownBelief: Math.round((1000 * unknownBelief) / students) / 1000,
    studentsWhoKnowIt: leaveOut ? null : { answers: knowers.answers, bugSealedPct: pct(knowers.sealedBug, knowers.answers) },
  };
}

function summarise(t: Tally) {
  return {
    wrongAnswers: t.wrong,
    exactWrongAnswerPct: pct(t.exact, t.wrong),
    baselinePct: pct(t.baseline, t.wrong),
    sealedBugPredictions: t.sealedBug,
    sealedBugPrecisionPct: pct(t.sealedBugRight, t.sealedBug),
    anyNextAnswerPct: pct(t.nextRight, t.answers),
    unsurePct: pct(t.unsure, t.answers),
  };
}

const SEED = 20261210;
const results = {
  date: new Date().toISOString().slice(0, 10),
  seed: SEED,
  setup: {
    families: families.length,
    rules: families.reduce((s, f) => s + f.rules.length, 0),
    studentsPerFamily: STUDENTS_PER_FAMILY,
    answersPerStudent: ANSWERS_PER_STUDENT,
    countedAfterAnswers: AFTER,
    noiseMeaning: 'noise n: n/2 near-miss slips, n/2 answers from a different bug, n right answers despite the bug',
  },
  libraryBugs: [0.05, 0.1, 0.2].map((noise) => run(noise, false, SEED)),
  leftOutBugs: [0.1].map((noise) => run(noise, true, SEED)),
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
console.log('\nPer family at 10% noise (exact / baseline)');
for (const [id, s] of Object.entries(results.libraryBugs[1].perFamily)) console.log(`  ${id.padEnd(22)} ${String(s.exactWrongAnswerPct).padStart(5)}% / ${String(s.baselinePct).padStart(5)}%   precision ${s.sealedBugPrecisionPct}%`);
const out = results.leftOutBugs[0];
console.log(`\nBug left out of the library (10% noise): sealed a wrong answer in ${pct(out.all.sealedBugPredictions, out.all.wrongAnswers + 0)} per 100 wrong answers; when it sealed, it was right ${out.all.sealedBugPrecisionPct}% of the time; unsure ${out.all.unsurePct}%; mean belief in "unknown bug" ${out.meanUnknownBelief}`);
console.log(SWEEP ? `\nSweep with ${JSON.stringify(OVERRIDE)}: nothing saved.` : `\nSaved: ${outFile}`);
void CORRECT;
