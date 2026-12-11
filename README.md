# Errata

**An app that knows your wrong answer before you write it.**

Students rarely fail at random. They repeat one hidden rule, such as adding the tops and the
bottoms of two fractions. Errata finds that rule, writes it as code, and proves it: it seals a
prediction of your next wrong answer before you give it. The day it can no longer predict you,
you have learned.

Built for Ryze Hacks 2026 (December 10–17, 2026). Work in progress.

## What is here today

- `src/i18n`: languages. Content is written in English and the English phrase is the key of its
  translation, so new content never breaks a language: it shows in English until its catalog
  catches up. English and Spanish today (`npm run i18n:extract` lists what is left to translate).
- `src/packs/curriculum.ts`: the path. Stages → units → stops.
- `src/app`: the app. Erra watches a few answers, seals its prediction of the next one, shows
  your bug in words and as code with the proof, lets you correct Erra, and re-tests you until it
  can no longer predict you.
- `src/engine`: the diagnosis engine. Exact fractions, answer parsing, and a Bayesian diagnoser
  that keeps a belief over "knows it", each known bug and "unknown bug", predicts the next answer
  and picks the question that best separates the remaining bugs. `session.ts` is the visit to a
  skill as a state machine, and `sha256.ts` is the seal: the prediction is hashed before you
  answer and opened afterwards.
- `src/engine/synth.ts`: working out a bug nobody wrote down. When the answers fit no rule in the
  library, a plain search (no AI, no network) builds small formulas over the numbers of the
  question, runs each one on the answers already given and keeps the simplest that reproduces
  all of them. Then it has to pass a sealed prediction, like any other bug. "Fool Erra" in the
  app is this: invent a wrong rule and watch it being written as code.
- `src/engine/entry.ts`: "I got this one wrong". The student brings one exercise from class and
  what they wrote. No skill has code for this: each skill's own exercises are read as shapes
  ("□/□ + □/□") whose numbers can be changed, and a shape is only offered when that is known to be
  safe. One mistake gives suspects, never a verdict; the visit then starts from that mistake and
  has to pass a sealed prediction like any other. Exercises typed at random are compared with the
  second answer key in every shape of every skill (`src/quality/entry.test.ts`).
- `src/engine/exam.ts` and `src/packs/topics.ts`: exam mode. The student pastes what the teacher
  said is on the exam (a chat message, a syllabus, a sheet of exercises). Word lists and exercise
  patterns, on the device and with no AI, say which skills are in it and show the piece of text
  that gave each one away; a list of topics Errata does not have lets it say "these I can't help
  with yet" instead of keeping quiet. Then a short plan (a few stops a day, or twenty minutes the
  night before) and, on the day, the bugs to watch. The pasted text is never stored.
  On 22 exam texts written for the purpose, 7 of them never used to adjust the reader, it finds
  every expected skill and no other (`src/quality/exam.test.ts`). They are our own texts, not
  real students' messages: that test is still to come.
- `src/packs`: 140 bugs as executable rules, in 42 micro-skills of maths, science and English:
  8 for primary (ages 8–11), 26 for secondary (ages 12–15) and 8 for upper secondary (ages 16–18). Each bug can show its working, and each skill its right procedure.
- `src/quality`: the gates every skill has to pass before it ships (see "How content is checked").
- `tools/benchmark.ts`: simulated students with slips. Results are saved in `benchmarks/`.
- `gate/`: a 16-question test page used to try the engine with volunteers. It stores nothing
  personal: an optional age band and what was typed, on the volunteer's own device.

## Run it

```
npm install
npm run dev       # the app, on http://localhost:5173
npm test          # engine, session, rules, content gates and the second answer key
npm run quality:report   # per skill: how often each bug applies, fails and differs from the others
npm run bench     # simulated students
npm run bench:unlisted   # rules that are not in the library
npm run build
```

## How content is checked

A wrong "right answer" is the worst thing a learning tool can show, and the content here is
written with AI agents. So no skill ships on its author's word:

1. **Seven automatic checks on 1,000 generated exercises per skill** (`src/quality/invariants.test.ts`):
   the exercises are sound, the worked solution ends at the right answer, each bug's working
   ends at that bug's answer, each bug is really wrong, every pair of bugs can be told apart,
   and the metadata is complete. The checks are themselves tested with skills broken on purpose.
2. **A second answer key written apart** (`src/quality/oracle.ts`). Its author saw only what a
   student sees (`quality/samples.json`: title, instruction and a few exercises, no answers) and
   never this project's solutions. The two keys are compared on 1,000 exercises per skill.

Today: 42 skills, 140 bugs, 42,000 exercises, 173 pairs of bugs, 0 issues, 0 disagreements
(`benchmarks/content-quality.json`). Getting there took two rounds: the keys disagreed on
"far" (further and farther are both right, so the word was removed) and on "red" (the second key
was wrong, and its author fixed it).

A bug whose source in the teaching literature we have not verified is marked `plausible` in the
code, and `SOURCES.md` says how far each reference we do cite was checked.

