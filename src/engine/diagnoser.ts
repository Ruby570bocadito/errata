import type { Family, Out, Problem, Rule } from './types';

// The diagnoser keeps a belief over what is going on in one micro-skill:
//   "correct"  the student knows the procedure,
//   a rule id  the student applies that buggy rule,
//   "unknown"  the student has some bug that is not in the library.
// Every answer updates the belief (Bayes). Before each answer it can state which exact answer it
// expects, and it only commits ("seals") when that expectation is strong enough.

export interface Params {
  /** Chance that any student writes something unexpected (a slip, a typo). */
  eps: number;
  /** Chance that a student with a bug still answers correctly this time. */
  delta: number;
  /** Rough number of plausible wrong answers a slip can land on. */
  wrongSpace: number;
  /** Chance that a student with an unknown bug answers correctly. */
  unknownCorrect: number;
  /** Rough number of wrong answers an unknown bug can produce. Small: bugs are systematic. */
  unknownSpace: number;
  priorCorrect: number;
  priorUnknown: number;
  /** Minimum probability of the expected answer to seal a prediction. */
  sealAt: number;
}

export const DEFAULT_PARAMS: Params = {
  eps: 0.08,
  delta: 0.12,
  wrongSpace: 25,
  unknownCorrect: 0.35,
  unknownSpace: 6,
  priorCorrect: 0.5,
  priorUnknown: 0.1,
  sealAt: 0.5,
};

export const CORRECT = 'correct';
export const UNKNOWN = 'unknown';
/** Stands for "any answer nobody expected" when enumerating what could happen next. */
const OTHER = '\u0000other';

export interface Prediction {
  /** The single most likely answer. */
  answer: Out;
  /** Its probability under the current belief. */
  prob: number;
  /**
   * "bug": expects a specific wrong answer and commits to it.
   * "correct": expects the right answer and commits to it.
   * "unsure": not confident enough to commit; `answer` is only the best guess.
   */
  kind: 'bug' | 'correct' | 'unsure';
  /** The rule behind a wrong-answer expectation, when there is one. */
  ruleId?: string;
}

export interface Observation {
  problem: Problem;
  /** Key the answer was recorded under. */
  key: string;
  /** Hypotheses that predicted exactly this answer. */
  explainedBy: string[];
}

export class Diagnoser {
  readonly family: Family;
  readonly params: Params;
  readonly rules: Rule[];
  readonly hypotheses: string[];
  private logBelief: number[];
  readonly history: Observation[] = [];

  constructor(family: Family, options: { params?: Partial<Params>; excludeRules?: string[] } = {}) {
    this.family = family;
    this.params = { ...DEFAULT_PARAMS, ...options.params };
    const excluded = new Set(options.excludeRules ?? []);
    this.rules = family.rules.filter((r) => !excluded.has(r.id));
    this.hypotheses = [CORRECT, UNKNOWN, ...this.rules.map((r) => r.id)];

    const totalPrevalence = this.rules.reduce((s, r) => s + r.prevalence, 0) || 1;
    const forRules = 1 - this.params.priorCorrect - this.params.priorUnknown;
    this.logBelief = this.hypotheses.map((h) => {
      if (h === CORRECT) return Math.log(this.params.priorCorrect);
      if (h === UNKNOWN) return Math.log(this.params.priorUnknown);
      const rule = this.rules.find((r) => r.id === h)!;
      return Math.log((forRules * rule.prevalence) / totalPrevalence);
    });
  }

  /** What each hypothesis expects for this problem. A rule that does not apply expects the right answer. */
  private expected(problem: Problem): { correct: Out; byHypothesis: Map<string, Out> } {
    const correct = this.family.correct(problem);
    const byHypothesis = new Map<string, Out>([[CORRECT, correct]]);
    for (const rule of this.rules) byHypothesis.set(rule.id, rule.apply(problem) ?? correct);
    return { correct, byHypothesis };
  }

  /** Probability of seeing the answer `key` if hypothesis `h` were true. */
  private likelihood(h: string, key: string, correctKey: string, expectedKey: string | undefined, named: number): number {
    const { eps, delta, wrongSpace, unknownCorrect, unknownSpace } = this.params;
    if (h === UNKNOWN) {
      if (key === correctKey) return unknownCorrect;
      const each = (1 - unknownCorrect) / unknownSpace;
      return key === OTHER ? Math.max(1 - unknownCorrect - each * named, each) : each;
    }
    const slipEach = eps / wrongSpace;
    const slipOther = Math.max(eps - slipEach * named, slipEach);
    if (h === CORRECT || expectedKey === correctKey) {
      if (key === correctKey) return 1 - eps;
      return key === OTHER ? slipOther : slipEach;
    }
    if (key === expectedKey) return 1 - eps - delta;
    if (key === correctKey) return delta;
    return key === OTHER ? slipOther : slipEach;
  }

