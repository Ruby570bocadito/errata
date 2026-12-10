import { pick, pickWeighted, type Rng } from '../engine/rng';
import type { Family, Out, Problem } from '../engine/types';
import { tr } from '../i18n/tr';

// Three more English micro-skills: plural nouns, he/she/it in the present simple, comparatives.
// Same shape as src/packs/english.ts: answers are lowercase text, words are grouped by template,
// and a bug returns null on the templates where it would write the right word anyway.

const word = (text: string): Out => ({ key: text.toLowerCase(), show: text.toLowerCase() });
const s = (p: Problem, name: string): string => p.data[name] as string;

/** Picks a template by weight, then a word from it. */
function pickFrom<T>(rng: Rng, templates: ReadonlyArray<{ tpl: string; weight: number; items: readonly T[] }>): { tpl: string; item: T } {
  const t = templates[pickWeighted(rng, templates.map((x) => x.weight))];
  return { tpl: t.tpl, item: pick(rng, t.items) };
}

// =====================================================================================
// Plural nouns
// =====================================================================================

const PLURAL_REGULAR = ['cat', 'dog', 'book', 'pen', 'car', 'bird', 'girl', 'friend', 'door', 'bed', 'cup', 'hat', 'pencil', 'teacher', 'flower', 'animal'];
const PLURAL_SIBILANT = ['box', 'fox', 'class', 'glass', 'dress', 'kiss', 'watch', 'church', 'beach', 'sandwich', 'lunch', 'match', 'bench', 'dish', 'brush', 'wish'];
const PLURAL_CONSONANT_Y = ['baby', 'city', 'country', 'family', 'party', 'story', 'lady', 'body', 'dictionary', 'cherry', 'strawberry', 'butterfly', 'puppy', 'library', 'hobby'];
const PLURAL_VOWEL_Y = ['key', 'boy', 'day', 'toy', 'monkey', 'donkey', 'holiday', 'birthday', 'journey', 'way', 'guy', 'tray', 'turkey'];
const PLURAL_IRREGULAR: Array<[singular: string, plural: string]> = [
  ['child', 'children'], ['man', 'men'], ['woman', 'women'], ['foot', 'feet'], ['tooth', 'teeth'], ['mouse', 'mice'],
  ['person', 'people'], ['goose', 'geese'], ['sheep', 'sheep'], ['deer', 'deer'], ['snowman', 'snowmen'], ['grandchild', 'grandchildren'],
];

const PLURAL_TEMPLATES = [
  { tpl: 'regular', weight: 0.2, items: PLURAL_REGULAR.map((w): [string, string] => [w, `${w}s`]) },
  { tpl: 'sibilant', weight: 0.2, items: PLURAL_SIBILANT.map((w): [string, string] => [w, `${w}es`]) },
  { tpl: 'consonant-y', weight: 0.2, items: PLURAL_CONSONANT_Y.map((w): [string, string] => [w, `${w.slice(0, -1)}ies`]) },
  { tpl: 'vowel-y', weight: 0.15, items: PLURAL_VOWEL_Y.map((w): [string, string] => [w, `${w}s`]) },
  { tpl: 'irregular', weight: 0.25, items: PLURAL_IRREGULAR },
] as const;

/** The Spanish plural: -s after a vowel, -es after anything else (rey → reyes, árbol → árboles). */
const spanishPlural = (noun: string): string => (/[aeiou]$/.test(noun) ? `${noun}s` : `${noun}es`);

