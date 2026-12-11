import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../engine/answers';
import { fillLook, findWord, looksOf, readMistake, shapesOf, skeletonOf, wordOf } from '../engine/entry';
import { makeRng, int } from '../engine/rng';
import { SkillSession } from '../engine/session';
import { families, familyById } from '../packs/index';
import { oracle } from './oracle';

// "I got this one wrong in class": the student types an exercise of their own, with numbers the
// skill never generated. These tests make sure that Errata only accepts exercises it can stand
// behind, by comparing its answer with the independent key on exercises typed at random.

const numberSkills = families.filter((f) => f.answerKind === 'number');
const wordSkills = families.filter((f) => f.answerKind === 'text');

describe('an exercise typed by the student', () => {
  it('can be entered in almost every number skill', () => {
    const without = numberSkills.filter((f) => looksOf(f).length === 0).map((f) => f.id);
    // The boxes take whole numbers, so the three skills whose exercises are written with decimals
    // cannot be brought from class yet. Listed, so that nobody is surprised.
    expect(without.sort()).toEqual(['dec-add', 'dec-compare', 'dec-mult']);
  });

  for (const family of numberSkills) {
    for (const look of looksOf(family)) {
      it(`${family.id}  ${look.skeleton}: the right answer agrees with the independent key`, () => {
        const rng = makeRng(77);
        const boxes = look.shapes[0].parts.filter((part) => typeof part !== 'string');
        let accepted = 0;
        const wrong: string[] = [];
        // Some exercises only exist for numbers that fit together (a root needs a perfect power,
        // (x + 3)² needs its 9), and numbers typed at random almost never do. So the skill's own
        // exercises are typed in as well, the way a student copying one from the board would.
        const own: number[][] = [];
        for (let i = 0; i < 1500 && own.length < 300; i++) {
          const problem = family.generate(rng);
          const shape = look.shapes.find((s) => s.sample.tpl === problem.tpl && s.skeleton === skeletonOf(problem.prompt));
          if (shape) own.push(shape.parts.filter((part) => typeof part !== 'string').map((part) => problem.data[(part as { key: string }).key] as number));
        }
        for (let i = 0; i < 1500 + own.length; i++) {
          // Mostly numbers a class exercise could have, bigger than the ones Errata makes itself.
          // A value shown twice (the base of 2³ × 2²) is typed the same both times, most of the time.
          const byKey: Record<string, number> = {};
          const typed = i >= 1500 ? own[i - 1500] : boxes.map((box) => {
            if (typeof box === 'string') return 0;
            const fresh = box.raised ? int(rng, 0, 7) : rng() < 0.2 ? int(rng, 1, 400) * 5 : int(rng, 1, 30);
            if (!(box.key in byKey) || rng() < 0.1) byKey[box.key] = fresh;
            return byKey[box.key];
          });
          const problem = fillLook(family, look.shapes, typed);
          if (!problem) continue;
          accepted++;
          const ours = family.correct(problem);
          const theirs = oracle[family.id](problem.prompt);
          if (theirs === null || !parseAnswer(theirs, 'number').includes(ours.key)) wrong.push(`${problem.prompt}  ours: ${ours.show}  independent: ${theirs}`);
        }
        expect(wrong.slice(0, 5)).toEqual([]);
        expect(accepted, 'too few exercises accepted to conclude anything').toBeGreaterThan(30);
      });
    }
  }

  it('keeps an example of each shape that reads back as itself', () => {
    for (const family of numberSkills) {
      for (const shape of shapesOf(family)) {
        const values = Object.fromEntries(shape.keys.map((key) => [key, shape.sample.data[key] as number]));
        const typed = shape.parts.filter((part) => typeof part !== 'string').map((part) => values[(part as { key: string }).key]);
        expect(fillLook(family, [shape], typed)?.prompt, `${family.id} ${shape.skeleton}`).toBe(shape.sample.prompt);
      }
    }
  });

  it('refuses what a skill was never checked with', () => {
    const fractions = familyById('frac-add');
    const [look] = looksOf(fractions);
    expect(fillLook(fractions, look.shapes, [3, 0, 1, 2])).toBe(null); // nothing over zero
    expect(fillLook(fractions, look.shapes, [3, 4, 1, 4])).toBe(null); // same bottoms is another skill
    expect(fillLook(fractions, look.shapes, [3, 4, 1, 2.5])).toBe(null);
    expect(fillLook(fractions, look.shapes, [7, 15, 4, 9])?.prompt).toBe('7/15 + 4/9'); // bigger than ours: fine
    const powers = familyById('pow-product');
    const product = looksOf(powers).find((l) => l.shapes[0].sample.tpl === 'product')!;
    expect(fillLook(powers, product.shapes, [2, 3, 5, 2])).toBe(null); // 2³ × 5² is not "same base"
    expect(fillLook(powers, product.shapes, [2, 3, 2, 2])?.prompt).toBe('2³ × 2²');
  });

  it('finds the exercise about a word, in the word skills', () => {
    for (const family of wordSkills) {
      const sample = family.generate(makeRng(3));
      expect(findWord(family, ` ${wordOf(sample).toUpperCase()} `)?.prompt, family.id).toBe(sample.prompt);
      expect(findWord(family, 'xyzzy')).toBe(null);
    }
  });
});

