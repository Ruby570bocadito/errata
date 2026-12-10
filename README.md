# Errata

**An app that knows your wrong answer before you write it.**

Students rarely fail at random. They repeat one hidden rule, such as adding the tops and the
bottoms of two fractions. Errata finds that rule, writes it as code, and proves it: it seals a
prediction of your next wrong answer before you give it. The day it can no longer predict you,
you have learned.

Built for Ryze Hacks 2026 (December 10–17, 2026). Work in progress.

## What is here today

- `src/app`: the app. Erra watches a few answers, seals its prediction of the next one, shows
  your bug in words and as code with the proof, lets you correct Erra, and re-tests you until it
  can no longer predict you.
- `src/engine`: the diagnosis engine. Exact fractions, answer parsing, and a Bayesian diagnoser
  that keeps a belief over "knows it", each known bug and "unknown bug", predicts the next answer
  and picks the question that best separates the remaining bugs. `session.ts` is the visit to a
  skill as a state machine, and `sha256.ts` is the seal: the prediction is hashed before you
  answer and opened afterwards.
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
npm run build
```

## First numbers (simulated students, December 10, 2026)

With 10% noise, after three answers the engine had sealed the exact wrong answer 84.5% of the
time; always betting on the most common bug gets 66.5%. With 20% noise the engine is no better
than that baseline (56.9% against 57.8%). These students follow rules from our own library, so
this is an upper bound. Numbers with real people will be added here, whatever they are.

## How AI was used

The code in this repository was written with AI coding agents (Claude Code) directed by the
author, who chose the idea, the design and the tests, and tried every step.

## License

MIT
