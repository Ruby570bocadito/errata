import { parseAnswer } from './answers';
import { CORRECT, Diagnoser, type Prediction } from './diagnoser';
import { makeRng, type Rng } from './rng';
import { sha256Hex } from './sha256';
import type { SynthExample } from './synth';
import type { Family, Out, Problem, Rule } from './types';

// One visit to a micro-skill, as a small state machine with no user interface in it:
//
//   hunt ──► call ──► bug ──► teach ──► fix ──► retest ──► patched
//    │         │                                   └─────► alive   (the bug is still there)
//    ├─────────┴──► unsure  (the answers follow no single rule)
//    │                 └──► call again, if a search works out a rule that was not in the library
//    └────────────► clean   (no bug: the student knows it)
//
// hunt    Erra watches a few answers without saying right or wrong.
// call    It thinks it knows the bug and seals the exact next answer before the student gives it.
// bug     The seal matched: the bug is shown in words and as code, with the proof.
// teach   Erra solves a problem its (wrong) way; the student says which rule it is using.
// fix     The right procedure for that same problem.
// retest  New problems. The bug seals what it would answer; three right answers in a row patch it.

export type Phase = 'hunt' | 'call' | 'bug' | 'teach' | 'fix' | 'retest' | 'patched' | 'alive' | 'clean' | 'unsure';

export const HUNT_MIN = 3; // answers before Erra may call a bug or declare the skill clean
export const HUNT_MAX = 6; // answers after which it admits it found no pattern
export const CALL_AT = 0.7; // belief in one bug needed to call it
export const CLEAN_AT = 0.85; // belief in "knows it" needed to declare the skill clean
/**
 * Right answers needed before saying "no bug here". One more than it takes to call a bug: a
 * student who follows their bug only half the time gets three in a row right one visit in eight.
 */
export const CLEAN_MIN = 4;
export const MAX_MISSED_CALLS = 2;
export const PATCH_STREAK = 3; // the strength a bug starts the re-test with: one point per right answer
export const RETEST_MAX_WRONG = 2; // times the student may write the bug's answer again before it is called alive
export const RETEST_MAX = 7;
export const MAX_SEARCHES = 2; // times it may try to work out an unlisted rule in one visit

/** A prediction committed before the answer: only the hash is shown until it is opened. */
export interface Seal {
  salt: string;
  /** What was hashed: salt | question | sealed answer. */
  text: string;
  hash: string;
}

export function makeSeal(salt: string, problem: Problem, answer: Out): Seal {
  const text = `${salt}|${problem.prompt}|${answer.show}`;
  return { salt, text, hash: sha256Hex(text) };
}

export function verifySeal(seal: Seal, problem: Problem, answer: Out): boolean {
  return seal.text === `${seal.salt}|${problem.prompt}|${answer.show}` && sha256Hex(seal.text) === seal.hash;
}

export interface Question {
  phase: Phase;
  problem: Problem;
  /** The answer committed to before the student answered. */
  sealed: Out;
  /** "bug-rule" in the re-test: what the student's bug would write. */
  sealedKind: Prediction['kind'] | 'bug-rule';
  seal: Seal;
}

export interface Turn extends Question {
  raw: string;
  key: string;
  right: Out;
  isRight: boolean;
  /** The student wrote exactly what was sealed. */
  matched: boolean;
  /** Not asked here: the student brought this exercise and its answer from class. */
  brought?: boolean;
}

export interface ProofLine {
  turn: Turn;
  /** What the bug gives for that question. */
  bugAnswer: Out;
  /** The bug reproduces exactly what the student wrote. */
  reproduces: boolean;
  /**
   * The bug says something about this exercise. A rule Erra worked out itself covers only the
   * kind of exercise it learned from; on another kind it says nothing, which is not a miss.
   */
  applies: boolean;
}

export interface SessionOptions {
  seed?: number;
  /**
   * A bug found on an earlier visit and not patched yet. The visit does not look for it again:
   * it goes straight to correcting it and to the re-test.
   */
  known?: string;
  /**
   * Source of the secret in each seal. The app passes 128 bits from the browser's cryptographic
   * source (`src/app/salt.ts`). The default below is the session's own seeded stream: predictable
   * on purpose, so that tests and benchmarks repeat, and never used on a student's screen.
   */
  salt?: () => string;
  /**
   * "Fool Erra": the player invents a wrong rule on purpose. Erra decides after HUNT_MIN answers
   * and keeps to one kind of exercise, so a made-up rule has a fair chance of being worked out.
   */
  fool?: boolean;
  /**
   * An exercise the student got wrong somewhere else, with what they wrote. It counts as the
   * first answer of the visit, so Erra needs fewer questions before it dares to seal one.
   */
  brought?: { problem: Problem; raw: string };
}

