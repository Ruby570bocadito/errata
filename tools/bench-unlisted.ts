// How often does the search work out a rule that is NOT in the library? Run: npm run bench:unlisted
//
// Each invented rule is followed exactly on three questions (what "Fool Erra" asks for). The search
// proposes a rule; it counts as worked out only if it then answers six unseen questions exactly
// like the invented rule. If the first proposal fails its sealed prediction, one more search is
// allowed with that fourth answer, as in the app.
//
// These rules were written by us, so this is not a field result. It shows what the search can and
// cannot reach, including rules we expect it to miss.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { q, keyOf, type Q } from '../src/engine/rational';
import { makeRng } from '../src/engine/rng';
import { synthesize, type SynthExample } from '../src/engine/synth';
import type { Problem } from '../src/engine/types';
import { familyById } from '../src/packs/index';

type Data = Record<string, number> & Record<string, string | number>;
interface Invented {
  family: string;
  tpl?: string;
  name: string;
  /** Why we expect it to be out of reach, when we do. */
  outOfReach?: string;
  answer: (d: Data) => Q | string;
}

const RULES: Invented[] = [
  { family: 'frac-add', name: 'multiply tops and multiply bottoms', answer: (d) => q(d.a * d.c, d.b * d.d) },
  { family: 'frac-add', name: 'cross-multiply, as in a division', answer: (d) => q(d.a * d.d, d.b * d.c) },
  { family: 'frac-add', name: 'add the tops, keep the first bottom', answer: (d) => q(d.a + d.c, d.b) },
  { family: 'frac-add', name: 'add each fraction’s own numbers', answer: (d) => q(d.a + d.b, d.c + d.d) },
  { family: 'frac-add', name: 'cross-add over the sum of bottoms', outOfReach: 'uses six numbers', answer: (d) => q(d.a * d.d + d.c * d.b, d.b + d.d) },
  { family: 'order-ops', tpl: 'add-mul', name: 'multiply the first two, then add', answer: (d) => q(d.a * d.b + d.c) },
  { family: 'order-ops', tpl: 'add-mul', name: 'add everything', answer: (d) => q(d.a + d.b + d.c) },
  { family: 'neg-sq', tpl: 'neg', name: 'triple and keep the minus', answer: (d) => q(-3 * d.a) },
  { family: 'pow-basic', tpl: 'pow', name: 'add base and exponent', answer: (d) => q(d.a + d.e) },
  { family: 'int-sub-neg', name: 'multiply the two numbers', answer: (d) => q(d.a * d.b) },
  { family: 'int-mult', tpl: 'neg-neg', name: 'add and make it negative', answer: (d) => q(-(d.a + d.b)) },
  { family: 'linear-eq', tpl: 'plus', name: 'multiply instead of dividing', answer: (d) => q((d.c - d.b) * d.a) },
  { family: 'linear-eq', tpl: 'plus', name: 'subtract the product', answer: (d) => q(d.c - d.a * d.b) },
  { family: 'area-units', name: 'length factor times ten', answer: (d) => q(d.v * (d.linear as number) * 10) },
  { family: 'area-units', name: 'add the factor', answer: (d) => q(d.v + (d.linear as number)) },
  { family: 'speed-units', name: 'divide by ten', answer: (d) => q(d.v, 10) },
  { family: 'speed-units', name: 'minutes and metres mixed up', answer: (d) => q(d.v * 60, 1000) },
  { family: 'speed-units', name: 'divide by 3.6 and round down', outOfReach: 'rounding is not in the search', answer: (d) => q(Math.floor((d.v * 5) / 18 - 0.5)) },
  { family: 'eng-irregular-past', name: 'add -en', answer: (d) => `${d.base}en` },
  { family: 'eng-irregular-past', name: 'irregular form plus -s', answer: (d) => `${d.past}s` },
  { family: 'eng-irregular-past', name: 'drop the last letter, add -ed', answer: (d) => `${String(d.base).slice(0, -1)}ed` },
  { family: 'eng-irregular-past', name: 'write it backwards', outOfReach: 'not a stem plus an ending', answer: (d) => String(d.base).split('').reverse().join('') },
];

