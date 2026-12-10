// Lists every content phrase that needs translating. Run: npm run i18n:extract
// It reads the fixed phrases of each skill and bug, and runs the worked steps on sample exercises
// to catch the phrases that are built with values. The result is the list translators work from,
// and the report says how complete each language is.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRng } from '../src/engine/rng';
import { synthesize } from '../src/engine/synth';
import { recordPhrases, stopRecording, tx } from '../src/i18n/tr';
import { STAGES } from '../src/packs/curriculum';
import { families } from '../src/packs/index';

const phrases = recordPhrases();
for (const stage of STAGES) for (const unit of stage.units) tx(unit.title);
for (const family of families) {
  tx(family.title);
  tx(family.instruction);
  const rng = makeRng(7);
  const problems = Array.from({ length: 80 }, () => family.generate(rng));
  for (const p of problems) family.solve(p);
  for (const rule of family.rules) {
    tx(rule.name);
    tx(rule.plain);
    tx(rule.fix);
    for (const p of problems) if (rule.apply(p)) rule.working(p);
  }
  // The phrases of a rule worked out on the spot.
  const sample = problems.slice(0, 3).map((problem) => ({ problem, key: (family.rules[0].apply(problem) ?? family.correct(problem)).key }));
  const found = synthesize(family, sample).rule;
  if (found) {
    void found.plain;
    void found.fix;
    tx(found.name);
  }
}
stopRecording();

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..', 'src', 'i18n');
const keys = [...phrases].sort();
writeFileSync(join(dir, 'content.keys.json'), `${JSON.stringify(keys, null, 2)}\n`);
console.log(`${keys.length} phrases in ${families.length} skills → src/i18n/content.keys.json`);
for (const lang of ['es', 'ar', 'fr', 'it']) {
  const file = join(dir, `content.${lang}.json`);
  if (!existsSync(file)) {
    console.log(`  ${lang}: no catalog yet`);
    continue;
  }
  const catalog = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
  const missing = keys.filter((k) => !catalog[k]);
  const stale = Object.keys(catalog).filter((k) => !phrases.has(k));
  console.log(`  ${lang}: ${keys.length - missing.length}/${keys.length} translated${missing.length ? `, missing ${missing.length}` : ''}${stale.length ? `, ${stale.length} no longer used` : ''}`);
  for (const k of missing.slice(0, 5)) console.log(`      missing: ${k}`);
}
