// The exam plan: when the exam is, what is on it, and what to do each day until then.
//
// Kept apart from the reader of exam texts (exam.ts) because the app needs the plan as soon as
// it opens (on the morning of an exam it starts on it), while the reader is only needed on the
// exam screen: apart, the reader is downloaded only when that screen is opened.

/** What is kept about an exam: when it is and what is on it. The pasted text itself is never kept. */
export interface Exam {
  /** The day of the exam, as YYYY-MM-DD in the student's own calendar. */
  date: string;
  skills: string[];
  /** Topics that are on the exam and Errata does not have, by their English name. */
  uncovered: string[];
}

export interface SkillState {
  status: 'patched' | 'alive' | 'clean' | 'unsure';
  bugId: string | null;
}

export interface ExamPlan {
  /** Days until the exam: 0 on the day, negative once it has passed. */
  daysLeft: number;
  /** The stops for today, most urgent first: bugs still alive, then what has not been looked at. */
  today: string[];
  /** What is left for the other days, or what does not fit when the exam is tomorrow. */
  later: string[];
  /** Stops already looked at with nothing left to patch. */
  done: string[];
  /** Up to three bugs to keep an eye on in the exam: the ones still alive first, then the patched ones. */
  watch: Array<{ skill: string; bugId: string; patched: boolean }>;
}

/** Today in the student's own calendar, not in UTC: at 00:30 in Madrid it is already tomorrow. */
export function localDay(now: Date = new Date()): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function daysBetween(from: string, to: string): number {
  const at = (day: string): number => {
    const [y, m, d] = day.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((at(to) - at(from)) / 86_400_000);
}

export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** A visit takes a few minutes: the night before, this many fit in about twenty. */
export const STOPS_THE_NIGHT_BEFORE = 5;

export function planExam(exam: Exam, stateOf: (skill: string) => SkillState | undefined, today: string): ExamPlan {
  const daysLeft = daysBetween(today, exam.date);
  const rank = (skill: string): number => {
    const status = stateOf(skill)?.status;
    return status === 'alive' ? 0 : status === undefined ? 1 : status === 'unsure' ? 2 : 3;
  };
  const pending = exam.skills.filter((skill) => rank(skill) < 3).sort((a, b) => rank(a) - rank(b));
  const done = exam.skills.filter((skill) => rank(skill) === 3);
  // With days to spare, a few stops a day; the night before, what fits in twenty minutes.
  const perDay = daysLeft <= 1 ? STOPS_THE_NIGHT_BEFORE : Math.min(4, Math.max(2, Math.ceil(pending.length / daysLeft)));
  const bugs = exam.skills
    .map((skill) => ({ skill, state: stateOf(skill) }))
    .filter((entry): entry is { skill: string; state: SkillState & { bugId: string } } => !!entry.state?.bugId && (entry.state.status === 'alive' || entry.state.status === 'patched'))
    .map(({ skill, state }) => ({ skill, bugId: state.bugId, patched: state.status === 'patched' }))
    .sort((a, b) => Number(a.patched) - Number(b.patched));
  return { daysLeft, today: daysLeft < 0 ? [] : pending.slice(0, perDay), later: daysLeft < 0 ? pending : pending.slice(perDay), done, watch: bugs.slice(0, 3) };
}