## First numbers (simulated students, December 11, 2026)

42 skills, 1,500 simulated students per skill who follow one bug and slip now and then.
After three answers, how often had the engine sealed the exact wrong answer that came next?

| Slips | Errata | Always betting on the most common bug |
|---|---|---|
| 5% | 93.1% | 53.6% |
| 10% | 83.2% | 51.9% |
| 20% | 54.4% | 46.1% |

- In five skills the simple baseline beats the engine at 10% slips: three where one bug accounts
  for almost every mistake (multiplying negatives and two English spelling skills) and the two
  "which is bigger" skills, where there is only one possible wrong answer to bet on.
- When a student's bug is left out of the library, the engine says "unsure" 60% of the time; when
  it does seal, it is right 66% of the time.
- A bug is announced to 1.2% of students who know the skill (10% slips).

These students follow rules from our own library, so this is an upper bound. Numbers with real
people will be added here, whatever they are. Results: `benchmarks/simulated-2026-12-11.json`
(the earlier runs, with 12, 26 and 34 skills, are kept beside it).

## Whole visits, with harder students (December 11, 2026)

The table above looks at one prediction. This one plays the whole visit (`npm run bench:visits`),
200 simulated students of each kind per skill, and asks what a student would ask: when Erra says
"this is your bug", is it?

| Student | Erra names their bug | Names another | Says "no bug" | Says "not sure" |
|---|---|---|---|---|
| Knows it, slips 15% of the time | never | never | 94.9% | 5.1% |
| Knows it, slips 30% of the time | never | never | 76.8% | 23.2% |
| Knows it, one slip that looks like a bug | never | never | 97.6% | 2.4% |
| Follows a bug every time | 100% | 0% | 0% | 0% |
| Follows it 3 times in 4 | 89.1% | 0.5% | 3.5% | 6.9% |
| Follows it half the time | 54.5% | 0.8% | 22.1% | 22.6% |
| Has two bugs at once | 64.0% (one of them) | 0.6% | 1.9% | 33.5% |

- In 25,200 visits by students with no bug, Erra never named one.
- When it names another bug, the visits we looked at were all of one kind: the student happened
  to slip into their bug only where a narrower bug also explains it, so what Erra named did
  reproduce every wrong answer it saw.
- A student who follows a bug half the time is told "no bug" one visit in five. Most of those
  are visits where the bug did not show at all in the first four answers.
- Two changes came out of this run: "no bug" now needs four right answers instead of three, and
  the question Erra seals is chosen so that the other bugs still in the running would write
  something else. Results: `benchmarks/visits-2026-12-11.json`.

## Rules that are not in the library (December 10, 2026)

We wrote 22 wrong rules that are not in the library and followed each one exactly on three
questions, five times with different questions (`npm run bench:unlisted`). A rule counts as
worked out only if it then answers six unseen questions exactly like the invented one.

- 19 rules we expected to be in reach (95 runs): worked out at once in 90, after one failed
  sealed prediction and a second search in 3, a wrong rule in 1, "I can't" in 1.
- 3 rules we expected to be out of reach: two were refused every time (one needs six numbers,
  one writes the word backwards). The third, "divide by 3.6 and round down", turned out to be
  the same as a formula the search can write, and it found it.

The search uses at most four numbers from the question and one kind of exercise at a time.

## Privacy and security

Errata has no server, no accounts and no analytics. That is enforced and shown, not just said:

- **The browser blocks any other server.** The site is served with a Content-Security-Policy whose
  `default-src` is `'none'` and whose `connect-src` is `'self'` (`vercel.json`; `npm run preview`
  serves the build with the same headers). No inline script, no third-party code, no CDN: the font
  is in the repository.
- **A counter in Settings** shows the requests made to other servers since the app was opened, as
  counted by the browser's own Resource Timing list. It reads 0.
- **The seal can be checked outside the app.** What is sealed is `secret|question|predicted answer`,
  where the secret is 128 random bits from the browser's cryptographic source, so the envelope
  cannot be opened early by trying every possible answer. Its fingerprint (SHA-256) can be copied
  before answering. Afterwards the app shows the exact sealed text and a one-line command for
  Windows (PowerShell), Mac (`shasum`) or Linux (`sha256sum`) that gives the same fingerprint.
  Tests run the commands in a real shell and in PowerShell. The green "fingerprint matches" line
  inside the app is the app checking itself: the proof is the fingerprint you copied beforehand.
- **It works with no connection** once opened: a small service worker keeps the app's own files.
  Progress stays on the device; what is typed is never stored.
- **Threat model in one line:** the only thing Errata reads from outside is what the student
  types, and it is parsed as a number or a word, never run or sent.
- Every push runs types, tests, a search for keys and tokens, `npm audit`, the build and a size
  budget (first visit 197 KB compressed, budget 230 KB): `.github/workflows/ci.yml`.

## How AI was used

The code in this repository was written with AI coding agents (Claude Code) directed by the
author, who chose the idea, the design and the tests, and tried every step.

## License

MIT
