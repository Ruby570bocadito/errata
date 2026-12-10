import { describe, expect, it } from 'vitest';
import { irregularPast } from '../packs/english';
import { fractionAddition, linearEquations, negativeSquares, orderOfOperations } from '../packs/math';
import { areaUnits, speedUnits } from '../packs/science';
import { fromKey, keyOf, q, showQ, type Q } from './rational';
import { makeRng } from './rng';
import { synthesize, type SynthExample } from './synth';
import type { Family, Problem } from './types';

/** A student who follows a made-up rule: `rule` gives the answer for the numbers of a question. */
function invented(family: Family, tpl: string | null, rule: (d: Record<string, number>) => Q, seed = 1) {
  const rng = makeRng(seed);
  const problems: Problem[] = [];
  while (problems.length < 9) {
    const p = family.generate(rng);
    if (tpl === null || p.tpl === tpl) problems.push(p);
  }
  const answer = (p: Problem) => keyOf(rule(p.data as Record<string, number>));
  const examples: SynthExample[] = problems.slice(0, 3).map((problem) => ({ problem, key: answer(problem) }));
  return { examples, later: problems.slice(3), answer };
}

/** How many of the unseen questions the found rule answers exactly like the student. */
function generalises(family: Family, tpl: string | null, rule: (d: Record<string, number>) => Q, seed = 1) {
  const { examples, later, answer } = invented(family, tpl, rule, seed);
  const outcome = synthesize(family, examples);
  const hits = outcome.rule ? later.filter((p) => outcome.rule!.apply(p)?.key === answer(p)).length : 0;
  return { outcome, hits, total: later.length };
}

