import type { Lang } from '../i18n/tr';
import type { Exam } from '../engine/exam';
import type { StageId } from '../packs/curriculum';

// What Errata remembers, and where: only on this device, with no account.
// It keeps the outcome of each stop and the settings, never what was typed.

export type SkillStatus = 'patched' | 'alive' | 'clean' | 'unsure';

export interface SkillRecord {
  status: SkillStatus;
  /** The bug that was found, when there was one. */
  bugId: string | null;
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
  return { v: 2, onboarded: false, bet: null, settings: { lang, stage: 'secondary', calm: false, textSize: 1 }, skills: {}, exam: null };
}

/** Reads what is stored, whatever version wrote it. Exported for the tests. */
export function migrate(stored: unknown, lang: Lang): Progress {
  const fresh = emptyProgress(lang);
  if (!stored || typeof stored !== 'object') return fresh;
  const parsed = stored as { v?: number; onboarded?: boolean; bet?: BetOutcome | null; settings?: Partial<Settings>; skills?: Record<string, SkillRecord>; exam?: Exam | null };
  const exam = parsed.exam && /^\d{4}-\d{2}-\d{2}$/.test(parsed.exam.date ?? '') && Array.isArray(parsed.exam.skills) ? parsed.exam : null;
  if (parsed.v !== 1 && parsed.v !== 2) return fresh;
  return {
    v: 2,
    // Version 1 had a different start: its users keep everything and meet the new one once.
    onboarded: parsed.v === 2 ? parsed.onboarded ?? false : false,
    bet: parsed.v === 2 ? parsed.bet ?? null : null,
    settings: { ...fresh.settings, ...parsed.settings },
    skills: parsed.skills ?? {},
    exam: exam ? { date: exam.date, skills: exam.skills, uncovered: Array.isArray(exam.uncovered) ? exam.uncovered : [] } : null,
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
