import type { SkillSession } from '../engine/session';
import { synthesize } from '../engine/synth';
import type { Family } from '../engine/types';

// A visit in progress survives a reload, and leaving the stop for a while. A tester lost a whole
// lesson by reloading; a phone short of memory reloads a tab the student left for a moment.
//
// What is kept is what it takes to play the visit again exactly: the seed of its questions, the
// secrets of its seals, and each step the student took. That includes what they typed, so it is
// kept in this tab only (sessionStorage), and deleted when the visit ends, when it is started
// again, or when the tab is closed. Nothing of it leaves the device.

/** A guess is kept as the place of the option on the screen: a rule Erra worked out gets a new name each time. */
export type VisitStep = ['answer', string] | ['search'] | ['teach'] | ['guess', string] | ['retest'];

export interface VisitLog {
  v: 1;
  family: string;
  /** The bug the visit started from, when it resumed one found on an earlier day. */
  known: string | null;
  seed: number;
  /** The secret of each seal, in order, so the fingerprints are the same after a reload. */
  salts: string[];
  steps: VisitStep[];
}

const KEY = (name: string) => `errata-visit:${name}`;

/** A fresh log for a visit, with a seed from the browser's cryptographic source. */
export function newVisitLog(family: string, known: string | null, seed?: number): VisitLog {
  let fresh = seed;
  if (fresh === undefined) {
    const word = new Uint32Array(1);
    crypto.getRandomValues(word);
    fresh = word[0];
  }
  return { v: 1, family, known, seed: fresh, salts: [], steps: [] };
}

const isStep = (step: unknown): step is VisitStep =>
  Array.isArray(step) &&
  ((step.length === 2 && (step[0] === 'answer' || step[0] === 'guess') && typeof step[1] === 'string' && step[1].length <= 60) ||
    (step.length === 1 && (step[0] === 'search' || step[0] === 'teach' || step[0] === 'retest')));

/** The visit kept under this name, if it is one for this stop and it reads back whole. Like everything stored, checked first. */
export function loadVisit(name: string, family: string, known: string | null): VisitLog | null {
  try {
    const raw = sessionStorage.getItem(KEY(name));
    if (!raw) return null;
    const log = JSON.parse(raw) as VisitLog;
    if (!log || log.v !== 1 || log.family !== family || (log.known ?? null) !== known) return null;
    if (!Number.isInteger(log.seed) || log.seed < 0 || log.seed > 0xffffffff) return null;
    if (!Array.isArray(log.salts) || log.salts.length > 100 || log.salts.some((s) => typeof s !== 'string' || !/^[0-9a-f]{1,64}$/.test(s))) return null;
    if (!Array.isArray(log.steps) || log.steps.length > 100 || !log.steps.every(isStep)) return null;
    return log;
  } catch {
    return null;
  }
}

export function saveVisit(name: string, log: VisitLog): void {
  try {
    sessionStorage.setItem(KEY(name), JSON.stringify(log));
  } catch {
    // Private mode or storage switched off: the visit still works, it just won't survive a reload.
  }
}

/** The stops with a visit kept in this tab, to offer carrying on from where it was. */
export function keptStops(): string[] {
  try {
    const stops: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const name = sessionStorage.key(i);
      if (name?.startsWith('errata-visit:stop:')) stops.push(name.slice('errata-visit:stop:'.length));
    }
    return stops;
  } catch {
    return [];
  }
}

/** Which visit is open in this tab, so that a reload comes back to it instead of to the start. */
export const OPEN_VISIT = 'errata-open-visit';

/** The visit has ended: a reload now goes back to the start, not into a new visit. */
export function forgetOpenVisit(): void {
  try {
    sessionStorage.removeItem(OPEN_VISIT);
  } catch {
    // Nothing to clear.
  }
}

/**
 * Every visit and class check kept in this tab, and the open one. Erasing progress has to take
 * these too: a tester erased, reopened the same stop, and the kept visit played back and brought
 * the erased bug back to life.
 */
export function forgetAllVisits(): void {
  try {
    const names: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const name = sessionStorage.key(i);
      if (name && (name.startsWith('errata-visit:') || name.startsWith('errata-class:') || name === OPEN_VISIT)) names.push(name);
    }
    for (const name of names) sessionStorage.removeItem(name);
  } catch {
    // Nothing to clear.
  }
}

export function clearVisit(name: string): void {
  try {
    sessionStorage.removeItem(KEY(name));
  } catch {
    // Nothing to clear.
  }
}

/**
 * Plays the kept steps on a new session made with the same seed and secrets. Returns the rules the
 * student wrongly picked while correcting Erra (the screen shows them crossed out), or null if
 * the steps do not fit the session, in which case the visit starts again from the beginning.
 */
export function replayVisit(session: SkillSession, family: Family, steps: VisitStep[]): string[] | null {
  const wrong: string[] = [];
  try {
    for (const step of steps) {
      if (step[0] === 'answer') {
        if (!session.question) return null;
        session.answer(step[1]);
      } else if (step[0] === 'search') {
        const examples = session.searchExamples();
        if (!examples) return null;
        const outcome = synthesize(family, examples);
        if (outcome.rule) session.adoptRule(outcome.rule, outcome.tried);
        else session.searchFailed(outcome.tried);
      } else if (step[0] === 'teach') {
        if (session.phase !== 'bug') return null;
        session.startTeaching();
      } else if (step[0] === 'guess') {
        const option = session.teachOptions[Number(step[1])];
        if (session.phase !== 'teach' || !option) return null;
        if (session.guessRule(option.id)) wrong.length = 0;
        else wrong.push(option.id);
      } else {
        if (session.phase !== 'fix') return null;
        session.startRetest();
      }
    }
    return wrong;
  } catch {
    return null;
  }
}