export const pluralNouns: Family = {
  id: 'eng-plural',
  pack: 'english',
  title: 'Plural nouns',
  instruction: 'Write the plural.',
  answerKind: 'text',
  generate(rng: Rng): Problem {
    const { tpl, item } = pickFrom(rng, PLURAL_TEMPLATES);
    const [base, plural] = item;
    return { family: 'eng-plural', tpl, prompt: `${base} →`, data: { base, plural } };
  },
  correct: (p) => word(s(p, 'plural')),
  solve(p) {
    const base = s(p, 'base');
    const plural = s(p, 'plural');
    switch (p.tpl) {
      case 'regular':
        return [tr`Most nouns just add -s`, tr`${base} → ${plural}`];
      case 'sibilant':
        return [tr`“${base}” ends in s, x, ch or sh: add -es, so you can say the ending`, tr`${base} → ${plural}`];
      case 'consonant-y':
        return [tr`A consonant comes before the y: the y turns into i, then -es`, tr`${base} → ${plural}`];
      case 'vowel-y':
        return [tr`A vowel comes before the y: the y stays, just add -s`, tr`${base} → ${plural}`];
      default:
        return [tr`“${base}” is irregular: its plural has its own form, and it has to be learned`, tr`${base} → ${plural}`];
    }
  },
  rules: [
    // Overgeneralisation of the regular rule (Richards 1971; "regularization" in Dulay, Burt & Krashen 1982).
    {
      id: 'eng-plural/just-add-s',
      name: 'S-sticker',
      plain: 'You add -s to every noun, whatever its ending.',
      code: 'noun + "s"',
      prevalence: 0.35,
      apply: (p) => (p.tpl === 'regular' || p.tpl === 'vowel-y' ? null : word(`${s(p, 'base')}s`)),
      working: (p) => tr`${s(p, 'base')} + s = ${s(p, 'base')}s`,
      fix: 'After s, x, ch or sh add -es (boxes); after a consonant + y write -ies (babies); irregular nouns have their own plural (children).',
    },
    // Regularization of irregular forms (Dulay, Burt & Krashen 1982, "Language Two").
    {
      id: 'eng-plural/regularise',
      name: 'Rule purist',
      plain: 'You know the spelling rules, and you use them on the irregular nouns too.',
      code: 'irregular ? noun + "s" : rightPlural(noun)',
      prevalence: 0.3,
      apply: (p) => (p.tpl === 'irregular' ? word(`${s(p, 'base')}s`) : null),
      working: (p) => tr`${s(p, 'base')} + s = ${s(p, 'base')}s`,
      fix: 'A few very common nouns do not follow the rules: child → children, man → men, foot → feet, mouse → mice, person → people.',
    },
    // plausible: not sourced (L1 transfer of the Spanish plural rule, as in rey → reyes, árbol → árboles).
    {
      id: 'eng-plural/spanish-es',
      name: 'Spanish plural',
      plain: 'You add -s after a vowel and -es after any other letter, like in Spanish.',
      code: 'endsInVowel(noun) ? noun + "s" : noun + "es"',
      prevalence: 0.2,
      apply: (p) => (p.tpl === 'sibilant' ? null : word(spanishPlural(s(p, 'base')))),
      working: (p) => {
        const base = s(p, 'base');
        return /[aeiou]$/.test(base)
          ? tr`${base} ends in a vowel: ${base} + s = ${spanishPlural(base)}`
          : tr`${base} ends in a consonant: ${base} + es = ${spanishPlural(base)}`;
      },
      fix: 'English adds -es only after s, x, ch or sh (and y after a consonant becomes -ies). Everything else just takes -s: cats, keys.',
    },
    // Overgeneralisation of a spelling rule (Richards 1971).
    {
      id: 'eng-plural/always-ies',
      name: 'Y changer',
      plain: 'You change every final y into -ies, also after a vowel.',
      code: 'noun.slice(0, -1) + "ies"',
      prevalence: 0.15,
      apply: (p) => (p.tpl === 'vowel-y' ? word(`${s(p, 'base').slice(0, -1)}ies`) : null),
      working: (p) => tr`${s(p, 'base').slice(0, -1)} + ies = ${s(p, 'base').slice(0, -1)}ies`,
      fix: 'After a vowel the y stays as it is: key → keys, boy → boys.',
    },
  ],
};

// =====================================================================================
// Present simple, he/she/it
// =====================================================================================

