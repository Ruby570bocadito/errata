import { pick, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

const word = (text: string): Out => ({ key: text.toLowerCase(), show: text.toLowerCase() });
const s = (p: Problem, name: string): string => p.data[name] as string;

/** One vowel followed by one final consonant, as in "stop" or "run": the consonant doubles before -ed. */
const doublesFinalConsonant = (verb: string): boolean => /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(verb);

/** The regular past tense with its three spelling rules. */
export function regularPast(verb: string): string {
  if (verb.endsWith('e')) return `${verb}d`;
  if (/[^aeiou]y$/.test(verb)) return `${verb.slice(0, -1)}ied`;
  if (doublesFinalConsonant(verb)) return `${verb}${verb.at(-1)}ed`;
  return `${verb}ed`;
}

// ---------- Irregular past simple ----------

export const IRREGULAR: Array<[base: string, past: string]> = [
  ['go', 'went'], ['buy', 'bought'], ['teach', 'taught'], ['catch', 'caught'], ['bring', 'brought'],
  ['think', 'thought'], ['eat', 'ate'], ['drink', 'drank'], ['write', 'wrote'], ['take', 'took'],
  ['give', 'gave'], ['run', 'ran'], ['swim', 'swam'], ['fall', 'fell'], ['feel', 'felt'],
  ['keep', 'kept'], ['sleep', 'slept'], ['hold', 'held'], ['break', 'broke'], ['choose', 'chose'],
  ['drive', 'drove'], ['grow', 'grew'], ['know', 'knew'], ['throw', 'threw'], ['sing', 'sang'],
  ['ride', 'rode'], ['build', 'built'], ['send', 'sent'], ['spend', 'spent'], ['find', 'found'],
  ['tell', 'told'], ['sell', 'sold'], ['make', 'made'], ['come', 'came'], ['win', 'won'],
  ['meet', 'met'], ['leave', 'left'], ['lose', 'lost'], ['pay', 'paid'], ['say', 'said'],
];

export const irregularPast: Family = {
  id: 'eng-irregular-past',
  pack: 'english',
  title: 'Irregular verbs',
  instruction: 'Write the past simple.',
  answerKind: 'text',
  generate(rng: Rng): Problem {
    const [base, past] = pick(rng, IRREGULAR);
    return { family: 'eng-irregular-past', tpl: 'irregular', prompt: `${base} →`, data: { base, past } };
  },
  correct: (p) => word(s(p, 'past')),
  solve: (p) => [tr`“${s(p, 'base')}” is irregular: it has its own past form and takes no -ed`, tr`${s(p, 'base')} → ${s(p, 'past')}`],
  rules: [
    {
      id: 'eng-irregular-past/add-ed',
      name: 'Ed-adder',
      plain: 'You add -ed to every verb, also to the irregular ones.',
      code: 'verb + "ed"',
      prevalence: 0.65,
      apply: (p) => word(regularPast(s(p, 'base'))),
      working: (p) => tr`${s(p, 'base')} + ed = ${regularPast(s(p, 'base'))}`,
      fix: 'Irregular verbs do not take -ed. Each one has its own past form, and it has to be learned.',
    },
    {
      id: 'eng-irregular-past/no-change',
      name: 'Present keeper',
      plain: 'You leave the verb in the present.',
      code: 'verb',
      prevalence: 0.2,
      apply: (p) => word(s(p, 'base')),
      working: (p) => tr`${s(p, 'base')} stays ${s(p, 'base')}`,
      fix: 'The past simple needs the past form of the verb, even when the sentence already says “yesterday”.',
    },
    {
      id: 'eng-irregular-past/double-past',
      name: 'Double marker',
      plain: 'You know the irregular form and add -ed on top of it.',
      code: 'past + "ed"',
      prevalence: 0.15,
      apply: (p) => word(regularPast(s(p, 'past'))),
      working: (p) => tr`${s(p, 'past')} + ed = ${regularPast(s(p, 'past'))}`,
      fix: 'The irregular form is already the past. It needs nothing added.',
    },
  ],
};

// ---------- Doubling the last consonant ----------

const DOUBLING = ['stop', 'plan', 'drop', 'shop', 'hug', 'grab', 'chat', 'clap', 'jog', 'nod', 'rub', 'skip', 'trip', 'beg'];
const NOT_DOUBLING = ['open', 'visit', 'listen', 'happen', 'answer', 'offer'];

export const consonantDoubling: Family = {
  id: 'eng-doubling',
  pack: 'english',
  title: 'Spelling: double consonants',
  instruction: 'Write the past simple.',
  answerKind: 'text',
  generate(rng: Rng): Problem {
    const doubles = rng() < 0.7;
    const base = pick(rng, doubles ? DOUBLING : NOT_DOUBLING);
    return { family: 'eng-doubling', tpl: doubles ? 'double' : 'single', prompt: `${base} →`, data: { base } };
  },
  correct: (p) => word(p.tpl === 'double' ? regularPast(s(p, 'base')) : `${s(p, 'base')}ed`),
  solve(p) {
    const base = s(p, 'base');
    return p.tpl === 'double'
      ? [tr`“${base}” is short and ends in one vowel + one consonant: the last letter doubles`, tr`${base} → ${regularPast(base)}`]
      : [tr`“${base}” has two syllables and the stress is on the first: no doubling`, tr`${base} → ${base}ed`];
  },
  rules: [
    {
      id: 'eng-doubling/never-double',
      name: 'Single-letter saver',
      plain: 'You never double the last consonant.',
      code: 'verb + "ed"',
      prevalence: 0.75,
      apply: (p) => (p.tpl === 'double' ? word(`${s(p, 'base')}ed`) : null),
      working: (p) => tr`${s(p, 'base')} + ed = ${s(p, 'base')}ed`,
      fix: 'Short verbs that end in one vowel + one consonant double that consonant before -ed.',
    },
    {
      id: 'eng-doubling/always-double',
      name: 'Over-doubler',
      plain: 'You double the last consonant in every verb, also in long ones.',
      code: 'verb + lastLetter + "ed"',
      prevalence: 0.25,
      apply: (p) => (p.tpl === 'single' ? word(`${s(p, 'base')}${s(p, 'base').at(-1)}ed`) : null),
      working: (p) => tr`${s(p, 'base')} + ${s(p, 'base').at(-1)} + ed = ${s(p, 'base')}${s(p, 'base').at(-1)}ed`,
      fix: 'The consonant only doubles when the last syllable carries the stress. In “open” it does not.',
    },
  ],
};

// ---------- Verbs ending in -y ----------

const CONSONANT_Y = ['study', 'carry', 'try', 'cry', 'hurry', 'worry', 'copy', 'marry', 'reply', 'tidy'];
const VOWEL_Y = ['play', 'enjoy', 'stay', 'pray', 'obey', 'destroy'];

export const yEndings: Family = {
  id: 'eng-y-past',
  pack: 'english',
  title: 'Spelling: verbs ending in -y',
  instruction: 'Write the past simple.',
  answerKind: 'text',
  generate(rng: Rng): Problem {
    const consonant = rng() < 0.65;
    const base = pick(rng, consonant ? CONSONANT_Y : VOWEL_Y);
    return { family: 'eng-y-past', tpl: consonant ? 'consonant-y' : 'vowel-y', prompt: `${base} →`, data: { base } };
  },
  correct: (p) => word(regularPast(s(p, 'base'))),
  solve(p) {
    const base = s(p, 'base');
    return p.tpl === 'consonant-y'
      ? [tr`A consonant comes before the y: the y turns into i, then -ed`, tr`${base} → ${regularPast(base)}`]
      : [tr`A vowel comes before the y: the y stays, just add -ed`, tr`${base} → ${regularPast(base)}`];
  },
  rules: [
    {
      id: 'eng-y-past/keep-y',
      name: 'Y keeper',
      plain: 'You keep the y and add -ed, but after a consonant the y becomes i.',
      code: 'verb + "ed"',
      prevalence: 0.7,
      apply: (p) => (p.tpl === 'consonant-y' ? word(`${s(p, 'base')}ed`) : null),
      working: (p) => tr`${s(p, 'base')} + ed = ${s(p, 'base')}ed`,
      fix: 'After a consonant, the y turns into i before -ed: study → studied.',
    },
    {
      id: 'eng-y-past/always-ied',
      name: 'Y changer',
      plain: 'You change every y into -ied, also after a vowel.',
      code: 'verb.slice(0, -1) + "ied"',
      prevalence: 0.3,
      apply: (p) => (p.tpl === 'vowel-y' ? word(`${s(p, 'base').slice(0, -1)}ied`) : null),
      working: (p) => tr`${s(p, 'base').slice(0, -1)} + ied = ${s(p, 'base').slice(0, -1)}ied`,
      fix: 'After a vowel the y stays as it is: play → played.',
    },
  ],
};

export const englishFamilies: Family[] = [irregularPast, consonantDoubling, yEndings];
