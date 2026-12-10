// Content-quality measurements shared by src/quality/invariants.test.ts and tools/quality-report.ts.
//
// Everything here is generic: it takes a Family and needs no per-skill code. It generates a fixed
// number of problems from a fixed seed and records, for every skill:
//   - problems that break (exceptions, empty or malformed answers, NaN/Infinity/undefined),
//   - worked solutions whose last line does not state the right answer,
//   - bug workings that do not end at the bug's answer,
//   - how often each bug applies and how often it is really wrong,
//   - how often each pair of bugs gives different answers (so the diagnoser can tell them apart).
// Every problem it reports carries a concrete counter-example (prompt, expected, got).

import { parseAnswer } from '../engine/answers';
import { makeRng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';

export const DEFAULT_PROBLEMS = 1000;
export const DEFAULT_SEED = 20261210;

/** Thresholds the invariants test enforces. The report prints the raw numbers. */
export const THRESHOLDS = {
  /**
   * Distinct prompts a generator must produce in 1,000 problems. The smallest existing skill,
   * speed-units (18·k km/h for k = 1..10), has exactly 10; 8 leaves a little room for a skill
   * that is just as small while still catching a generator stuck on one or two exercises.
   */
  minDistinctPrompts: 8,
  /** A bug must apply to at least this share of generated problems. */
  minApplyShare: 0.1,
  /** Where a bug applies, it must give a wrong answer on at least this share. */
  minWrongShareWhenApplies: 0.6,
  /** Pairs of bugs that differ on fewer problems than this are listed as slow to diagnose. */
  slowPairShare: 0.15,
  /** Prevalences of one skill's bugs add up to at most 1 (every existing skill sums to exactly 1). */
  maxPrevalenceSum: 1.0001,
} as const;

/** One concrete problem, as a person would see it. */
export interface Example {
  prompt: string;
  tpl: string;
  data: Problem['data'];
  expected?: string;
  got?: string;
  /** The line of text that was checked, when the issue is about text. */
  line?: string;
}

export interface Issue {
  family: string;
  rules: string[];
  check: string;
  message: string;
  example?: Example;
}

export interface RuleStats {
  id: string;
  /** Problems where apply() returned an answer. */
  applies: number;
  /** Of those, problems where the answer differs from the right one. */
  wrong: number;
  appliesShare: number;
  /** wrong / applies (0 when it never applies). */
  wrongShareWhenApplies: number;
  /** wrong / all problems. */
  wrongShare: number;
  /** A problem where the bug applies and gives the right answer, if there is one. */
  rightExample?: Example;
  /** A problem where the bug applies and is wrong, if there is one. */
  wrongExample?: Example;
}

export interface PairStats {
  a: string;
  b: string;
  /** Problems where the two bugs (a bug that does not apply answers correctly) give different keys. */
  differ: number;
  share: number;
  /** A problem where they differ, if any. */
  example?: Example & { a: string; b: string };
  /** A problem where they agree, if any. */
  sameExample?: Example & { answer: string };
}

export interface FamilyMeasure {
  id: string;
  pack: string;
  problems: number;
  /** Problems that generated and solved without throwing. */
  ok: number;
  distinctPrompts: number;
  rules: RuleStats[];
  pairs: PairStats[];
  /** Grouped by check: generation, solution, working, metadata. */
  issues: Issue[];
}

/** Same normalisation for every text comparison: typographic minus and dashes to "-", one space. */
export const normalise = (text: string): string => text.replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * True when `answer` appears in `line` as a whole token: "9" is not found inside "−9", "19",
 * "9/4" or "0.9", and "stop" is not found inside "stopped". Both sides are normalised first.
 */
export function statesAnswer(line: string, answer: string): boolean {
  const l = normalise(line).toLowerCase();
  const a = normalise(answer).toLowerCase();
  if (!a) return false;
  const re = new RegExp(`(?<![\\p{L}\\p{N}.,/-])${escapeRe(a)}(?![\\p{L}\\p{N}/]|[.,]\\p{N})`, 'u');
  return re.test(l);
}

/**
 * True when the answer is where the line ends up: after its last "=" or "→" when it has one.
 * "1.95 × 100 = 195" reaches 195 and does not reach 1.95, although 1.95 is written in it.
 */
export function reachesAnswer(line: string, answer: string): boolean {
  const cut = Math.max(line.lastIndexOf('='), line.lastIndexOf('→'));
  return statesAnswer(cut < 0 ? line : line.slice(cut + 1), answer);
}

const BAD_TEXT = /NaN|Infinity|undefined|\[object |\bnull\b/;

function wellFormed(out: unknown, kind: Family['answerKind']): string | null {
  if (!out || typeof out !== 'object') return `not an answer object: ${String(out)}`;
  const { key, show } = out as Out;
  if (typeof key !== 'string' || !key.trim()) return `empty key (${JSON.stringify(key)})`;
  if (typeof show !== 'string' || !show.trim()) return `empty show (${JSON.stringify(show)})`;
  if (BAD_TEXT.test(key) || BAD_TEXT.test(show)) return `key "${key}" / show "${show}" contains NaN, Infinity, undefined or null`;
  // What a person sees must read back as the same answer when typed.
  const readings = parseAnswer(show, kind);
  if (!readings.includes(key)) return `typing the shown answer "${show}" does not read back as key "${key}" (reads as ${JSON.stringify(readings)})`;
  return null;
}

const example = (p: Problem, extra: Partial<Example> = {}): Example => ({ prompt: p.prompt, tpl: p.tpl, data: p.data, ...extra });

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Shows a counter-example on one line, for failure messages. */
export function formatExample(e: Example | undefined): string {
  if (!e) return '';
  const parts = [`prompt "${e.prompt}"`, `tpl ${e.tpl}`, `data ${JSON.stringify(e.data)}`];
  if (e.expected !== undefined) parts.push(`expected "${e.expected}"`);
  if (e.got !== undefined) parts.push(`got "${e.got}"`);
  if (e.line !== undefined) parts.push(`line "${e.line}"`);
  return parts.join(', ');
}

export function formatIssue(issue: Issue): string {
  const who = issue.rules.length ? `${issue.family} [${issue.rules.join(' vs ')}]` : issue.family;
  const ex = issue.example ? ` | e.g. ${formatExample(issue.example)}` : '';
  return `${who}: ${issue.message}${ex}`;
}

/** Checks on names, ids and prevalences, which need no problems. */
export function checkMetadata(family: Family): Issue[] {
  const issues: Issue[] = [];
  const add = (message: string, rules: string[] = []) => issues.push({ family: family.id, rules, check: 'metadata', message });
  for (const field of ['id', 'title', 'instruction'] as const) {
    if (typeof family[field] !== 'string' || !family[field].trim()) add(`family ${field} is empty`);
  }
  if (!family.rules.length) add('has no rules');
  const seen = new Set<string>();
  for (const rule of family.rules) {
    if (seen.has(rule.id)) add(`duplicate rule id ${rule.id}`, [rule.id]);
    seen.add(rule.id);
    if (!rule.id.startsWith(`${family.id}/`) || rule.id.length <= family.id.length + 1) {
      add(`rule id must be "${family.id}/<name>"`, [rule.id]);
    }
    for (const field of ['name', 'plain', 'code', 'fix'] as const) {
      if (typeof rule[field] !== 'string' || !rule[field].trim()) add(`${field} is empty`, [rule.id]);
    }
    if (!(Number.isFinite(rule.prevalence) && rule.prevalence > 0 && rule.prevalence <= 1)) {
      add(`prevalence ${rule.prevalence} is not in (0, 1]`, [rule.id]);
    }
  }
  const sum = family.rules.reduce((s, r) => s + r.prevalence, 0);
  if (sum > THRESHOLDS.maxPrevalenceSum) add(`prevalences add up to ${sum.toFixed(4)}, more than 1`, family.rules.map((r) => r.id));
  return issues;
}

/** Generates `count` problems from `seed` and measures everything above. */
export function measureFamily(family: Family, count = DEFAULT_PROBLEMS, seed = DEFAULT_SEED): FamilyMeasure {
  const issues: Issue[] = [...checkMetadata(family)];
  const first = new Set<string>();
  /** Records only the first issue per (check, rules, message kind), so one defect is not reported 1,000 times. */
  const report = (check: string, rules: string[], message: string, ex?: Example, kind = message) => {
    const tag = `${check}|${rules.join(',')}|${kind}`;
    if (first.has(tag)) return;
    first.add(tag);
    issues.push({ family: family.id, rules, check, message, example: ex });
  };

  const rng = makeRng(seed);
  const prompts = new Set<string>();
  const rules = family.rules.map<RuleStats>((r) => ({ id: r.id, applies: 0, wrong: 0, appliesShare: 0, wrongShareWhenApplies: 0, wrongShare: 0 }));
  const n = family.rules.length;
  const pairs: PairStats[] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push({ a: family.rules[i].id, b: family.rules[j].id, differ: 0, share: 0 });
  let ok = 0;

  for (let k = 0; k < count; k++) {
    let p: Problem;
    try {
      p = family.generate(rng);
    } catch (e) {
      report('generation', [], `generate() threw: ${errorText(e)}`, undefined, 'generate-threw');
      continue;
    }
    if (!p || typeof p.prompt !== 'string' || !p.prompt.trim()) {
      report('generation', [], 'generate() returned an empty prompt', p ? example(p) : undefined, 'empty-prompt');
      continue;
    }
    if (p.family !== family.id) report('generation', [], `problem.family is "${p.family}", not "${family.id}"`, example(p), 'wrong-family');
    if (BAD_TEXT.test(p.prompt)) report('generation', [], 'prompt contains NaN, Infinity, undefined or null', example(p), 'bad-prompt');
    for (const [name, value] of Object.entries(p.data ?? {})) {
      if (typeof value === 'number' && !Number.isFinite(value)) report('generation', [], `data.${name} is ${value}`, example(p), `bad-data-${name}`);
    }
    prompts.add(p.prompt);

    let right: Out;
    try {
      right = family.correct(p);
    } catch (e) {
      report('generation', [], `correct() threw: ${errorText(e)}`, example(p), 'correct-threw');
      continue;
    }
    const bad = wellFormed(right, family.answerKind);
    if (bad) {
      report('generation', [], `correct() answer is malformed: ${bad}`, example(p, { got: right?.show }), 'correct-malformed');
      continue;
    }

    // The worked solution ends at the right answer.
    try {
      const steps = family.solve(p);
      const last = steps.at(-1);
      if (!steps.length || typeof last !== 'string') report('solution', [], 'solve() returned no steps', example(p, { expected: right.show }), 'no-steps');
      else {
        const badLine = steps.find((line) => typeof line !== 'string' || !line.trim() || BAD_TEXT.test(line));
        if (badLine !== undefined) report('solution', [], 'a solve() step is empty or contains NaN, Infinity, undefined or null', example(p, { line: String(badLine) }), 'bad-step');
        if (!statesAnswer(last, right.show)) {
          report('solution', [], 'the last line of solve() does not state the right answer', example(p, { expected: right.show, line: last }), 'last-line');
        }
      }
    } catch (e) {
      report('solution', [], `solve() threw: ${errorText(e)}`, example(p, { expected: right.show }), 'solve-threw');
    }

    // Each bug: its answer, its working, and how it compares with the right answer.
    const effective: string[] = [];
    const shown: string[] = [];
    family.rules.forEach((rule, i) => {
      let out: Out | null = null;
      try {
        out = rule.apply(p);
      } catch (e) {
        report('working', [rule.id], `apply() threw: ${errorText(e)}`, example(p, { expected: right.show }), 'apply-threw');
      }
      if (out) {
        const malformed = wellFormed(out, family.answerKind);
        if (malformed) report('working', [rule.id], `apply() answer is malformed: ${malformed}`, example(p, { expected: right.show, got: out.show }), 'apply-malformed');
        const stats = rules[i];
        stats.applies++;
        if (out.key !== right.key) {
          stats.wrong++;
          stats.wrongExample ??= example(p, { expected: right.show, got: out.show });
        } else {
          stats.rightExample ??= example(p, { expected: right.show, got: out.show });
        }
        try {
          const line = rule.working(p);
          if (typeof line !== 'string' || !reachesAnswer(line, out.show)) {
            report('working', [rule.id], `working() does not reach the bug's own answer "${out.show}" (from apply())`, example(p, { expected: right.show, got: out.show, line: String(line) }), 'working-answer');
          } else if (BAD_TEXT.test(line)) {
            report('working', [rule.id], 'working() contains NaN, Infinity, undefined or null', example(p, { line }), 'bad-working');
          }
        } catch (e) {
          report('working', [rule.id], `working() threw: ${errorText(e)}`, example(p, { expected: out.show }), 'working-threw');
        }
      }
      // A bug that says nothing about a problem answers it correctly, as in the diagnoser.
      effective.push((out ?? right).key);
      shown.push((out ?? right).show);
    });

    let pi = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++, pi++) {
        const pair = pairs[pi];
        if (effective[i] !== effective[j]) {
          pair.differ++;
          pair.example ??= { ...example(p, { expected: right.show }), a: shown[i], b: shown[j] };
        } else {
          pair.sameExample ??= { ...example(p, { expected: right.show }), answer: shown[i] };
        }
      }
    }
    ok++;
  }

  for (const r of rules) {
    r.appliesShare = ok ? r.applies / ok : 0;
    r.wrongShareWhenApplies = r.applies ? r.wrong / r.applies : 0;
    r.wrongShare = ok ? r.wrong / ok : 0;
  }
  for (const pair of pairs) pair.share = ok ? pair.differ / ok : 0;

  return { id: family.id, pack: family.pack, problems: count, ok, distinctPrompts: prompts.size, rules, pairs, issues };
}

