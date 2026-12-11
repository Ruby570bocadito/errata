// The code a student can hand to their teacher at the end of a class check.
//
// It says, for each stop of the check: which skill, what Erra concluded (no bug, a bug and which
// one, patched, not sure), how many predictions it sealed and whether one came true, and whether
// the student recognised the rule. Nothing else: no name, no answers, no time, no device. It is
// made on the student's phone and travels only if the student sends it, by whatever means the
// class already uses (a chat, a paper). The teacher pastes the codes and sees the class.
//
// The layout, in bits: version 3 · stops 2 · check 8 · tag 16 · per stop (skill 6 · outcome 3 ·
// bug 2 · sealed 2 · matched 1 · recognised 2) · CRC 8. Written in Crockford's base 32 (no I, L,
// O, U), in groups of four: three stops fit in 17 characters.
//
// The check is a number the teacher's link carries, so that the codes of this week's check are
// not mixed with last week's, on the same stops, when a whole chat is pasted. The tag is random,
// so that the same code pasted twice can be told apart from two students who got the same
// result. Version 1 had no check and an 8-bit tag, and a reviewer showed what that costs: in a
// class of 30 who all got the same result, two shared a tag, and were counted once, most of the
// time. With 16 bits that happens about once in 150 such classes. Version 1 codes are still read
// (a phone that kept the old app makes them), and match any check on the same stops.

export const CODE_VERSION = 2;
const TAG_BITS: Record<number, number> = { 1: 8, 2: 16 };
const CHECK_BITS: Record<number, number> = { 1: 0, 2: 8 };

/**
 * The skills and their bugs as they were when version 1 of the code was made. A code says
 * "skill 8, bug 0"; this table says what that means, forever. New skills and bugs are added at
 * the end of their list, never in between (a test checks this against the content).
 */
export const CODE_TABLE_V1: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['add-carry', ['no-carry', 'both-digits', 'swap-carry']],
  ['sub-borrow', ['smaller-from-larger', 'borrow-no-decrement', 'borrow-from-zero', 'zero-minus-n']],
  ['mult-carry', ['no-carry', 'carry-first', 'both-digits', 'ones-only']],
  ['round-whole', ['always-down', 'five-down', 'wrong-place', 'chain']],
  ['dec-compare', ['longer-is-larger', 'shorter-is-larger', 'zero-ignored']],
  ['dec-add', ['right-aligned', 'split-at-point', 'point-dropped']],
  ['frac-compare', ['bigger-bottom', 'bigger-numbers', 'smaller-bottom-always']],
  ['rect-measure', ['swapped', 'two-sides', 'multiply-and-double', 'area-by-adding']],
  ['frac-add', ['tops-and-bottoms', 'common-bottom-same-tops', 'multiply-bottoms-same-tops', 'bigger-bottom']],
  ['order-ops', ['left-to-right', 'addition-first']],
  ['neg-sq', ['minus-inside', 'always-negative', 'double']],
  ['pow-basic', ['times-exponent', 'zero-is-zero', 'zero-is-base']],
  ['int-sub-neg', ['ignore-double-minus', 'all-negative']],
  ['int-mult', ['negatives-stay-negative', 'sign-forgetter']],
  ['linear-eq', ['no-sign-flip', 'subtract-coefficient', 'divide-one-term']],
  ['frac-sub', ['tops-and-bottoms', 'common-bottom-same-tops', 'multiply-bottoms-same-tops']],
  ['frac-mult', ['keep-common-bottom', 'flip-second', 'whole-times-both']],
  ['frac-div', ['no-flip', 'flip-first', 'flip-both']],
  ['dec-mult', ['places-like-adding', 'drop-the-point', 'split-at-point']],
  ['pow-product', ['multiply-exponents', 'add-exponents-power', 'combine-bases', 'times-exponent']],
  ['eq-brackets', ['first-term-only', 'number-only', 'no-sign-flip', 'subtract-coefficient']],
  ['eq-both-sides', ['add-x-terms', 'no-sign-flip', 'no-flip-at-all', 'subtract-coefficient']],
  ['percent-change', ['plain-number', 'part-only', 'divide-by-percent']],
  ['area-units', ['line-factor', 'double-factor', 'divide-instead', 'divide-line-factor']],
  ['speed-units', ['multiply-3-6', 'only-metres', 'hour-is-60', 'only-time']],
  ['volume-units', ['line-factor', 'area-factor', 'wrong-way', 'triple-factor']],
  ['time-units', ['hundred-minutes', 'clock-reading', 'wrong-way']],
  ['density', ['upside-down', 'times-volume', 'always-multiply']],
  ['eng-irregular-past', ['add-ed', 'no-change', 'double-past']],
  ['eng-doubling', ['never-double', 'always-double']],
  ['eng-y-past', ['keep-y', 'always-ied']],
  ['eng-plural', ['just-add-s', 'regularise', 'spanish-es', 'always-ies']],
  ['eng-third-person', ['no-s', 'plain-s', 'always-ies']],
  ['eng-comparative', ['more-everything', 'double-comparative', 'er-everything', 'glue-er']],
  ['exp-negative', ['negative-result', 'times-exponent', 'no-flip-fraction', 'flip-root']],
  ['log-basic', ['divide', 'multiply', 'product-of-logs', 'one-over-log']],
  ['binomial-square', ['no-middle-term', 'not-doubled', 'sign-lost', 'coefficient-ignored']],
  ['sci-notation', ['count-zeros', 'sign-flipped', 'count-digits', 'multiply-exponents']],
  ['derivative-power', ['keep-exponent', 'no-multiply', 'constant-stays', 'evaluate-f']],
  ['mole-calc', ['upside-down', 'times', 'always-multiply']],
  ['eng-second-conditional', ['would-in-if', 'present', 'regularise']],
  ['eng-verb-patterns', ['always-to', 'always-ing', 'bare', 'to-ing']],
];

