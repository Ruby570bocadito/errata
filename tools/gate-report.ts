// Turns what volunteers sent back into the numbers of the viability gate.
// Run: npm run gate:report -- <file>
// The file can mix lines with codes (ERRATA1:…) and JSON reports copied from the "Informe" screen.
// Nothing personal is in there: only an optional age band and what was typed.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ruleById } from '../src/packs/index';
import { decodeSession, quizStats, replayQuiz, replayRole, type QuizSession, type RoleSession, type Session } from '../gate/replay';

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run gate:report -- <file with codes or JSON reports>');
  process.exit(1);
}

const sessions: Session[] = [];
const seen = new Set<string>();
const addSession = (session: Session) => {
  const id = JSON.stringify(session);
  if (!seen.has(id)) {
    seen.add(id);
    sessions.push(session);
  }
};
for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
  const text = line.trim();
  if (!text) continue;
  if (text.startsWith('[')) {
    try {
      for (const s of JSON.parse(text) as Session[]) if (s?.v === 1) addSession(s);
    } catch {
      console.warn('Could not read a JSON line, skipped.');
    }
    continue;
  }
  for (const code of text.match(/ERRATA1:[A-Za-z0-9_-]+/g) ?? []) {
    const session = decodeSession(code);
    if (session) addSession(session);
    else console.warn('Could not decode a code, skipped.');
  }
}

const quizzes = sessions.filter((s): s is QuizSession => s.t === 'quiz');
const roles = sessions.filter((s): s is RoleSession => s.t === 'role');
const pct = (a: number, b: number) => (b ? `${Math.round((1000 * a) / b) / 10}%` : 'n/a');

const perPerson = quizzes.map((s) => ({ age: s.age, ...quizStats(replayQuiz(s.a)) }));
const sum = (pickField: (p: (typeof perPerson)[number]) => number) => perPerson.reduce((total, p) => total + pickField(p), 0);
const quiz = {
  people: quizzes.length,
  answers: sum((p) => p.answered),
  wrong: sum((p) => p.wrong),
  dontKnow: sum((p) => p.skipped),
  exact: sum((p) => p.exact),
  wrongAfterOne: sum((p) => p.wrongAfterOne),
  exactAfterOne: sum((p) => p.exactAfterOne),
  baselineAfterOne: sum((p) => p.baselineAfterOne),
  sealedBug: sum((p) => p.sealedBug),
  sealedBugRight: sum((p) => p.sealedBugRight),
};

const roleRows = roles.map((s) => ({ family: s.f, rule: s.r, ...replayRole(s) }));
const role = { rounds: roles.length, identified: roleRows.filter((r) => r.identified).length };

console.log(`Quiz: ${quiz.people} people, ${quiz.answers} answers, ${quiz.wrong} wrong, ${quiz.dontKnow} "I don't know"`);
console.log(`  wrong answers sealed exactly: ${quiz.exact}/${quiz.wrong} (${pct(quiz.exact, quiz.wrong)})`);
console.log(`  after seeing ≥1 answer of that skill: ${quiz.exactAfterOne}/${quiz.wrongAfterOne} (${pct(quiz.exactAfterOne, quiz.wrongAfterOne)}); most-common-bug baseline: ${quiz.baselineAfterOne}/${quiz.wrongAfterOne} (${pct(quiz.baselineAfterOne, quiz.wrongAfterOne)})`);
console.log(`  when it sealed a wrong answer it was right: ${quiz.sealedBugRight}/${quiz.sealedBug} (${pct(quiz.sealedBugRight, quiz.sealedBug)})`);
for (const p of perPerson) console.log(`    age ${p.age}: wrong ${p.wrong}, sealed exactly ${p.exact}, don't know ${p.skipped}`);
console.log(`False-rule challenge: identified ${role.identified}/${role.rounds}`);
for (const r of roleRows) console.log(`    ${r.identified ? 'ok  ' : 'MISS'} ${r.rule}${r.identified ? '' : ` → guessed ${ruleById(r.guess)?.id ?? r.guess}`} (followed the rule in ${r.followed} answers)`);

const here = dirname(fileURLToPath(import.meta.url));
const outFile = join(here, '..', 'benchmarks', `people-${new Date().toISOString().slice(0, 10)}.json`);
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify({ date: new Date().toISOString().slice(0, 10), quiz, perPerson, role, roleRows }, null, 2));
console.log(`Saved: ${outFile}`);
