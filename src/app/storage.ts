import type { Lang } from '../i18n/tr';
import { LANGS } from '../i18n/ui';
import type { Exam } from '../engine/examPlan';
import type { StageId } from '../packs/curriculum';

// What Errata remembers, and where: only on this device, with no account.
// It keeps the outcome of each stop and the settings, never what was typed.

export type SkillStatus = 'patched' | 'alive' | 'clean' | 'unsure';

export interface SkillRecord {
  status: SkillStatus;
  /** The bug that was found, when there was one. */
  bugId: string | null;
  /** A rule of the student's own that Erra worked out (its code), when the bug was not in the library. */
  own?: string;
  /** Day of the last visit, as YYYY-MM-DD. */
  day: string;
}

export interface Settings {
  lang: Lang;
  stage: StageId;
  /** No movement and no confetti. */
  calm: boolean;
  /** 1 normal, 2 large, 3 larger. */
  textSize: 1 | 2 | 3;
  /** Short sounds for the seal, the envelope and a patched bug. */
  sound: boolean;
  /** More space between letters and lines, and a plainer typeface. */
  easy: boolean;
}

/**
 * What a visit leaves on record. A bug that was found is never forgotten: a later visit where it
 * no longer shows counts as having patched it, and a visit that could not tell changes nothing.
 */
export function remember(before: SkillRecord | undefined, status: SkillStatus, bugId: string | null, day: string, own?: string): SkillRecord {
  if (bugId === null && !own && before && (before.bugId || before.own)) {
    if (status === 'clean') return { status: 'patched', bugId: before.bugId, ...(before.own ? { own: before.own } : {}), day };
    if (status === 'unsure') return before;
  }
  return { status, bugId, ...(own ? { own } : {}), day };
}

/** How the bet of the first visit went: the student wrote what Erra had sealed, the right answer, or something else. */
export type BetOutcome = 'fell' | 'right' | 'other';

export interface Progress {
  v: 2;
  /** The first-time screens were completed. */
  onboarded: boolean;
  /** The result of the opening bet, so the path can start from it. */
  bet: BetOutcome | null;
  settings: Settings;
  skills: Record<string, SkillRecord>;
  /** The exam being prepared, if there is one: its day and what is on it, never the pasted text. */
  exam: Exam | null;
}

// The key keeps its first name so that nobody loses their progress when the format grows.
const KEY = 'errata-progress-v1';

export function emptyProgress(lang: Lang): Progress {
  return { v: 2, onboarded: false, bet: null, settings: { lang, stage: 'secondary', calm: false, textSize: 1, sound: true, easy: false }, skills: {}, exam: null };
}

const STATUSES: SkillStatus[] = ['patched', 'alive', 'clean', 'unsure'];
const BETS: BetOutcome[] = ['fell', 'right', 'other'];
const STAGES: StageId[] = ['primary', 'secondary', 'upper'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

/**
 * Reads what is stored, whatever version wrote it. Exported for the tests.
 * Nothing stored is trusted: every field is checked and anything of the wrong kind is replaced
 * by its default or left out, so a damaged or hand-edited entry can never reach a screen.
 */
export function migrate(stored: unknown, lang: Lang): Progress {
  const fresh = emptyProgress(lang);
  if (!isObject(stored) || (stored.v !== 1 && stored.v !== 2)) return fresh;
  const current = stored.v === 2;

  const given = isObject(stored.settings) ? stored.settings : {};
  const settings: Settings = {
    lang: LANGS.some((known) => known.id === given.lang) ? (given.lang as Lang) : fresh.settings.lang,
    stage: STAGES.includes(given.stage as StageId) ? (given.stage as StageId) : fresh.settings.stage,
    calm: given.calm === true,
    textSize: given.textSize === 2 || given.textSize === 3 ? given.textSize : 1,
    sound: given.sound !== false,
    easy: given.easy === true,
  };

  const skills: Record<string, SkillRecord> = {};
  for (const [id, record] of Object.entries(isObject(stored.skills) ? stored.skills : {})) {
    if (!isObject(record) || !STATUSES.includes(record.status as SkillStatus)) continue;
    skills[id] = {
      status: record.status as SkillStatus,
      bugId: typeof record.bugId === 'string' ? record.bugId : null,
      day: typeof record.day === 'string' && DAY.test(record.day) ? record.day : '1970-01-01',
      // A rule's code is short; anything else is not one.
      ...(typeof record.own === 'string' && record.own.length > 0 && record.own.length <= 200 && typeof record.bugId !== 'string' ? { own: record.own } : {}),
    };
  }

  const exam = isObject(stored.exam) && typeof stored.exam.date === 'string' && DAY.test(stored.exam.date) && strings(stored.exam.skills).length > 0
    ? { date: stored.exam.date, skills: strings(stored.exam.skills), uncovered: strings(stored.exam.uncovered) }
    : null;

  return {
    v: 2,
    // Version 1 had a different start: its users keep everything and meet the new one once.
    onboarded: current && stored.onboarded === true,
    bet: current && BETS.includes(stored.bet as BetOutcome) ? (stored.bet as BetOutcome) : null,
    settings,
    skills,
    exam,
  };
}

export function loadProgress(lang: Lang): Progress {
  try {
    return migrate(JSON.parse(localStorage.getItem(KEY) ?? 'null'), lang);
  } catch {
    return emptyProgress(lang);
  }
}
export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Storage can be blocked (private windows). The app still works for this visit.
  }
}

export function clearProgress(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
