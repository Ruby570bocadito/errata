import { describe, expect, it } from 'vitest';
import { makeRng } from '../engine/rng';
import type { Problem } from '../engine/types';
import { families, familyById, ruleById } from './index';
import { regularPast } from './english';

const problem = (family: string, tpl: string, data: Problem['data']): Problem => ({ family, tpl, prompt: '', data });
const answer = (ruleId: string, p: Problem) => ruleById(ruleId)!.apply(p)?.show ?? null;

describe('worked examples: the right answer and each bug', () => {
  it('fractions: 3/4 + 1/2', () => {
    const p = problem('frac-add', 'unlike', { a: 3, b: 4, c: 1, d: 2 });
    expect(familyById('frac-add').correct(p).show).toBe('5/4');
    expect(answer('frac-add/tops-and-bottoms', p)).toBe('4/6');
    expect(answer('frac-add/common-bottom-same-tops', p)).toBe('4/4');
    expect(answer('frac-add/multiply-bottoms-same-tops', p)).toBe('4/8');
    expect(answer('frac-add/bigger-bottom', p)).toBe('4/4');
  });

  it('order of operations', () => {
    const f = familyById('order-ops');
    const a = problem('order-ops', 'add-mul', { a: 2, b: 3, c: 4 });
    expect(f.correct(a).show).toBe('14');
    expect(answer('order-ops/left-to-right', a)).toBe('20');
    const b = problem('order-ops', 'sub-mul', { a: 10, b: 2, c: 3 });
    expect(f.correct(b).show).toBe('4');
    expect(answer('order-ops/left-to-right', b)).toBe('24');
    const c = problem('order-ops', 'add-div', { a: 6, b: 12, c: 3 });
    expect(f.correct(c).show).toBe('10');
    expect(answer('order-ops/left-to-right', c)).toBe('6');
    const d = problem('order-ops', 'mul-add-mul', { a: 3, b: 2, c: 4, d: 5 });
    expect(f.correct(d).show).toBe('26');
    expect(answer('order-ops/left-to-right', d)).toBe('50');
    expect(answer('order-ops/addition-first', d)).toBe('90');
  });

  it('squares and minus signs', () => {
    const f = familyById('neg-sq');
    const neg = problem('neg-sq', 'neg', { a: 3 });
    const paren = problem('neg-sq', 'paren', { a: 3 });
    expect(f.correct(neg).show).toBe('-9');
    expect(f.correct(paren).show).toBe('9');
    expect(answer('neg-sq/minus-inside', neg)).toBe('9');
    expect(answer('neg-sq/minus-inside', paren)).toBeNull();
    expect(answer('neg-sq/always-negative', paren)).toBe('-9');
    expect(answer('neg-sq/double', neg)).toBe('-6');
  });

  it('powers', () => {
    const f = familyById('pow-basic');
    const pow = problem('pow-basic', 'pow', { a: 2, e: 3 });
    const zero = problem('pow-basic', 'zero', { a: 7, e: 0 });
    expect(f.correct(pow).show).toBe('8');
    expect(f.correct(zero).show).toBe('1');
    expect(answer('pow-basic/times-exponent', pow)).toBe('6');
    expect(answer('pow-basic/zero-is-zero', zero)).toBe('0');
    expect(answer('pow-basic/zero-is-base', zero)).toBe('7');
  });

  it('negative numbers', () => {
    const sub = problem('int-sub-neg', 'sub-neg', { a: 5, b: 3 });
    expect(familyById('int-sub-neg').correct(sub).show).toBe('8');
    expect(answer('int-sub-neg/ignore-double-minus', sub)).toBe('2');
    expect(answer('int-sub-neg/all-negative', sub)).toBe('-8');
    const mult = problem('int-mult', 'neg-neg', { a: 4, b: 2 });
    expect(familyById('int-mult').correct(mult).show).toBe('8');
    expect(answer('int-mult/negatives-stay-negative', mult)).toBe('-8');
    const mixed = problem('int-mult', 'neg-pos', { a: 4, b: 2 });
    expect(familyById('int-mult').correct(mixed).show).toBe('-8');
    expect(answer('int-mult/sign-forgetter', mixed)).toBe('8');
  });

  it('equations: 2x + 3 = 11', () => {
    const p = problem('linear-eq', 'plus', { a: 2, b: 3, c: 11 });
    expect(familyById('linear-eq').correct(p).show).toBe('4');
    expect(answer('linear-eq/no-sign-flip', p)).toBe('7');
    expect(answer('linear-eq/subtract-coefficient', p)).toBe('6');
    expect(answer('linear-eq/divide-one-term', p)).toBe('5/2');
    const m = problem('linear-eq', 'minus', { a: 3, b: 2, c: 10 });
    expect(familyById('linear-eq').correct(m).show).toBe('4');
    expect(answer('linear-eq/no-sign-flip', m)).toBe('8/3');
  });

  it('area units: 3 m² to cm²', () => {
    const p = problem('area-units', 'big-to-small', { v: 3, from: 'm²', to: 'cm²', linear: 100 });
    expect(familyById('area-units').correct(p).show).toBe('30000');
    expect(answer('area-units/line-factor', p)).toBe('300');
    expect(answer('area-units/double-factor', p)).toBe('600');
    expect(answer('area-units/divide-instead', p)).toBe('0.0003');
    expect(answer('area-units/divide-line-factor', p)).toBe('0.03');
  });

  it('speed: 36 km/h to m/s', () => {
    const p = problem('speed-units', 'kmh-to-ms', { v: 36 });
    expect(familyById('speed-units').correct(p).show).toBe('10');
    expect(answer('speed-units/multiply-3-6', p)).toBe('129.6');
    expect(answer('speed-units/only-metres', p)).toBe('36000');
    expect(answer('speed-units/hour-is-60', p)).toBe('600');
    expect(answer('speed-units/only-time', p)).toBe('0.6');
  });

  it('English past simple', () => {
    expect(regularPast('stop')).toBe('stopped');
    expect(regularPast('study')).toBe('studied');
    expect(regularPast('play')).toBe('played');
    expect(regularPast('hope')).toBe('hoped');
    const buy = problem('eng-irregular-past', 'irregular', { base: 'buy', past: 'bought' });
    expect(familyById('eng-irregular-past').correct(buy).show).toBe('bought');
    expect(answer('eng-irregular-past/add-ed', buy)).toBe('buyed');
    expect(answer('eng-irregular-past/no-change', buy)).toBe('buy');
    expect(answer('eng-irregular-past/double-past', buy)).toBe('boughted');
    const stop = problem('eng-doubling', 'double', { base: 'stop' });
    expect(familyById('eng-doubling').correct(stop).show).toBe('stopped');
    expect(answer('eng-doubling/never-double', stop)).toBe('stoped');
    const open = problem('eng-doubling', 'single', { base: 'open' });
    expect(familyById('eng-doubling').correct(open).show).toBe('opened');
    expect(answer('eng-doubling/always-double', open)).toBe('openned');
    const study = problem('eng-y-past', 'consonant-y', { base: 'study' });
    expect(answer('eng-y-past/keep-y', study)).toBe('studyed');
    const play = problem('eng-y-past', 'vowel-y', { base: 'play' });
    expect(answer('eng-y-past/always-ied', play)).toBe('plaied');
  });
});

