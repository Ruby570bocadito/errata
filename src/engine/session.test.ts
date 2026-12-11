import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fractionAddition, orderOfOperations } from '../packs/math';
import { irregularPast } from '../packs/english';
import { families } from '../packs/index';
import { CLEAN_MIN, HUNT_MAX, HUNT_MIN, MAX_SEARCHES, SkillSession, makeSeal, verifySeal } from './session';
import { synthesize } from './synth';
import { sha256Hex } from './sha256';
import type { Family, Problem, Rule } from './types';

const rule = (id: string): Rule => families.flatMap((f) => f.rules).find((r) => r.id === id)!;

/** Answers every pending question with what `say` returns, up to a limit. */
function play(session: SkillSession, say: (p: Problem) => string, limit = 20): void {
  for (let i = 0; i < limit && session.question; i++) session.answer(say(session.question.problem));
}

describe('sha256', () => {
  it('matches the published test vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('matches Node on short, long and non-English text', () => {
    for (const text of ['a1b2|3/4 + 1/2|4/6', 'x'.repeat(55), 'x'.repeat(56), 'y'.repeat(1000), 'ñandú −3² → ½']) {
      expect(sha256Hex(text)).toBe(createHash('sha256').update(text, 'utf8').digest('hex'));
    }
  });
});

describe('seal', () => {
  const problem: Problem = { family: 'frac-add', tpl: 'unlike', prompt: '3/4 + 1/2', data: { a: 3, b: 4, c: 1, d: 2 } };
  it('opens only with the answer that was sealed', () => {
    const seal = makeSeal('00c0ffee', problem, { key: '2/3', show: '4/6' });
    expect(seal.hash).toHaveLength(64);
    expect(verifySeal(seal, problem, { key: '2/3', show: '4/6' })).toBe(true);
    expect(verifySeal(seal, problem, { key: '5/4', show: '5/4' })).toBe(false);
    expect(verifySeal({ ...seal, hash: seal.hash.replace(/^./, (c) => (c === '0' ? '1' : '0')) }, problem, { key: '2/3', show: '4/6' })).toBe(false);
  });
});

