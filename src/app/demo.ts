import type { Lang } from '../i18n/tr';

// Recording mode, for filming the app: the address ending in #demo (English), or #demo=es, fr, pt or ar.
// #try is the same, and opens Adding fractions straight away: one tap for a judge instead of nine.
// It changes two things and nothing else. The visit starts clean and is not saved, so every take
// begins at the first screen. And the questions come out in the same order each time, so a take
// can be repeated. The engine, the seals and their secrets are the real ones.

const match = typeof location === 'undefined' ? null : /^#(demo|try)(?:=(en|es|fr|pt|ar))?$/.exec(location.hash);

export const DEMO = match !== null;
/** #try: the visit to Adding fractions opens at once, the first-time screens skipped. */
export const TRY = match?.[1] === 'try';
export const demoLang: Lang = (match?.[2] as Lang | undefined) ?? 'en';
/** The same questions on every take. Outside recording mode each visit draws its own. */
export const demoSeed: number | undefined = DEMO ? 20261218 : undefined;