const SEEDS = [1, 2, 3, 4, 5];
const keyFor = (value: Q | string): string => (typeof value === 'string' ? value : keyOf(value));

const rows = RULES.map((invented) => {
  const family = familyById(invented.family);
  let first = 0; // worked out with three answers
  let second = 0; // worked out after one failed prediction
  let wrong = 0; // proposed a rule that does not generalise, even after the second search
  let none = 0; // said "I can't"
  let tried = 0;
  let code = '';
  for (const seed of SEEDS) {
    const rng = makeRng(seed * 131);
    const problems: Problem[] = [];
    let kind: string | null = invented.tpl ?? null;
    for (let guard = 0; guard < 5000 && problems.length < 10; guard++) {
      const p = family.generate(rng);
      kind ??= p.tpl;
      if (p.tpl === kind && !problems.some((x) => x.prompt === p.prompt)) problems.push(p);
    }
    const say = (p: Problem) => keyFor(invented.answer(p.data as Data));
    const example = (p: Problem): SynthExample => ({ problem: p, key: say(p) });
    const unseen = problems.slice(4);
    const holds = (rule: NonNullable<ReturnType<typeof synthesize>['rule']>) => unseen.every((p) => rule.apply(p)?.key === say(p));

    const a = synthesize(family, problems.slice(0, 3).map(example));
    tried += a.tried;
    if (a.rule && a.rule.apply(problems[3])?.key === say(problems[3]) && holds(a.rule)) {
      first++;
      code = a.rule.code;
      continue;
    }
    // The sealed prediction on the fourth question fails (or there was no rule): search once more.
    const b = synthesize(family, problems.slice(0, 4).map(example));
    tried += b.tried;
    if (b.rule && holds(b.rule)) {
      second++;
      code = b.rule.code;
    } else if (b.rule) wrong++;
    else none++;
  }
  return { family: invented.family, rule: invented.name, outOfReach: invented.outOfReach ?? null, first, second, wrong, none, code, meanTried: Math.round(tried / SEEDS.length) };
});

const reachable = rows.filter((r) => !r.outOfReach);
const total = (list: typeof rows, pickField: (r: (typeof rows)[number]) => number) => list.reduce((s, r) => s + pickField(r), 0);
const summary = {
  date: new Date().toISOString().slice(0, 10),
  runsPerRule: SEEDS.length,
  rules: rows.length,
  expectedReachable: {
    rules: reachable.length,
    runs: reachable.length * SEEDS.length,
    workedOutAtOnce: total(reachable, (r) => r.first),
    workedOutOnSecondSearch: total(reachable, (r) => r.second),
    wrongRule: total(reachable, (r) => r.wrong),
    saidNo: total(reachable, (r) => r.none),
  },
  expectedOutOfReach: {
    rules: rows.length - reachable.length,
    runs: (rows.length - reachable.length) * SEEDS.length,
    saidNo: total(rows.filter((r) => r.outOfReach), (r) => r.none),
    wrongRule: total(rows.filter((r) => r.outOfReach), (r) => r.wrong),
    workedOut: total(rows.filter((r) => r.outOfReach), (r) => r.first + r.second),
  },
  rows,
};

const here = dirname(fileURLToPath(import.meta.url));
const outFile = join(here, '..', 'benchmarks', `unlisted-rules-${summary.date}.json`);
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify(summary, null, 2));

console.log('at once | 2nd search | wrong rule | said no | rule (found as)');
for (const r of rows) {
  console.log(`${String(r.first).padStart(7)} | ${String(r.second).padStart(10)} | ${String(r.wrong).padStart(10)} | ${String(r.none).padStart(7)} | ${r.family}: ${r.rule}${r.code ? `  →  ${r.code}` : ''}${r.outOfReach ? `  [expected miss: ${r.outOfReach}]` : ''}`);
}
console.log('\nRules we expected it to reach:', JSON.stringify(summary.expectedReachable));
console.log('Rules we expected it to miss: ', JSON.stringify(summary.expectedOutOfReach));
console.log(`Saved: ${outFile}`);
