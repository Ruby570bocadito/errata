# Errata: every result, how it was made, and where it is weak

Every figure in the README comes from a run saved in `benchmarks/`. For each one: the command,
the seed, the commit it ran on, the saved file, and what it proves and what it does not.

**No real student has used Errata yet.** Everything here about students is simulated, and says
so. Numbers with real people will go at the top of this page, whatever they are.

## At a glance

| Claim | Figure | Kind | Section |
|---|---|---|---|
| Erra had predicted the next wrong answer exactly (students with a library bug) | 83.3%; when it seals, 79.9% come true (a counting baseline: 83.7%; the most common bug: 51.9%) | Simulated | [2](#2-one-prediction-simulated-students) |
| With a bug that is not in the library, Erra mostly holds back instead of guessing | quiet 60% of the time; 65.5% of its seals come true (a counter that always bets: 22.9%) | Simulated | [2](#2-one-prediction-simulated-students) |
| A student with no bug is never told they have one | 0 in 25,200 visits | Simulated | [3](#3-whole-visits) |
| Its stated confidence matches reality, at the noise it assumes | 78.2% stated, 79.9% came true | Simulated | [2](#calibration) |
| Every skill's answers agree with a second answer key | 42 of 42 skills, 1,000 draws each (14,504 different exercises) | Measured | [1](#1-the-content-is-right) |
| Every bug works in a real browser, as the engine says | 392 of 392 whole visits on the published site (2f50575) | Measured | [6](#6-every-bug-played-in-a-real-browser) |

## 1. The content is right

- **Command:** `npm test` (`src/quality/invariants.test.ts`, `src/quality/oracle.ts`).
  Saved: `benchmarks/content-quality.json` (seed 20261210, 1,000 exercises per skill).
- **What runs:** seven automatic checks on 1,000 generated exercises per skill (the exercise is
  sound, the worked solution ends at the right answer, each bug's working ends at that bug's
  answer, each bug is really wrong, every pair of bugs can be told apart, the metadata is
  complete), and a second answer key compared on the same exercises. The checks are themselves
  tested with skills broken on purpose.
- **Result:** 42 skills, 140 bugs, 42,000 draws (14,504 different exercises: the smallest skills
  have as few as 10, and every one of them is checked), 173 pairs of bugs, 0 issues, 0
  disagreements. It took two rounds: the keys disagreed on "far" (further and farther are both
  right, so the word was removed) and on "red" (the second key was wrong).
- **Proves:** the answers Errata calls right are right, and each bug really writes what it says.
- **Does not prove:** that these are the bugs real students have. The second key was written by
  another AI agent of the same model: independent in what it saw (only what a student sees),
  not in what it knows. Most bugs are attributed to the teaching literature from memory;
  `SOURCES.md` says how far each reference was checked, and many are marked `plausible`.

## 2. One prediction, simulated students

- **Command:** `npm run bench` (`tools/benchmark.ts`). Seed 20261210. Saved:
  `benchmarks/simulated-2026-12-11.json`, which records the commit it ran on (`ranOn`).
- **Setup:** 42 skills, 1,500 simulated students per skill, 8 answers each. A student follows one
  bug, but not always: at noise *n*, *n*/2 of the answers are near-miss slips, *n*/2 come from a
  different bug that day, and *n* are right despite the bug. After three answers, before each
  answer, the engine says what it expects, and seals it when one answer is more likely than all
  the others together. Students who know the skill are run too (500 per skill).
- **Two baselines.** *Most common bug*: always bets on the answer of the most common bug, without
  looking at the student. *Counting*: sees the same questions and earlier answers as the engine,
  gives "knows it" and each rule a point per earlier answer it reproduces exactly, and bets on the
  best (ties: "knows it", then a rule that writes a mistake here, then the more common rule). It
  never abstains. *Quiet counter*: the same, but it bets only when one candidate reproduces
  every earlier answer, and keeps quiet otherwise. Both were added after a reviewer asked what
  the Bayesian reasoning is worth; the quiet counter is the fair comparison for an engine that
  may abstain.

### Errata against both baselines

How often the next wrong answer was predicted exactly:

| Students | Errata | Counting | Most common bug | Errata says "not sure" |
|---|---|---|---|---|
| Noise 5% | 93.1% | 93.0% | 53.8% | 1.6% |
| Noise 10% | 83.3% | 83.7% | 51.9% | 6.0% |
| Noise 20% | 54.4% | 57.0% | 46.2% | 23.4% |
| Mismatched, noise 10% | 64.7% | 65.4% | 37.0% | |
| Noise 10%, questions taken as they come | 79.8% | 80.3% | 54.0% | |

*Mismatched* students break the engine's assumptions: bugs drawn uniformly instead of from its
priors, slips that always go the same way for that student, and a third of the students
switching to another bug after their fourth answer. That setup was written before its first run,
and no parameter was changed after it. It shows robustness, not validity: the bugs still come
from the library.

### What the engine adds, and what it does not

- **On bugs in the library, its Bayesian prediction is no better than counting.** 83.3% against
  83.7% at the noise it was built for, and counting is ahead with more noise. Precision when it
  bets on a wrong answer is the same too (79.9% against 79.7%).
- **Choosing the questions is worth about 3.5 points**, to both: with questions taken as they
  come, Errata gets 79.8% and counting 80.3%. Counting gets the benefit because it sees the
  questions Errata chose.
- **What it does that neither counter does is work in both worlds with one setting.** At noise
  10%:

| | Bug in the library: exact | precision of its bets on a wrong answer | Bug not in the library: bets on a wrong answer per 100 wrong answers | precision |
|---|---|---|---|---|
| Errata | 83.3% | 79.9% | 20 | 65.5% |
| Counting (always bets) | 83.7% | 79.7% | 65 | 22.9% |
| Quiet counter | 32.7% | 80.3% | 3 | 75.3% |

  Counting matches Errata when the bug is known, but when it is not it keeps guessing, and fewer
  than a quarter of its guesses come true. The quiet counter is the most careful with unknown
  bugs, but it misses two thirds of the known ones. Errata is close to the best of each.
- **False alarms:** on students who know the skill, Errata seals a wrong answer for 1.2% of
  answers (noise 10%), counting bets on one for 0.3% and the quiet counter for 0.1%. On this
  measure both counters are ahead. In Errata a bug is only named after a sealed prediction comes
  true, and in 25,200 whole visits by students with no bug that never happened (section 3).
- Skill by skill at noise 10%, counting is ahead of Errata in 24 skills, Errata in 16, and 2 are
  tied. The most common bug beats Errata in five: three where one bug accounts for almost every
  mistake (multiplying negatives 93.1% against 88.6%, and two English spelling skills) and the
  two "which is bigger" skills, where there is only one wrong answer to bet on.

### Calibration

Over every answer after the third: the probability the engine gave its most likely answer,
against how often that answer came. ECE is the expected calibration error (0 is perfect). The
Brier score means little alone, so beside it is the score of always saying the average hit rate
(known only afterwards): a forecast that knows something about each answer should beat it.

| Students | ECE | Brier | Always the average | On the sealed envelopes: stated | came true |
|---|---|---|---|---|---|
| Noise 5% | 0.104 | 0.106 | 0.098 | 79.2% | 89.9% (underconfident) |
| Noise 10% | 0.021 | 0.169 | 0.177 | 78.2% | 79.9% |
| Noise 20% | 0.144 | 0.263 | 0.249 | 75.7% | 59.3% (overconfident) |
| Mismatched, noise 10% | 0.131 | 0.231 | 0.242 | 77.4% | 65.1% (overconfident) |

At noise 10%, by bin of stated probability (answers in brackets): 20–30%: 28.9% came true
(3,174) · 30–40%: 32.8% (10,292) · 40–50%: 60.5% (5,477) · 50–60%: 69.5% (7,113) · 60–70%:
76.3% (11,226) · 70–80%: 79.9% (266,670) · 80–90%: 64.4% (4,482) · 90–100%: 84.4% (6,566).

The engine's settings were set by hand for about that amount of noise, and it is calibrated
there, on average. With more noise, or with students who break its assumptions, it says it is
more sure than it is. And its confidence says little about which single prediction will come
true: almost all of them sit between 70% and 80%, and its Brier score beats always saying the
average only slightly at noise 10% (0.169 against 0.177), and not at all at 5% or 20%.

- **Proves:** with students who follow library bugs, Errata predicts the exact wrong answer most
  of the time, chooses useful questions, and holds back when the bug is unknown.
- **Does not prove:** anything about real students. They follow rules from Errata's own library,
  so these figures are an upper bound, and its noise is our guess of what students do.

## 3. Whole visits

- **Command:** `npm run bench:visits` (`tools/bench-visits.ts`). Saved:
  `benchmarks/visits-2026-12-11.json`, with the commit it ran on. 200 simulated students of each
  kind per skill, each playing a whole visit, as in the app.
- **The question a student would ask:** when Erra says "this is your bug", is it?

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
- When it names another bug, the visits we looked at were all of one kind: the student slipped
  into their bug only where a narrower bug also explains it, so what Erra named did reproduce
  every wrong answer it saw.
- A student who follows a bug half the time is told "no bug" about one visit in five, mostly
  visits where the bug did not show in the first four answers.
- Two changes came out of this run: "no bug" needs four right answers instead of three, and the
  question Erra seals is chosen so that the other bugs still in the running would write
  something else.
- **Does not prove:** the same as section 2. The students are simulated.

## 4. Mistakes Errata was never shown

- **Command:** `npm run bench:blind` (`tools/bench-blind.ts`). Saved:
  `benchmarks/blind-2026-12-11.json`, with the commit it ran on.
- **Setup:** the agent that wrote the second answer key, which never saw the library, wrote 66
  student mistakes from scratch for the 42 skills (`src/quality/blind-bugs.ts`). Simulated
  students then made those mistakes.
- **59 of the 66 were already in the library** under another name (the same answers on at least
  90% of exercises). For those, Errata named the mistake in 99.3% of visits when the student
  always made it, and in 89.5% when they made it three times in four, and never named a
  different one.
- **7 were not in the library.** With a student who always made the mistake:

| What Errata did | Share of visits |
|---|---|
| Named a library bug that is part of the mistake (same answers wherever it applies, but it applies to fewer exercises) | 64.3% |
| Worked out a rule of its own that matches | 5.7% |
| Named a bug the student contradicts | 14.3% |
| Said "no bug" | 6% |
| Said "not sure" | 9.8% |

- The 14.3% comes from two of the seven: off-by-one exponents in scientific notation, and adding
  "-er" to every adjective. A guard that holds back when an answer fits no known bug moved it by
  less than a point, so it was not kept.
- **Does not prove:** much about real students. What is independent here is the list of
  mistakes, not the students, and the list's author is an agent of the same model as the
  library's.

## 5. Rules that are not in the library

- **Command:** `npm run bench:unlisted`. Saved: `benchmarks/unlisted-rules-2026-12-10.json` and
  `-2026-12-11.json` (identical results; these files predate the `ranOn` field).
- **Setup:** 22 wrong rules that are not in the library, each followed exactly on three
  questions, five times with different questions. A rule counts as worked out only if it then
  answers six unseen questions exactly like the invented one.
- **Result:** of 19 rules we expected to be in reach (95 runs), 90 worked out at once, 3 after
  one failed sealed prediction and a second search, 1 wrong rule, 1 "I can't". Of 3 we expected
  to be out of reach, two were refused every time (one needs six numbers, one writes the word
  backwards); the third turned out to equal a formula the search can write, and it found it.
- **Does not prove:** that real students' unlisted bugs are this tidy. The search uses at most
  four numbers from the question and one kind of exercise at a time.

## 6. Every bug, played in a real browser

- **Command:** `npx tsx tools/sweep.ts <address>` with the built app served (`npm run preview`).
  Saved: `benchmarks/sweep-2026-12-11.json` and, on the published site, `benchmarks/sweep-2026-12-14.json`.
- **Setup:** 392 whole visits in headless Chrome: each of the 140 bugs in Spanish, a right-answer
  visit and a skipped visit for each skill, and the first bug of each skill in the other four
  languages. The same visit runs in Node beside it (same seed), so every question, sealed answer
  and bug name on the screen is checked against the engine, and every screen for page errors and
  for anything wider than the screen.
- **Result:** on the published site, 391 of 392. The one that failed: after a near tie between
  two questions, Chrome and Node chose different ones. The engine now breaks near ties the same
  way everywhere; on the fixed build, 392 of 392. On 14 December, on the published site: 392 of
  392 on commit 9415c60, on 2dd6c02, and after the last deploy on 2f50575 (the version line in
  Settings; the saved file is this last run), 8.9 s a visit. In Spanish, the bug Erra named was the student's own rule in 140 of
  140 bug visits.
- **Does not prove:** that the screens are understood by a person. It checks what the app shows,
  not what a student makes of it.

## 7. Reading an exam text

- **Command:** `npm test` (`src/quality/exam.test.ts`, texts in `src/quality/exam-texts.ts`).
- **Setup:** 25 texts of the kind a student pastes (a teacher's chat message, a syllabus, a list
  of exercises): 22 we wrote, 7 of them never used to adjust the reader, and 3 written by testers
  (two of them chat spelt by ear, "sumar fraciones").
- **Result:** precision 100% and coverage 100% on the 18 texts used while writing it and on the 7
  held out (every expected skill found, and no other; the test fails below 70% and 85%). "Not X"
  wins over "X", and the exam day is read from "tomorrow" or "on Friday".
- **Does not prove:** that it reads real students' messages. They are still to come.

## 8. Fitting a phone, and accessibility

- **Command:** `node tools/fit-audit.mjs <address> <width> <height> <name> [language]`.
- **Result:** at 360 × 640, 390 × 844, 393 × 720 and 430 × 932 (the first two again on the published
  site on 14 December, on 2f50575), on the twelve main screens (bet, path,
  question, sealed envelope, opened envelope, your bug, teaching, settings…), nothing is wider
  than the screen, nothing zooms, and the main button can be reached.
- **Does not prove:** that it works on a range of real phones, or with a real screen reader.
  Neither has been tried yet.

## 9. The seal and the class codes

- **Command:** `npm test` (`src/app/net.test.ts`, `src/app/classCode.test.ts`).
- **The seal:** the command shown for checking it outside the app is run, in tests, on real
  sealed texts from all 42 skills: in a POSIX shell with `sha256sum`, and in Windows PowerShell
  or PowerShell 7 (`pwsh`, which the Linux CI has). A reviewer found that English stops broke the
  Windows command (PowerShell takes the curly apostrophe as a quote); this test catches that.
- **Class codes:** 2,000 random codes read back exactly; version 1 codes still read; a typo in a
  code is turned away more than 97% of the time; in 200 simulated classes of 30 students with
  identical results (tags drawn as the app draws them), at most 8 of the 6,000 may be merged,
  where version 1 lost one in most classes; codes from another check on the same
  stops are left out and counted apart; and the app published before the check number existed
  still opens the new links.
- **Does not prove:** that a code cannot be forged. Its checksum catches typing mistakes, not
  cheating; without a server nothing can sign it.
