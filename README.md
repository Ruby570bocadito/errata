<p align="center">
  <img src="docs/banner.png" width="100%" alt="Errata. It knows your wrong answer. Finds the bug behind your mistakes, and proves it. Erra, a red cross with arms and legs, stands by an open envelope holding the answer it sealed: 2/16.">
</p>

<p align="center">
  <a href="https://errata-two.vercel.app"><b>Try it on your phone →</b></a>
  &nbsp;·&nbsp;
  <a href="https://youtu.be/lGfQpL4aVEo">Watch the 77-second video</a>
  &nbsp;·&nbsp;
  <a href="#check-it-yourself-in-two-minutes">Check it in two minutes</a>
  &nbsp;·&nbsp;
  <a href="RESULTS.md">Every number, and how it was made</a>
</p>

<p align="center">
  <a href="https://github.com/Ruby570bocadito/errata/actions/workflows/ci.yml"><img alt="checks" src="https://github.com/Ruby570bocadito/errata/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Backend: none" src="https://img.shields.io/badge/backend-none-2f9e44">
  <img alt="Trackers: 0" src="https://img.shields.io/badge/trackers-0-2f9e44">
  <img alt="Works offline" src="https://img.shields.io/badge/works-offline-2f9e44">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-1c7ed6">
</p>

Students rarely fail at random. They repeat one hidden rule, such as adding the tops and the
bottoms of two fractions, and a red cross tells them *that* they were wrong, never *how*.

**Errata finds the rule, and proves it before you answer.** After three or four answers, Erra
seals a prediction of your next wrong answer in an envelope. You answer, the envelope opens, and
there it is: your answer, written down before you gave it. Then Erra shows the rule in words and
as code, and tests you until it can no longer predict you. That is the day the bug is patched.

No chatbot and no language model: the diagnosis is classical AI (executable models of wrong
rules, Bayesian inference, a search for small programs), and all of it runs on the phone.

<p align="center">
  <img src="docs/seal.gif" height="440" alt="The real app. Before the student answers 1/4 + 1/12, Erra says: I know what you'll write next. I've sealed it. The student types 2/16, the envelope opens: Erra sealed 2/16, you wrote 2/16. Your bug: Top-and-bottom adder. Called it!">
  &nbsp;&nbsp;
  <img src="docs/3-bug.png" height="440" alt="Your bug: Top-and-bottom adder. You add the tops together and the bottoms together. As code: (a + c) / (b + d).">
</p>

## How it works

1. **It watches.** You answer a few questions of one skill. Erra weighs every explanation at
   once: you know it, one of the bugs it knows for that skill, or a bug it has never seen. Each next question
   is the one that best tells them apart.
2. **It seals.** When one answer is more likely than all the others put together, Erra seals it:
   a SHA-256 fingerprint of the prediction and a 128-bit secret, which you can copy before you
   answer.
3. **It opens.** Same answer? Erra names your bug, in words and as code, and runs that code on
   your own answers to show it wrote every one of them. A wrong seal shows up too, and Erra names
   no bug it could not predict.
4. **You patch it.** You tell Erra what the bug does wrong. It tests you again, sealing what your
   bug would write, and after three right answers in a row it can no longer predict you.

```mermaid
flowchart LR
    A(["Your answers"]) --> B["Bayesian diagnoser<br/>picks the next question"]
    B --> S["Seals your next<br/>wrong answer"]
    S --> O["Same answer?<br/>Your bug, as code"]
    O --> P(["Re-tests until it<br/>can't predict you"])
    B -. "no rule fits" .-> F["Searches for<br/>a small formula"]
    F -.-> S
```

- **140 bugs as executable rules,** in 42 micro-skills of maths, science and English for ages 8
  to 18. Each bug is a small program: it runs on any question, shows its working and can be
  compared with your answer (`src/packs`).
- **A Bayesian diagnoser** predicts your next answer and picks the question that best separates
  the remaining suspects (`src/engine/diagnoser.ts`).
- **A search for small programs** for the bugs nobody wrote down: when your answers fit no rule in
  the library, it builds formulas over the numbers of the question and keeps the simplest that
  reproduces all of them. *Fool Erra* in the app is this: invent a wrong rule and watch it being
  written as code (`src/engine/synth.ts`).
- **A seal you can check without trusting the app,** with a one-line command for Windows, Mac or
  Linux (`src/engine/sha256.ts`).

## Check it yourself in two minutes

