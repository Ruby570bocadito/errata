// What Errata remembers, and where: only on this device, with no account.
// It keeps the outcome of each skill, never what was typed.

export type SkillStatus = 'patched' | 'alive' | 'clean' | 'unsure';

export interface SkillRecord {
  status: SkillStatus;
  /** The bug that was found, when there was one. */
  bugId: string | null;
  /** Day of the last visit, as YYYY-MM-DD. */
  day: string;
}

export interface Progress {
  v: 1;
  seenIntro: boolean;
  skills: Record<string, SkillRecord>;
}

const KEY = 'errata-progress-v1';
const empty = (): Progress => ({ v: 1, seenIntro: false, skills: {} });

export function loadProgress(): Progress {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Progress | null;
    return parsed && parsed.v === 1 && parsed.skills ? parsed : empty();
  } catch {
    return empty();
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
