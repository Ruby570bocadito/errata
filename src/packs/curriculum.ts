import type { Family } from '../engine/types';
import { familyById } from './index';

// The path: stages → units → stops. A stop is a micro-skill.
// New content only has to be listed here to appear on the path.

export type StageId = 'primary' | 'secondary' | 'upper';

export interface Unit {
  id: string;
  /** English title; translated like any other content phrase. */
  title: string;
  skills: string[];
}

export interface Stage {
  id: StageId;
  units: Unit[];
}

export const STAGES: Stage[] = [
  { id: 'primary', units: [] },
  {
    id: 'secondary',
    units: [
      { id: 'signs', title: 'Signs and order', skills: ['order-ops', 'int-sub-neg', 'int-mult', 'neg-sq'] },
      { id: 'fractions', title: 'Fractions', skills: ['frac-add'] },
      { id: 'powers', title: 'Powers', skills: ['pow-basic'] },
      { id: 'equations', title: 'Equations', skills: ['linear-eq'] },
      { id: 'units', title: 'Units', skills: ['area-units', 'speed-units'] },
      { id: 'english-past', title: 'English: the past simple', skills: ['eng-irregular-past', 'eng-doubling', 'eng-y-past'] },
    ],
  },
  { id: 'upper', units: [] },
];

export function stageById(id: StageId): Stage {
  return STAGES.find((s) => s.id === id) ?? STAGES[1];
}

export function stageSkills(id: StageId): Family[] {
  return stageById(id).units.flatMap((u) => u.skills.map(familyById));
}

/** Every skill must sit on the path exactly once. */
export function unplacedSkills(all: Family[]): string[] {
  const placed = new Set(STAGES.flatMap((s) => s.units.flatMap((u) => u.skills)));
  return all.map((f) => f.id).filter((id) => !placed.has(id));
}
