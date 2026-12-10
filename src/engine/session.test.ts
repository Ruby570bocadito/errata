import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fractionAddition } from '../packs/math';
import { irregularPast } from '../packs/english';
import { families } from '../packs/index';
import { HUNT_MAX, HUNT_MIN, SkillSession, makeSeal, verifySeal } from './session';
import { sha256Hex } from './sha256';
import type { Problem, Rule } from './types';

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

  it('teaches, re-tests and patches the bug after three right answers in a row', () => {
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
    expect(session.bugStrength).toBe(2);
    session.answer(buggy(session.question!.problem)); // falls back once
    expect(session.bugStrength).toBe(3);
    play(session, right);
    expect(session.phase).toBe('patched');
    expect(session.bugStrength).toBe(0);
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
    expect(session.turns).toHaveLength(HUNT_MIN);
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
