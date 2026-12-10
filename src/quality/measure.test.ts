// The quality gates must catch the defects they exist for. These are deliberately broken skills.

import { describe, expect, it } from 'vitest';
import { keyOf, q } from '../engine/rational';
import { int } from '../engine/rng';
import type { Family, Rule } from '../engine/types';
import { behaviourIssues, measureFamily, reachesAnswer, statesAnswer } from './measure';

const out = (v: number) => ({ key: keyOf(q(v)), show: String(v) });

const rule = (id: string, fn: (a: number, b: number) => number | null, extra: Partial<Rule> = {}): Rule => ({
  id: `fake/${id}`,
  name: id,
  plain: 'You do the wrong thing.',
  code: id,
  prevalence: 0.3,
  apply: (p) => {
    const v = fn(p.data.a as number, p.data.b as number);
    return v === null ? null : out(v);
  },
  working: (p) => `${p.data.a} ? ${p.data.b} = ${fn(p.data.a as number, p.data.b as number)}`,
  fix: 'Do the right thing instead, every time.',
  ...extra,
});

const fake = (over: Partial<Family> = {}): Family => ({
  id: 'fake',
  pack: 'math',
  title: 'Fake',
  instruction: 'Add.',
  answerKind: 'number',
  generate: (rng) => {
    const [a, b] = [int(rng, 1, 9), int(rng, 1, 9)];
    return { family: 'fake', tpl: 't', prompt: `${a} + ${b}`, data: { a, b } };
  },
  correct: (p) => out((p.data.a as number) + (p.data.b as number)),
  solve: (p) => [`${p.data.a} + ${p.data.b} = ${(p.data.a as number) + (p.data.b as number)}`],
  rules: [rule('times', (a, b) => a * b + 100), rule('minus', (a, b) => a - b - 100)],
  ...over,
});

const checks = (f: Family) => {
  const m = measureFamily(f, 200);
  const b = behaviourIssues(m);
  return { m, all: [...m.issues, ...b.bugsFail, ...b.pairsApart, ...b.identical].map((i) => i.check) };
};

describe('quality gates catch broken content', () => {
  it('a sound skill has no issues', () => {
    expect(checks(fake()).all).toEqual([]);
  });

  it('answers as whole tokens, after normalising the minus', () => {
    expect(statesAnswer('The minus goes in front: −9', '-9')).toBe(true);
    expect(statesAnswer('= −9', '9')).toBe(false);
    expect(statesAnswer('= 19', '9')).toBe(false);
    expect(statesAnswer('= 9/4', '9')).toBe(false);
    expect(statesAnswer('= 0.9 m/s', '9')).toBe(false);
    expect(statesAnswer('so 7/12', '7/12')).toBe(true);
    expect(statesAnswer('= 10 m/s.', '10')).toBe(true);
    expect(statesAnswer('stop → stopped', 'stop')).toBe(true);
    expect(statesAnswer('stopped', 'stop')).toBe(false);
    // An answer that is only passed through on the way does not count as reached.
    expect(reachesAnswer('1.95 × 100 = 195', '195')).toBe(true);
    expect(reachesAnswer('1.95 × 100 = 195', '1.95')).toBe(false);
    expect(reachesAnswer('tell → telled', 'telled')).toBe(true);
    expect(reachesAnswer('The minus goes in front: −9', '-9')).toBe(true);
  });

  it('malformed answers and empty prompts', () => {
    expect(checks(fake({ correct: () => ({ key: 'NaN/1', show: 'NaN' }) })).all).toContain('generation');
    expect(checks(fake({ correct: () => ({ key: '1/2', show: '0.75' }) })).all).toContain('generation');
    expect(checks(fake({ generate: () => ({ family: 'fake', tpl: 't', prompt: '', data: { a: 1, b: 2 } }) })).all).toContain('generation');
  });

  it('a solution that stops short of the answer', () => {
    expect(checks(fake({ solve: (p) => [`${p.data.a} + ${p.data.b}`, 'then add them'] })).all).toContain('solution');
  });

  it('a working that ends somewhere else', () => {
    const bad = rule('times', (a, b) => a * b + 100, { working: () => 'something else' });
    expect(checks(fake({ rules: [bad, rule('minus', (a, b) => a - b - 100)] })).all).toContain('working');
  });

  it('a bug that is right, rarely applies, or copies another', () => {
    const right = rule('right', (a, b) => a + b);
    expect(checks(fake({ rules: [right, rule('minus', (a, b) => a - b - 100)] })).all).toEqual(expect.arrayContaining(['bug-wrong', 'equals-correct']));
    const rare = rule('rare', (a, b) => (a === 1 && b === 1 ? 99 : null));
    expect(checks(fake({ rules: [rare, rule('minus', (a, b) => a - b - 100)] })).all).toContain('bug-applies');
    const twin = rule('twin', (a, b) => a * b + 100);
    expect(checks(fake({ rules: [rule('times', (a, b) => a * b + 100), twin] })).all).toEqual(expect.arrayContaining(['pair-apart', 'identical-rules']));
  });

  it('bad ids and prevalences', () => {
    expect(checks(fake({ rules: [rule('x', (a, b) => a * b + 100, { id: 'other/x' }), rule('minus', (a, b) => a - b - 100)] })).all).toContain('metadata');
    expect(checks(fake({ rules: [rule('x', (a, b) => a * b + 100, { prevalence: 0.8 }), rule('minus', (a, b) => a - b - 100, { prevalence: 0.5 })] })).all).toContain('metadata');
    expect(checks(fake({ rules: [rule('x', (a, b) => a * b + 100, { fix: ' ' }), rule('minus', (a, b) => a - b - 100)] })).all).toContain('metadata');
  });
});