describe('every family, on 300 generated problems', () => {
  for (const family of families) {
    it(`${family.id}: bugs are real bugs`, () => {
      const rng = makeRng(42);
      const neverWrong = new Set(family.rules.map((r) => r.id));
      for (let i = 0; i < 300; i++) {
        const p = family.generate(rng);
        expect(p.family).toBe(family.id);
        const right = family.correct(p);
        expect(right.key).toBeTruthy();
        for (const rule of family.rules) {
          const out = rule.apply(p);
          if (out && out.key !== right.key) neverWrong.delete(rule.id);
        }
      }
      // The worked solution ends on the right answer, and every bug can show its working.
      const check = makeRng(7);
      for (let i = 0; i < 100; i++) {
        const p = family.generate(check);
        const steps = family.solve(p);
        expect(steps.length).toBeGreaterThan(0);
        expect(steps.join(' ').replace(/−/g, '-')).toContain(family.correct(p).show);
        for (const rule of family.rules) {
          const out = rule.apply(p);
          if (out) expect(rule.working(p).replace(/−/g, '-')).toContain(out.show);
        }
      }
      for (const rule of family.rules) expect(rule.fix.length).toBeGreaterThan(20);
      // A rule that never produces a wrong answer would not be a bug at all.
      expect([...neverWrong]).toEqual([]);
      const ids = family.rules.map((r) => r.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => id.startsWith(`${family.id}/`))).toBe(true);
    });
  }
});
