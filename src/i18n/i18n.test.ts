import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { makeRng } from '../engine/rng';
import { STAGES, unplacedSkills } from '../packs/curriculum';
import { families } from '../packs/index';
import keys from './content.keys.json';
import es from './content.es.json';
import { recordPhrases, setContentLang, stopRecording, tr, tx } from './tr';
import { LANGS, loadLang, t } from './ui';

const placeholders = (text: string): string[] => (text.match(/\{\d+\}/g) ?? []).sort();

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
    expect(tr`Same bottom for both: ${12}`).toBe('Mismo denominador para las dos: 12');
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

describe('Spanish', () => {
  const catalog = es as Record<string, string>;
  it('covers every content phrase the app can show', () => {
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
    const missing = [...live].filter((phrase) => !catalog[phrase]);
    expect(missing).toEqual([]);
    // The list translators work from is up to date (npm run i18n:extract).
    expect([...live].filter((phrase) => !(keys as string[]).includes(phrase))).toEqual([]);
  });

  it('keeps every value slot of the original', () => {
    for (const [english, spanish] of Object.entries(catalog)) {
      expect(placeholders(spanish), english).toEqual(placeholders(english));
    }
  });

  it('has every line of the app', () => {
    setContentLang('es');
    expect(t('nav.path')).toBe('Camino');
    expect(t('today.patch', 'Suma-todo')).toBe('Parchea a Suma-todo');
    expect(LANGS.map((l) => l.id)).toContain('es');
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
