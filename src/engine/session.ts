import { parseAnswer } from './answers';
import { CORRECT, Diagnoser, type Prediction } from './diagnoser';
import { makeRng, type Rng } from './rng';
import { sha256Hex } from './sha256';
import type { Family, Out, Problem, Rule } from './types';

// One visit to a micro-skill, as a small state machine with no user interface in it:
//
//   hunt ──► call ──► bug ──► teach ──► fix ──► retest ──► patched
//    │         │                                   └─────► alive   (the bug is still there)
//    ├─────────┴──► unsure  (the answers follow no single rule)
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
export const MAX_MISSED_CALLS = 2;
export const PATCH_STREAK = 3; // right answers in a row that patch a bug
export const RETEST_MAX_WRONG = 2;
export const RETEST_MAX = 7;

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
}

export interface ProofLine {
  turn: Turn;
  /** What the bug gives for that question. */
  bugAnswer: Out;
  /** The bug reproduces exactly what the student wrote. */
  reproduces: boolean;
}

export interface SessionOptions {
  seed?: number;
  /** Source of salts for the seals. Defaults to the session's own random stream. */
  salt?: () => string;
}

export class SkillSession {
  readonly family: Family;
  readonly diagnoser: Diagnoser;
  readonly turns: Turn[] = [];
  phase: Phase = 'hunt';
  question: Question | null = null;
  bugId: string | null = null;
  missedCalls = 0;
  /** Right answers in a row during the re-test. */
  streak = 0;
  retestWrong = 0;
  teachProblem: Problem | null = null;
  teachOptions: Rule[] = [];
  teachMisses = 0;

  private readonly rng: Rng;
  private readonly salt: () => string;
  private readonly asked = new Set<string>();

  constructor(family: Family, options: SessionOptions = {}) {
    this.family = family;
    this.diagnoser = new Diagnoser(family);
    this.rng = makeRng(options.seed ?? Date.now());
    this.salt = options.salt ?? (() => Math.floor(this.rng() * 0xffffffff).toString(16).padStart(8, '0'));
    this.nextQuestion();
  }

  get bug(): Rule | null {
    return this.family.rules.find((r) => r.id === this.bugId) ?? null;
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
        const bugAnswer = bug.apply(turn.problem) ?? turn.right;
        return { turn, bugAnswer, reproduces: bugAnswer.key === turn.key };
      });
  }

  // ---------- questions ----------

  private fresh(count: number, accept: (p: Problem) => boolean = () => true): Problem[] {
    const found: Problem[] = [];
    const local = new Set<string>();
    for (let tries = 0; tries < 400 && found.length < count; tries++) {
      const p = this.family.generate(this.rng);
      if (this.asked.has(p.prompt) || local.has(p.prompt) || !accept(p)) continue;
      local.add(p.prompt);
      found.push(p);
    }
    // A tiny skill can run out of unseen questions: then repeats are allowed.
    for (let tries = 0; tries < 400 && found.length === 0; tries++) {
      const p = this.family.generate(this.rng);
      if (accept(p)) found.push(p);
    }
    return found;
  }

  private exposesBug = (p: Problem): boolean => {
    const out = this.bug?.apply(p);
    return !!out && out.key !== this.family.correct(p).key;
  };

  private nextQuestion(): void {
    if (this.phase === 'hunt') {
      const candidates = this.fresh(12);
      const problem = this.turns.length === 0 ? candidates[0] : this.diagnoser.pickNext(candidates);
      const prediction = this.diagnoser.predict(problem);
      this.ask(problem, prediction.answer, prediction.kind);
    } else if (this.phase === 'call') {
      const problem = this.fresh(1, this.exposesBug)[0];
      const prediction = this.diagnoser.predict(problem);
      this.ask(problem, prediction.answer, prediction.kind);
    } else if (this.phase === 'retest') {
      const problem = this.fresh(1, this.exposesBug)[0];
      this.ask(problem, this.bug!.apply(problem)!, 'bug-rule');
    } else {
      this.question = null;
    }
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
        if (this.missedCalls >= MAX_MISSED_CALLS) this.phase = 'unsure';
        else {
          this.phase = 'hunt';
          this.decide();
        }
      }
    } else if (question.phase === 'retest') {
      if (turn.isRight) this.streak++;
      else {
        this.streak = 0;
        this.retestWrong++;
      }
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
    if (answered < HUNT_MIN) return;
    if (rule && top.prob >= CALL_AT) {
      this.bugId = rule.id;
      this.phase = 'call';
    } else if (top.id === CORRECT && top.prob >= CLEAN_AT) {
      this.phase = 'clean';
    } else if (answered >= HUNT_MAX) {
      this.phase = 'unsure';
    } else {
      this.phase = 'hunt';
    }
  }

  // ---------- the steps between questions ----------

  /** From the "your bug" screen to teaching Erra. */
  startTeaching(): void {
    if (this.phase !== 'bug') return;
    this.teachProblem = this.fresh(1, this.exposesBug)[0];
    this.asked.add(this.teachProblem.prompt);
    const options = [...this.family.rules];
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