You do not have to trust this page. Open **https://errata-two.vercel.app/#try** on a phone: it
opens *Adding fractions* at once, with the same questions every time.

1. **Get caught.** Answer like a student who adds the tops and the bottoms: 6/8 + 1/2 → 7/10,
   1/4 + 2/6 → 3/10, 4/10 + 1/6 → 5/16. At the fourth question, 1/4 + 1/12, an envelope is sealed.
   Tap its wax seal and copy the fingerprint **before** you answer 2/16.
2. **Check the seal outside the app.** After you answer, open *How do I know Erra didn't cheat?*
   It shows the exact text it sealed and a one-line command. Run it: you get the fingerprint you
   copied.
3. **Look for a server.** Settings shows the requests made to other servers, counted by the
   browser itself. It reads 0, and your browser's Network tab says the same.
4. **Fool Erra.** Invent a wrong rule of your own, follow it for three answers, and watch it
   being written as code.
5. **Take the opening bet.** Open the address without `#try` (`#demo` gives a clean start): Erra
   bets on your answer to one question before it knows anything about you. From there, the same
   stop is *Skip* → *Secondary* → *Path* → *Fractions* → *Adding fractions*.

## The numbers, and what they are

| | What was measured | |
|---:|---|:---:|
| **83%** | How often Erra had predicted a simulated student's next wrong answer exactly (students with a bug from the library). When it seals, it is right 80% of the time. Counting which rule explains the most answers gets 84%; always betting on the most common bug, 52%. | simulated |
| **60%&nbsp;quiet**<br>**65%&nbsp;right** | With a bug that is not in the library: how often Erra holds back, and how often the seals it does make come true. A counter that always bets is right 23% of the time; one that bets only when a rule explains every answer is right 75% of the time, but catches only a third of the known bugs. | simulated |
| **0&nbsp;in&nbsp;25,200** | Visits by simulated students with no bug in which Errata named one. | simulated |
| **42&nbsp;of&nbsp;42** | Skills whose answers agree, on 1,000 draws each (14,504 different exercises, every one in the smallest skills), with a second answer key written by a separate AI agent (same model) that never saw ours. | measured |
| **392&nbsp;of&nbsp;392** | Whole visits played in a real Chrome on the published site and checked step by step against the engine: all 140 bugs, a right-answers visit and a skipped visit per skill in Spanish, and the first bug of each skill in English, French, Portuguese and Arabic. | measured |

**The honest part:** on bugs in the library, the Bayesian engine predicts no better than plain
counting (83.3% against 83.7%). What predicts is the library of 140 rules. What the engine adds is
choosing the questions and deciding when to speak, with one setting that holds up for known and
unknown bugs alike. Commands, seeds, commits and saved files for every figure:
[RESULTS.md](RESULTS.md).

## For a whole class, with no names in the codes

A teacher opens `#profe` (or *Prepare a class check* in Settings), picks one to three stops and
shares a link or a QR. Each student plays on their own phone and ends with a short code, such as
`93WX-1T88-DRM`, that holds the results and nothing else: which skill, what Erra concluded, how
many predictions it sealed and whether one came true, and whether the student recognised the
rule. No name, no answers, no device. The student sends it only if they want, by whatever the
class already uses.

The teacher pastes the codes, or the whole class chat, and sees the class: which bugs, how many
students, what to explain again, and how many of Erra's sealed predictions came true in that
room. The app stores and sends nothing: the check travels after the `#` of the link, which
browsers never send to a server. Codes carry a checksum, and a check number keeps last week's
codes apart.

## Made for a student having a bad day

- **The mistake belongs to the bug, not to you.** A bug has a name and a face, and bugs get
  patched. Nothing in the app says you are bad at maths.
- **No streaks, lives, rankings, timers or notifications.** Nothing punishes a day off. Late at
  night Erra is asleep and does not ask you to study.
- **One slip is called a slip.** Errata only names a bug it has predicted in advance.
- **For different readers.** Calm mode, three text sizes, the system's reduced-motion setting, a
  comfortable-reading mode, a listen button that uses only voices on the device, and labels for
  screen readers.
- **Five languages.** English and Spanish, plus French, Portuguese and Arabic in beta (machine
  translations nobody has reviewed yet). Arabic reads right to left, with the maths kept in its
  own order.

## Privacy and security

Errata has no backend, no accounts and no analytics. That is enforced and shown, not just said:

