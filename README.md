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
- `src/packs`: 34 bugs as executable rules, in 12 micro-skills of maths, science units and English.
  Each bug can show its working, and each skill its right procedure.
- `tools/benchmark.ts`: simulated students with slips. Results are saved in `benchmarks/`.
- `gate/`: a 16-question test page used to try the engine with volunteers. It stores nothing
  personal: an optional age band and what was typed, on the volunteer's own device.

## Run it

```
npm install
npm run dev       # the app, on http://localhost:5173
npm test          # engine, session and rule tests
npm run bench     # simulated students
npm run bench:unlisted   # rules that are not in the library
npm run build
```

## First numbers (simulated students, December 10, 2026)

With 10% noise, after three answers the engine had sealed the exact wrong answer 84.5% of the
time; always betting on the most common bug gets 66.5%. With 20% noise the engine is no better
than that baseline (56.9% against 57.8%). These students follow rules from our own library, so
this is an upper bound. Numbers with real people will be added here, whatever they are.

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

## How AI was used

The code in this repository was written with AI coding agents (Claude Code) directed by the
author, who chose the idea, the design and the tests, and tried every step.

## License

MIT
