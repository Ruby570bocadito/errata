import { describe, expect, it } from 'vitest';
import { parseAnswer } from './answers';
import { CORRECT, Diagnoser, UNKNOWN } from './diagnoser';
import { keyOf, q, showQ } from './rational';
import { makeRng } from './rng';
import { fractionAddition } from '../packs/math';
import { irregularPast } from '../packs/english';
import type { Problem } from './types';

const frac = (a: number, b: number, c: number, d: number): Problem => ({
  family: 'frac-add', tpl: 'unlike', prompt: `${a}/${b} + ${c}/${d}`, data: { a, b, c, d },
});

describe('rationals', () => {
  it('reduces and compares by value', () => {
    expect(keyOf(q(4, 6))).toBe('2/3');
    expect(keyOf(q(3, -6))).toBe('-1/2');
    expect(showQ(q(5, 4))).toBe('5/4');
    expect(showQ(q(3, 10000), true)).toBe('0.0003');
    expect(showQ(q(324, 5), true)).toBe('64.8');
  });
});

describe('parseAnswer', () => {
  it('reads fractions, mixed numbers and decimals', () => {
    expect(parseAnswer('4/6', 'number')).toEqual(['2/3']);
    expect(parseAnswer(' 1 1/4 ', 'number')).toEqual(['5/4']);
    expect(parseAnswer('0,5', 'number')).toEqual(['1/2']);
    expect(parseAnswer('1.25', 'number')).toEqual(['5/4']);
    expect(parseAnswer('−9', 'number')).toEqual(['-9/1']);
  });
  it('keeps both readings of an ambiguous thousands separator', () => {
    expect(parseAnswer('30.000', 'number')).toEqual(['30000/1', '30/1']);
    expect(parseAnswer('2,000,000', 'number')).toEqual(['2000000/1']);
    expect(parseAnswer('1.234,5', 'number')).toEqual(['2469/2']);
  });
  it('rejects what is not a number and normalises text', () => {
    expect(parseAnswer('abc', 'number')).toEqual([]);
    expect(parseAnswer('3/0', 'number')).toEqual([]);
    expect(parseAnswer('  Buyed ', 'text')).toEqual(['buyed']);
  });
});

describe('Diagnoser', () => {
  it('finds the top-and-bottom adder and predicts the exact next wrong answer', () => {
    const d = new Diagnoser(fractionAddition);
    d.observe(frac(3, 4, 1, 2), parseAnswer('4/6', 'number'));
    d.observe(frac(2, 5, 1, 3), parseAnswer('3/8', 'number'));
    d.observe(frac(1, 6, 3, 4), parseAnswer('4/10', 'number'));
    expect(d.top().id).toBe('frac-add/tops-and-bottoms');
    const prediction = d.predict(frac(2, 3, 1, 4));
    expect(prediction.kind).toBe('bug');
    expect(prediction.answer.show).toBe('3/7');
    expect(prediction.ruleId).toBe('frac-add/tops-and-bottoms');
    expect(prediction.prob).toBeGreaterThan(0.7);
  });

  it('accepts the simplified form of the buggy answer', () => {
    const d = new Diagnoser(fractionAddition);
    d.observe(frac(3, 4, 1, 2), parseAnswer('2/3', 'number')); // 4/6 simplified
    expect(d.top().id).toBe('frac-add/tops-and-bottoms');
  });

  it('tells apart two bugs that agree on one problem', () => {
    const d = new Diagnoser(fractionAddition);
    // 3/4 + 1/2: "common bottom" and "bigger bottom" both give 4/4.
    d.observe(frac(3, 4, 1, 2), parseAnswer('1', 'number'));
    const post = d.posterior();
    expect(post['frac-add/common-bottom-same-tops']).toBeGreaterThan(0.2);
    expect(post['frac-add/bigger-bottom']).toBeGreaterThan(0.1);
    // 2/5 + 1/3: common bottom gives 3/15, bigger bottom gives 3/5.
    d.observe(frac(2, 5, 1, 3), parseAnswer('3/5', 'number'));
    expect(d.top().id).toBe('frac-add/bigger-bottom');
  });

  it('expects the right answer from a student who knows it', () => {
    const d = new Diagnoser(fractionAddition);
    d.observe(frac(3, 4, 1, 2), parseAnswer('5/4', 'number'));
    d.observe(frac(2, 5, 1, 3), parseAnswer('11/15', 'number'));
    expect(d.top().id).toBe(CORRECT);
    const prediction = d.predict(frac(1, 6, 3, 4));
    expect(prediction.kind).toBe('correct');
    expect(prediction.answer.show).toBe('11/12');
  });

  it('does not commit when the mistakes fit no known bug', () => {
    const d = new Diagnoser(fractionAddition);
    d.observe(frac(3, 4, 1, 2), parseAnswer('7', 'number'));
    d.observe(frac(2, 5, 1, 3), parseAnswer('9', 'number'));
    d.observe(frac(1, 6, 3, 4), parseAnswer('13', 'number'));
    expect(d.top().id).toBe(UNKNOWN);
    expect(d.predict(frac(2, 3, 1, 4)).kind).toBe('unsure');
  });

  it('survives one slip in the middle of a consistent bug', () => {
    const d = new Diagnoser(fractionAddition);
    d.observe(frac(3, 4, 1, 2), parseAnswer('4/6', 'number'));
    d.observe(frac(2, 5, 1, 3), parseAnswer('99', 'number'));
    d.observe(frac(1, 6, 3, 4), parseAnswer('4/10', 'number'));
    expect(d.top().id).toBe('frac-add/tops-and-bottoms');
  });

  it('works with words: goed, then buyed', () => {
    const d = new Diagnoser(irregularPast);
    const verb = (base: string, past: string): Problem => ({ family: 'eng-irregular-past', tpl: 'irregular', prompt: `${base} →`, data: { base, past } });
    d.observe(verb('go', 'went'), parseAnswer('goed', 'text'));
    const prediction = d.predict(verb('buy', 'bought'));
    expect(prediction.kind).toBe('bug');
    expect(prediction.answer.show).toBe('buyed');
  });

  it('picks the question that separates the remaining bugs', () => {
    const d = new Diagnoser(fractionAddition);
    d.observe(frac(3, 4, 1, 2), parseAnswer('1', 'number')); // two bugs still tied
    const tied = frac(1, 4, 1, 2); // both give 2/4
    const separating = frac(2, 5, 1, 3);
    expect(d.pickNext([tied, separating])).toBe(separating);
    expect(d.expectedGain(separating)).toBeGreaterThan(d.expectedGain(tied));
  });

  it('is reproducible with a seed', () => {
    const a = makeRng(7);
    const b = makeRng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