/** The checks on how often bugs apply, are wrong, and can be told apart, as issues. */
export function behaviourIssues(m: FamilyMeasure): { bugsFail: Issue[]; pairsApart: Issue[]; identical: Issue[] } {
  const bugsFail: Issue[] = [];
  const pairsApart: Issue[] = [];
  const identical: Issue[] = [];
  const pct = (x: number) => `${(100 * x).toFixed(1)} %`;
  for (const r of m.rules) {
    if (r.appliesShare < THRESHOLDS.minApplyShare) {
      bugsFail.push({
        family: m.id, rules: [r.id], check: 'bug-applies',
        message: `applies to only ${pct(r.appliesShare)} of ${m.ok} problems (needs ≥ ${pct(THRESHOLDS.minApplyShare)}); make the generator produce problems this bug is about more often`,
        example: r.wrongExample ?? r.rightExample,
      });
    }
    if (r.applies && r.wrongShareWhenApplies < THRESHOLDS.minWrongShareWhenApplies) {
      bugsFail.push({
        family: m.id, rules: [r.id], check: 'bug-wrong',
        message: `gives the right answer on ${r.applies - r.wrong} of the ${r.applies} problems it applies to (wrong on only ${pct(r.wrongShareWhenApplies)}, needs ≥ ${pct(THRESHOLDS.minWrongShareWhenApplies)})`,
        example: r.rightExample,
      });
    }
    if (r.wrong === 0) {
      identical.push({
        family: m.id, rules: [r.id], check: 'equals-correct',
        message: `never gives a wrong answer in ${m.ok} problems: it is the correct procedure, not a bug`,
        example: r.rightExample,
      });
    }
  }
  for (const pair of m.pairs) {
    if (pair.differ === 0) {
      const msg = `give the same answer on all ${m.ok} problems, so no exercise can tell them apart`;
      const ex = pair.sameExample && { ...pair.sameExample, got: pair.sameExample.answer };
      pairsApart.push({ family: m.id, rules: [pair.a, pair.b], check: 'pair-apart', message: msg, example: ex });
      identical.push({ family: m.id, rules: [pair.a, pair.b], check: 'identical-rules', message: `are the same rule: they ${msg}`, example: ex });
    }
  }
  return { bugsFail, pairsApart, identical };
}

