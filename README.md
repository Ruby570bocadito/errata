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

<p align="center">
  <img src="docs/1-sealed.png" width="230" alt="Before the student answers 3/4 + 1/5, Erra says: I know what you'll write next. I've sealed it.">
  <img src="docs/2-opened.png" width="230" alt="The envelope opens. Erra sealed 4/9; the student wrote 4/9.">
  <img src="docs/3-bug.png" width="230" alt="Your bug: Top-and-bottom adder. You add the tops together and the bottoms together. As code: (a + c) / (b + d).">
</p>

Built for Ryze Hacks 2026 by one student, with AI coding agents. No server, no accounts, and no
chatbot or language model: the diagnosis is classical AI (models of wrong rules, Bayesian
inference, a search for small programs) and all of it runs on the phone.

**Every test and benchmark, how it was made, and where it is weak: [RESULTS.md](RESULTS.md).**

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
- **Nothing to sign up for and nothing leaves the phone.** Progress is stored on the device.
  What you type is kept only while a visit is in progress, in the open tab, so that a reload
  does not lose it, and it is deleted when the visit ends or the tab is closed.

## Numbers, and what they are

| | | |
|---|---|---|
| **83%** | How often the sealed answer was exactly what a simulated student with a library bug wrote next. A baseline that counts which rule explains the most answers gets 84%; always betting on the most common bug, 52% | Simulated |
| **60% quiet, 65% right** | With a bug that is not in the library: how often Erra holds back, and how often the seals it does make come true. A counter that always bets is right 23% of the time; one that bets only when a rule explains every answer is right 75% of the time, but catches only a third of the known bugs | Simulated |
| **0 in 25,200** | Visits by simulated students with no bug in which Errata named one | Simulated |
| **42 of 42** | Skills whose answers agree, on 1,000 exercises each, with a second answer key written by a separate AI agent (same model) that never saw ours | Measured |
| **392 of 392** | Whole visits, every bug in five languages, played in a real Chrome and checked step by step against the engine | Measured |

**No real student has used Errata yet.** Every figure about students comes from simulated
ones, and says so. Numbers with real people will be added here, whatever they are. How each
figure was made, its command, seed, commit and saved file: [RESULTS.md](RESULTS.md).

## Limits

- **On bugs in the library, the Bayesian reasoning is no better than counting.** A baseline that
  sees the same questions and bets on the rule that explains the most answers scores 83.7%
  against Errata's 83.3%. What predicts is the library of 140 rules. What the engine adds is
  choosing the questions (about 3.5 points, which the counter also gets because it sees them)
  and deciding when to speak, with one setting that holds up for known and unknown bugs alike
  ([RESULTS.md](RESULTS.md), section 2).
- **Its confidence is right only on average, and only at the noise it was built for**: 78%
  stated and 80% came true. With noisier students it is overconfident (76% stated, 59% true),
  and with students who break its assumptions too (77% stated, 65% true). It says little about
  which single prediction will come true: its Brier score (0.169) is only slightly better than
  always saying the average hit rate (0.177).
- Both counters bet on a bug for fewer students who know the skill (0.3% and 0.1% of answers,
  against Errata's 1.2%). Errata names a bug only after a sealed prediction comes true, which
  never happened to a student with no bug, but on this measure the counters are ahead.
- The simulated students follow rules from our own library, so those figures are an upper bound.
- Always betting on the most common bug beats Errata in 5 of the 42 skills; counting is ahead
  in 24, Errata in 16, and 2 are tied (noise 10%).
- A student who follows a bug only half the time is told "no bug" in about one visit in five.
- When a student's bug is not in the library, Errata says "not sure" 60% of the time. When it
  seals anyway, it is wrong one time in three, and the opened envelope shows it.
- Most bugs are attributed to the teaching literature from memory. `SOURCES.md` says exactly how
  far each reference was checked; many are marked `plausible`.
- Checked in a desktop browser at phone sizes (Lighthouse 13.8, first screen: accessibility 100,
  best practices 100). Not yet on a range of real phones, and not yet with a real screen reader.
- Three decimal skills cannot take an exercise typed by the student.
- In subtracting fractions every result is positive, so a rule that takes the smaller fraction
  from the larger writes the right answer there and cannot be caught (a tester found this).
- French, Portuguese and Arabic are machine translations nobody has reviewed. Exam mode reads
  notes written in English or Spanish only. Reading aloud depends on the voices a device has.

## Run it

```
npm install
npm run dev       # the app, on http://localhost:5173
npm test          # engine, session, rules, content gates and the second answer key
npm run quality:report   # per skill: how often each bug applies, fails and differs from the others
npm run bench     # simulated students, against two baselines, with calibration
npm run bench:visits     # whole visits
npm run bench:blind      # mistakes written by an agent that never saw the library
npm run bench:unlisted   # rules that are not in the library
npm run build
npx tsx tools/sweep.ts http://localhost:4173/   # every bug, played in a real Chrome (needs npm run preview)
```

What each of these measures, and its results: [RESULTS.md](RESULTS.md).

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
  On 22 exam texts written for the purpose, 7 of them never used to adjust the reader, and 3
  written by testers, it finds every expected skill and no other (`src/quality/exam.test.ts`).
  None is a real student's message yet: that test is still to come.
- `src/packs`: 140 bugs as executable rules, in 42 micro-skills of maths, science and English:
  8 for primary (ages 8–11), 26 for secondary (ages 12–15) and 8 for upper secondary (ages 16–18). Each bug can show its working, and each skill its right procedure.
- `src/quality`: the gates every skill has to pass before it ships ([RESULTS.md](RESULTS.md), section 1).
- `tools/`: the benchmarks, the browser sweep and the phone-size check. Results are saved in
  `benchmarks/`, each with the commit it ran on.
- `gate/`: a 16-question test page used to try the engine with volunteers. It stores nothing
  personal: an optional age band and what was typed, on the volunteer's own device.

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
  Progress stays on the device. The answers of a visit in progress are kept in the tab's own
  storage (`sessionStorage`, `src/app/resume.ts`), checked when read back like everything else,
  and deleted when the visit ends or the tab is closed.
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
