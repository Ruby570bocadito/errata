import { bidi, contentLang, registerCatalog, type Lang } from './tr';

// The words of the app itself (buttons, Erra's lines, settings), by language.
// English is the reference: a language that lacks a line falls back to it.

export interface LangInfo {
  id: Lang;
  /** The language's own name for itself. */
  name: string;
  dir: 'ltr' | 'rtl';
  /** Machine-translated and not yet checked by a native speaker. */
  beta: boolean;
  /** Writes 3,6 where English writes 3.6. */
  comma: boolean;
}

export const LANGS: LangInfo[] = [
  { id: 'en', name: 'English', dir: 'ltr', beta: false, comma: false },
  { id: 'es', name: 'Español', dir: 'ltr', beta: false, comma: true },
  { id: 'fr', name: 'Français', dir: 'ltr', beta: true, comma: true },
  { id: 'pt', name: 'Português', dir: 'ltr', beta: true, comma: true },
  { id: 'ar', name: 'العربية', dir: 'rtl', beta: true, comma: false },
];

const en = {
  // navigation
  'nav.path': 'Path',
  'nav.bugs': 'Bugs',
  'nav.fool': 'Fool Erra',
  'nav.settings': 'Settings',
  'nav.back': 'Back',
  'nav.close': 'Close',

  // first time
  'intro.skip': 'Skip',
  'intro.language': 'Language',
  'intro.bet': 'Before I introduce myself: a bet. I’ve sealed what I think you’ll write.',
  'intro.betNote': 'A bet made before I know you. After a few of your answers I do much better.',
  'intro.fell': 'Told you. And we’ve only just met.',
  'intro.right': 'You’re not easy. Good: that’s why I ask more than one question.',
  'intro.other': 'Didn’t see that coming. Interesting.',
  'intro.toHow': 'How does this work?',
  'intro.how1': 'Your mistakes aren’t random. You follow a rule that is slightly off, every time. That’s a bug.',
  'intro.how1.cap': 'Same slip, three times',
  'intro.how2': 'I watch a few answers. Then I seal my guess of your next one, before you write it.',
  'intro.how3': 'If I’m right, I show you the bug. You patch it, and I can’t predict you anymore.',
  'intro.again': 'See the intro again',
  'first.stage': 'Where are you now?',
  'first.stageHint': 'You can change it whenever you like.',
  'first.calm': 'No lives, no streaks to lose, no clock. Just bugs to catch.',
  'first.next': 'Next',

  // stages
  'stage.primary': 'Primary',
  'stage.secondary': 'Secondary',
  'stage.upper': 'Upper secondary',
  'stage.primary.ages': 'Ages 8–11',
  'stage.secondary.ages': 'Ages 12–15',
  'stage.upper.ages': 'Ages 16–18',
  'stage.soon': 'Stops arriving this week',

  // path
  'path.hello.first': 'Pick a stop. I’ll guess your wrong answer before you write it.',
  'path.hello.back': 'Back for more? I’m waiting at your next stop.',
  'path.hello.alive': 'One of your bugs is still alive. Shall we patch it?',
  'path.hello.done': 'Nothing left to catch on this stage. For now.',
  'path.empty': 'I’m still setting traps for this stage. New stops arrive every day.',
  'path.emptyGo': 'Go to Secondary',
  'path.private': 'No account. Nothing you type leaves this device.',
  'path.change': 'Change stage',
  'path.count': "Stops visited: {0} of {1}",
  'today.title': 'Today',
  'today.patch': 'Patch {0}',
  'today.first': 'Your first stop: the bug I just caught you with',
  'today.new': 'I’ll seal your wrong answer before you write it.',
  'today.minutes': 'A few minutes',
  'today.start': 'Start',
  'today.fool': 'Try to fool me',
  'status.new': 'New',
  'status.alive': 'Bug found',
  'status.patched': 'Patched',
  'status.clean': 'No bug',
  'status.unsure': 'No pattern',

  // bugs
  'bugs.title': 'Your bugs',
  'bugs.summary': 'Patched: {0} · Alive: {1}',
  'bugs.none': 'I haven’t caught you with anything yet. Yet.',
  'bugs.noneHint': 'Practise a stop and the bugs I find will live here until you patch them.',
  'bugs.pick': 'Go to today',
  'bugs.patched': 'patched',
  'bugs.alive': 'still alive',
  'bugs.patch': 'Patch it',

  // fool Erra
  'fool.title': 'Invent your own wrong rule',
  'fool.hello': 'Make up a wrong rule and stick to it for three questions. I’ll write it as code, then seal your next answer.',
  'fool.pick': 'Pick where to try',
  'fool.banner': 'Think you can fool me?',
  'fool.bannerHint': 'Invent your own wrong rule. I’ll write it as code.',

  // settings
  'settings.language': 'Language',
  'settings.stage': 'Stage',
  'settings.calm': 'Calm mode',
  'settings.calmHint': 'No movement and no confetti.',
  'settings.text': 'Text size',
  'settings.text.1': 'Normal',
  'settings.text.2': 'Large',
  'settings.text.3': 'Larger',
  'settings.seal': 'How the seal works',
  'settings.sealText': "Before you answer, Erra writes down its guess and shows you its fingerprint (a SHA-256 hash). A fingerprint cannot be changed afterwards. When the seal opens you can check that the guess and the fingerprint match, so Erra cannot cheat. You can also check it outside the app: after each sealed answer, “How do I know Erra didn’t cheat?” gives a one-line command for Windows, Mac or Linux.",
  'settings.privacy': 'Privacy',
  'settings.privacyText': 'Errata has no accounts and no server. Your progress is stored on this device only, and what you type is never stored at all.',
  'settings.erase': 'Erase my progress',
  'settings.eraseSure': 'Tap again to erase everything on this device',
  'settings.about': 'About',
  'settings.aboutText': "Errata finds the hidden rule behind your mistakes and proves it by predicting your next wrong answer. There is no chatbot and no language model behind Erra: it is classical AI, rule models and probability, running on this device with no server, and every prediction can be checked with SHA-256. Built for Ryze Hacks 2026.",
  'settings.on': 'On',
  'settings.off': 'Off',

  // session: Erra's lines
  'erra.hunt.0': 'Just answer. No right or wrong yet: I’m watching how you think.',
  'erra.hunt.1': 'Hm. Writing that down.',
  'erra.hunt.2': 'Interesting…',
  'erra.hunt.3': 'One more. I’m starting to see something.',
  'erra.hunt.5': "One more, and I decide.",
  'erra.fool.0': 'Invent a wrong rule. Any rule. Use it on three questions and I’ll write it as code.',
  'erra.fool.1': 'Go on.',
  'erra.fool.2': 'One more with the same rule.',
  'erra.searching': 'I’ve never seen this one. Give me a second…',
  'erra.call': 'I know what you’ll write next. I’ve sealed it.',
  'erra.call.custom': 'Nobody taught me this bug. But I think I worked it out. Sealed.',
  'erra.call.fool': 'Nice try. I know this one already. Sealed.',
  'erra.bug': "This is your bug. I’m wearing it so you can see it.",
  'erra.bug.custom': 'Got you. I wrote your rule myself.',
  'erra.teach': 'Your turn to be the teacher. I solved this one my way.',
  'erra.teach.miss': 'Not that one. Look at my working again.',
  'erra.fix': 'Fine, you caught me. Here’s how it should go.',
  'erra.retest.0': 'Now prove it. I’ve sealed what I would write.',
  'erra.retest.1': "That one was yours. Again.",
  'erra.retest.2': 'One more and I’m patched. Not a fan.',
  'erra.patched': 'Can’t predict you anymore. Well played.',
  'erra.alive': 'Still here. No bug leaves first time. Rematch?',
  'erra.clean': 'Nothing to catch here. You’ve got this.',
  'erra.clean.fool': 'Those were the right answers. Invent a wrong rule!',
  'erra.unsure': 'I can’t call it. I’d rather say so than guess.',
  'erra.beaten': 'You beat me.',
  'erra.reveal.surprise': 'Huh. You surprised me.',
  'erra.reveal.losing': "I got it wrong again. I’m losing you…",
  'erra.reveal.right': "I sealed the wrong answer and you wrote the right one. Point to you.",
  'erra.reveal.still': 'Still me! That’s exactly what I’d write.',
  'erra.reveal.other': "A slip, not the bug: it isn’t what I sealed. Nothing changes. Next one.",

  // session: screens
  'meter.watching': 'Watching how you think',
  'meter.invented': 'Your invented rule',
  'meter.strength': 'Bug strength',
  'meter.bug': 'Your bug',
  'q.answer': 'Answer',
  'q.yourAnswer': 'Your answer',
  'q.skip': 'I don’t know',
  'q.next': 'Next',
  'q.badNumber': 'I can’t read that number. Try 7, −3, 5/4 or 0.25',
  'q.empty': 'Write an answer first, or tap “I don’t know”.',
  'key.delete': 'Delete',
  'key.fraction': 'Fraction bar',
  'key.minus': 'Minus',
  'key.point': 'Decimal point',
  'key.clear': 'Clear',
  'seal.sealed': 'Prediction sealed',
  'seal.opened': 'Seal opened',
  'seal.show': 'Show the fingerprint of this seal',
  'seal.fingerprint': 'The fingerprint of my guess. It was fixed before you answered and can’t be changed.',
  'seal.why': 'How do I know Erra didn’t cheat?',
  'seal.explain': 'Before you answered, Erra showed the fingerprint (SHA-256) of its prediction. A fingerprint can’t be changed afterwards. For real proof, copy it before you answer and compare it afterwards.',
  'seal.ok': '✓ The fingerprint matches the sealed answer (the app checking itself).',
  'seal.bad': '✗ The fingerprint does not match.',
  'reveal.bugSaid': 'Your bug said',
  'reveal.sealed': 'Erra sealed',
  'reveal.you': 'You wrote',
  'reveal.right': '✓ That’s right.',
  'reveal.rightWas': 'The right answer was {0}.',
  'bug.unlisted': 'A bug nobody taught me',
  'bug.yours': 'Your bug',
  'bug.ownRule': 'Your own rule',
  'bug.wroteCode': 'I wrote it as code',
  'bug.asCode': 'The same rule, as code',
  'bug.lastQuestion': 'On the last question:',
  'bug.proof': 'Proof: the rule, run on your questions',
  'bug.reproduces': 'It reproduces {0} of your {1} wrong answers, exactly.',
  'bug.searched': 'I ran {0} rules on your first answers. This is the simplest one that reproduces all of them. Then I sealed what it would give next, and it matched.',
  'bug.notYou': 'The mistake is the bug, not you. Bugs get patched.',
  'bug.fix': 'Fix this bug',
  'bug.another': 'Try another rule',
  'table.question': 'Question',
  'table.you': 'You',
  'table.rule': 'The rule',
  'table.right': 'Right answer',
  'teach.working': 'Erra’s working',
  'teach.ask': 'What would you tell Erra?',
  'fix.title': 'The fix',
  'fix.rightWay': 'The right way: {0}',
  'fix.try': 'Try it yourself',
  'end.patched': 'Bug patched',
  'end.patchedText': '{0} right answers, each one against a sealed prediction of what your bug would write.',
  'end.comeBack': 'Come back in a few days. If I still can’t predict you, it’s really gone.',
  'end.alive': 'Still alive',
  'end.clean': 'No bug found',
  'end.cleanText': 'I sealed “you’ll get it right” and you did, {0} times out of {1}.',
  'end.noRule': 'No rule found',
  'end.noSingle': 'No single rule',
  'end.noRuleText': 'I ran {0} rules on your answers and none reproduces all of them.',
  'end.noSingleText': 'Your answers don’t follow one bug I know. Here is what happened.',
  'end.limit': 'I can only work out rules that use up to {0} numbers from the question. Yours is bigger, or you changed it on the way.',
  'end.back': 'Back',
  'end.again': 'Go again',
  'end.retry': 'Try again',
  'end.invent': 'Invent a wrong rule',
  'think.title': 'Working out your rule',
  'think.tried': 'rules tried',
  'think.text': 'Each candidate is run on your {0} answers. Only a rule that reproduces every one of them survives. No AI, no network: a plain search on this device.',
  'net.title': 'Requests to other servers since you opened Errata',
  'net.own': 'Files of the app itself, loaded from this site: {0}',
  'net.why': 'Counted by your browser, not by us. On the published site the browser also blocks any connection to another server.',
  'seal.copy': 'Copy',
  'seal.copied': 'Copied',
  'seal.outside': 'Check it yourself, outside the app. This is the exact text that was sealed:',
  'seal.command': 'On a computer, this command gives its fingerprint. It has to match the one above.',
  'seal.system': 'Which computer',
  'seal.on.windows': 'Windows (PowerShell)',
  'seal.on.mac': 'Mac',
  'seal.on.linux': 'Linux',
  'mistake.title': 'I got this one wrong',
  'mistake.cardTitle': 'Got one wrong in class?',
  'mistake.cardText': 'Bring it. I’ll tell you which bug it looks like.',
  'mistake.pick': 'What was the exercise about?',
  'mistake.kind': 'What did it look like?',
  'mistake.numbers': 'Put your numbers in the boxes.',
  'mistake.word': 'Which word was it?',
  'mistake.yours': 'Your exercise',
  'mistake.cant': 'I can’t read that one yet. Check the numbers; it may be a kind of exercise I don’t have.',
  'mistake.noWord': 'I don’t have that word yet.',
  'mistake.wrote': 'What did you write?',
  'mistake.wroteLine': 'Now write exactly what you answered, even if you know it’s wrong.',
  'mistake.look': 'Look at it',
  'mistake.right': 'That one is right. No bug here.',
  'mistake.one': 'I have a suspect. But one mistake is not proof.',
  'mistake.many': '{0} suspects. One mistake can’t tell them apart.',
  'mistake.none': 'No bug I know gives that answer.',
  'mistake.noneText': 'It may be a slip, or a rule nobody taught me. With a few more answers I can try to work it out.',
  'mistake.suspect': 'Suspect',
  'mistake.withRule': 'With this rule:',
  'mistake.prove': 'Prove it: seal my next answer',
  'mistake.which': 'Find out which one',
  'mistake.more': 'Watch me do a few more',
  'mistake.another': 'Bring another one',
  'erra.brought': 'Let me see one more before I bet.',
  'exam.title': 'Exam',
  'exam.cardTitle': 'Got an exam coming?',
  'exam.cardText': 'Tell me what’s on it. Twenty minutes is enough to start.',
  'exam.when': 'When is it?',
  'exam.tomorrow': 'Tomorrow',
  'exam.inDays': 'In {0} days',
  'exam.otherDay': 'Another day',
  'exam.what': 'What’s on it?',
  'exam.paste': 'Paste what the teacher said, the message from the class chat or the text of the PDF.',
  'exam.hint': 'From a PDF or a photo: copy the text and paste it here.',
  'exam.private': 'It is read on your device and it is not kept.',
  'exam.read': 'See what’s on it',
  'exam.found': "I found {1} stops in what you pasted, and {0} are ticked. A word like “fractions” covers a lot: tap any that is not on the exam to take it out.",
  'exam.foundNone': 'I found nothing of mine in that text. Pick the topics yourself below.',
  'exam.sawIt': 'I saw',
  'exam.notMine': 'On the exam, and I don’t have them yet. Go over these with your book:',
  'exam.pick': 'Or pick the topics yourself',
  'exam.save': 'Prepare this exam',
  'exam.hello.setup': 'Tell me when it is and what’s on it. I’ll tell you honestly what I can help with.',
  'exam.hello.days': '{0} days to go. A few stops a day.',
  'exam.hello.tomorrow': 'It’s tomorrow. Twenty minutes, the important ones first.',
  'exam.hello.today': 'It’s today. Read this once and go.',
  'exam.hello.after': 'How did it go? Bring me what you got wrong.',
  'exam.on': 'Exam on {0}',
  'exam.left.days': '{0} days to go',
  'exam.left.tomorrow': 'It’s tomorrow',
  'exam.left.today': 'It’s today',
  'exam.left.after': 'It’s over',
  'exam.today': 'For today',
  'exam.later': 'For the other days',
  'exam.noTime': 'If there is time left',
  'exam.done': 'Looked at already: {0} of {1}',
  'exam.allDone': 'You’ve been through everything I have for this exam.',
  'exam.watch': 'What will try to catch you',
  'exam.watch.alive': 'still alive',
  'exam.watch.patched': 'patched, don’t let it back',
  'exam.watchNone': 'I haven’t caught you with any bug on what’s in this exam yet. Do today’s stops and I’ll know.',
  'exam.watchClean': 'On what’s in this exam I haven’t caught you with anything. You’re in good shape.',
  'exam.change': 'Change what’s on it',
  'exam.remove': 'Remove this exam',
  'exam.after': 'Bring what you got wrong',
  'exam.strip': 'Exam: {0}',
  'exam.progress': '{0} of {1} looked at',
  'q.later': "I’ll correct them all at the end. “I don’t know” is not a mistake.",
  'bug.rights': 'The right answers to these questions',
  'review.why': 'what happened',
  'review.looks': 'It looks like',
  'review.slip': 'It happened once and did not come back: a slip, not a bug.',
  'review.unknown': 'No bug I know gives that answer.',
  'nav.backShort': 'Back',
  'exam.more': 'Add other topics',
  'erra.react.skip': 'Skipping tells me things too.',
  'erra.reveal.right2': "Right again. I can hardly predict you now.",
  'erra.poke.0': 'Yes?',
  'erra.poke.1': 'I’m thinking here.',
  'erra.poke.2': 'Hey, you’re smudging my lines.',
  'erra.poke.3': 'Tickling won’t patch me.',
  'erra.poke.4': 'Okay, enough. Back to it.',
  'erra.poke.insist': 'I’m a bug, not a button.',
  'erra.retest.back': 'There I was again. Let’s go on.',
  'nav.today': 'Today',
  'tile.exam': 'I have an exam',
  'today.unit': 'Your unit',
  'today.all': 'See the whole path ({0} stops)',
  'bugs.code': 'The rule, as code',
  'bugs.rematch': 'Rematch',
  'bug.who': 'Who did that?',
  'erra.caught': 'Called it!',
  'erra.sleep': 'Zzz… going over your mistakes. Kidding. Sleeping.',
  'erra.woke': 'I’m up, I’m up. Where were we?',
  'erra.wait': 'No rush. I’m not going anywhere.',
  'end.noGuess': 'My prediction for next time: no idea.',
  'exam.elsewhere': 'I have these in another stage (change it in Path):',
  'rescue.title': 'Something broke',
  'rescue.text': 'This screen failed. It is a fault in Errata, not something you did.',
  'rescue.retry': 'Try again',
  'rescue.erase': 'Erase my progress and start over',
  'rescue.note': 'Your progress is stored on this device only. Erasing it cannot be undone.',
  'settings.sound': 'Sounds',
  'settings.soundHint': 'Short and quiet. Made on your device.',
  'settings.easy': 'Comfortable reading',
  'settings.easyHint': 'More space between letters and lines, and a plainer typeface.',
  'listen': 'Listen',
  'side.tagline': "An app that knows your wrong answer before you write it.",
  'side.fact1': "No account. No server. Nothing leaves this device.",
  'side.fact2': "Every prediction is sealed before you answer, and you can check the seal yourself.",
  'side.fact3': "No streaks, no lives, no rankings.",
  'side.phone': "Made for a phone. Open this address on yours:",
  'install.title': "Install Errata",
  'install.hint': "It opens like an app and works with no connection.",
  'install.button': "Install",
  'install.ios': "On an iPhone: Share, then “Add to Home Screen”.",
  'install.done': "Installed on this device.",
  'path.hello.aliveNamed': "{0} is still alive. Shall we patch it?",
  'path.hello.count': "Bugs patched so far: {0}. I’m keeping count.",
  'path.hello.morning': "Up early. Two minutes with me and off you go.",
  'path.hello.evening': "One stop and we call it a day.",
  'settings.families': "For families and teachers",
  'settings.familiesText': "Errata looks for the rule behind a student’s mistakes, shows it, and practises until it is gone. It never ranks, times or scores anyone, and it tells a slip apart from a real misconception. There is no account and no personal data: progress stays on this device, what is typed is not stored, and nothing is sent anywhere, so nothing about a child exists on any server. For the same reason a teacher or parent cannot follow a student from afar: to see their bugs, open the Bugs tab with them. To start again, use “Erase my progress” below.",
  'exam.reads': "For now I read exam notes written in English or Spanish. In any other language, pick the topics yourself below.",
  'erra.teach.again': "Me again, same costume. I solved this one my way: what would you tell me?",
  'retest.rule': "Three right answers and it’s patched. If the bug answers for you, you lose one. A slip doesn’t count either way.",
  'exit.title': "Leave it here?",
  'exit.hunt': "If you leave now, this visit doesn’t count: I haven’t seen enough yet.",
  'exit.bug': "{0} stays in your bugs, alive. You can patch it whenever you like.",
  'exit.stay': "Keep going",
  'exit.leave': "Leave",
  'settings.erased': "Done. Everything on this device has been erased.",
  'q.choose': "Tap the bigger one.",
} as const;