/** Pairs that differ on some problems, but on fewer than THRESHOLDS.slowPairShare of them. */
export function slowPairs(m: FamilyMeasure): PairStats[] {
  return m.pairs.filter((p) => p.differ > 0 && p.share < THRESHOLDS.slowPairShare);
}

const round = (x: number): number => Math.round(x * 10000) / 10000;

/** The JSON written by tools/quality-report.ts. */
export function qualityReport(list: Family[], count = DEFAULT_PROBLEMS, seed = DEFAULT_SEED) {
  const measures = list.map((f) => measureFamily(f, count, seed));
  const familiesOut = measures.map((m) => {
    const b = behaviourIssues(m);
    const issues = [...m.issues, ...b.bugsFail, ...b.pairsApart, ...b.identical];
    return {
      id: m.id,
      pack: m.pack,
      problemsChecked: m.ok,
      problemsGenerated: m.problems,
      distinctPrompts: m.distinctPrompts,
      rules: m.rules.length,
      ruleStats: m.rules.map((r) => ({ id: r.id, appliesShare: round(r.appliesShare), wrongShare: round(r.wrongShare), wrongShareWhenApplies: round(r.wrongShareWhenApplies) })),
      pairs: m.pairs.map((p) => ({ a: p.a, b: p.b, differShare: round(p.share) })),
      issues: issues.map(formatIssue),
    };
  });
  const allPairs = measures.flatMap((m) => m.pairs);
  const totals = {
    families: measures.length,
    rules: measures.reduce((s, m) => s + m.rules.length, 0),
    problemsChecked: measures.reduce((s, m) => s + m.ok, 0),
    pairs: allPairs.length,
    pairsNeverApart: allPairs.filter((p) => p.differ === 0).length,
    pairsSlow: allPairs.filter((p) => p.differ > 0 && p.share < THRESHOLDS.slowPairShare).length,
    familiesWithIssues: familiesOut.filter((f) => f.issues.length).length,
    issues: familiesOut.reduce((s, f) => s + f.issues.length, 0),
  };
  return { problemsPerFamily: count, seed, thresholds: THRESHOLDS, totals, families: familiesOut };
}