describe('one mistake brought from class', () => {
  const fractions = familyById('frac-add');
  const exercise = fillLook(fractions, looksOf(fractions)[0].shapes, [3, 4, 1, 2])!;
  const session = (raw: string) => new SkillSession(fractions, { seed: 5, brought: { problem: exercise, raw } });

  it('one suspect: Erra seals the very next question, and the mistake is part of the proof', () => {
    const reading = readMistake(fractions, exercise, '4/6');
    expect(reading.suspects.map((rule) => rule.id)).toEqual(['frac-add/tops-and-bottoms']);
    const visit = session('4/6');
    expect(visit.phase).toBe('call');
    const question = visit.question!;
    const suspect = reading.suspects[0];
    expect(question.sealed.key).toBe(suspect.apply(question.problem)!.key);
    visit.answer(question.sealed.show);
    expect(visit.phase).toBe('bug');
    expect(visit.bugId).toBe(suspect.id);
    expect(visit.proof()[0].turn.problem.prompt).toBe('3/4 + 1/2');
    expect(visit.proof().every((line) => line.reproduces)).toBe(true);
  });

  it('two suspects: the next question is one that tells them apart, and then the seal', () => {
    const reading = readMistake(fractions, exercise, '4/4');
    expect(reading.suspects.map((rule) => rule.id).sort()).toEqual(['frac-add/bigger-bottom', 'frac-add/common-bottom-same-tops']);
    const [first, second] = reading.suspects;
    const visit = session('4/4');
    expect(visit.phase).toBe('hunt');
    const asked = visit.question!.problem;
    expect(first.apply(asked)!.key).not.toBe(second.apply(asked)!.key);
    // The student follows the less common of the two.
    const theirs = reading.suspects.find((rule) => rule.id === 'frac-add/bigger-bottom')!;
    visit.answer(theirs.apply(asked)!.show);
    expect(visit.phase).toBe('call');
    expect(visit.bugId).toBe(theirs.id);
    expect(visit.question!.sealed.key).toBe(theirs.apply(visit.question!.problem)!.key);
  });

  it('no suspect: Erra says so and keeps watching instead of naming a bug', () => {
    const reading = readMistake(fractions, exercise, '7/9');
    expect(reading).toEqual({ right: false, suspects: [] });
    const visit = session('7/9');
    expect(visit.phase).toBe('hunt');
    expect(visit.bugId).toBe(null);
  });

  it('a right answer is not a mistake', () => {
    expect(readMistake(fractions, exercise, '5/4')).toEqual({ right: true, suspects: [] });
    expect(readMistake(fractions, exercise, '10/8').right).toBe(true);
  });
});
