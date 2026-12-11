// Translating content (bugs, fixes, worked steps) without making it harder to write.
//
// Content is written in English. The English text is also the key of each translation:
//   tx('Adding fractions')                         a fixed phrase
//   tr`Same bottom for both: ${common}`            a phrase with values in it
// A language's catalog maps the English phrase (with {0}, {1}… where values go) to its
// translation. A phrase that has no translation yet is shown in English, so new content never
// breaks a language: it just shows up untranslated until its catalog catches up.
//
// This file depends on nothing, so the engine and the content can use it without pulling in the app.

export type Lang = 'en' | 'es' | 'fr' | 'pt' | 'ar';
type Catalog = Record<string, string>;

const catalogs: Partial<Record<Lang, Catalog>> = {};
let current: Lang = 'en';
let recorder: Set<string> | null = null;

export function registerCatalog(lang: Lang, entries: Catalog): void {
  catalogs[lang] = { ...catalogs[lang], ...entries };
}

export function setContentLang(lang: Lang): void {
  current = lang;
}

export function contentLang(): Lang {
  return current;
}

/** Collects every phrase that passes through tx/tr, to build the list translators work from. */
export function recordPhrases(): Set<string> {
  recorder = new Set();
  return recorder;
}

export function stopRecording(): void {
  recorder = null;
}

// Arabic is written right to left, and maths is not. A browser left to itself would draw
// "3 + 1 = 4" inside an Arabic sentence as "4 = 1 + 3". So in a right-to-left language every
// stretch of maths or Latin text inside a sentence is fenced with the two invisible marks Unicode
// has for this (left-to-right isolate, pop isolate), and is drawn in its own order.
const RTL: ReadonlySet<Lang> = new Set<Lang>(['ar']);
const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
// From a digit or Latin letter (and any bracket or sign right before it) to the last digit,
// letter or closing sign before the next right-to-left letter.
const LTR_STRETCH = /[([√−+-]*[0-9A-Za-z](?:[^\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u2066\u2069]*[0-9A-Za-z)\]²³⁴⁵⁶⁷⁸⁹⁰¹%°?′])?/g;

/** True when a text has right-to-left letters in it. */
export const hasRtl = (text: string): boolean => RTL_LETTER.test(text);

/** Fences the left-to-right stretches of a sentence written in a right-to-left language. */
export function bidi(text: string): string {
  if (!RTL.has(current) || !hasRtl(text)) return text;
  return text.replace(LTR_STRETCH, '\u2066$&\u2069');
}

/** "3 + 4 = 7" needs no translation; "then + 4" does. */
const hasWords = (text: string): boolean => /[A-Za-z]{2,}/.test(text.replace(/\{\d+\}/g, ''));

export function tx(text: string): string {
  if (recorder && hasWords(text)) recorder.add(text);
  return bidi(catalogs[current]?.[text] ?? text);
}

export function tr(strings: TemplateStringsArray, ...values: unknown[]): string {
  let key = strings[0];
  for (let i = 0; i < values.length; i++) key += `{${i}}${strings[i + 1]}`;
  if (recorder && hasWords(key)) recorder.add(key);
  const template = catalogs[current]?.[key] ?? key;
  return bidi(template.replace(/\{(\d+)\}/g, (_, index: string) => String(values[Number(index)])));
}
