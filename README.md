# Errata

**An app that knows your wrong answer before you write it.**

**Try it: https://errata-two.vercel.app** (best on a phone; add `#demo` for a clean start)

Students rarely fail at random. They repeat one hidden rule, such as adding the tops and the
bottoms of two fractions, and nobody tells them which. A red cross on a test says *that* you
were wrong, never *how*.

Errata finds the rule. It watches three or four answers, then **seals a prediction of your next
wrong answer in an envelope before you give it**. You answer, the envelope opens, and it shows
your rule in words and as code, with the proof. Then you fix it, and Errata tests you until it can
no longer predict you. That is the day you have learned it.

Built for Ryze Hacks 2026 by one student, with AI coding agents. No server, no accounts, and no
chatbot or language model: the diagnosis is classical AI (models of wrong rules, Bayesian
inference, a search for small programs) and all of it runs on the phone.

## Check it yourself in two minutes

You do not have to trust this page. Open https://errata-two.vercel.app on a phone (or run
`npm install` and `npm run dev` and open http://localhost:5173 at phone width), and:

1. **Take the opening bet.** Erra seals what it thinks you will answer to one question, before it
   knows anything about you.
2. **Get caught.** Open *Adding fractions* and answer by adding tops and bottoms (1/2 + 1/3 →
   2/5). At the fourth question an envelope is sealed. Tap its wax seal and copy the fingerprint
   **before** you answer.
3. **Check the seal outside the app.** After you answer, open *How do I know Erra didn't cheat?*
   The app shows the exact text it sealed and a one-line command for Windows, Mac or Linux. Run
   it: the fingerprint is the one you copied.
4. **Look for a server.** Settings shows the requests made to other servers, counted by the
   browser itself. It reads 0. Your browser's Network tab says the same.
5. **Fool Erra.** Invent a wrong rule of your own, follow it for three answers, and watch it
   being written as code.

Add `#demo` to the address for a clean start with the same questions every time.

## For a whole class, with no names in the codes

A teacher opens `#profe` (or "Prepare a class check" in Settings), picks one to three stops and
shares a link or a QR. Each student does the stops on their own phone and, when Erra names a bug,
says whether they recognise it. At the end they get a short code, such as `93WX-1T88-DRM`, which
holds the results and nothing else: which skill, what Erra concluded, how many predictions it
sealed and whether one came true, and whether the student recognised the rule. No name, no
answers, no device. The student sends it only if they want, by whatever the class already uses,
and the app tells them that a code sent from their own account shows the teacher whose it is.
The teacher pastes the codes, or the whole class chat, and sees the class: which bugs, how many
students, what to explain again, and how many of Erra's sealed predictions came true in that room.

The app stores and sends nothing. The check is in the part of the address after `#`, which
browsers never send to a server; the link also carries a number for the check, so codes from
last week's check on the same stops are left out and counted apart. Codes have a checksum, so a
mistyped one is turned away (`src/app/classCode.ts`, tests in `classCode.test.ts`).

## Three numbers, and what they are

| | | |
|---|---|---|
| **83% against 52%** | How often the sealed answer was exactly what a simulated student wrote next, against always betting on the most common bug | Simulated |
| **0 in 25,200** | Visits by simulated students with no bug in which Errata named one | Simulated |
| **42 of 42** | Skills whose answers agree, on 1,000 exercises each, with a second answer key written by a separate AI agent (same model) that never saw ours | Measured |

**No real student has used Errata yet.** Every figure about students on this page comes from
simulated ones, and says so where it appears. Numbers with real people will be added here,
whatever they are.

## Limits

- The simulated students follow rules from our own library, so those figures are an upper bound.
- The simple baseline beats Errata in 5 of the 42 skills.
- A student who follows a bug only half the time is told "no bug" in about one visit in five.
- When a student's bug is not in the library, Errata says "not sure" 60% of the time. When it
  seals anyway, it is wrong one time in three, and the opened envelope shows it.
- Most bugs are attributed to the teaching literature from memory. `SOURCES.md` says exactly how
  far each reference was checked; many are marked `plausible`.
- Checked in a desktop browser at phone sizes (Lighthouse 13.8, first screen: accessibility 100,
  best practices 100). Not yet on a range of real phones, and not yet with a real screen reader.
- Three decimal skills cannot take an exercise typed by the student.
- French, Portuguese and Arabic are machine translations nobody has reviewed. Exam mode reads
  notes written in English or Spanish only. Reading aloud depends on the voices a device has.

## Made for a student having a bad day

- **The mistake belongs to the bug, not to you.** A bug has a name and a face, and bugs get
  patched. Nothing in the app says you are bad at maths.
- **No streaks, lives, rankings, timers or notifications.** Nothing punishes a day off. Late at
  night Erra is asleep and does not ask you to study.