describe('SkillSession', () => {
  const bug = rule('frac-add/tops-and-bottoms');
  const buggy = (p: Problem) => bug.apply(p)!.show;
  const right = (p: Problem) => fractionAddition.correct(p).show;

  it('watches, calls the bug with a sealed answer, and the proof holds', () => {
    const session = new SkillSession(fractionAddition, { seed: 1 });
    for (let i = 0; i < HUNT_MIN; i++) {
      expect(session.phase).toBe('hunt');
      session.answer(buggy(session.question!.problem));
    }
    expect(session.phase).toBe('call');
    expect(session.bugId).toBe(bug.id);
    const called = session.question!;
    expect(called.sealedKind).toBe('bug');
    expect(called.sealed.show).toBe(buggy(called.problem));
    expect(verifySeal(called.seal, called.problem, called.sealed)).toBe(true);

    const turn = session.answer(buggy(called.problem));
    expect(turn.matched).toBe(true);
    expect(session.phase).toBe('bug');
    expect(session.question).toBeNull();
    const proof = session.proof();
    expect(proof).toHaveLength(HUNT_MIN + 1);
    expect(proof.every((line) => line.reproduces)).toBe(true);
  });

  it('teaches, re-tests and patches the bug once it has lost its three points of strength', () => {
    const session = new SkillSession(fractionAddition, { seed: 2 });
    play(session, buggy);
    expect(session.phase).toBe('bug');

    session.startTeaching();
    expect(session.phase).toBe('teach');
    expect(session.teachOptions.map((r) => r.id).sort()).toEqual(fractionAddition.rules.map((r) => r.id).sort());
    expect(session.guessRule('frac-add/bigger-bottom')).toBe(false);
    expect(session.phase).toBe('teach');
    expect(session.guessRule(bug.id)).toBe(true);
    expect(session.phase).toBe('fix');

    session.startRetest();
    expect(session.phase).toBe('retest');
    expect(session.bugStrength).toBe(3);
    const first = session.question!;
    expect(first.sealedKind).toBe('bug-rule');
    expect(first.sealed.show).toBe(buggy(first.problem));

    session.answer(right(session.question!.problem));
    session.answer(right(session.question!.problem));
    expect(session.bugStrength).toBe(1);
    // Falling back once gives the bug one point back, not all three.
    session.answer(buggy(session.question!.problem));
    expect(session.bugStrength).toBe(2);
    expect(session.phase).toBe('retest');
    play(session, right);
    expect(session.phase).toBe('patched');
    expect(session.bugStrength).toBe(0);
    expect(session.retestTurns.filter((turn) => turn.isRight)).toHaveLength(4);
  });

  it('does not count a slip the bug did not predict against the student', () => {
    const session = new SkillSession(fractionAddition, { seed: 2 });
    play(session, buggy);
    session.startTeaching();
    session.guessRule(bug.id);
    session.startRetest();
    session.answer(right(session.question!.problem));
    session.answer(right(session.question!.problem));
    expect(session.bugStrength).toBe(1);
    // Wrong, but not what the bug would write: Erra's sealed prediction missed as well.
    const slip = session.answer('1/97');
    expect(slip.isRight).toBe(false);
    expect(slip.matched).toBe(false);
    expect(session.bugStrength).toBe(1);
    expect(session.retestWrong).toBe(0);
    session.answer(right(session.question!.problem));
    expect(session.phase).toBe('patched');
  });

  it('reports the bug as still alive when the student keeps using it', () => {
    const session = new SkillSession(fractionAddition, { seed: 3 });
    play(session, buggy);
    session.startTeaching();
    session.guessRule(bug.id);
    session.startRetest();
    play(session, buggy);
    expect(session.phase).toBe('alive');
    expect(session.retestTurns).toHaveLength(2);
  });

  it('declares the skill clean for a student who knows it', () => {
    const session = new SkillSession(fractionAddition, { seed: 4 });
    play(session, right);
    expect(session.phase).toBe('clean');
    // One question more than it takes to call a bug: saying "no bug" too soon misses students who only slip into it sometimes.
    expect(session.turns).toHaveLength(CLEAN_MIN);
    expect(session.bugId).toBeNull();
  });

  it('admits it found no pattern in answers that follow no rule', () => {
    const session = new SkillSession(fractionAddition, { seed: 5 });
    let i = 0;
    play(session, () => String(17 + 5 * i++));
    expect(session.phase).toBe('unsure');
    expect(session.turns.length).toBeLessThanOrEqual(HUNT_MAX);
  });

  it('backs off when the student surprises it twice after a call', () => {
    const session = new SkillSession(fractionAddition, { seed: 6 });
    for (let i = 0; i < HUNT_MIN; i++) session.answer(buggy(session.question!.problem));
    expect(session.phase).toBe('call');
    session.answer(right(session.question!.problem));
    expect(session.missedCalls).toBe(1);
    expect(['call', 'hunt']).toContain(session.phase);
    play(session, right);
    expect(['unsure', 'clean']).toContain(session.phase);
  });

  it('never asks the same question twice in one visit', () => {
    const session = new SkillSession(fractionAddition, { seed: 7 });
    play(session, buggy);
    session.startTeaching();
    session.guessRule(bug.id);
    session.startRetest();
    play(session, right);
    const prompts = [...session.turns.map((t) => t.problem.prompt), session.teachProblem!.prompt];
    expect(new Set(prompts).size).toBe(prompts.length);
  });

  it('works with words too', () => {
    const edAdder = rule('eng-irregular-past/add-ed');
    const session = new SkillSession(irregularPast, { seed: 8 });
    play(session, (p) => edAdder.apply(p)!.show);
    expect(session.phase).toBe('bug');
    expect(session.bugId).toBe(edAdder.id);
  });

  it('finds every bug of every skill when the student follows it exactly', () => {
    for (const family of families) {
      for (const target of family.rules) {
        const session = new SkillSession(family, { seed: 99 });
        play(session, (p) => (target.apply(p) ?? family.correct(p)).show);
        // Two bugs can give the same answers on every question of a tiny skill; then either name is fair.
        const twin = session.bug && session.turns.every((t) => (session.bug!.apply(t.problem) ?? t.right).key === t.key);
        expect(session.phase, `${target.id} ended in ${session.phase}`).toBe('bug');
        expect(session.bugId === target.id || twin, `${target.id} was called ${session.bugId}`).toBe(true);
      }
    }
  });
});

