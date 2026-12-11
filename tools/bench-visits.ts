// Whole visits, played by simulated students who are harder than the ones in benchmark.ts:
// they slip, they follow their bug only some of the time, or they have no bug at all.
// It answers the question a student would ask: when Erra says "this is your bug", is it?
// Run: npm run bench:visits
import { mkdirSync, writeFileSync } from 'node:fs';
import { provenance } from './provenance';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRng, type Rng } from '../src/engine/rng';
import { SkillSession } from '../src/engine/session';
import type { Family, Problem, Rule } from '../src/engine/types';
import { families } from '../src/packs/index';

const STUDENTS = 200; // per skill and kind of student
const SEED = 20261211;

/** A wrong answer that is nobody's rule: the right one with its last digit or letter changed. */
function slip(family: Family, p: Problem, rng: Rng): string {
  const right = family.correct(p).show;
  if (family.answerKind === 'text') return right.length > 2 ? right.slice(0, -1) + (right.endsWith('s') ? 'z' : 's') : `${right}s`;
  const last = right[right.length - 1];
  const digit = /\d/.test(last) ? String((Number(last) + 1 + Math.floor(rng() * 8)) % 10) : '7';
  return right.slice(0, -1) + digit;
}

interface Student {
  kind: string;
  /** What this student writes for a problem. */
  answer(p: Problem): string;
  /** The bugs this student really has. */
  bugs: string[];
}

function student(kind: string, family: Family, rng: Rng): Student {
  const right = (p: Problem): string => family.correct(p).show;
  const pick = (): Rule => {
    let roll = rng();
    for (const rule of family.rules) {
      roll -= rule.prevalence;
      if (roll <= 0) return rule;
    }
    return family.rules[family.rules.length - 1];
  };
  const withRule = (rule: Rule, p: Problem): string => rule.apply(p)?.show ?? right(p);
  if (kind === 'knows it, slips 15%') return { kind, bugs: [], answer: (p) => (rng() < 0.15 ? slip(family, p, rng) : right(p)) };
  if (kind === 'knows it, slips 30%') return { kind, bugs: [], answer: (p) => (rng() < 0.3 ? slip(family, p, rng) : right(p)) };
  if (kind === 'one slip that looks like a bug') {
    // Right every time, except the first question, where they write what a bug would.
    const rule = pick();
    let first = true;
    return { kind, bugs: [], answer: (p) => { const out = first ? withRule(rule, p) : right(p); first = false; return out; } };
  }
  if (kind === 'bug, always') {
    const rule = pick();
    return { kind, bugs: [rule.id], answer: (p) => withRule(rule, p) };
  }
  if (kind === 'bug, 3 times in 4') {
    const rule = pick();
    return { kind, bugs: [rule.id], answer: (p) => (rng() < 0.75 ? withRule(rule, p) : right(p)) };
  }
  if (kind === 'bug, half the time') {
    const rule = pick();
    return { kind, bugs: [rule.id], answer: (p) => (rng() < 0.5 ? withRule(rule, p) : right(p)) };
  }
  // Two bugs at once: one or the other, question by question.
  const a = pick();
  let b = pick();
  for (let i = 0; i < 20 && b === a; i++) b = pick();
  return { kind, bugs: [...new Set([a.id, b.id])], answer: (p) => withRule(rng() < 0.6 ? a : b, p) };
}

const KINDS = ['knows it, slips 15%', 'knows it, slips 30%', 'one slip that looks like a bug', 'bug, always', 'bug, 3 times in 4', 'bug, half the time', 'two bugs at once'];

interface Tally { visits: number; named: number; namedRight: number; namedWrong: number; clean: number; unsure: number; questions: number }
const empty = (): Tally => ({ visits: 0, named: 0, namedRight: 0, namedWrong: 0, clean: 0, unsure: 0, questions: 0 });

const rng = makeRng(SEED);
const byKind: Record<string, Tally> = Object.fromEntries(KINDS.map((kind) => [kind, empty()]));
const wrongByFamily: Record<string, number> = {};

for (const family of families) {
  for (const kind of KINDS) {
    for (let i = 0; i < STUDENTS; i++) {
      const who = student(kind, family, rng);
      const visit = new SkillSession(family, { seed: Math.floor(rng() * 2 ** 31) });
      let asked = 0;
      // Play until Erra names a bug or gives its verdict. The teaching and the re-test are not part of this.
      while (visit.question && (visit.phase === 'hunt' || visit.phase === 'call') && asked < 20) {
        visit.answer(who.answer(visit.question.problem));
        asked++;
      }
      const tally = byKind[kind];
      tally.visits++;
      tally.questions += asked;
      if (visit.phase === 'bug') {
        tally.named++;
        if (who.bugs.includes(visit.bugId ?? '')) tally.namedRight++;
        else {
          tally.namedWrong++;
          wrongByFamily[family.id] = (wrongByFamily[family.id] ?? 0) + 1;
        }
      } else if (visit.phase === 'clean') tally.clean++;
      else tally.unsure++;
    }
  }
}

const pct = (n: number, of: number): number => (of ? Math.round((n / of) * 1000) / 10 : 0);
const rows = KINDS.map((kind) => {
  const t = byKind[kind];
  return {
    student: kind,
    'named a bug %': pct(t.named, t.visits),
    'the right one %': pct(t.namedRight, t.visits),
    'a wrong one %': pct(t.namedWrong, t.visits),
    '"no bug" %': pct(t.clean, t.visits),
    '"not sure" %': pct(t.unsure, t.visits),
    'questions': Math.round((t.questions / t.visits) * 10) / 10,
  };
});
console.log(`Whole visits: ${families.length} skills, ${STUDENTS} students of each kind per skill`);
console.table(rows);
const worst = Object.entries(wrongByFamily).sort((a, b) => b[1] - a[1]).slice(0, 8);
console.log('Skills where a wrong bug was named most often:', worst.map(([id, n]) => `${id} ${n}`).join(', ') || 'none');

const here = dirname(fileURLToPath(import.meta.url));
const date = new Date().toISOString().slice(0, 10);
const file = join(here, '..', 'benchmarks', `visits-${date}.json`);
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify({ date, ranOn: provenance(), seed: SEED, skills: families.length, studentsPerSkillAndKind: STUDENTS, rows, wrongByFamily }, null, 2) + '\n');
console.log(`Saved: ${file}`);