export class SkillSession {
  readonly family: Family;
  readonly diagnoser: Diagnoser;
  readonly turns: Turn[] = [];
  phase: Phase = 'hunt';
  question: Question | null = null;
  bugId: string | null = null;
  missedCalls = 0;
  /**
   * Points won against the bug in the re-test: a right answer wins one, writing the bug's own
   * answer again gives one back. A slip the bug did not predict changes nothing.
   */
  streak = 0;
  /** Times the student wrote the bug's answer again in the re-test. */
  retestWrong = 0;
  teachProblem: Problem | null = null;
  teachOptions: Rule[] = [];
  teachMisses = 0;
  /** A rule worked out during this visit, not taken from the library. */
  customRule: Rule | null = null;
  /** How many searches for an unlisted rule were run, and how many rules they tried in total. */
  searches = 0;
  rulesTried = 0;
  readonly fool: boolean;
  /** The visit started from a mistake the student brought. */
  readonly startedFromMistake: boolean;
  /** The visit picked up a bug that was already known. */
  readonly resumed: boolean;

  private readonly rng: Rng;
  private readonly salt: () => string;
  private readonly asked = new Set<string>();

  constructor(family: Family, options: SessionOptions = {}) {
    this.family = family;
    this.fool = options.fool ?? false;
    this.diagnoser = new Diagnoser(family);
    this.rng = makeRng(options.seed ?? Date.now());
    this.salt = options.salt ?? (() => Math.floor(this.rng() * 0xffffffff).toString(16).padStart(8, '0'));
    this.startedFromMistake = !!options.brought;
    if (options.brought) this.takeIn(options.brought.problem, options.brought.raw);
    const known = !options.brought && !this.fool ? family.rules.find((rule) => rule.id === options.known) : undefined;
    if (known) {
      this.bugId = known.id;
      this.phase = 'bug';
      this.startTeaching();
    }
    this.resumed = this.phase === 'teach';
    if (!this.resumed) {
      // Nothing to pick up (or no exercise shows that bug any more): an ordinary visit.
      if (known) this.bugId = null;
      this.phase = known ? 'hunt' : this.phase;
      this.nextQuestion();
    }
  }

  /** The mistake from class becomes the first thing Erra knows about the student. */
  private takeIn(problem: Problem, raw: string): void {
    const prediction = this.diagnoser.predict(problem);
    const observation = this.diagnoser.observe(problem, parseAnswer(raw, this.family.answerKind));
    const right = this.family.correct(problem);
    this.asked.add(problem.prompt);
    this.turns.push({
      phase: 'hunt', problem, sealed: prediction.answer, sealedKind: prediction.kind,
      seal: makeSeal(this.salt(), problem, prediction.answer),
      raw, key: observation.key, right, isRight: observation.key === right.key, matched: false, brought: true,
    });
    this.decide();
  }

  /** Answers needed before Erra may decide: fewer when the visit starts from a mistake. */
  private get huntMin(): number {
    return this.startedFromMistake ? 1 : HUNT_MIN;
  }

  get bug(): Rule | null {
    if (this.customRule && this.customRule.id === this.bugId) return this.customRule;
    return this.family.rules.find((r) => r.id === this.bugId) ?? null;
  }

  private get huntMax(): number {
    return this.fool ? HUNT_MIN : HUNT_MAX;
  }

  /** How strong the bug still is in the re-test: PATCH_STREAK down to 0. */
  get bugStrength(): number {
    return Math.max(PATCH_STREAK - this.streak, 0);
  }

  get retestTurns(): Turn[] {
    return this.turns.filter((t) => t.phase === 'retest');
  }

  /** The bug run on every question answered before it was shown, next to what the student wrote. */
  proof(): ProofLine[] {
    const bug = this.bug;
    if (!bug) return [];
    return this.turns
      .filter((t) => t.phase === 'hunt' || t.phase === 'call')
      .map((turn) => {
        const out = bug.apply(turn.problem);
        const applies = out !== null || bug !== this.customRule;
        const bugAnswer = out ?? turn.right;
        return { turn, bugAnswer, applies, reproduces: applies && bugAnswer.key === turn.key };
      });
  }

  // ---------- questions ----------

  private fresh(count: number, accept: (p: Problem) => boolean = () => true): Problem[] {
    const found: Problem[] = [];
    const local = new Set<string>();
    for (let tries = 0; tries < 400 && found.length < count; tries++) {
      const p = this.family.generate(this.rng);
      if (this.asked.has(p.prompt) || local.has(p.prompt) || !this.sameKind(p) || !accept(p)) continue;
      local.add(p.prompt);
      found.push(p);
    }
    // A tiny skill can run out of unseen questions: then repeats are allowed.
    for (let tries = 0; tries < 400 && found.length === 0; tries++) {
      const p = this.family.generate(this.rng);
      if (this.sameKind(p) && accept(p)) found.push(p);
    }
    return found;
  }