describe('Fool Erra: a rule that is not in the library', () => {
  const n = (p: Problem, name: string) => p.data[name] as number;
  /** Multiply the tops and multiply the bottoms: a real confusion with multiplication, not in the library. */
  const invented = (p: Problem) => `${n(p, 'a') * n(p, 'c')}/${n(p, 'b') * n(p, 'd')}`;

  it('gets stuck after three answers, works the rule out, seals a prediction and is right', () => {
    const session = new SkillSession(fractionAddition, { seed: 21, fool: true });
    play(session, invented);
    expect(session.phase).toBe('unsure');
    expect(session.turns).toHaveLength(HUNT_MIN);

    const examples = session.searchExamples();
    expect(examples).toHaveLength(HUNT_MIN);
    const outcome = synthesize(fractionAddition, examples!);
    expect(outcome.rule).not.toBeNull();
    session.adoptRule(outcome.rule!, outcome.tried);

    expect(session.phase).toBe('call');
    expect(session.bug).toBe(outcome.rule);
    const called = session.question!;
    expect(called.sealedKind).toBe('bug');
    expect(verifySeal(called.seal, called.problem, called.sealed)).toBe(true);

    const turn = session.answer(invented(called.problem));
    expect(turn.matched).toBe(true);
    expect(session.phase).toBe('bug');
    expect(session.proof().every((line) => line.reproduces)).toBe(true);
    expect(session.rulesTried).toBe(outcome.tried);

    session.startTeaching();
    expect(session.teachOptions).toContain(outcome.rule);
    expect(session.guessRule(outcome.rule!.id)).toBe(true);
  });

  it('drops a worked-out rule that fails its prediction, and may search once more', () => {
    const session = new SkillSession(fractionAddition, { seed: 22, fool: true });
    play(session, invented);
    const first = synthesize(fractionAddition, session.searchExamples()!);
    session.adoptRule(first.rule!, first.tried);
    session.answer('999'); // not what the rule sealed
    expect(session.phase).toBe('unsure');
    expect(session.bug).toBeNull();
    expect(session.searches).toBe(1);
    expect(session.searchExamples()).toHaveLength(HUNT_MIN + 1);
    session.searchFailed(1234);
    expect(session.searches).toBe(MAX_SEARCHES);
    expect(session.searchExamples()).toBeNull();
    expect(session.rulesTried).toBe(first.tried + 1234);
  });

  it('counts its proof only over the kind of exercise a worked-out rule covers', () => {
    // A tester saw "it reproduces 4 of your 7" for a rule that reproduced every answer of its
    // kind: the other three were another kind of exercise, about which the rule says nothing.
    const multiply = families.find((f) => f.id === 'frac-mult')!;
    // Multiply the tops, add the bottoms: not in the library.
    const student = (p: Problem) => `${n(p, 'a') * n(p, 'c')}/${n(p, 'b') + n(p, 'd')}`;
    let checked = 0;
    for (let seed = 1; seed < 300 && checked < 5; seed++) {
      const session = new SkillSession(multiply, { seed });
      play(session, student, 8);
      const examples = session.searchExamples();
      if (!examples) continue;
      const found = synthesize(multiply, examples);
      if (!found.rule) continue;
      session.adoptRule(found.rule, found.tried);
      if (!session.question) continue;
      session.answer(student(session.question.problem));
      if (session.phase !== 'bug') continue;
      const lines = session.proof();
      if (!lines.some((line) => !line.applies)) continue;
      checked++;
      for (const line of lines) {
        if (line.turn.problem.tpl === lines[lines.length - 1].turn.problem.tpl) expect(line.applies).toBe(true);
        else expect(line.applies, line.turn.problem.prompt).toBe(false);
        if (!line.applies) expect(line.reproduces).toBe(false);
      }
      // Every wrong answer the rule speaks about, it reproduces.
      expect(lines.filter((line) => line.applies && !line.turn.isRight).every((line) => line.reproduces)).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('seals a question that changes a number its examples never changed, and so finds the whole rule', () => {
    // A tester's rule was "a × c / (b + d)". On examples that all had 1 on top, the simplest rule
    // that fits is "c / (b + d)". The question Erra seals then has another number on top, the
    // seal fails, and the second search has the example it needs.
    const multiply = families.find((f) => f.id === 'frac-mult')!;
    const student = (p: Problem) => `${n(p, 'a') * n(p, 'c')}/${n(p, 'b') + n(p, 'd')}`;
    let checked = 0;
    for (let seed = 1; seed < 4000 && checked < 3; seed++) {
      const session = new SkillSession(multiply, { seed, fool: true });
      play(session, student, HUNT_MIN);
      if (!session.turns.every((turn) => n(turn.problem, 'a') === 1)) continue;
      const first = synthesize(multiply, session.searchExamples()!);
      if (!first.rule || first.rule.code.includes('a')) continue;
      checked++;
      session.adoptRule(first.rule, first.tried);
      const sealed = session.question!.problem;
      expect(n(sealed, 'a'), sealed.prompt).not.toBe(1);
      session.answer(student(sealed));
      expect(session.phase).toBe('unsure');
      const second = synthesize(multiply, session.searchExamples()!);
      expect(second.rule?.code).toContain('a');
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('keeps to one kind of exercise so the rule can be worked out', () => {
    const session = new SkillSession(orderOfOperations, { seed: 23, fool: true });
    play(session, () => '1');
    const kinds = new Set(session.turns.map((t) => t.problem.tpl));
    expect(kinds.size).toBe(1);
  });

  it('still recognises a library bug in this mode, and never searches when the answers are right', () => {
    const bug = rule('frac-add/tops-and-bottoms');
    const known = new SkillSession(fractionAddition, { seed: 24, fool: true });
    play(known, (p) => bug.apply(p)!.show);
    expect(known.phase).toBe('bug');
    expect(known.bugId).toBe(bug.id);

    const knower = new SkillSession(fractionAddition, { seed: 25, fool: true });
    play(knower, (p) => fractionAddition.correct(p).show);
    expect(knower.phase).toBe('clean');
    expect(knower.searchExamples()).toBeNull();
  });

  it('does not search in a normal visit that is not stuck', () => {
    const session = new SkillSession(fractionAddition, { seed: 26 });
    expect(session.searchExamples()).toBeNull();
    expect(HUNT_MAX).toBeGreaterThan(HUNT_MIN);
  });
});

describe('a skill that runs out of questions', () => {
  // A rule that only shows on the first five exercises the skill ever makes. After those, no new
  // question can expose it, however long the session looks.
  const sum = (p: Problem): number => Number(p.data.a) + Number(p.data.b);
  const scarce = (): Family => {
    let made = 0;
    return {
      id: 'scarce', pack: 'math', title: 'Scarce', instruction: 'Add.', answerKind: 'number',
      generate: (rng) => {
        const a = 1 + Math.floor(rng() * 40);
        const b = 1 + Math.floor(rng() * 40);
        return { family: 'scarce', tpl: 'sum', prompt: `${a} + ${b}`, data: { a, b, early: made++ < 5 ? 1 : 0 } };
      },
      correct: (p) => ({ key: String(sum(p)), show: String(sum(p)) }),
      solve: () => ['Add the two numbers.'],
      rules: [{
        id: 'scarce/one-more', name: 'One more', plain: 'You add one more.', code: 'a + b + 1', fix: 'Add only the two numbers.', prevalence: 1,
        apply: (p) => (p.data.early ? { key: String(sum(p) + 1), show: String(sum(p) + 1) } : null),
        working: (p) => `${p.data.a} + ${p.data.b} + 1`,
      }],
    };
  };

  it('finishes the visit instead of breaking when nothing new exposes the bug', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const family = scarce();
      const session = new SkillSession(family, { seed });
      const follow = (p: Problem): string => (family.rules[0].apply(p) ?? family.correct(p)).show;
      expect(() => {
        for (let step = 0; step < 40; step++) {
          if (session.question) session.answer(follow(session.question.problem));
          else if (session.phase === 'bug') session.startTeaching();
          else if (session.phase === 'teach') session.guessRule(family.rules[0].id);
          else if (session.phase === 'fix') session.startRetest();
          else break;
        }
      }).not.toThrow();
      expect(['patched', 'alive', 'clean', 'unsure']).toContain(session.phase);
    }
  });
});

describe('coming back to a bug that is still alive', () => {
  const bug = fractionAddition.rules[0];

  it('goes straight to correcting it and patches it after three right answers', () => {
    const session = new SkillSession(fractionAddition, { seed: 5, known: bug.id });
    expect(session.resumed).toBe(true);
    expect(session.phase).toBe('teach');
    expect(session.bugId).toBe(bug.id);
    expect(session.question).toBe(null);
    expect(session.guessRule(bug.id)).toBe(true);
    session.startRetest();
    play(session, (p) => fractionAddition.correct(p).show);
    expect(session.phase).toBe('patched');
    expect(session.turns.every((turn) => turn.phase === 'retest')).toBe(true);
    expect(session.turns).toHaveLength(3);
  });

  it('leaves it alive when it keeps answering for the student', () => {
    const session = new SkillSession(fractionAddition, { seed: 6, known: bug.id });
    session.guessRule(bug.id);
    session.startRetest();
    play(session, (p) => (bug.apply(p) ?? fractionAddition.correct(p)).show);
    expect(session.phase).toBe('alive');
  });

  it('is an ordinary visit when the bug named is not one of this skill', () => {
    const session = new SkillSession(fractionAddition, { seed: 7, known: 'no-such-bug' });
    expect(session.resumed).toBe(false);
    expect(session.phase).toBe('hunt');
    expect(session.question).not.toBe(null);
  });
});

