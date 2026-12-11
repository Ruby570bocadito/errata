import { describe, expect, it } from 'vitest';
import { makeRng } from '../engine/rng';
import { families } from '../packs/index';
import { CODE_TABLE_V1, checkLinkText, checkNumberFor, decodeClassCode, encodeClassCode, findClassCodes, oneCheck, readCheckLink, readTeacherLink, weekOf, type StopResult } from './classCode';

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
      const tag = Math.floor(rng() * 65536);
      const check = Math.floor(rng() * 256);
      const code = encodeClassCode(stops, tag, check);
      expect(decodeClassCode(code), code).toEqual({ stops, tag, check });
    }
  });

  it('still reads the codes of version 1, with their 8-bit tag', () => {
    for (let i = 0; i < 300; i++) {
      const stops = Array.from({ length: 1 + (i % 3) }, randomStop);
      const tag = Math.floor(rng() * 256);
      const code = encodeClassCode(stops, tag, 0, 1);
      expect(code.replace(/-/g, '')).toHaveLength([8, 11, 14][i % 3]);
      expect(decodeClassCode(code), code).toEqual({ stops, tag, check: null });
    }
  });

  it('is short: 11 characters for one stop, 17 for three, in groups of four', () => {
    expect(encodeClassCode([randomStop()], 7, 200).replace(/-/g, '')).toHaveLength(11);
    const three = encodeClassCode([randomStop(), randomStop(), randomStop()], 7, 200);
    expect(three.replace(/-/g, '')).toHaveLength(17);
    expect(three).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]$/);
    // And a three-stop code with a typo is still recognised as a code with a typo.
    expect(findClassCodes(three.slice(0, -1) + (three.endsWith('0') ? '1' : '0')).unreadable).toBe(1);
  });

  it('counts thirty students with the same result as thirty', () => {
    // What a reviewer found with version 1: an 8-bit tag merged students with identical results.
    // Tags drawn the way the app draws them, 16 bits from the cryptographic source.
    const stops = [{ skill: 'frac-add', outcome: 'clean', bugId: null, sealed: 0, matched: false, recognised: 'not asked' } as StopResult];
    let lost = 0;
    for (let room = 0; room < 200; room++) {
      const tags = crypto.getRandomValues(new Uint16Array(30));
      const chat = [...tags].map((tag) => encodeClassCode(stops, tag, 42)).join('\n');
      lost += 30 - findClassCodes(chat).codes.length;
    }
    // About one class in 150 loses one student; over 200 classes, a handful of students at most.
    expect(lost).toBeLessThanOrEqual(8);
  });

  it('counts only the codes of one check', () => {
    const clean = (skill: string): StopResult => ({ skill, outcome: 'clean', bugId: null, sealed: 0, matched: false, recognised: 'not asked' });
    const fractions = (tag: number, check = 7) => encodeClassCode([clean('frac-add')], tag, check);
    const logs = encodeClassCode([{ skill: 'log-basic', outcome: 'bug', bugId: 'log-basic/divide', sealed: 2, matched: true, recognised: 'yes' }], 99, 7);
    const found = findClassCodes([fractions(1), fractions(2), fractions(3), logs].join(' '));
    // The teacher prepared the check: the other one is left out, and counted apart.
    expect(oneCheck(found.codes, ['frac-add'], 7)).toMatchObject({ elsewhere: 1 });
    expect(oneCheck(found.codes, ['frac-add'], 7).codes).toHaveLength(3);
    // Nothing prepared (the screen was opened again to paste): the check most codes come from.
    expect(oneCheck(found.codes, []).codes).toHaveLength(3);
    // The order of the stops does not matter.
    const two = encodeClassCode([clean('neg-sq'), clean('frac-add')], 5, 9);
    expect(oneCheck(findClassCodes(two).codes, ['frac-add', 'neg-sq'], 9).codes).toHaveLength(1);
  });

  it('keeps last week\'s check on the same stops apart, and lets old codes in', () => {
    const clean = (skill: string): StopResult => ({ skill, outcome: 'clean', bugId: null, sealed: 0, matched: false, recognised: 'not asked' });
    const thisWeek = [1, 2, 3, 4].map((tag) => encodeClassCode([clean('frac-add')], tag, 0x3a));
    const lastWeek = [5, 6].map((tag) => encodeClassCode([clean('frac-add')], tag, 0x91));
    // A phone that kept the app published before the check number existed makes a version 1 code.
    const oldPhone = encodeClassCode([clean('frac-add')], 8, 0, 1);
    const found = findClassCodes([...thisWeek, ...lastWeek, oldPhone].join('\n'));
    expect(found.codes).toHaveLength(7);
    expect(oneCheck(found.codes, ['frac-add'], 0x3a)).toMatchObject({ elsewhere: 2 });
    expect(oneCheck(found.codes, ['frac-add'], 0x3a).codes).toHaveLength(5);
    // With nothing prepared, the bigger check wins, and the old code joins it.
    expect(oneCheck(found.codes, []).codes).toHaveLength(5);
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
  const skillsOf = (hash: string) => readCheckLink(hash)?.skills ?? null;
  it('names one to three known skills', () => {
    expect(skillsOf('#clase=frac-add.neg-sq')).toEqual(['frac-add', 'neg-sq']);
    expect(skillsOf('#class=frac-add')).toEqual(['frac-add']);
    expect(skillsOf('#clase=frac-add.no-such-skill')).toEqual(['frac-add']);
    // A link with nothing usable is still a class link: the student is told it does not work.
    expect(skillsOf('#clase=a.b.c.d')).toEqual([]);
    expect(skillsOf('#clase=')).toEqual([]);
    // More than three: the first three.
    expect(skillsOf('#clase=frac-add.neg-sq.pow-basic.int-mult')).toEqual(['frac-add', 'neg-sq', 'pow-basic']);
    expect(readCheckLink('#demo')).toBe(null);
  });

  it('carries the check number, and reads back what it wrote', () => {
    expect(checkLinkText(['frac-add', 'neg-sq'], 0x3a)).toBe('frac-add.neg-sq.c3a');
    expect(readCheckLink('#clase=frac-add.neg-sq.c3a')).toEqual({ skills: ['frac-add', 'neg-sq'], check: 0x3a });
    expect(readCheckLink('#clase=frac-add')).toEqual({ skills: ['frac-add'], check: null });
    expect(readTeacherLink('#profe=frac-add.c07')).toEqual({ skills: ['frac-add'], check: 7 });
    expect(readTeacherLink('#profe')).toEqual({ skills: [], check: null });
    expect(readTeacherLink('#teacher')).toEqual({ skills: [], check: null });
    expect(readTeacherLink('#clase=frac-add')).toBe(null);
  });

  it('gives the same check to the same stops in the same week, and another one next week', () => {
    // Saturday and Sunday of one week, in any order of stops: the same check.
    const saturday = new Date(2026, 11, 12, 18, 0);
    const sunday = new Date(2026, 11, 13, 9, 30);
    const monday = new Date(2026, 11, 14, 10, 0);
    expect(weekOf(saturday)).toBe('2026-W50');
    expect(weekOf(monday)).toBe('2026-W51');
    expect(checkNumberFor(['frac-add', 'area-units'], saturday)).toBe(checkNumberFor(['area-units', 'frac-add'], sunday));
    expect(checkNumberFor(['frac-add', 'area-units'], monday)).not.toBe(checkNumberFor(['frac-add', 'area-units'], sunday));
    expect(checkNumberFor(['frac-add'], saturday)).not.toBe(checkNumberFor(['frac-sub'], saturday));
    // Always a number the link can carry: 1 to 255 (0 means "a link without one").
    for (let i = 0; i < 400; i++) {
      const n = checkNumberFor([CODE_TABLE_V1[i % 42][0]], new Date(2026, 0, 1 + i));
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(255);
    }
    // Weeks that cross a new year follow the ISO rule.
    expect(weekOf(new Date(2027, 0, 1))).toBe('2026-W53');
  });

  it('still opens in the app published before the number existed', () => {
    // How the published version read a link (commit e2942cc): unknown pieces are skipped.
    const published = (hash: string): string[] | null => {
      const found = /^#(?:clase|class)=([a-z0-9.-]+)$/.exec(hash);
      if (!found) return null;
      const skills = [...new Set(found[1].split('.'))].filter((id) => CODE_TABLE_V1.some(([known]) => known === id));
      return skills.length >= 1 && skills.length <= 3 ? skills : null;
    };
    for (let check = 0; check < 256; check++) {
      expect(published(`#clase=${checkLinkText(['frac-add', 'neg-sq', 'pow-basic'], check)}`)).toEqual(['frac-add', 'neg-sq', 'pow-basic']);
    }
  });
});