const THIRD_PLAIN = ['work', 'read', 'eat', 'walk', 'like', 'live', 'swim', 'run', 'speak', 'sleep', 'help', 'cook', 'dance', 'write', 'sing', 'listen', 'drink', 'ride'];
const THIRD_ES = ['watch', 'wash', 'catch', 'teach', 'fix', 'miss', 'kiss', 'brush', 'finish', 'relax', 'push', 'touch', 'mix', 'go', 'do'];
const THIRD_CONSONANT_Y = ['study', 'carry', 'try', 'cry', 'fly', 'worry', 'hurry', 'copy', 'tidy', 'reply', 'marry', 'fry'];
const THIRD_VOWEL_Y = ['play', 'enjoy', 'stay', 'pay', 'say', 'buy', 'pray', 'obey', 'destroy', 'annoy', 'delay', 'employ'];
const THIRD_IRREGULAR: Array<[base: string, third: string]> = [['have', 'has'], ['be', 'is']];

const THIRD_TEMPLATES = [
  { tpl: 'plain', weight: 0.25, items: THIRD_PLAIN.map((w): [string, string] => [w, `${w}s`]) },
  { tpl: 'es', weight: 0.22, items: THIRD_ES.map((w): [string, string] => [w, `${w}es`]) },
  { tpl: 'consonant-y', weight: 0.2, items: THIRD_CONSONANT_Y.map((w): [string, string] => [w, `${w.slice(0, -1)}ies`]) },
  { tpl: 'vowel-y', weight: 0.2, items: THIRD_VOWEL_Y.map((w): [string, string] => [w, `${w}s`]) },
  { tpl: 'irregular', weight: 0.13, items: THIRD_IRREGULAR },
] as const;

export const thirdPerson: Family = {
  id: 'eng-third-person',
  pack: 'english',
  title: 'Present simple: he, she, it',
  instruction: 'Write the he/she/it form of the present simple.',
  answerKind: 'text',
  generate(rng: Rng): Problem {
    const { tpl, item } = pickFrom(rng, THIRD_TEMPLATES);
    const [base, third] = item;
    return { family: 'eng-third-person', tpl, prompt: `${base} →`, data: { base, third } };
  },
  correct: (p) => word(s(p, 'third')),
  solve(p) {
    const base = s(p, 'base');
    const third = s(p, 'third');
    const first = tr`With he, she or it the verb needs an ending`;
    switch (p.tpl) {
      case 'plain':
        return [first, tr`Most verbs just add -s: ${base} → ${third}`];
      case 'es':
        return [first, tr`“${base}” ends in s, x, ch, sh or o: add -es`, tr`${base} → ${third}`];
      case 'consonant-y':
        return [first, tr`A consonant comes before the y: the y turns into i, then -es`, tr`${base} → ${third}`];
      case 'vowel-y':
        return [first, tr`A vowel comes before the y: the y stays, just add -s`, tr`${base} → ${third}`];
      default:
        return [first, tr`“${base}” is irregular: it has its own form`, tr`${base} → ${third}`];
    }
  },
  rules: [
    // Third-person -s omission: a late-acquired morpheme (Dulay & Burt 1974; Bailey, Madden & Krashen 1974).
    {
      id: 'eng-third-person/no-s',
      name: 'Bare verb',
      plain: 'You use the same form as with I and you, also with he, she and it.',
      code: 'verb',
      prevalence: 0.6,
      apply: (p) => word(s(p, 'base')),
      working: (p) => tr`he ${s(p, 'base')}: ${s(p, 'base')} stays ${s(p, 'base')}`,
      fix: 'With he, she or it the present simple always changes: she plays, he watches, it has.',
    },
    // Overgeneralisation of the regular rule (Richards 1971; "regularization" in Dulay, Burt & Krashen 1982).
    {
      id: 'eng-third-person/plain-s',
      name: 'S-sticker',
      plain: 'You add a plain -s to every verb, whatever its ending.',
      code: 'verb + "s"',
      prevalence: 0.28,
      apply: (p) => (p.tpl === 'plain' || p.tpl === 'vowel-y' ? null : word(`${s(p, 'base')}s`)),
      working: (p) => tr`${s(p, 'base')} + s = ${s(p, 'base')}s`,
      fix: 'After s, x, ch, sh or o add -es (watches, goes); after a consonant + y write -ies (studies); have → has and be → is.',
    },
    // Overgeneralisation of a spelling rule (Richards 1971).
    {
      id: 'eng-third-person/always-ies',
      name: 'Y changer',
      plain: 'You change every final y into -ies, also after a vowel.',
      code: 'verb.slice(0, -1) + "ies"',
      prevalence: 0.12,
      apply: (p) => (p.tpl === 'vowel-y' ? word(`${s(p, 'base').slice(0, -1)}ies`) : null),
      working: (p) => tr`${s(p, 'base').slice(0, -1)} + ies = ${s(p, 'base').slice(0, -1)}ies`,
      fix: 'After a vowel the y stays as it is: play → plays, buy → buys.',
    },
  ],
};