- **The browser blocks every other server.** The site is served with a Content-Security-Policy
  whose `default-src` is `'none'` and whose `connect-src` is `'self'` (`vercel.json`). No inline
  script, no third-party code, no CDN: the font is in the repository.
- **A counter in Settings** shows the requests made to other servers since the app was opened, as
  counted by the browser's own Resource Timing list. It reads 0.
- **The seal can be checked outside the app.** What is sealed is `secret|question|predicted
  answer`, where the secret is 128 random bits, so nobody who sees only the fingerprint can open
  the envelope early by trying every possible answer. Afterwards a one-line command for PowerShell, `shasum` or `sha256sum`
  gives the fingerprint you copied. Tests run those commands in real shells.
- **It works with no connection** once opened. Progress stays on the device. The answers of a
  visit in progress live only in the open tab (`sessionStorage`) and are deleted when the visit
  ends or the tab is closed.
- **Every push** runs types, tests, a search for keys and tokens, `npm audit`, the build and a
  size budget: first visit 194 KB compressed in English (the app then keeps about 40 KB more for
  offline use), at most 230 KB in any language, budget 240 KB (`.github/workflows/ci.yml`).

<details>
<summary><b>Threat model</b></summary>

- **What there is to protect:** which mistakes a child makes. It never leaves the device, so
  there is no database to breach and nothing to subpoena.
- **Input:** what the student types or pastes. It is parsed as a number, a word or a list of
  topic names; it is never run, never put into the page as HTML and never sent.
- **A cheating app:** the reason for the seal. The prediction is committed with SHA-256 over a
  128-bit secret from the browser's cryptographic source before the answer, and can be checked
  with tools the app does not control. The green "fingerprint matches" line inside the app is the
  app checking itself: the proof is the fingerprint you copied beforehand.
- **Injected code:** the policy allows scripts only from the site itself, with no inline script
  and no third-party code. The policy is set by the host (`vercel.json`), so the single-file
  build and the development server do not have it.
- **Stored data:** what the app reads back from the device is checked field by field, and an
  error while drawing a screen leads to a rescue screen, not a blank page.
- **The build:** dependencies are locked and audited by the CI workflow. Three ship to the
  browser: React, React DOM and `qrcode-generator` (only on the teacher's screen, to draw the QR
  inside the page). The app's own code calls no other server.
- **Class codes:** made on the student's phone, sent only by the student, and holding only results
  (skill, outcome, bug, number of sealed predictions, whether the rule was recognised), the check's
  number and a random 16-bit tag. They are pseudonymous, not anonymous: anyone who sees a code
  learns those results, and in a class chat it arrives under the sender's name, which the app
  tells the student before they send it. And they can be forged: the checksum catches typing
  mistakes, not cheating. Without a server nothing can sign them; it is the price of collecting
  nothing, and the check is a teaching aid, not an exam.
- **Not protected:** a shared or unlocked phone (anyone holding it can read the progress), a
  hostile browser extension, and a student who looks up the answer. Someone with the browser's
  developer tools on that phone can also read a prediction before answering: it is in the page's
  memory, and its secret stays in the tab until the answer so that a reload shows the same
  fingerprint. The seal protects the student from the app, not the app from the student, and it
  proves when the prediction was made, not that it was clever.

</details>

## Limits

- **The students in the figures are simulated,** and they follow rules from our own library, so
  those figures are an upper bound.
- **On bugs in the library, the Bayesian reasoning is no better than counting** (83.3% against
  83.7%; [RESULTS.md](RESULTS.md), section 2).
- **Its confidence is right only on average, and only at the noise it was built for:** 78% stated
  and 80% came true. With noisier students it is overconfident (76% stated, 59% true).
- **Not yet tried on a range of real phones or with a real screen reader.** It was checked in a
  desktop browser at phone sizes, where the main screens fit from 360 × 640 to 430 × 932.

<details>
<summary><b>All the limits</b></summary>

- With students who break its assumptions too, its confidence is off as well (77% stated, 65%
  true). It says little about which single prediction will come true: its Brier score (0.169) is
  only slightly better than always saying the average hit rate (0.177).
