import { beforeEach, describe, expect, it } from 'vitest';
import { SkillSession } from '../engine/session';
import type { Problem } from '../engine/types';
import { families } from '../packs/index';
import { clearVisit, loadVisit, newVisitLog, replayVisit, saveVisit, type VisitStep } from './resume';

const family = families.find((f) => f.id === 'frac-add')!;
const n = (p: Problem, name: string) => p.data[name] as number;
/** Adds the tops and the bottoms: the library's "Top-and-bottom adder". */
const student = (p: Problem) => `${n(p, 'a') + n(p, 'c')}/${n(p, 'b') + n(p, 'd')}`;

/** A session that keeps its secrets, the way the visit screen makes one. */
function made(seed: number, salts: string[]) {
  let next = 0;
  const salt = () => {
    const secret = next < salts.length ? salts[next] : `s${next.toString(16)}`;
    if (next >= salts.length) salts.push(secret);
    next++;
    return secret;
  };
  return new SkillSession(family, { seed, salt });
}

describe('a visit in progress survives a reload', () => {
  beforeEach(() => {
    // The test runs outside a browser: a stand-in for the tab's storage.
    const store = new Map<string, string>();
    (globalThis as { sessionStorage?: unknown }).sessionStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    };
  });

  it('plays the same visit again, step by step, with the same questions and the same seals', () => {
    const salts: string[] = [];
    const first = made(4242, salts);
    const steps: VisitStep[] = [];
    // Hunt until Erra names the bug, then start correcting it and pick an option.
    for (let i = 0; i < 10 && first.question && first.phase !== 'bug'; i++) {
      const raw = student(first.question.problem);
      first.answer(raw);
      steps.push(['answer', raw]);
    }
    expect(first.phase).toBe('bug');
    first.startTeaching();
    steps.push(['teach']);
    const wrongPlace = first.teachOptions.findIndex((rule) => rule.id !== first.bugId);
    first.guessRule(first.teachOptions[wrongPlace].id);
    steps.push(['guess', String(wrongPlace)]);

    const again = made(4242, [...salts]);
    const wrong = replayVisit(again, family, steps);
    expect(wrong).toEqual([first.teachOptions[wrongPlace].id]);
    expect(again.phase).toBe(first.phase);
    expect(again.turns.map((t) => [t.problem.prompt, t.raw, t.seal.hash])).toEqual(first.turns.map((t) => [t.problem.prompt, t.raw, t.seal.hash]));
    expect(again.teachOptions.map((r) => r.id)).toEqual(first.teachOptions.map((r) => r.id));
  });

  it('starts again from the beginning when the kept steps do not fit', () => {
    const session = made(7, []);
    expect(replayVisit(session, family, [['teach']])).toBeNull();
    expect(replayVisit(made(7, []), family, [['guess', '9']])).toBeNull();
  });

  it('keeps the visit for this tab, reads it back checked, and forgets it', () => {
    const log = newVisitLog('frac-add', null, 99);
    log.salts.push('ab12');
    log.steps.push(['answer', '2/5']);
    saveVisit('stop:frac-add', log);
    expect(loadVisit('stop:frac-add', 'frac-add', null)).toEqual(log);
    // Another stop, or a visit that started from a known bug, does not take it.
    expect(loadVisit('stop:frac-add', 'frac-sub', null)).toBeNull();
    expect(loadVisit('stop:frac-add', 'frac-add', 'frac-add/tops-and-bottoms')).toBeNull();
    // Anything damaged is not read.
    sessionStorage.setItem('errata-visit:stop:frac-add', JSON.stringify({ ...log, steps: [['run', 'alert(1)']] }));
    expect(loadVisit('stop:frac-add', 'frac-add', null)).toBeNull();
    sessionStorage.setItem('errata-visit:stop:frac-add', '{not json');
    expect(loadVisit('stop:frac-add', 'frac-add', null)).toBeNull();
    saveVisit('stop:frac-add', log);
    clearVisit('stop:frac-add');
    expect(loadVisit('stop:frac-add', 'frac-add', null)).toBeNull();
  });
});