  /** In "Fool Erra" every question is of the same kind as the first one. */
  /**
   * For a rule Erra worked out itself, the question it seals changes a number that never changed
   * in the answers it learned from. A rule found on examples that all had 1 on top may have left
   * that number out ("c / (b + d)" for "a × c / (b + d)"): here the seal catches it, and the next
   * search has the example it needs. Found by a tester.
   */
  private unlikeItsExamples(candidates: Problem[]): Problem | undefined {
    const rule = this.customRule!;
    const seen = this.turns.filter((t) => rule.apply(t.problem) !== null).map((t) => t.problem.data);
    if (seen.length === 0) return candidates[0];
    const fixed = Object.keys(seen[0]).filter((key) => seen.every((data) => data[key] === seen[0][key]));
    return candidates.find((p) => fixed.some((key) => key in p.data && p.data[key] !== seen[0][key])) ?? candidates[0];
  }

  private sameKind(p: Problem): boolean {
    return !this.fool || this.turns.length === 0 || p.tpl === this.turns[0].problem.tpl;
  }

  private exposesBug = (p: Problem): boolean => {
    const out = this.bug?.apply(p);
    return !!out && out.key !== this.family.correct(p).key;
  };

  /**
   * Questions on which the bug writes something wrong. New ones when there are any; if the skill
   * has none left to offer (a rule that only shows on a rare exercise, in "Fool Erra" above all),
   * the ones already answered where it showed. Empty only if the bug never showed at all.
   */
  private showing(count: number): Problem[] {
    const found = this.fresh(count, this.exposesBug);
    if (found.length > 0) return found;
    return this.turns.map((turn) => turn.problem).filter(this.exposesBug).reverse().slice(0, count);
  }

  private nextQuestion(): void {
    if (this.phase === 'hunt') {
      const candidates = this.fresh(12);
      const problem = this.turns.length === 0 ? candidates[0] : this.diagnoser.pickNext(candidates);
      const prediction = this.diagnoser.predict(problem);
      this.ask(problem, prediction.answer, prediction.kind);
    } else if (this.phase === 'call') {
      const problem = this.callProblem();
      if (!problem) {
        // Nothing on which a prediction could be checked: say so instead of sealing a guess.
        this.bugId = null;
        this.customRule = null;
        this.phase = 'unsure';
        this.question = null;
      } else if (this.customRule && this.customRule.id === this.bugId) {
        this.ask(problem, this.customRule.apply(problem)!, 'bug');
      } else {
        const prediction = this.diagnoser.predict(problem);
        this.ask(problem, prediction.answer, prediction.kind);
      }
    } else if (this.phase === 'retest') {
      const problem = this.showing(1)[0];
      if (problem) this.ask(problem, this.bug!.apply(problem)!, 'bug-rule');
      else {
        this.phase = 'alive';
        this.question = null;
      }
    } else {
      this.question = null;
    }
  }

  /**
   * The question Erra seals. It has to show the bug, and when another bug is still in the
   * running it is one where the two would write different things: then the seal itself tells
   * them apart, and a student who follows the other bug is not given this one's name.
   */
  private callProblem(): Problem | undefined {
    const candidates = this.showing(8);
    const bug = this.bug;
    if (!bug) return candidates[0];
    if (this.customRule && this.customRule.id === this.bugId) return this.unlikeItsExamples(candidates);
    const belief = this.diagnoser.posterior();
    const rivals = this.family.rules.filter((rule) => rule.id !== bug.id && (belief[rule.id] ?? 0) >= 0.02);
    if (rivals.length === 0) return candidates[0];
    // How much of the remaining doubt a question would clear up: the belief held by the rivals
    // that would write something else on it.
    const cleared = (p: Problem): number => {
      const mine = bug.apply(p)!.key;
      return rivals.reduce((sum, rival) => sum + ((rival.apply(p) ?? this.family.correct(p)).key !== mine ? belief[rival.id] ?? 0 : 0), 0);
    };
    return candidates.reduce((best, p) => (cleared(p) > cleared(best) ? p : best), candidates[0]);
  }

  private ask(problem: Problem, sealed: Out, sealedKind: Question['sealedKind']): void {
    this.asked.add(problem.prompt);
    this.question = { phase: this.phase, problem, sealed, sealedKind, seal: makeSeal(this.salt(), problem, sealed) };
  }

  // ---------- answers ----------

