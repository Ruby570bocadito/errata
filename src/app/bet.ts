import { parseAnswer } from '../engine/answers';
import { makeSeal, type Question, type Turn } from '../engine/session';
import type { Family, Out, Problem, Rule } from '../engine/types';
import { familyById, ruleById } from '../packs/index';
import type { BetOutcome } from './storage';

// The bet of the first visit. Before Errata knows anything about the student, Erra seals the
// answer of the most common slip on one fixed question. Nothing here is random: the question
// and the bet are always the same, and the seal is the real one.

const FAMILY_ID = 'area-units';
const RULE_ID = 'area-units/line-factor';

export const betFamily = (): Family => familyById(FAMILY_ID);
export const betRule = (): Rule => ruleById(RULE_ID)!;

/** 1 m² = ? cm². The slip is 100 (the factor for lengths); the answer is 10 000. */
export function betProblem(): Problem {
  return { family: FAMILY_ID, tpl: 'big-to-small', prompt: '1 m² = ? cm²', data: { v: 1, from: 'm²', to: 'cm²', linear: 100 } };
}

export function betQuestion(salt: string): Question {
  const problem = betProblem();
  const sealed = betRule().apply(problem) as Out;
  return { phase: 'call', problem, sealed, sealedKind: 'bug', seal: makeSeal(salt, problem, sealed) };
}

/** What the student wrote, against the sealed bet and the right answer. */
export function betTurn(question: Question, raw: string): Turn {
  const right = betFamily().correct(question.problem);
  const readings = parseAnswer(raw, 'number');
  const isRight = readings.includes(right.key);
  const matched = !isRight && readings.includes(question.sealed.key);
  return { ...question, raw, key: isRight ? right.key : matched ? question.sealed.key : readings[0] ?? '', right, isRight, matched };
}

export function betOutcome(turn: Turn): BetOutcome {
  return turn.matched ? 'fell' : turn.isRight ? 'right' : 'other';
}