// =====================================================================================
// Comparative adjectives
// =====================================================================================

const COMP_SHORT = ['tall', 'short', 'small', 'old', 'young', 'fast', 'cheap', 'long', 'high', 'strong', 'cold', 'clean', 'kind', 'quick', 'rich', 'slow', 'loud'];
const COMP_DOUBLE = ['big', 'hot', 'thin', 'fat', 'sad', 'wet', 'fit', 'flat', 'slim', 'mad', 'red'];
const COMP_E = ['nice', 'large', 'safe', 'late', 'wide', 'cute', 'rude', 'strange', 'wise', 'brave', 'white', 'fine', 'close'];
const COMP_Y = ['happy', 'easy', 'funny', 'busy', 'heavy', 'dirty', 'lucky', 'crazy', 'pretty', 'ugly', 'early', 'tidy', 'noisy', 'lazy', 'hungry', 'sunny'];
const COMP_LONG = ['expensive', 'beautiful', 'interesting', 'difficult', 'important', 'dangerous', 'exciting', 'famous', 'popular', 'comfortable', 'intelligent', 'boring', 'careful', 'delicious', 'wonderful'];
/** "far" is left out on purpose: further and farther are both right, and a right answer must never be marked wrong. */
const COMP_IRREGULAR: Array<[base: string, comp: string, er: string]> = [['good', 'better', 'gooder'], ['bad', 'worse', 'badder']];

type Comp = [base: string, comp: string, er: string];
const COMP_TEMPLATES = [
  { tpl: 'short', weight: 0.2, items: COMP_SHORT.map((w): Comp => [w, `${w}er`, `${w}er`]) },
  { tpl: 'double', weight: 0.15, items: COMP_DOUBLE.map((w): Comp => [w, `${w}${w.at(-1)}er`, `${w}${w.at(-1)}er`]) },
  { tpl: 'e', weight: 0.15, items: COMP_E.map((w): Comp => [w, `${w}r`, `${w}r`]) },
  { tpl: 'y', weight: 0.2, items: COMP_Y.map((w): Comp => [w, `${w.slice(0, -1)}ier`, `${w.slice(0, -1)}ier`]) },
  { tpl: 'long', weight: 0.2, items: COMP_LONG.map((w): Comp => [w, `more ${w}`, w.endsWith('e') ? `${w}r` : `${w}er`]) },
  { tpl: 'irregular', weight: 0.1, items: COMP_IRREGULAR },
] as const;