  /** Records what the student typed for the current question and moves the session on. */
  answer(raw: string): Turn {
    const question = this.question;
    if (!question) throw new Error(`no question to answer in phase ${this.phase}`);
    const observation = this.diagnoser.observe(question.problem, parseAnswer(raw, this.family.answerKind));
    const right = this.family.correct(question.problem);
    const turn: Turn = {
      ...question, raw, key: observation.key, right,
      isRight: observation.key === right.key,
      matched: observation.key === question.sealed.key,
    };
    this.turns.push(turn);

    if (question.phase === 'hunt') {
      this.decide();
    } else if (question.phase === 'call') {
      if (turn.matched && !turn.isRight) {
        this.phase = 'bug';
      } else {
        this.missedCalls++;
        if (this.customRule && this.customRule.id === this.bugId) {
          // The worked-out rule was wrong. It is dropped; a second search can use this new answer.
          this.customRule = null;
          this.bugId = null;
          this.phase = 'unsure';
        } else if (this.missedCalls >= MAX_MISSED_CALLS) this.phase = 'unsure';
        else {
          this.phase = 'hunt';
          this.decide();
        }
      }
    } else if (question.phase === 'retest') {
      if (turn.isRight) this.streak++;
      else if (turn.matched) {
        // The bug answered for the student: it gets one point of strength back, not all of them.
        this.streak = Math.max(0, this.streak - 1);
        this.retestWrong++;
      }
      // Any other wrong answer is a slip. The sealed prediction missed it too, so it is not the
      // bug's doing: the bug neither gains nor loses.
      if (this.streak >= PATCH_STREAK) this.phase = 'patched';
      else if (this.retestWrong >= RETEST_MAX_WRONG || this.retestTurns.length >= RETEST_MAX) this.phase = 'alive';
    }
    this.nextQuestion();
    return turn;
  }

  /** After watching: call a bug, declare the skill clean, give up, or keep watching. */
  private decide(): void {
    const top = this.diagnoser.top();
    const answered = this.turns.length;
    const rule = this.family.rules.find((r) => r.id === top.id);
    if (answered < this.huntMin) return;
    if (rule && top.prob >= CALL_AT) {
      this.bugId = rule.id;
      this.phase = 'call';
    } else if (top.id === CORRECT && top.prob >= CLEAN_AT && (answered >= CLEAN_MIN || this.fool)) {
      this.phase = 'clean';
    } else if (answered >= this.huntMax) {
      this.phase = 'unsure';
    } else {
      this.phase = 'hunt';
    }
  }

  // ---------- working out a rule that is not in the library ----------

  /**
   * The answers a search can learn from, or null when a search makes no sense now: the visit is
   * not stuck, it already searched enough, or there are fewer than three answers of one kind.
   */
  searchExamples(): SynthExample[] | null {
    if (this.phase !== 'unsure' || this.searches >= MAX_SEARCHES || this.turns.length === 0) return null;
    const tpl = this.turns[this.turns.length - 1].problem.tpl;
    const examples = this.turns
      .filter((t) => t.problem.tpl === tpl && t.raw.trim() !== '')
      .map((t) => ({ problem: t.problem, key: t.key }));
    const wrong = examples.filter((e) => this.family.correct(e.problem).key !== e.key).length;
    return examples.length >= 3 && wrong >= 2 ? examples : null;
  }

  /** The search found a rule: call it, with a sealed prediction, like any other bug. */
  adoptRule(rule: Rule, tried: number): void {
    this.searches++;
    this.rulesTried += tried;
    this.customRule = rule;
    this.bugId = rule.id;
    this.phase = 'call';
    this.nextQuestion();
  }

  /** The search found nothing: the visit ends without a bug, and says so. */
  searchFailed(tried: number): void {
    this.searches = MAX_SEARCHES;
    this.rulesTried += tried;
  }

  // ---------- the steps between questions ----------

  /** From the "your bug" screen to teaching Erra. */
  startTeaching(): void {
    if (this.phase !== 'bug') return;
    const shown = this.showing(1)[0];
    if (!shown) return;
    this.teachProblem = shown;
    this.asked.add(shown.prompt);
    const options = [...this.family.rules, ...(this.customRule ? [this.customRule] : [])];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    this.teachOptions = options;
    this.phase = 'teach';
  }

  /** The student says which rule Erra is using. True when it is the right one. */
  guessRule(ruleId: string): boolean {
    if (this.phase !== 'teach') return false;
    if (ruleId !== this.bugId) {
      this.teachMisses++;
      return false;
    }
    this.phase = 'fix';
    return true;
  }

  /** From the explanation to the re-test. */
  startRetest(): void {
    if (this.phase !== 'fix') return;
    this.phase = 'retest';
    this.nextQuestion();
  }
}
