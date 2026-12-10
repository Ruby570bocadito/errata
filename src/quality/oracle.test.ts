import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../engine/answers';
import { makeRng } from '../engine/rng';
import { families } from '../packs/index';
import { oracle } from './oracle';

// Two answer keys, written apart. `oracle.ts` was written by someone who saw only what a student
// sees (quality/samples.json): the title, the instruction and a few exercises, never this
// project's solutions. If the two ever disagree on an exercise, one of them is wrong, and the
// skill does not ship until it is settled.

const PROBLEMS = 1000;

describe('every skill agrees with an independent answer key', () => {
  for (const family of families) {
    it(`${family.id}: ${PROBLEMS} exercises`, () => {
      const solve = oracle[family.id];
      expect(solve, `no independent solver for ${family.id}`).toBeTypeOf('function');
      const rng = makeRng(4242);
      // Each different disagreement once, so one repeated exercise cannot hide the others.
      const disagreements = new Set<string>();
      for (let i = 0; i < PROBLEMS; i++) {
        const problem = family.generate(rng);
        const ours = family.correct(problem);
        const theirs = solve(problem.prompt);
        const same = theirs !== null && parseAnswer(theirs, family.answerKind).includes(ours.key);
        if (!same) disagreements.add(`${problem.prompt}  ours: ${ours.show}  independent: ${theirs}`);
      }
      expect([...disagreements].slice(0, 20)).toEqual([]);
    });
  }
});
