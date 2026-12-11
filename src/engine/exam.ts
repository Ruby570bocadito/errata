import type { Topic, Uncovered } from '../packs/topics';

// Exam mode, the reading part. A student pastes what the teacher said is on the exam (a chat
// message, a syllabus, the text of a PDF, a sheet of exercises) and Errata answers three things:
// which of its skills are in there, with the words that gave each one away; which topics it saw
// and does not have; and nothing else. It runs on the device, with word lists and patterns: no AI
// reads the text and the text is not kept.

export interface Found {
  id: string;
  /** Exercises seen count more than words. Used to order the list, not to decide. */
  score: number;
  /** A few pieces of the text that gave it away, as the student wrote them. */
  evidence: string[];
}

export interface ExamReading {
  skills: Found[];
  /** Topics Errata recognised and cannot help with, by index into the list it was given. */
  uncovered: Array<{ index: number; evidence: string }>;
}

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** Where one thought ends and another begins: a "no" only reaches as far as this. */
const CLAUSE_END = /[.;:\n!?,]/;

/**
 * The text as the word lists see it: lower case, no accents, and one character for each
 * character of the original, so that a place here is the same place there.
 */
export function plain(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const base = ch.normalize('NFD')[0].toLowerCase();
    if ('−–—'.includes(ch)) out += '-';
    else if (/[a-z0-9/%\s-]/.test(base)) out += base;
    else if (CLAUSE_END.test(ch)) out += ch;
    else out += ' ';
  }
  return out;
}

/** The text as the exercise patterns see it: × · are "*", ÷ is ":", − is "-", ² is "^2". */
export function sumsOf(text: string): string {
  let out = '';
  for (const ch of text.toLowerCase()) {
    const raised = SUPER.indexOf(ch);
    if (raised >= 0) out += `^${raised}`;
    else if ('−–—'.includes(ch)) out += '-';
    else if ('×·∙*'.includes(ch)) out += '*';
    else if (ch === '÷') out += ':';
    else out += ch;
  }
  return out;
}

const NEGATION = /\b(?:no entran?|no caen?|no van?|no hay que estudiar|excepto|salvo|menos (?:lo de|el|la|los|las)|sin (?:el|la|los|las)|except|apart from|but not|not including|without|is not on|are not on)\b/g;

/**
 * A name as a pattern that forgives how people spell in a chat: "fraciones" and "frasiones" for
 * "fracciones", "potensias" for "potencias", "ecuasiones" for "ecuaciones", "vien" for "bien".
 * Built on the plain form, so that one character of the pattern still stands for one of the text.
 */
function spoken(term: string): string {
  let out = '';
  for (let i = 0; i < term.length; i++) {
    const ch = term[i];
    const next = term[i + 1] ?? '';
    if (ch === 'c' && next === 'c') {
      // "cc" is often written with one c, or as "cs".
      out += 'c?[csz]';
      i++;
    } else if ((ch === 'c' && (next === 'e' || next === 'i')) || ch === 's' || ch === 'z') out += '[csz]';
    else if (ch === 'b' || ch === 'v') out += '[bv]';
    else if (ch === 'h' && i === 0) out += 'h?';
    else out += ch.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  }
  return out;
}

interface Hit {
  start: number;
  end: number;
  /** A skill id, or `#n` for the n-th uncovered topic. */
  target: string;
}

