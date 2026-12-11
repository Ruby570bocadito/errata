// What a language's two files have to satisfy before the app offers it. Used by the tests and by
// `npm run i18n:check`, so a translator can check a language before it is switched on.

const slots = (text: string): string => (text.match(/\{\d+\}/g) ?? []).sort().join(' ');

export interface LangReport {
  missing: string[];
  unknown: string[];
  /** Translations that lost or gained a {0}, {1}… of the original. */
  slots: string[];
  empty: string[];
}

/** Compares a translated file with what it has to translate: `source` maps each key to its English. */
export function checkWords(source: Record<string, string>, translated: Record<string, string>): LangReport {
  const report: LangReport = { missing: [], unknown: [], slots: [], empty: [] };
  for (const [key, english] of Object.entries(source)) {
    const mine = translated[key];
    if (mine === undefined) report.missing.push(key);
    else if (typeof mine !== 'string' || mine.trim() === '') report.empty.push(key);
    else if (slots(mine) !== slots(english)) report.slots.push(key);
  }
  for (const key of Object.keys(translated)) if (!(key in source)) report.unknown.push(key);
  return report;
}

export const isClean = (report: LangReport): boolean => report.missing.length + report.unknown.length + report.slots.length + report.empty.length === 0;
