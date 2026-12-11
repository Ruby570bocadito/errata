import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { makeRng } from '../engine/rng';
import { STAGES, unplacedSkills } from '../packs/curriculum';
import { families } from '../packs/index';
import keys from './content.keys.json';
import { bidi, recordPhrases, setContentLang, stopRecording, tr, tx } from './tr';
import { checkWords } from './check';
import { LANGS, loadLang, t, uiEnglish } from './ui';

// A language's content is fetched when it is first needed.
beforeAll(() => loadLang('es'));

afterEach(() => {
  setContentLang('en');
  stopRecording();
});

describe('translating content', () => {
  it('fills the values in, in any order the language needs', () => {
    expect(tr`Add only the tops: ${3} + ${4} = ${7}, so ${7}/${12}`).toBe('Add only the tops: 3 + 4 = 7, so 7/12');
    setContentLang('es');
    expect(tx('Adding fractions')).toBe('Sumar fracciones');
    expect(tr`Same bottom for both: ${12}`).toBe('Mismo denominador para las dos (su m.c.m.): 12');
  });

  it('falls back to English for a phrase that has no translation yet', () => {
    setContentLang('es');
    expect(tx('A phrase nobody has translated')).toBe('A phrase nobody has translated');
    expect(tr`${2} brand new words ${3}`).toBe('2 brand new words 3');
  });

  it('lists only phrases with words in them', () => {
    const seen = recordPhrases();
    tr`${1} + ${2} = ${3}`;
    tr`${1} + ${2}, then × ${3}`;
    expect([...seen]).toEqual(['{0} + {1}, then × {2}']);
  });
});

/** Every phrase the content can show, found by running all of it. */
function livePhrases(): string[] {
  const live = recordPhrases();
  for (const stage of STAGES) for (const unit of stage.units) tx(unit.title);
  for (const family of families) {
    tx(family.title);
    tx(family.instruction);
    const rng = makeRng(7);
    const problems = Array.from({ length: 80 }, () => family.generate(rng));
    for (const p of problems) family.solve(p);
    for (const rule of family.rules) {
      tx(rule.name);
      tx(rule.plain);
      tx(rule.fix);
      for (const p of problems) if (rule.apply(p)) rule.working(p);
    }
  }
  stopRecording();
  return [...live];
}

describe('the list translators work from', () => {
  it('is up to date (npm run i18n:extract)', () => {
    expect(livePhrases().filter((phrase) => !(keys as string[]).includes(phrase))).toEqual([]);
  });
});

// Every language the app offers, held to the same standard: nothing missing, nothing extra, and
// every {0}, {1}… of the English still there.
const appFiles = import.meta.glob<{ default: Record<string, string> }>('./ui.*.json', { eager: true });
const contentFiles = import.meta.glob<{ default: Record<string, string> }>('./content.*.json', { eager: true });

describe.each(LANGS.filter((lang) => lang.id !== 'en'))('$name', ({ id }) => {
  const app = appFiles[`./ui.${id}.json`]?.default;
  const content = contentFiles[`./content.${id}.json`]?.default;

  it('has every line of the app', () => {
    expect(app, `ui.${id}.json`).toBeDefined();
    expect(checkWords(uiEnglish(), app)).toEqual({ missing: [], unknown: [], slots: [], empty: [] });
  });

  it('covers every content phrase the app can show', () => {
    expect(content, `content.${id}.json`).toBeDefined();
    const report = checkWords(Object.fromEntries(livePhrases().map((phrase) => [phrase, phrase])), content);
    expect({ missing: report.missing, slots: report.slots, empty: report.empty }).toEqual({ missing: [], slots: [], empty: [] });
  });

  it('is what the app shows once it is loaded', async () => {
    await loadLang(id);
    setContentLang(id);
    expect(t('nav.settings')).toBe(app['nav.settings']);
    expect(tx('Adding fractions')).toBe(content['Adding fractions']);
  });
});

describe('Spanish', () => {
  it('reads as it should', () => {
    setContentLang('es');
    expect(t('nav.path')).toBe('Camino');
    expect(t('today.patch', 'Suma-todo')).toBe('Parchea a Suma-todo');
  });
});

describe('maths inside a right-to-left sentence', () => {
  const fenced = (text: string): string[] => [...text.matchAll(/\u2066([^\u2069]*)\u2069/g)].map((m) => m[1]);

  it('is fenced so it is drawn in its own order', () => {
    setContentLang('ar');
    expect(fenced(bidi('نجمع البسطين: 3 + 1 = 4، ثم نضرب في 2'))).toEqual(['3 + 1 = 4', '2']);
    expect(fenced(bidi('قاعدة (a + b)² → a² + b² خاطئة'))).toEqual(['(a + b)² → a² + b²']);
    expect(fenced(bidi('قرّب 347 إلى أقرب 10'))).toEqual(['347', '10']);
  });

  it('leaves alone what has nothing to protect', () => {
    setContentLang('ar');
    expect(bidi('3/4 + 1/2')).toBe('3/4 + 1/2');
    expect(bidi('If I ___ (earn) more money, I would travel.')).toBe('If I ___ (earn) more money, I would travel.');
    setContentLang('es');
    expect(bidi('Suma: 3 + 1 = 4')).toBe('Suma: 3 + 1 = 4');
  });
});

describe('the path', () => {
  it('has every skill on it exactly once', () => {
    expect(unplacedSkills(families)).toEqual([]);
    const placed = STAGES.flatMap((s) => s.units.flatMap((u) => u.skills));
    expect(new Set(placed).size).toBe(placed.length);
    for (const id of placed) expect(families.some((f) => f.id === id), id).toBe(true);
  });
});
