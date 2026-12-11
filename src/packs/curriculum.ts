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
  {
    id: 'primary',
    units: [
      { id: 'p-sums', title: 'Adding and subtracting', skills: ['add-carry', 'sub-borrow'] },
      { id: 'p-times', title: 'Multiplying and rounding', skills: ['mult-carry', 'round-whole'] },
      { id: 'p-decimals', title: 'Decimals', skills: ['dec-compare', 'dec-add'] },
      { id: 'p-fractions', title: 'Fractions', skills: ['frac-compare'] },
      { id: 'p-shapes', title: 'Shapes', skills: ['rect-measure'] },
    ],
  },
  {
    id: 'secondary',
    units: [
      { id: 'signs', title: 'Signs and order', skills: ['order-ops', 'int-sub-neg', 'int-mult', 'neg-sq'] },
      { id: 'fractions', title: 'Fractions', skills: ['frac-add', 'frac-sub', 'frac-mult', 'frac-div'] },
      { id: 'decimals', title: 'Decimals and percentages', skills: ['dec-mult', 'percent-change'] },
      { id: 'powers', title: 'Powers', skills: ['pow-basic', 'pow-product'] },
      { id: 'equations', title: 'Equations', skills: ['linear-eq', 'eq-brackets', 'eq-both-sides'] },
      { id: 'units', title: 'Units', skills: ['area-units', 'volume-units'] },
      { id: 'physics', title: 'Physics and chemistry', skills: ['speed-units', 'time-units', 'density'] },
      { id: 'english-past', title: 'English: the past simple', skills: ['eng-irregular-past', 'eng-doubling', 'eng-y-past'] },
      { id: 'english-endings', title: 'English: word endings', skills: ['eng-plural', 'eng-third-person', 'eng-comparative'] },
    ],
  },
  {
    id: 'upper',
    units: [
      { id: 'u-powers', title: 'Powers and logarithms', skills: ['exp-negative', 'log-basic', 'sci-notation'] },
      { id: 'u-algebra', title: 'Algebra and calculus', skills: ['binomial-square', 'derivative-power'] },
      { id: 'u-chemistry', title: 'Chemistry', skills: ['mole-calc'] },
      { id: 'u-english', title: 'English: grammar', skills: ['eng-second-conditional', 'eng-verb-patterns'] },
    ],
  },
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
