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

/** "3 + 4 = 7" needs no translation; "then + 4" does. */
const hasWords = (text: string): boolean => /[A-Za-z]{2,}/.test(text.replace(/\{\d+\}/g, ''));

export function tx(text: string): string {
  if (recorder && hasWords(text)) recorder.add(text);
  return catalogs[current]?.[text] ?? text;
}

export function tr(strings: TemplateStringsArray, ...values: unknown[]): string {
  let key = strings[0];
  for (let i = 0; i < values.length; i++) key += `{${i}}${strings[i + 1]}`;
  if (recorder && hasWords(key)) recorder.add(key);
  const template = catalogs[current]?.[key] ?? key;
  return template.replace(/\{(\d+)\}/g, (_, index: string) => String(values[Number(index)]));
}
