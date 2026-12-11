import { describe, expect, it } from 'vitest';
import { verifySeal } from '../engine/session';
import { betFamily, betOutcome, betProblem, betQuestion, betTurn } from './bet';
import { migrate, remember } from './storage';

const play = (raw: string) => betTurn(betQuestion('a1b2c3d4'), raw);

describe('the bet of the first visit', () => {
  it('is always the same question, with the same sealed slip', () => {
    const question = betQuestion('a1b2c3d4');
    expect(question.problem.prompt).toBe('1 m² = ? cm²');
    expect(question.sealed.show).toBe('100');
    expect(betFamily().correct(betProblem()).show).toBe('10000');
    expect(verifySeal(question.seal, question.problem, question.sealed)).toBe(true);
    // The question is one the skill itself could have asked: its worked solution reaches the answer.
    expect(betFamily().solve(betProblem()).at(-1)).toContain('10000');
  });

  it('ends well for the student who falls for it', () => {
    const turn = play('100');
    expect(betOutcome(turn)).toBe('fell');
    expect(turn.isRight).toBe(false);
  });

  it('ends well for the student who gets it right, however they write ten thousand', () => {
    for (const raw of ['10000', '10 000', '10.000', '10,000']) expect(betOutcome(play(raw)), raw).toBe('right');
  });

  it('ends well for anything else, including no answer', () => {
    for (const raw of ['1000', '0.01', '200', '']) expect(betOutcome(play(raw)), raw).toBe('other');
  });
});

describe('what is stored on the device', () => {
  it('keeps the progress of the first version and shows the new start once', () => {
    const old = { v: 1, onboarded: true, settings: { lang: 'es', stage: 'upper', calm: true, textSize: 2 }, skills: { 'frac-add': { status: 'patched', bugId: 'frac-add/tops-and-bottoms', day: '2026-12-10' } } };
    const now = migrate(old, 'en');
    expect(now.v).toBe(2);
    expect(now.onboarded).toBe(false);
    // What it had is kept; what did not exist then gets its default.
    expect(now.settings).toEqual({ ...old.settings, sound: true, easy: false });
    expect(now.skills).toEqual(old.skills);
  });

  it('reads its own format back and starts clean from anything else', () => {
    const stored = { v: 2, onboarded: true, bet: 'fell', settings: { lang: 'en', stage: 'secondary', calm: false, textSize: 1, sound: false, easy: true }, skills: {}, exam: { date: '2026-12-18', skills: ['frac-add'], uncovered: ['Probability'] } };
    expect(migrate(stored, 'en')).toEqual(stored);
    expect(migrate(null, 'es').onboarded).toBe(false);
    expect(migrate({ v: 99 }, 'es').settings.lang).toBe('es');
  });

  it('never forgets a bug that was found', () => {
    const alive = { status: 'alive' as const, bugId: 'frac-add/tops-and-bottoms', day: '2026-12-10' };
    // A later visit where it no longer shows: it has been patched, and it stays in the collection.
    expect(remember(alive, 'clean', null, '2026-12-12')).toEqual({ status: 'patched', bugId: alive.bugId, day: '2026-12-12' });
    // A visit that could not tell changes nothing.
    expect(remember(alive, 'unsure', null, '2026-12-12')).toBe(alive);
    expect(remember(alive, 'patched', alive.bugId, '2026-12-12')).toEqual({ status: 'patched', bugId: alive.bugId, day: '2026-12-12' });
    expect(remember(undefined, 'clean', null, '2026-12-12')).toEqual({ status: 'clean', bugId: null, day: '2026-12-12' });
  });

  it('keeps a rule of the student’s own by its code, and never forgets it either', () => {
    // A tester left a visit from the card of a rule Erra had worked out, and it was lost.
    const own = remember(undefined, 'alive', null, '2026-12-11', 'a * c / (b + d)');
    expect(own).toEqual({ status: 'alive', bugId: null, own: 'a * c / (b + d)', day: '2026-12-11' });
    expect(remember(own, 'clean', null, '2026-12-12')).toEqual({ status: 'patched', bugId: null, own: 'a * c / (b + d)', day: '2026-12-12' });
    expect(remember(own, 'unsure', null, '2026-12-12')).toBe(own);
    // Read back from the device: a short code is kept; anything else is not a code.
    const read = migrate({
      v: 2, onboarded: true, bet: null, settings: {}, exam: null,
      skills: {
        'frac-mult': { status: 'alive', bugId: null, own: 'a * c / (b + d)', day: '2026-12-11' },
        'frac-add': { status: 'alive', bugId: null, own: 'x'.repeat(500), day: '2026-12-11' },
        'frac-sub': { status: 'alive', bugId: 'frac-sub/tops-and-bottoms', own: 'a', day: '2026-12-11' },
      },
    }, 'en');
    expect(read.skills['frac-mult'].own).toBe('a * c / (b + d)');
    expect(read.skills['frac-add'].own).toBeUndefined();
    expect(read.skills['frac-sub'].own).toBeUndefined();
  });

  it('trusts nothing it reads: damaged entries become defaults or are left out', () => {
    const damaged = {
      v: 2,
      onboarded: 'yes',
      bet: 'won',
      settings: { lang: 'xx', stage: 'university', calm: 'no', textSize: 9 },
      skills: { 'frac-add': { status: 'alive', bugId: 7, day: 'tomorrow' }, 'neg-sq': 'patched', 'pow-basic': { status: 'exploded' }, 'int-mult': null },
      exam: { date: '2026-12-15', skills: ['frac-add', 3, null], uncovered: 'none' },
    };
    const read = migrate(damaged, 'es');
    expect(read.onboarded).toBe(false);
    expect(read.bet).toBe(null);
    expect(read.settings).toEqual({ lang: 'es', stage: 'secondary', calm: false, textSize: 1, sound: true, easy: false });
    expect(read.skills).toEqual({ 'frac-add': { status: 'alive', bugId: null, day: '1970-01-01' } });
    expect(read.exam).toEqual({ date: '2026-12-15', skills: ['frac-add'], uncovered: [] });
    for (const junk of [[], 'text', 12, { v: 2, skills: [], settings: 'x', exam: [] }]) expect(() => migrate(junk, 'en')).not.toThrow();
  });

  it('leaves out stops and bugs this version does not have', async () => {
    const { knownOnly } = await import('./known');
    const stored = migrate({ v: 2, onboarded: true, skills: { 'frac-add': { status: 'alive', bugId: 'not-a-bug', day: '2026-12-10' }, 'no-such-stop': { status: 'clean', bugId: null, day: '2026-12-10' } }, exam: { date: '2026-12-15', skills: ['no-such-stop'] } }, 'en');
    const known = knownOnly(stored);
    expect(Object.keys(known.skills)).toEqual(['frac-add']);
    expect(known.skills['frac-add']).toMatchObject({ status: 'unsure', bugId: null });
    expect(known.exam).toBe(null);
    expect(migrate('nonsense', 'en').skills).toEqual({});
    // What came before exams existed has none, and a broken one is dropped.
    expect(migrate({ v: 2, onboarded: true }, 'en').exam).toBe(null);
    expect(migrate({ v: 2, exam: { date: 'friday', skills: [] } }, 'en').exam).toBe(null);
  });
});
