import { families } from '../packs/index';
import type { Progress } from './storage';

/**
 * What is stored may name a stop or a bug that this version does not have: an older version, a
 * later one, or a file somebody edited by hand. Those entries are left out, so that no screen
 * ever looks up something that is not there.
 */
export function knownOnly(progress: Progress): Progress {
  const rules = new Map(families.map((family) => [family.id, new Set(family.rules.map((rule) => rule.id))]));
  const skills: Progress['skills'] = {};
  for (const [id, record] of Object.entries(progress.skills)) {
    const own = rules.get(id);
    if (!own) continue;
    skills[id] = record.bugId !== null && !own.has(record.bugId) ? { ...record, status: 'unsure', bugId: null } : record;
  }
  const exam = progress.exam ? { ...progress.exam, skills: progress.exam.skills.filter((id) => rules.has(id)) } : null;
  return { ...progress, skills, exam: exam && exam.skills.length > 0 ? exam : null };
}
