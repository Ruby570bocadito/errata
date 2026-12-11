// Mistakes Errata was never shown.
//
// Every other benchmark here uses students who follow rules from Errata's own library, so they
// can only say "it finds what it already knows". This one uses mistakes written by someone who
// never saw that library (src/quality/blind-bugs.ts: its author saw only what a student sees,
// the same way the second answer key was made). For each of them it asks:
//   - is the same mistake already in the library, under any name?
//   - when a student who makes it sits down, what does Erra do?
// The students are still simulated. What is independent is the list of mistakes.
// Run: npm run bench:blind
import { mkdirSync, writeFileSync } from 'node:fs';
import { provenance } from './provenance';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAnswer } from '../src/engine/answers';
import { makeRng } from '../src/engine/rng';
import { MAX_SEARCHES, SkillSession } from '../src/engine/session';
import { synthesize } from '../src/engine/synth';
import type { Family, Problem, Rule } from '../src/engine/types';
import { families } from '../src/packs/index';
import { blindBugs, type BlindBug } from '../src/quality/blind-bugs';

const STUDENTS = 60; // per mistake and kind of student
const SEED = 20261212;
const SAME_AT = 0.9; // two procedures are "the same mistake" if they agree on this share of exercises

const rng = makeRng(SEED);

/** What the student writes, and whether the mistake arose in this exercise. */
const written = (family: Family, bug: BlindBug, p: Problem): { raw: string; arose: boolean } => {
  const wrong = bug.answer(p.prompt);
  return wrong === null ? { raw: family.correct(p).show, arose: false } : { raw: wrong, arose: true };
};
const keysOf = (family: Family, raw: string): string[] => parseAnswer(raw, family.answerKind);

/**
 * How a rule compares with a mistake, over the exercises where the mistake arises.
 * `covers`: the share of them on which the rule writes what the student writes.
 * `agrees`: the same, counting only the exercises the rule has something to say about. A rule
 * can be right every time it speaks and still speak about only one kind of exercise.
 */
function compare(family: Family, bug: BlindBug, rule: Rule, problems: Problem[]): { covers: number; agrees: number } {
  let arose = 0;
  let spoke = 0;
  let same = 0;
  for (const p of problems) {
    const mine = written(family, bug, p);
    if (!mine.arose) continue;
    arose++;
    const theirs = rule.apply(p);
    if (!theirs) continue;
    spoke++;
    if (keysOf(family, mine.raw).includes(theirs.key)) same++;
  }
  return { covers: arose ? same / arose : 0, agrees: spoke ? same / spoke : 0 };
}
const agreement = (family: Family, bug: BlindBug, rule: Rule, problems: Problem[]): number => compare(family, bug, rule, problems).covers;

// 'named it': a library bug that is this mistake. 'named part of it': a bug that writes what this
// student writes wherever it applies, but applies to only some of the exercises (the mistake is
// wider than the bug, or is two library bugs at once). 'worked it out': a rule Erra built itself,
// right wherever it applies. 'named another': a bug that this student contradicts.
type Verdict = 'named it' | 'named part of it' | 'worked it out' | 'named another' | 'no bug' | 'not sure';

function visit(family: Family, bug: BlindBug, share: number, twin: Rule | null, fresh: Problem[]): { verdict: Verdict; questions: number } {
  const session = new SkillSession(family, { seed: Math.floor(rng() * 2 ** 31) });
  let questions = 0;
  const play = () => {
    while (session.question && (session.phase === 'hunt' || session.phase === 'call') && questions < 24) {
      const p = session.question.problem;
      session.answer(rng() < share ? written(family, bug, p).raw : family.correct(p).show);
      questions++;
    }
  };
  play();
  // Stuck with answers no known bug explains: the app then looks for a rule of its own.
  for (let search = 0; search < MAX_SEARCHES && session.phase === 'unsure'; search++) {
    const examples = session.searchExamples();
    if (!examples) break;
    const found = synthesize(family, examples);
    if (!found.rule) {
      session.searchFailed(found.tried);
      break;
    }
    session.adoptRule(found.rule, found.tried);
    play();
  }
  if (session.phase === 'clean') return { verdict: 'no bug', questions };
  if (session.phase !== 'bug' || !session.bug) return { verdict: 'not sure', questions };
  // Erra named something, after a sealed prediction came true. Is it this student's mistake?
  const { covers, agrees } = compare(family, bug, session.bug, fresh);
  if (session.bug === session.customRule) return { verdict: agrees >= SAME_AT ? 'worked it out' : 'named another', questions };
  if (covers >= SAME_AT || session.bug === twin) return { verdict: 'named it', questions };
  return { verdict: agrees >= SAME_AT ? 'named part of it' : 'named another', questions };
}

