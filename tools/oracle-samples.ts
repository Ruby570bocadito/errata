// Writes what a student sees of every skill (title, instruction and a few exercises, never the
// answers). The independent solver in src/quality/oracle.ts is written from this file alone.
import { writeFileSync } from 'node:fs';
import { makeRng } from '../src/engine/rng';
import { families } from '../src/packs/index';

const out = families.map((family) => {
  const rng = makeRng(20261210);
  const prompts = new Set<string>();
  for (let i = 0; i < 400 && prompts.size < 14; i++) prompts.add(family.generate(rng).prompt);
  return { id: family.id, title: family.title, instruction: family.instruction, answerKind: family.answerKind, prompts: [...prompts] };
});
writeFileSync('quality/samples.json', JSON.stringify(out, null, 2) + '\n');
console.log(`${out.length} skills written to quality/samples.json`);
