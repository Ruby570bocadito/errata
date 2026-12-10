// Content-quality report: how often each bug applies, how often it is really wrong, and how often
// each pair of bugs gives different answers. Run: npm run quality:report
// Writes benchmarks/content-quality.json. The same numbers are enforced by src/quality/invariants.test.ts.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { families } from '../src/packs/index';
import { qualityReport, THRESHOLDS } from '../src/quality/measure';

const report = qualityReport(families);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

for (const f of report.families) {
  console.log(`\n${f.id} (${f.pack}): ${f.problemsChecked}/${f.problemsGenerated} problems, ${f.distinctPrompts} distinct prompts, ${f.rules} rules`);
  for (const r of f.ruleStats) console.log(`  ${r.id.padEnd(44)} applies ${pct(r.appliesShare).padStart(6)}  wrong ${pct(r.wrongShare).padStart(6)}  (wrong when applies ${pct(r.wrongShareWhenApplies)})`);
  for (const p of f.pairs) {
    const flag = p.differShare === 0 ? '  NEVER APART' : p.differShare < THRESHOLDS.slowPairShare ? '  slow' : '';
    console.log(`  ${p.a} vs ${p.b}: differ on ${pct(p.differShare)}${flag}`);
  }
  for (const issue of f.issues) console.log(`  ISSUE ${issue}`);
}

const t = report.totals;
console.log(`\n${t.families} skills, ${t.rules} rules, ${t.problemsChecked} problems checked, ${t.pairs} pairs (${t.pairsNeverApart} never apart, ${t.pairsSlow} slow), ${t.issues} issues in ${t.familiesWithIssues} skills`);

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'benchmarks', 'content-quality.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
console.log(`→ ${out}`);
