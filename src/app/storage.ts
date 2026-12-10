import type { Lang } from '../i18n/tr';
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

export interface Progress {
  v: 1;
  /** The first-time screens were completed. */
  onboarded: boolean;
  settings: Settings;
  skills: Record<string, SkillRecord>;
}

const KEY = 'errata-progress-v1';

export function emptyProgress(lang: Lang): Progress {
  return { v: 1, onboarded: false, settings: { lang, stage: 'secondary', calm: false, textSize: 1 }, skills: {} };
}

export function loadProgress(lang: Lang): Progress {
  const fresh = emptyProgress(lang);
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Progress> | null;
    if (!parsed || parsed.v !== 1) return fresh;
    return {
      v: 1,
      onboarded: parsed.onboarded ?? false,
      settings: { ...fresh.settings, ...parsed.settings },
      skills: parsed.skills ?? {},
    };
  } catch {
    return fresh;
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