- **One slip is called a slip.** Errata only names a bug it has predicted in advance.
- **For different readers.** Calm mode (no movement, no confetti), three text sizes, the system's
  reduced-motion setting, and a comfortable-reading mode with wider spacing and a plainer
  typeface. A listen button reads Erra's lines, the instruction and the bug aloud, using only
  voices that live on the device. Headings, labels and spoken lines for screen readers. Sounds
  are short, made by the browser's synthesiser, and one switch turns them off.
- **Five languages.** English and Spanish, and French, Portuguese and Arabic marked as beta:
  those three were translated by AI and have not been read by a native speaker yet. Arabic is
  drawn right to left, with the maths inside each sentence kept in its own order.
- **Nothing to sign up for and nothing leaves the phone.** Progress is stored on the device;
  what you type is never stored.

## Run it

```
npm install
npm run dev       # the app, on http://localhost:5173
npm test          # engine, session, rules, content gates and the second answer key
npm run quality:report   # per skill: how often each bug applies, fails and differs from the others
npm run bench     # simulated students
npm run bench:unlisted   # rules that are not in the library
npm run build
npx tsx tools/sweep.ts http://localhost:4173/   # every bug, played in a real Chrome (needs npm run preview)
```

`tools/sweep.ts` plays 392 whole visits in headless Chrome: every one of the 140 bugs in Spanish,
a right-answer visit and a skipped visit for each skill, and the first bug of each skill in the
other four languages. The same visit runs in Node beside it, so every question, sealed answer
and bug name on the screen is checked against the engine. On December 11 it found one visit
where Chrome and Node chose a different question after a near tie; the engine now breaks near
ties the same way everywhere, and the sweep passed 392 of 392
(`benchmarks/sweep-2026-12-11.json`).

## Map of the code

- `src/i18n`: languages. Content is written in English and the English phrase is the key of its
  translation, so new content never breaks a language: it shows in English until its catalog
  catches up. A language is two files, the words of the app and the words of the content, fetched
  only when that language is used, and one check (`npm run i18n:check -- fr`) that the tests
  also run: nothing missing, nothing extra, every value slot kept.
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
  library, a plain search (no language model, no network) builds small formulas over the numbers of the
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
  patterns, on the device and with no language model, say which skills are in it and show the piece of text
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

## How content is checked

A wrong "right answer" is the worst thing a learning tool can show, and the content here is
written with AI agents. So no skill ships on its author's word:

1. **Seven automatic checks on 1,000 generated exercises per skill** (`src/quality/invariants.test.ts`):
   the exercises are sound, the worked solution ends at the right answer, each bug's working
   ends at that bug's answer, each bug is really wrong, every pair of bugs can be told apart,
   and the metadata is complete. The checks are themselves tested with skills broken on purpose.
2. **A second answer key written apart** (`src/quality/oracle.ts`). Its author, a separate AI agent of the same model, saw only what a
   student sees (`quality/samples.json`: title, instruction and a few exercises, no answers) and
   never this project's solutions. The two keys are compared on 1,000 exercises per skill.

Today: 42 skills, 140 bugs, 42,000 exercises, 173 pairs of bugs, 0 issues, 0 disagreements
(`benchmarks/content-quality.json`). Getting there took two rounds: the keys disagreed on
"far" (further and farther are both right, so the word was removed) and on "red" (the second key
was wrong, and its author fixed it).

A bug whose source in the teaching literature we have not verified is marked `plausible` in the
code, and `SOURCES.md` says how far each reference we do cite was checked.

## First numbers (simulated students, December 11, 2026)

42 skills, 1,500 simulated students per skill who follow one bug, but not always: part of their
answers come out right, part follow a different bug that day, and part are near misses.
After three answers, how often had the engine sealed the exact wrong answer that came next?

| Answers that do not follow the bug | Errata | Always betting on the most common bug |
|---|---|---|
| 1 in 10 | 93.1% | 53.8% |
| 2 in 10 | 83.3% | 51.9% |
| 4 in 10 | 54.4% | 46.2% |

Two things to keep in mind when reading this table. The engine's own settings assume about the
middle row's amount of noise, and they were set by hand, not fitted to people: with more noise
it is right only 59% of the times it seals, and we have not yet measured how well its stated
confidence matches how often it is right. And the students are given bugs with the same
frequencies the engine expects.

- In five skills the simple baseline beats the engine on the middle row: three where one bug accounts
  for almost every mistake (multiplying negatives and two English spelling skills) and the two
  "which is bigger" skills, where there is only one possible wrong answer to bet on.
- When a student's bug is left out of the library, the engine says "unsure" 60% of the time; when
  it does seal, it is right 66% of the time.
- A bug is announced to 1.2% of students who know the skill (middle row). This counts a belief
  that crosses the line; in whole visits, below, a bug is only named after a sealed prediction
  comes true, and that never happened to a student with no bug.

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
| Knows it, slips 30% of the time | never | never | 76.7% | 23.3% |
| Knows it, one slip that looks like a bug | never | never | 97.5% | 2.5% |
| Follows a bug every time | 100% | 0% | 0% | 0% |
| Follows it 3 times in 4 | 89.1% | 0.5% | 3.5% | 6.9% |
| Follows it half the time | 54.5% | 0.8% | 22.1% | 22.5% |
| Has two bugs at once | 63.9% (one of them) | 0.6% | 2.0% | 33.6% |