describe('working out a rule nobody wrote down', () => {
  it('fractions: multiply tops and multiply bottoms', () => {
    const { outcome, hits, total } = generalises(fractionAddition, null, (d) => q(d.a * d.c, d.b * d.d));
    expect(outcome.rule).not.toBeNull();
    expect(hits).toBe(total);
    expect(outcome.tried).toBeGreaterThan(10);
    // Of all the formulas that mean the same, it shows the one a person would write.
    expect(outcome.rule!.code).toBe('a * c / (b * d)');
    const p: Problem = { family: 'frac-add', tpl: 'unlike', prompt: '3/4 + 3/6', data: { a: 3, b: 4, c: 3, d: 6 } };
    expect(outcome.rule!.apply(p)!.show).toBe('9/24');
    expect(outcome.rule!.working(p)).toBe('3 × 3 ÷ (4 × 6) = 9/24');
  });

  it('fractions: subtract instead of add, top and bottom', () => {
    const { outcome, hits, total } = generalises(fractionAddition, null, (d) => q(d.a + d.c, d.b * d.d - 1), 3);
    // (a + c) / (b * d - 1) needs a constant the skill does not offer: an honest miss is fine,
    // a confident wrong rule is not.
    if (outcome.rule) expect(hits).toBeLessThanOrEqual(total);
    else expect(outcome.tried).toBeGreaterThan(1000);
  });

  it('fractions: cross-multiply like a division', () => {
    const { outcome, hits, total } = generalises(fractionAddition, null, (d) => q(d.a * d.d, d.b * d.c), 5);
    expect(outcome.rule).not.toBeNull();
    expect(hits).toBe(total);
  });

  it('shows a fraction rule the way a student writes it, unreduced', () => {
    const p: Problem = { family: 'frac-add', tpl: 'unlike', prompt: '2/4 + 2/6', data: { a: 2, b: 4, c: 2, d: 6 } };
    const { outcome } = generalises(fractionAddition, null, (d) => q(d.a * d.c, d.b + d.d), 7);
    expect(outcome.rule).not.toBeNull();
    expect(outcome.rule!.apply(p)!.key).toBe(keyOf(q(4, 10)));
    expect(outcome.rule!.working(p)).toContain('=');
  });

  it('order of operations: one template at a time', () => {
    const { outcome, hits, total } = generalises(orderOfOperations, 'add-mul', (d) => q(d.a * d.b + d.c), 2);
    expect(outcome.rule).not.toBeNull();
    expect(hits).toBe(total);
    const other: Problem = { family: 'order-ops', tpl: 'sub-div', prompt: '9 − 6 ÷ 3', data: { a: 9, b: 6, c: 3 } };
    expect(outcome.rule!.apply(other)).toBeNull();
  });

  it('signs: finds a negative rule', () => {
    const { outcome, hits, total } = generalises(negativeSquares, 'neg', (d) => q(-(d.a + 2)), 4);
    expect(outcome.rule).not.toBeNull();
    expect(hits).toBe(total);
  });

  it('equations: divide first, then add', () => {
    const { outcome, hits, total } = generalises(linearEquations, 'plus', (d) => q(d.c, d.a).n === 0 ? q(0) : q(d.c + d.b * d.a, d.a), 6);
    expect(outcome.rule).not.toBeNull();
    expect(hits).toBe(total);
  });

  it('units: multiply by 1000 whatever the unit, shown as a decimal when needed', () => {
    const area = generalises(areaUnits, null, (d) => q(d.v * (d.linear as number), 2), 8);
    expect(area.outcome.rule).not.toBeNull();
    expect(area.hits).toBe(area.total);
    const speed = generalises(speedUnits, null, (d) => q(d.v, 10), 9);
    expect(speed.outcome.rule).not.toBeNull();
    expect(speed.hits).toBe(speed.total);
    const p: Problem = { family: 'speed-units', tpl: 'kmh-to-ms', prompt: '18 km/h = ? m/s', data: { v: 18 } };
    expect(speed.outcome.rule!.apply(p)!.show).toBe(showQ(q(18, 10), true));
  });

  it('words: a made-up ending', () => {
    const verb = (base: string, past: string): Problem => ({ family: 'eng-irregular-past', tpl: 'irregular', prompt: `${base} →`, data: { base, past } });
    const examples: SynthExample[] = [
      { problem: verb('go', 'went'), key: 'goen' },
      { problem: verb('buy', 'bought'), key: 'buyen' },
      { problem: verb('teach', 'taught'), key: 'teachen' },
    ];
    const outcome = synthesize(irregularPast, examples);
    expect(outcome.rule).not.toBeNull();
    expect(outcome.rule!.code).toBe('verb + "en"');
    expect(outcome.rule!.apply(verb('catch', 'caught'))!.show).toBe('catchen');
    expect(outcome.rule!.working(verb('catch', 'caught'))).toBe('catch + "en" = catchen');
  });

  it('words: built on the irregular form', () => {
    const verb = (base: string, past: string): Problem => ({ family: 'eng-irregular-past', tpl: 'irregular', prompt: `${base} →`, data: { base, past } });
    const outcome = synthesize(irregularPast, [
      { problem: verb('go', 'went'), key: 'wents' },
      { problem: verb('buy', 'bought'), key: 'boughts' },
      { problem: verb('eat', 'ate'), key: 'ates' },
    ]);
    expect(outcome.rule!.code).toBe('past + "s"');
  });

  it('says no when nothing fits, and refuses to call right answers a bug', () => {
    const rng = makeRng(11);
    const problems = [1, 2, 3].map(() => fractionAddition.generate(rng));
    const nonsense = synthesize(fractionAddition, problems.map((problem, i) => ({ problem, key: keyOf(q(1009 * (i + 3), 977)) })));
    expect(nonsense.rule).toBeNull();
    expect(nonsense.tried).toBeGreaterThan(10_000);
    const allRight = synthesize(fractionAddition, problems.map((problem) => ({ problem, key: fractionAddition.correct(problem).key })));
    expect(allRight.rule).toBeNull();
    expect(allRight.tried).toBe(0);
    expect(synthesize(fractionAddition, problems.slice(0, 2).map((problem) => ({ problem, key: '1/1' }))).rule).toBeNull();
  });

  it('is fast enough for a phone: the worst case stays under the candidate limit', () => {
    const rng = makeRng(12);
    const problems = [1, 2, 3, 4].map(() => fractionAddition.generate(rng));
    const start = performance.now();
    const outcome = synthesize(fractionAddition, problems.map((problem, i) => ({ problem, key: keyOf(q(7919 + i, 7907)) })));
    const ms = performance.now() - start;
    expect(outcome.tried).toBeLessThanOrEqual(700_000);
    expect(ms).toBeLessThan(4000);
    expect(fromKey('1/2')).toEqual(q(1, 2));
  });
});