interface Row { skill: string; mistake: string; describe: string; arises: number; inLibrary: string | null; agreement: number; always: Record<Verdict, number>; often: Record<Verdict, number> }
const none = (): Record<Verdict, number> => ({ 'named it': 0, 'named part of it': 0, 'worked it out': 0, 'named another': 0, 'no bug': 0, 'not sure': 0 });
const rows: Row[] = [];

for (const family of families) {
  const fresh = Array.from({ length: 400 }, () => family.generate(rng));
  for (const bug of blindBugs[family.id] ?? []) {
    const arises = fresh.filter((p) => written(family, bug, p).arose).length / fresh.length;
    // Not a single exercise of this app brings the mistake out: nothing to test.
    if (arises === 0) {
      rows.push({ skill: family.id, mistake: bug.name, describe: bug.describe, arises: 0, inLibrary: null, agreement: 0, always: none(), often: none() });
      continue;
    }
    const scored = family.rules.map((rule) => ({ rule, share: agreement(family, bug, rule, fresh) })).sort((a, b) => b.share - a.share)[0];
    const twin = scored && scored.share >= SAME_AT ? scored.rule : null;
    const row: Row = { skill: family.id, mistake: bug.name, describe: bug.describe, arises: Math.round(arises * 100), inLibrary: twin?.id ?? null, agreement: Math.round((scored?.share ?? 0) * 100), always: none(), often: none() };
    for (let i = 0; i < STUDENTS; i++) {
      row.always[visit(family, bug, 1, twin, fresh).verdict]++;
      row.often[visit(family, bug, 0.75, twin, fresh).verdict]++;
    }
    rows.push(row);
  }
}

const tested = rows.filter((row) => row.arises > 0);
const known = tested.filter((row) => row.inLibrary);
const unknown = tested.filter((row) => !row.inLibrary);
const VERDICTS: Verdict[] = ['named it', 'named part of it', 'worked it out', 'named another', 'no bug', 'not sure'];
const sum = (group: Row[], kind: 'always' | 'often'): Record<Verdict, number> => {
  const total = none();
  for (const row of group) for (const verdict of VERDICTS) total[verdict] += row[kind][verdict];
  return total;
};
const pct = (n: number, of: number): number => (of ? Math.round((n / of) * 1000) / 10 : 0);
const line = (group: Row[], kind: 'always' | 'often') => {
  const total = sum(group, kind);
  const visits = group.length * STUDENTS;
  return Object.fromEntries(VERDICTS.map((verdict) => [`${verdict} %`, pct(total[verdict], visits)]));
};

console.log(`Mistakes written without seeing the library: ${rows.length} in ${Object.keys(blindBugs).length} skills`);
console.log(`  never arise in this app's exercises: ${rows.length - tested.length}`);
console.log(`  already in the library, under another name: ${known.length} of ${tested.length} (${pct(known.length, tested.length)}%)`);
console.log(`  not in the library: ${unknown.length}`);
console.table({
  'in the library, student always makes it': line(known, 'always'),
  'in the library, 3 times in 4': line(known, 'often'),
  'not in the library, always': line(unknown, 'always'),
  'not in the library, 3 times in 4': line(unknown, 'often'),
});
console.log('\nNot in the library (best agreement with any library rule, then what Erra did with a student who always makes it):');
for (const row of unknown) console.log(`  ${row.skill.padEnd(24)} ${row.mistake.padEnd(34).slice(0, 34)} best ${String(row.agreement).padStart(3)}%  ${VERDICTS.filter((v) => row.always[v]).map((v) => `${v} ${row.always[v]}`).join(', ')}`);
const namedAnother = tested.filter((row) => row.always['named another'] > 0).sort((a, b) => b.always['named another'] - a.always['named another']);
console.log('\nWhere Erra named a different mistake:', namedAnother.map((row) => `${row.skill}/${row.mistake} ${row.always['named another']}`).join('; ') || 'nowhere');

const here = dirname(fileURLToPath(import.meta.url));
const date = new Date().toISOString().slice(0, 10);
const file = join(here, '..', 'benchmarks', `blind-${process.env.BLIND_TAG ?? date}.json`);
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify({
  date, ranOn: provenance(), seed: SEED, studentsPerMistakeAndKind: STUDENTS, sameMistakeAt: SAME_AT,
  mistakes: rows.length, tested: tested.length, inLibrary: known.length, notInLibrary: unknown.length,
  summary: { knownAlways: line(known, 'always'), knownOften: line(known, 'often'), unknownAlways: line(unknown, 'always'), unknownOften: line(unknown, 'often') },
  rows,
}, null, 2) + '\n');
console.log(`Saved: ${file}`);