- In 25,200 visits by students with no bug, Erra never named one.
- When it names another bug, the visits we looked at were all of one kind: the student happened
  to slip into their bug only where a narrower bug also explains it, so what Erra named did
  reproduce every wrong answer it saw.
- A student who follows a bug half the time is told "no bug" one visit in five. Most of those
  are visits where the bug did not show at all in the first four answers.
- Two changes came out of this run: "no bug" now needs four right answers instead of three, and
  the question Erra seals is chosen so that the other bugs still in the running would write
  something else. Results: `benchmarks/visits-2026-12-11.json`.

## Mistakes Errata was never shown (December 11, 2026)

Every number above uses students who follow rules from Errata's own library, so it can only show
that Errata finds what it already knows. For this test, the AI agent that wrote the second answer key,
which has never seen the library, wrote 66 student mistakes from scratch for the 42 skills
(`src/quality/blind-bugs.ts`). Simulated students then made those mistakes, and we watched what
Errata did (`npm run bench:blind`, `benchmarks/blind-2026-12-11.json`).

- **59 of the 66 were already in the library** under another name (the same answers on at least
  90% of exercises). For those, Errata named the mistake in 99.3% of visits when the student always
  made it, and in 89.5% when they made it three times in four, and never named a different one.
- **7 were not in the library.** Errata never had their exact name, so the question is what it
  said instead. With a student who always made the mistake:

| What Errata did | Share of visits |
|---|---|
| Named a library bug that is part of the mistake (it writes what the student writes wherever it applies, but applies to fewer exercises) | 64.3% |
| Worked out a rule of its own that matches | 5.7% |
| Named a bug the student contradicts | 14.3% |
| Said "no bug" | 6% |
| Said "not sure" | 9.8% |

The 14.3% comes from two of the seven mistakes: off-by-one exponents in scientific notation, and
adding "-er" to every adjective. We tried a guard that holds back when an answer fits no known bug;
it moved that figure by less than one point, so it was not kept. The students in this test are
still simulated: what is independent is the list of mistakes, not the students.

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
- **Stored data is not trusted.** What the app reads back from the device is checked field by
  field, and an error while drawing a screen leads to a rescue screen, not a blank page.
- Every push runs types, tests, a search for keys and tokens, `npm audit`, the build and a size
  budget (first visit 194 KB compressed in English, 226 KB in Spanish, 229 KB at most; budget
  230 KB):
  `.github/workflows/ci.yml`.

### Threat model

- **What there is to protect:** which mistakes a child makes. It never leaves the device, so
  there is no database to breach and nothing to subpoena.
- **Input:** what the student types or pastes. It is parsed as a number, a word or a list of
  topic names; it is never run, never put into the page as HTML and never sent.
- **A cheating app:** the reason for the seal. The prediction is committed with SHA-256 over a
  128-bit secret before the answer, and can be checked with tools the app does not control.
- **Injected code:** the policy allows scripts only from the site itself, with no inline script
  and no third-party code. The policy is set by the host (`vercel.json`), so the single-file
  build and the development server do not have it.
- **The build:** dependencies are locked and audited by the CI workflow. Three ship to the
  browser: React, React DOM and `qrcode-generator` (only on the teacher's screen, to draw the QR
  inside the page). The app's own code calls no other server.
- **Class codes:** made on the student's phone, sent only by the student, and holding only results
  (skill, outcome, bug, number of sealed predictions, whether the rule was recognised), the check's
  number and a random 16-bit tag. They are pseudonymous, not anonymous: anyone who sees a code
  learns those results, and in a class chat it arrives under the sender's name. And they can be
  forged: the checksum catches typing mistakes, not cheating. Without a server nothing can sign
  them; it is the price of collecting nothing, and the check is a teaching aid, not an exam.
- **Not protected:** a shared or unlocked phone (anyone holding it can read the progress), a
  hostile browser extension, and a student who looks up the answer. The seal proves when the
  prediction was made, not that it was clever.

## How AI was used

The code in this repository was written with AI coding agents (Claude Code, with Anthropic's
Claude models) directed by the author, who chose the idea, the design and the tests, and tried
every step. Agents also wrote the first version of each skill's content, the French, Portuguese
and Arabic translations, the second answer key and the blind list of mistakes (each without
seeing the code it checks), and played simulated users who tried the published app on a phone
emulator. None of them is a real student or a native reader, and nothing here says otherwise.

The app itself uses no language model. Its "intelligence" is classical: executable models of
wrong rules, Bayesian inference over them, and a search for small programs.

## License

MIT for the code. The font is Baloo 2 (SIL Open Font License, `src/app/fonts/OFL.txt`) and is
served from this repository. The icons and every drawing of Erra are made by this project's own
code (`tools/make-icons.ts`, `src/app/Erra.tsx`); there are no third-party images.