export type StopOutcome = 'unfinished' | 'clean' | 'bug' | 'patched' | 'unsure' | 'own';
export type Recognised = 'not asked' | 'yes' | 'no' | 'not sure';

export interface StopResult {
  skill: string;
  outcome: StopOutcome;
  /** The bug Erra named, as "skill/bug". Only for 'bug' and 'patched'. */
  bugId: string | null;
  /** Predictions of a wrong answer Erra sealed during the diagnosis (up to 3 are told apart). */
  sealed: number;
  /** One of them came true. */
  matched: boolean;
  recognised: Recognised;
}

const OUTCOMES: StopOutcome[] = ['unfinished', 'clean', 'bug', 'patched', 'unsure', 'own'];
const RECOGNISED: Recognised[] = ['not asked', 'yes', 'no', 'not sure'];
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** CRC-8 (polynomial 0x07) over a list of bits, packed into bytes. */
function crc8(bits: number[]): number {
  let crc = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | (bits[i + j] ?? 0);
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

const push = (bits: number[], value: number, width: number) => {
  for (let i = width - 1; i >= 0; i--) bits.push((value >> i) & 1);
};

/**
 * The code for the results of a check of one to three stops. `tag` is a random number from 0 to
 * 65535; `check` is the number in the teacher's link, 0 to 255 (0 when the link had none).
 */
export function encodeClassCode(stops: StopResult[], tag: number, check = 0, version: 1 | 2 = CODE_VERSION): string {
  if (stops.length < 1 || stops.length > 3) throw new Error('a class check has one to three stops');
  const bits: number[] = [];
  push(bits, version, 3);
  push(bits, stops.length, 2);
  push(bits, check & 0xff, CHECK_BITS[version]);
  push(bits, tag & ((1 << TAG_BITS[version]) - 1), TAG_BITS[version]);
  for (const stop of stops) {
    const skill = CODE_TABLE_V1.findIndex(([id]) => id === stop.skill);
    if (skill < 0) throw new Error(`unknown skill ${stop.skill}`);
    const named = stop.outcome === 'bug' || stop.outcome === 'patched';
    const bug = named && stop.bugId ? CODE_TABLE_V1[skill][1].indexOf(stop.bugId.split('/')[1]) : 0;
    if (named && bug < 0) throw new Error(`unknown bug ${stop.bugId}`);
    push(bits, skill, 6);
    push(bits, OUTCOMES.indexOf(stop.outcome), 3);
    push(bits, Math.max(0, bug), 2);
    push(bits, Math.min(3, Math.max(0, stop.sealed)), 2);
    push(bits, stop.matched ? 1 : 0, 1);
    push(bits, RECOGNISED.indexOf(stop.recognised), 2);
  }
  push(bits, crc8(bits), 8);
  while (bits.length % 5) bits.push(0);
  let text = '';
  for (let i = 0; i < bits.length; i += 5) text += ALPHABET[parseInt(bits.slice(i, i + 5).join(''), 2)];
  return text.match(/.{1,4}/g)!.join('-');
}

/**
 * Reads a code back. Null when it is not a valid code (a typo, a different code, any other text).
 * `check` is null for a version 1 code, which did not carry one.
 */
export function decodeClassCode(code: string): { stops: StopResult[]; tag: number; check: number | null } | null {
  // Crockford's rules: case does not matter, O reads as 0, I and L as 1, dashes are ignored.
  const clean = code.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!/^[0-9A-HJKMNP-TV-Z]+$/.test(clean)) return null;
  const bits: number[] = [];
  for (const char of clean) push(bits, ALPHABET.indexOf(char), 5);
  let at = 0;
  const read = (width: number): number => {
    let value = 0;
    for (let i = 0; i < width; i++) value = (value << 1) | (bits[at++] ?? 0);
    return value;
  };
  const version = read(3);
  const tagBits = TAG_BITS[version];
  if (!tagBits) return null;
  const checkBits = CHECK_BITS[version];
  const count = read(2);
  if (count < 1) return null;
  const used = 3 + 2 + checkBits + tagBits + count * 16 + 8;
  if (bits.length !== Math.ceil(used / 5) * 5) return null;
  const check = checkBits ? read(checkBits) : null;
  const tag = read(tagBits);
  const stops: StopResult[] = [];
  for (let i = 0; i < count; i++) {
    const skill = CODE_TABLE_V1[read(6)];
    const outcome = OUTCOMES[read(3)];
    const bug = read(2);
    const sealed = read(2);
    const matched = read(1) === 1;
    const recognised = RECOGNISED[read(2)];
    if (!skill || !outcome) return null;
    const named = outcome === 'bug' || outcome === 'patched';
    if (named && !skill[1][bug]) return null;
    stops.push({ skill: skill[0], outcome, bugId: named ? `${skill[0]}/${skill[1][bug]}` : null, sealed, matched, recognised });
  }
  const body = bits.slice(0, at);
  if (read(8) !== crc8(body)) return null;
  if (bits.slice(at).some((bit) => bit !== 0)) return null;
  return { stops, tag, check };
}

