// Content-quality gates. They run over every skill in src/packs/index.ts and need no per-skill code,
// so a new skill is checked the moment it is added to `families`.
//
// Every failure names the skill, the rule id(s) and one concrete problem (prompt, expected, got).
// Shared computation: src/quality/measure.ts (also used by `npm run quality:report`).

import { afterAll, describe, expect, it } from 'vitest';
import type { Issue } from './measure';
import { behaviourIssues, formatIssue, measureFamily, slowPairs, THRESHOLDS, type FamilyMeasure } from './measure';
import { families } from '../packs/index';

const cache = new Map<string, FamilyMeasure>();
const measure = (id: string): FamilyMeasure => {
  let m = cache.get(id);
  if (!m) {
    m = measureFamily(families.find((f) => f.id === id)!);
    cache.set(id, m);
  }
  return m;
};
const issuesOf = (m: FamilyMeasure, check: string): string[] => m.issues.filter((i) => i.check === check).map(formatIssue);
const show = (issues: Issue[]): string[] => issues.map(formatIssue);

describe('content quality: the library as a whole', () => {
  it('skill ids and rule ids are unique across every pack', () => {
    const familyIds = families.map((f) => f.id);
    expect(familyIds.filter((id, i) => familyIds.indexOf(id) !== i), 'duplicate skill ids').toEqual([]);
    const ruleIds = families.flatMap((f) => f.rules.map((r) => r.id));
    expect(ruleIds.filter((id, i) => ruleIds.indexOf(id) !== i), 'duplicate rule ids').toEqual([]);
  });
});

for (const family of families) {
  describe(`content quality: ${family.id}`, () => {
    it('1. generation is sound (no exception, non-empty prompt, well-formed finite answer, variety)', () => {
      const m = measure(family.id);
      expect(issuesOf(m, 'generation')).toEqual([]);
      expect(m.ok, `${family.id}: only ${m.ok} of ${m.problems} problems could be generated and answered`).toBe(m.problems);
      expect(
        m.distinctPrompts,
        `${family.id}: only ${m.distinctPrompts} distinct prompts in ${m.problems} problems (needs ≥ ${THRESHOLDS.minDistinctPrompts}); widen the generator`,
      ).toBeGreaterThanOrEqual(THRESHOLDS.minDistinctPrompts);
    });

    it('2. the last line of the worked solution states the right answer', () => {
      expect(issuesOf(measure(family.id), 'solution')).toEqual([]);
    });

    it("3. each bug's working ends at the bug's answer", () => {
      expect(issuesOf(measure(family.id), 'working')).toEqual([]);
    });

    it(`4. each bug applies to ≥ ${THRESHOLDS.minApplyShare * 100} % of problems and is wrong on ≥ ${THRESHOLDS.minWrongShareWhenApplies * 100} % of those`, () => {
      expect(show(behaviourIssues(measure(family.id)).bugsFail)).toEqual([]);
    });

    it('5. every pair of bugs can be told apart by some problem', () => {
      expect(show(behaviourIssues(measure(family.id)).pairsApart)).toEqual([]);
    });

    it('6. no two bugs are identical and no bug equals the correct procedure', () => {
      expect(show(behaviourIssues(measure(family.id)).identical)).toEqual([]);
    });

    it('7. metadata: ids prefixed and unique, prevalence in (0, 1] summing to ≤ 1, texts non-empty', () => {
      expect(issuesOf(measure(family.id), 'metadata')).toEqual([]);
    });
  });
}

afterAll(() => {
  // Pairs the diagnoser can tell apart only slowly: few exercises separate them.
  const rows = families.flatMap((f) =>
    slowPairs(measure(f.id)).map((p) => ({ skill: f.id, a: p.a, b: p.b, differOn: `${(100 * p.share).toFixed(1)} %` })),
  );
  if (rows.length) {
    console.log(`Pairs of bugs that differ on fewer than ${THRESHOLDS.slowPairShare * 100} % of problems (diagnosable only slowly):`);
    console.table(rows);
  }
});