export type UiKey = keyof typeof en;


// English is part of the app. Every other language's words arrive with loadLang.
const ui: Partial<Record<Lang, Partial<Record<UiKey, string>>>> = { en };

/** Every line of the app in English: what a translation has to cover. */
export const uiEnglish = (): Record<string, string> => ({ ...en });

/** A line of the app in the current language, with {0}, {1}… filled in. */
export function t(key: UiKey, ...values: Array<string | number>): string {
  const template = ui[contentLang()]?.[key] ?? en[key];
  return bidi(template.replace(/\{(\d+)\}/g, (_, index: string) => String(values[Number(index)])));
}

export function langInfo(lang: Lang): LangInfo {
  return LANGS.find((l) => l.id === lang) ?? LANGS[0];
}

/** The language of the device, when Errata speaks it. */
export function deviceLang(): Lang {
  const wanted = (typeof navigator !== 'undefined' ? navigator.language : 'en').slice(0, 2).toLowerCase();
  return LANGS.find((l) => l.id === wanted)?.id ?? 'en';
}

// Each language is two files: the words of the app (ui.xx.json) and the words of the exercises,
// bugs and worked steps (content.xx.json). Only the language in use is fetched: someone who reads
// English never downloads another one. Adding a language is adding its two files and a line here
// and in LANGS.
type Words = { default: Record<string, string> };
const WORDS: Partial<Record<Lang, () => Promise<[Words, Words]>>> = {
  es: () => Promise.all([import('./ui.es.json'), import('./content.es.json')]),
  fr: () => Promise.all([import('./ui.fr.json'), import('./content.fr.json')]),
  pt: () => Promise.all([import('./ui.pt.json'), import('./content.pt.json')]),
  ar: () => Promise.all([import('./ui.ar.json'), import('./content.ar.json')]),
};
const fetched = new Set<Lang>(['en']);

/** Makes a language ready. Until it is, the app shows in English, which is never wrong. */
export async function loadLang(lang: Lang): Promise<void> {
  if (fetched.has(lang)) return;
  const fetchIt = WORDS[lang];
  if (fetchIt) {
    const [app, content] = await fetchIt();
    ui[lang] = app.default as Partial<Record<UiKey, string>>;
    registerCatalog(lang, content.default);
  }
  fetched.add(lang);
}