/** Every valid code in a piece of text: a class chat pasted whole, a list, anything. */
export function findClassCodes(text: string): { codes: FoundCode[]; unreadable: number; repeated: number } {
  const candidates = text.match(/[0-9A-Za-z]{4}(?:-[0-9A-Za-z]{1,4}){1,4}/g) ?? [];
  const codes: FoundCode[] = [];
  let unreadable = 0;
  let repeated = 0;
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const read = decodeClassCode(candidate);
    if (!read) {
      // Only something shaped exactly like a code counts as a code with a typo.
      if (/^[0-9A-Z]{4}(-[0-9A-Z]{4}){1,3}(-[0-9A-Z]{1,4})?$/i.test(candidate)) unreadable++;
      continue;
    }
    const key = candidate.toUpperCase().replace(/-/g, '');
    if (seen.has(key)) {
      repeated++;
      continue;
    }
    seen.add(key);
    codes.push({ code: candidate.toUpperCase(), ...read });
  }
  return { codes, unreadable, repeated };
}

export type FoundCode = { code: string; stops: StopResult[]; tag: number; check: number | null };

/** The stops of a code, as one key that does not depend on their order. */
const stopsOf = (stops: StopResult[]) => stops.map((stop) => stop.skill).sort().join('.');

/**
 * Only the codes of one check: the one the teacher prepared (its stops and its number) or, with
 * nothing prepared, the check most of the codes come from. A code from another check (last
 * week's, another class's) is left out and counted apart, so it cannot change the totals. A
 * version 1 code has no number, so it counts for any check on the same stops.
 */
