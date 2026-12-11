import { describe, expect, it } from 'vitest';
import { makeRng } from '../engine/rng';
import { families } from '../packs/index';
import { CODE_TABLE_V1, decodeClassCode, encodeClassCode, findClassCodes, readCheckLink, type StopResult } from './classCode';

const rng = makeRng(42);
const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];

function randomStop(): StopResult {
  const [skill, bugs] = pick(CODE_TABLE_V1);
  const outcome = pick(['unfinished', 'clean', 'bug', 'patched', 'unsure', 'own'] as const);
  const named = outcome === 'bug' || outcome === 'patched';
  return {
    skill,
    outcome,
    bugId: named ? `${skill}/${pick(bugs)}` : null,
    sealed: Math.floor(rng() * 4),
    matched: rng() < 0.5,
    recognised: pick(['not asked', 'yes', 'no', 'not sure'] as const),
  };
}

describe('the code a student gives their teacher', () => {
  it('reads back exactly what was written, for one to three stops', () => {
    for (let i = 0; i < 2000; i++) {
      const stops = Array.from({ length: 1 + (i % 3) }, randomStop);
      const tag = Math.floor(rng() * 256);
      const code = encodeClassCode(stops, tag);
      expect(decodeClassCode(code), code).toEqual({ stops, tag });
    }
  });

  it('is short: 8 characters for one stop, 14 for three, in groups of four', () => {
    expect(encodeClassCode([randomStop()], 7).replace(/-/g, '')).toHaveLength(8);
    const three = encodeClassCode([randomStop(), randomStop(), randomStop()], 7);
    expect(three.replace(/-/g, '')).toHaveLength(14);
    expect(three).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{2}$/);
  });

  it('forgives case, dashes and the letters that look like digits', () => {
    const stops = [randomStop(), randomStop()];
    const code = encodeClassCode(stops, 200);
    expect(decodeClassCode(code.toLowerCase())?.stops).toEqual(stops);
    expect(decodeClassCode(code.replace(/-/g, ' '))?.stops).toEqual(stops);
  });

  it('turns away almost every typo', () => {
    let caught = 0;
    let tried = 0;
    for (let i = 0; i < 400; i++) {
      const code = encodeClassCode([randomStop(), randomStop()], i % 256).replace(/-/g, '');
      const at = Math.floor(rng() * code.length);
      const other = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'.replace(code[at], '')[Math.floor(rng() * 31)];
      tried++;
      if (decodeClassCode(code.slice(0, at) + other + code.slice(at + 1)) === null) caught++;
    }
    expect(caught / tried).toBeGreaterThan(0.97);
  });

  it('says how many codes were repeated', () => {
    const a = encodeClassCode([randomStop()], 9);
    expect(findClassCodes(`${a} ${a} ${a}`).repeated).toBe(2);
  });

  it('finds the codes in a class chat pasted whole, once each', () => {
    const a = encodeClassCode([randomStop()], 1);
    const b = encodeClassCode([randomStop(), randomStop()], 2);
    const chat = `[10:02] Lucía: ${a}\n[10:03] Hugo: mi código es ${b} 👍\n[10:03] Hugo: ${b}\n[10:04] Iker: no me sale 1234-ABCD\n[10:05] profe: gracias`;
    const found = findClassCodes(chat);
    expect(found.codes.map((c) => c.code)).toEqual([a, b]);
    expect(found.unreadable).toBe(1);
  });

  it('carries nothing but the results: the same results give the same code but for the tag', () => {
    const stops = [randomStop()];
    const one = encodeClassCode(stops, 5);
    expect(encodeClassCode(stops, 5)).toBe(one);
    expect(encodeClassCode(stops, 6)).not.toBe(one);
  });

  it('keeps its table in step with the content: what a code means never changes', () => {
    // Every skill of the app has its place in the table, and every bug is at the place it had
    // when the code was made. New ones go at the end of a list, never in between.
    for (const family of families) {
      const row = CODE_TABLE_V1.find(([id]) => id === family.id);
      expect(row, family.id).toBeDefined();
      const ids = family.rules.map((rule) => rule.id.split('/')[1]);
      expect(ids.slice(0, row![1].length), family.id).toEqual([...row![1]]);
      expect(ids.length, `${family.id}: a code has room for 4 bugs per skill`).toBeLessThanOrEqual(4);
    }
    expect(CODE_TABLE_V1.length).toBeLessThanOrEqual(64);
  });
});

describe('the link of a class check', () => {
  it('names one to three known skills', () => {
    expect(readCheckLink('#clase=frac-add.neg-sq')).toEqual(['frac-add', 'neg-sq']);
    expect(readCheckLink('#class=frac-add')).toEqual(['frac-add']);
    expect(readCheckLink('#clase=frac-add.no-such-skill')).toEqual(['frac-add']);
    // A link with nothing usable is still a class link: the student is told it does not work.
    expect(readCheckLink('#clase=a.b.c.d')).toEqual([]);
    expect(readCheckLink('#clase=')).toEqual([]);
    // More than three: the first three.
    expect(readCheckLink('#clase=frac-add.neg-sq.pow-basic.int-mult')).toEqual(['frac-add', 'neg-sq', 'pow-basic']);
    expect(readCheckLink('#demo')).toBe(null);
  });
});