  posterior(): Record<string, number> {
    const max = Math.max(...this.logBelief);
    const weights = this.logBelief.map((l) => Math.exp(l - max));
    const total = weights.reduce((s, w) => s + w, 0);
    return Object.fromEntries(this.hypotheses.map((h, i) => [h, weights[i] / total]));
  }

  /** The most believed hypothesis. */
  top(): { id: string; prob: number } {
    const post = this.posterior();
    return Object.entries(post).reduce((best, [id, prob]) => (prob > best.prob ? { id, prob } : best), { id: CORRECT, prob: 0 });
  }

  /**
   * Records an answer. `readings` are the possible keys of what the student typed (see parseAnswer);
   * the one that matches an expected answer wins, otherwise the first.
   */
  observe(problem: Problem, readings: string[]): Observation {
    const { correct, byHypothesis } = this.expected(problem);
    const expectedKeys = new Set([...byHypothesis.values()].map((o) => o.key));
    const key = readings.find((r) => expectedKeys.has(r)) ?? readings[0] ?? OTHER;
    const named = new Set([...expectedKeys].filter((k) => k !== correct.key)).size;

    this.logBelief = this.hypotheses.map((h, i) => {
      const like = this.likelihood(h, expectedKeys.has(key) ? key : OTHER, correct.key, byHypothesis.get(h)?.key, named);
      return this.logBelief[i] + Math.log(Math.max(like, 1e-12));
    });

    const explainedBy = this.hypotheses.filter((h) => byHypothesis.get(h)?.key === key);
    const observation = { problem, key, explainedBy };
    this.history.push(observation);
    return observation;
  }

  /** The answer the diagnoser expects for this problem, before the student answers. */
  predict(problem: Problem): Prediction {
    const { eps, delta, unknownCorrect, sealAt } = this.params;
    const { correct, byHypothesis } = this.expected(problem);
    const post = this.posterior();
    const mass = new Map<string, { out: Out; prob: number; rule?: { id: string; prob: number } }>();
    const addMass = (out: Out, prob: number, ruleId?: string) => {
      const entry = mass.get(out.key) ?? { out, prob: 0 };
      entry.prob += prob;
      if (ruleId && (!entry.rule || prob > entry.rule.prob)) entry.rule = { id: ruleId, prob };
      mass.set(out.key, entry);
    };

    for (const h of this.hypotheses) {
      const w = post[h];
      if (h === UNKNOWN) {
        addMass(correct, w * unknownCorrect);
        continue;
      }
      const out = byHypothesis.get(h)!;
      if (h === CORRECT || out.key === correct.key) {
        addMass(correct, w * (1 - eps));
      } else {
        addMass(out, w * (1 - eps - delta), h);
        addMass(correct, w * delta);
      }
    }

    let best = { out: correct, prob: -1 } as { out: Out; prob: number; rule?: { id: string; prob: number } };
    for (const entry of mass.values()) if (entry.prob > best.prob) best = entry;

    const isCorrect = best.out.key === correct.key;
    const kind = best.prob < sealAt ? 'unsure' : isCorrect ? 'correct' : 'bug';
    return { answer: best.out, prob: best.prob, kind, ruleId: isCorrect ? undefined : best.rule?.id };
  }

  /** How much asking this problem is expected to sharpen the belief (in bits). */
  expectedGain(problem: Problem): number {
    const { correct, byHypothesis } = this.expected(problem);
    const keys = new Set([...byHypothesis.values()].map((o) => o.key));
    const named = [...keys].filter((k) => k !== correct.key).length;
    const post = this.posterior();
    const entropy = (ps: number[]) => -ps.reduce((s, p) => (p > 0 ? s + p * Math.log2(p) : s), 0);
    const before = entropy(Object.values(post));

    let after = 0;
    for (const key of [...keys, OTHER]) {
      const joint = this.hypotheses.map((h) => post[h] * this.likelihood(h, key, correct.key, byHypothesis.get(h)?.key, named));
      const pKey = joint.reduce((s, j) => s + j, 0);
      if (pKey <= 0) continue;
      after += pKey * entropy(joint.map((j) => j / pKey));
    }
    return before - after;
  }

  /** The candidate problem that best tells the remaining hypotheses apart. */
  pickNext(candidates: Problem[]): Problem {
    let best = candidates[0];
    let bestGain = -Infinity;
    for (const candidate of candidates) {
      const gain = this.expectedGain(candidate);
      // A near tie goes to the earlier candidate. Without this margin, rounding that differs
      // between JavaScript engines could choose a different question on another phone for the
      // same seed (found by tools/sweep.ts, which plays the same visit in Chrome and in Node).
      if (gain > bestGain + 1e-9) {
        bestGain = gain;
        best = candidate;
      }
    }
    return best;
  }
}