- Both counters bet on a bug for fewer students who know the skill (0.3% and 0.1% of answers,
  against Errata's 1.2%). Errata names a bug only after a sealed prediction comes true, which
  never happened to a student with no bug, but on this measure the counters are ahead.
- Always betting on the most common bug beats Errata in 5 of the 42 skills; counting is ahead in
  24, Errata in 16, and 2 are tied (noise 10%).
- A student who follows a bug only half the time is told "no bug" in about one visit in five.
- When a student's bug is not in the library, Errata says "not sure" 60% of the time. When it
  seals anyway, it is wrong one time in three, and the opened envelope shows it.
- Most bugs are attributed to the teaching literature from memory. `SOURCES.md` says exactly how
  far each reference was checked; many are marked `plausible`.
- Three decimal skills cannot take an exercise typed by the student.
- In subtracting fractions every result is positive, so a rule that takes the smaller fraction
  from the larger writes the right answer there and cannot be caught (a tester found this).
- French, Portuguese and Arabic are machine translations nobody has reviewed. Exam mode reads
  notes written in English or Spanish only. Reading aloud depends on the voices a device has.
- Exam mode has only been tested on exam texts written for the purpose: 22 of ours (7 never
  used to adjust the reader) and 3 by testers. It finds every expected skill and no other in all
  of them.

</details>

## Run it

```bash
npm install
npm run dev       # the app, on http://localhost:5173
npm test          # engine, session, rules, content gates and the second answer key
```

<details>
<summary><b>Benchmarks and the browser sweep</b></summary>

```bash
npm run quality:report   # per skill: how often each bug applies, fails and differs from the others
npm run bench            # simulated students, against two baselines, with calibration
npm run bench:visits     # whole visits
npm run bench:blind      # mistakes written by an agent that never saw the library
npm run bench:unlisted   # rules that are not in the library
npm run build
npx tsx tools/sweep.ts http://localhost:4173/   # every bug, played in a real Chrome (needs npm run preview)
```

What each of these measures, and its results: [RESULTS.md](RESULTS.md).

</details>

<details>
<summary><b>Map of the code</b></summary>

- `src/engine`: the diagnosis engine. Exact fractions, answer parsing, and a Bayesian diagnoser
  that keeps a belief over "knows it", each known bug and "unknown bug", predicts the next answer
  and picks the question that best separates the remaining bugs. `session.ts` is the visit to a
  skill as a state machine, and `sha256.ts` is the seal.
- `src/engine/synth.ts`: working out a bug nobody wrote down. A plain search (no language model,
  no network) builds small formulas over the numbers of the question, runs each one on the
  answers already given and keeps the simplest that reproduces all of them. Then it has to pass a
  sealed prediction, like any other bug.
- `src/engine/entry.ts`: "I got this one wrong". The student brings one exercise from class and
  what they wrote. Each skill's own exercises are read as shapes ("□/□ + □/□") whose numbers can
  be changed, and a shape is only offered when that is known to be safe. One mistake gives
  suspects, never a verdict. Exercises typed at random are compared with the second answer key in
  every shape of every skill (`src/quality/entry.test.ts`).
- `src/engine/exam.ts` and `src/packs/topics.ts`: exam mode. The student pastes what the teacher
  said is on the exam; word lists and exercise patterns, on the device, say which skills are in
  it and show the piece of text that gave each one away. Then a short plan and, on the day, the
  bugs to watch. The pasted text is never stored.
- `src/packs`: 140 bugs as executable rules, in 42 micro-skills: 8 for primary (ages 8–11), 26 for
  secondary (ages 12–15) and 8 for upper secondary (ages 16–18). `curriculum.ts` is the path:
  stages, units, stops.
- `src/app`: the app. `src/i18n`: languages; the English phrase is the key of its translation, so
  new content never breaks a language, and `npm run i18n:check -- fr` finds anything missing.
- `src/quality`: the gates every skill has to pass before it ships ([RESULTS.md](RESULTS.md),
  section 1).
- `tools/`: the benchmarks, the browser sweep and the phone-size check. Results are saved in
  `benchmarks/`, each with the commit it ran on.
- `gate/`: a 16-question test page made to try the engine with volunteers; nobody has used it
  yet. It stores nothing personal: an optional age band and what was typed, on the volunteer's own device.

</details>

## License

MIT for the code. The font is Baloo 2 (SIL Open Font License, `src/app/fonts/OFL.txt`) and is
served from this repository. The icons, the banner and every drawing of Erra are drawn by code
made for this project (`tools/make-icons.ts`, `src/app/Erra.tsx`); there are no third-party
images.

<p align="center"><sub>Made for Ryze Hacks 2026 · <a href="https://errata-two.vercel.app">errata-two.vercel.app</a></sub></p>
