import type { Rng } from './rng';
import type { SynthProfile } from './synth';

/** An answer: `key` is what gets compared, `show` is what a person would write. */
export interface Out {
  key: string;
  show: string;
}

export interface Problem {
  family: string;
  /** Which template of the family produced it. */
  tpl: string;
  /** What the student reads, e.g. "3/4 + 1/2". */
  prompt: string;
  data: Record<string, number | string>;
}

/**
 * A "bug": a wrong procedure a student applies consistently.
 * It is executable: given a problem it returns the answer that student would write.
 */
export interface Rule {
  id: string;
  /** Short name for the bug collection. */
  name: string;
  /** The rule in plain words, addressed to the student. */
  plain: string;
  /** The rule as code, shown in the "your bug" view. */
  code: string;
  /**
   * Rough share of buggy students who hold this rule. These are our own priors taken from the
   * teaching literature, not measured frequencies.
   */
  prevalence: number;
  /** Returns null when the rule says nothing about this problem (the student then answers correctly). */
  apply(p: Problem): Out | null;
  /** How the bug works this problem out, in one line, e.g. "(3 + 1) / (4 + 2) = 4/6". */
  working(p: Problem): string;
  /** How to do it right, in one or two sentences. */
  fix: string;
}

export type Pack = 'math' | 'science' | 'english';

/** A micro-skill: one kind of exercise and the bugs that compete to explain mistakes in it. */
export interface Family {
  id: string;
  pack: Pack;
  title: string;
  /** One line shown above the exercise. */
  instruction: string;
  answerKind: 'number' | 'text';
  generate(rng: Rng): Problem;
  correct(p: Problem): Out;
  /** The right procedure for this problem, step by step. */
  solve(p: Problem): string[];
  rules: Rule[];
  /** What the search for unlisted bugs may use in this skill (numbers only; words need nothing). */
  synth?: SynthProfile;
}