export const comparatives: Family = {
  id: 'eng-comparative',
  pack: 'english',
  title: 'Comparative adjectives',
  instruction: 'Write the comparative.',
  answerKind: 'text',
  generate(rng: Rng): Problem {
    const { tpl, item } = pickFrom(rng, COMP_TEMPLATES);
    const [base, comp, er] = item;
    return { family: 'eng-comparative', tpl, prompt: `${base} →`, data: { base, comp, er } };
  },
  correct: (p) => word(s(p, 'comp')),
  solve(p) {
    const base = s(p, 'base');
    const comp = s(p, 'comp');
    switch (p.tpl) {
      case 'short':
        return [tr`“${base}” is short: add -er`, tr`${base} → ${comp}`];
      case 'double':
        return [tr`“${base}” is short and ends in one vowel + one consonant: the last letter doubles, then -er`, tr`${base} → ${comp}`];
      case 'e':
        return [tr`“${base}” already ends in e: just add -r`, tr`${base} → ${comp}`];
      case 'y':
        return [tr`“${base}” ends in a consonant + y: the y turns into i, then -er`, tr`${base} → ${comp}`];
      case 'long':
        return [tr`“${base}” is long (three syllables or more, or two not ending in -y): put “more” in front and leave the word as it is`, tr`${base} → ${comp}`];
      default:
        return [tr`“${base}” is irregular: it has its own comparative`, tr`${base} → ${comp}`];
    }
  },
  rules: [
    // Interlingual error / L1 transfer from Spanish "más alto" (standard name; prevalence is our guess).
    {
      id: 'eng-comparative/more-everything',
      name: 'More-o-matic',
      plain: 'You put “more” in front of every adjective, like “más” in Spanish.',
      code: '"more " + adjective',
      prevalence: 0.35,
      apply: (p) => (p.tpl === 'long' ? null : word(`more ${s(p, 'base')}`)),
      working: (p) => tr`more + ${s(p, 'base')} = more ${s(p, 'base')}`,
      fix: 'Short adjectives take -er (taller, bigger, happier); only long ones take “more” (more expensive).',
    },
    // Double marking (Dulay, Burt & Krashen 1982, "Language Two").
    {
      id: 'eng-comparative/double-comparative',
      name: 'Belt and braces',
      plain: 'You make the -er form and then put “more” in front as well.',
      code: '"more " + comparative(adjective)',
      prevalence: 0.25,
      apply: (p) => (p.tpl === 'long' ? null : word(`more ${s(p, 'comp')}`)),
      working: (p) => tr`more + ${s(p, 'comp')} = more ${s(p, 'comp')}`,
      fix: 'A comparative needs one marker, not two: either -er (taller) or “more” (more expensive), never both.',
    },
    // Overgeneralisation of the regular rule (Richards 1971; "regularization" in Dulay, Burt & Krashen 1982).
    {
      id: 'eng-comparative/er-everything',
      name: 'Er-adder',
      plain: 'You add -er to every adjective, also to the long and the irregular ones.',
      code: 'adjective + "er"',
      prevalence: 0.2,
      apply: (p) => (p.tpl === 'long' || p.tpl === 'irregular' ? word(s(p, 'er')) : null),
      working: (p) => tr`${s(p, 'base')} + er = ${s(p, 'er')}`,
      fix: 'Long adjectives take “more” (more expensive), and good and bad have their own forms: better and worse.',
    },
    // Ignorance of rule restrictions: the spelling changes before a suffix are skipped (Richards 1971).
    {
      id: 'eng-comparative/glue-er',
      name: 'Glue gun',
      plain: 'You glue -er onto the word as it is: no double letter, no y to i, no dropping the e.',
      code: 'adjective + "er"',
      prevalence: 0.2,
      apply: (p) => (p.tpl === 'double' || p.tpl === 'e' || p.tpl === 'y' ? word(`${s(p, 'base')}er`) : null),
      working: (p) => tr`${s(p, 'base')} + er = ${s(p, 'base')}er`,
      fix: 'Short words ending in one vowel + one consonant double it (bigger), consonant + y becomes -ier (happier), and a final e just takes -r (nicer).',
    },
  ],
};

export const moreEnglishFamilies: Family[] = [pluralNouns, thirdPerson, comparatives];