export function oneCheck(codes: FoundCode[], chosen: string[], check: number | null = null): { codes: FoundCode[]; elsewhere: number } {
  let wantedStops = chosen.length ? [...chosen].sort().join('.') : null;
  let wantedCheck = chosen.length ? check : null;
  if (!wantedStops) {
    const tally = new Map<string, { count: number; stops: string; check: number | null }>();
    for (const code of codes) {
      const key = `${stopsOf(code.stops)}|${code.check ?? '*'}`;
      const row = tally.get(key) ?? { count: 0, stops: stopsOf(code.stops), check: code.check };
      row.count++;
      tally.set(key, row);
    }
    // Numbered checks first: a version 1 code joins whichever check has its stops.
    const best = [...tally.values()].sort((a, b) => (a.check === null ? 1 : 0) - (b.check === null ? 1 : 0) || b.count - a.count)[0];
    wantedStops = best?.stops ?? null;
    wantedCheck = best?.check ?? null;
  }
  const mine = codes.filter((code) => stopsOf(code.stops) === wantedStops && (code.check === null || wantedCheck === null || code.check === wantedCheck));
  return { codes: mine, elsewhere: codes.length - mine.length };
}

/** What a class link says: up to three skills, and the check's number (null when it has none). */
export interface CheckLink {
  skills: string[];
  check: number | null;
}

/**
 * The part of a link after #clase= (or #profe=): the skills joined by dots, then "c" and the
 * check's number in two hexadecimal digits, as one more dot-separated piece. The app published
 * before the number existed skips any piece it does not know, so it still opens these links.
 */
/** The week a day falls in, as "2026-W50" (ISO weeks: Monday to Sunday), in the device's own calendar. */
export function weekOf(day: Date): string {
  const date = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  return `${date.getUTCFullYear()}-W${Math.ceil(((date.getTime() - start) / 86_400_000 + 1) / 7)}`;
}

/**
 * The number of a check, from its stops and its week, 1 to 255. A teacher who opens the screen
 * again and picks the same stops in the same week gets the same check, so the codes of the class
 * are counted (three reviewers fell into that: with a random number the class's codes showed as
 * "from another check"). Next week's check on the same stops is another one, as it should be.
 */
export function checkNumberFor(skills: string[], day: Date = new Date()): number {
  const key = `${[...skills].sort().join('.')}|${weekOf(day)}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return 1 + (hash % 255);
}

export function checkLinkText(skills: string[], check: number): string {
  return [...skills, `c${(check & 0xff).toString(16).padStart(2, '0')}`].join('.');
}

function readPieces(text: string): CheckLink {
  const pieces = [...new Set(text.toLowerCase().split('.'))];
  const number = pieces.map((piece) => /^c([0-9a-f]{2})$/.exec(piece)).find(Boolean);
  return {
    skills: pieces.filter((id) => CODE_TABLE_V1.some(([known]) => known === id)).slice(0, 3),
    check: number ? parseInt(number[1], 16) : null,
  };
}

/**
 * A check, as the student's link names it. A link cut or mistyped on the way still opens a
 * check: with the skills it names that exist, the first three. Null when the address is not a
 * class link; an empty list of skills when it is one with nothing usable.
 */
export function readCheckLink(hash: string): CheckLink | null {
  const found = /^#(?:clase|class)=(.*)$/.exec(hash);
  return found ? readPieces(found[1]) : null;
}

/** The teacher's screen, with the check being prepared kept in its address: #profe, or #profe=… */
export function readTeacherLink(hash: string): CheckLink | null {
  const found = /^#(?:profe|teacher)(?:=(.*))?$/.exec(hash);
  if (!found) return null;
  return found[1] ? readPieces(found[1]) : { skills: [], check: null };
}