export function readExam(text: string, topics: Record<string, Topic>, uncoveredTopics: Uncovered[]): ExamReading {
  // Words: the longest names first, and a place in the text belongs to one name only, so that
  // "sistemas de ecuaciones" is not also read as "ecuaciones".
  const wordText = plain(text);
  const names: Array<{ term: string; targets: string[] }> = [];
  const add = (term: string, target: string) => {
    const key = plain(term);
    const known = names.find((name) => name.term === key);
    if (known) known.targets.push(target);
    else names.push({ term: key, targets: [target] });
  };
  for (const [id, topic] of Object.entries(topics)) for (const term of [...topic.terms.es, ...topic.terms.en]) add(term, id);
  uncoveredTopics.forEach((topic, index) => topic.terms.forEach((term) => add(term, `#${index}`)));
  names.sort((a, b) => b.term.length - a.term.length);

  const taken = new Uint8Array(wordText.length);
  const hits: Hit[] = [];
  for (const { term, targets } of names) {
    // In a chat "de" is often just "d" ("cambios d unidades"), and spelling is by ear.
    const escaped = spoken(term).replace(/ de /g, ' de? ');
    for (const match of wordText.matchAll(new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'g'))) {
      const start = match.index;
      const end = start + match[0].length;
      if (taken.subarray(start, end).some((used) => used === 1)) continue;
      taken.fill(1, start, end);
      for (const target of targets) hits.push({ start, end, target });
    }
  }

  // "…menos lo de notación científica", "probability is not on the exam": what a clause rules
  // out does not count, whichever side of the name the "no" is on within that clause.
  const ruledOut = (hit: Hit): boolean => {
    let from = hit.start;
    while (from > 0 && !CLAUSE_END.test(wordText[from - 1])) from--;
    let to = hit.end;
    while (to < wordText.length && !CLAUSE_END.test(wordText[to])) to++;
    const before = wordText.slice(from, hit.start);
    const after = wordText.slice(hit.end, to);
    NEGATION.lastIndex = 0;
    if (NEGATION.test(before)) return true;
    // A bare "menos" only rules out the name right after it ("menos notación científica"):
    // further away it is more likely to be the minus sign.
    if (/\bmenos\s*$/.test(before)) return true;
    return /^\s*(?:no entran?|no caen?|no van?|is not on|are not on|is not in|will not be)/.test(after);
  };
  // A few words around the name, never half a word.
  const snippet = (start: number, end: number): string => {
    const isWord = (i: number): boolean => /[^\s.,;:!?()«»"]/.test(text[i]);
    let from = start;
    let to = end;
    while (from > 0 && isWord(from - 1)) from--;
    while (to < text.length && isWord(to)) to++;
    for (let words = 0; words < 2 && from > 0; words++) {
      let i = from - 1;
      while (i > 0 && !isWord(i - 1) && !CLAUSE_END.test(text[i - 1])) i--;
      if (i === 0 || CLAUSE_END.test(text[i - 1]) || /[()«»"]/.test(text[i])) break;
      while (i > 0 && isWord(i - 1)) i--;
      from = i;
    }
    return text.slice(from, to).replace(/\s+/g, ' ').trim();
  };

  const skills = new Map<string, Found>();
  const note = (id: string, points: number, evidence: string) => {
    const found = skills.get(id) ?? { id, score: 0, evidence: [] };
    found.score += points;
    if (found.evidence.length < 2 && !found.evidence.includes(evidence)) found.evidence.push(evidence);
    skills.set(id, found);
  };
  const uncovered = new Map<number, string>();
  // A topic ruled out anywhere is out, even if the same text names it as in: "entran fracciones
  // y potencias, pero no entran las potencias" means no powers.
  const excluded = new Set(hits.filter(ruledOut).map((hit) => hit.target));
  for (const hit of hits) {
    if (excluded.has(hit.target)) continue;
    if (hit.target.startsWith('#')) {
      const index = Number(hit.target.slice(1));
      if (!uncovered.has(index)) uncovered.set(index, snippet(hit.start, hit.end));
      // What gave a topic away is the name itself, as written: a longer stretch of the text
      // mixed topics together ("potencias y ecuaciones" shown as the reason for equations).
    } else note(hit.target, 1, text.slice(hit.start, hit.end).replace(/\s+/g, ' ').trim());
  }

  // Exercises: what the skill's own questions look like, wherever they appear.
  const sums = sumsOf(text);
  for (const [id, topic] of Object.entries(topics)) {
    for (const pattern of topic.patterns) {
      const all = [...sums.matchAll(new RegExp(pattern.source, 'g'))];
      if (all.length > 0) note(id, 3 * Math.min(all.length, 3), all[0][0].replace(/\^(\d)/g, (_, d: string) => SUPER[Number(d)]).replace(/\*/g, '×').trim());
    }
  }

  return {
    skills: [...skills.values()].sort((a, b) => b.score - a.score),
    uncovered: [...uncovered].map(([index, evidence]) => ({ index, evidence })),
  };
}

// ---------- the plan ----------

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

const WEEKDAYS: Array<[RegExp, number]> = [
  [/\b(?:domingo|sunday)\b/, 0], [/\b(?:lunes|monday)\b/, 1], [/\b(?:martes|tuesday)\b/, 2], [/\b(?:miercoles|wednesday)\b/, 3],
  [/\b(?:jueves|thursday)\b/, 4], [/\b(?:viernes|friday)\b/, 5], [/\b(?:sabado|saturday)\b/, 6],
];

/**
 * The day of the exam, when the text says it: "mañana", "pasado mañana", "el viernes", "on
 * Friday", "hoy". A weekday is the next one to come (today's own name means next week's).
 * Null when the text names no day, or more than one.
 */
export function examDayIn(text: string, today: string): string | null {
  const words = plain(text);
  const found = new Set<string>();
  if (/\bpasado manana\b/.test(words)) found.add(addDays(today, 2));
  else if (/\b(?:manana|tomorrow)\b/.test(words) && !/\bpor la manana\b|\bde la manana\b/.test(words)) found.add(addDays(today, 1));
  if (/\b(?:hoy|today)\b/.test(words)) found.add(today);
  const [y, m, d] = today.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  for (const [name, day] of WEEKDAYS) if (name.test(words)) found.add(addDays(today, ((day - weekday + 7) % 7) || 7));
  return found.size === 1 ? [...found][0] : null;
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
