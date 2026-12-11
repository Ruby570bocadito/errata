import { Children, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { parseAnswer } from '../engine/answers';
import { HUNT_MAX, HUNT_MIN, PATCH_STREAK, SkillSession, verifySeal, type Phase, type Question, type Turn } from '../engine/session';
import type { StopOutcome } from './classCode';
import { readMistake } from '../engine/entry';
import { MAX_NUMBERS, synthesizeSteps, type SynthExample, type SynthOutcome } from '../engine/synth';
import { clearVisit, forgetOpenVisit, loadVisit, newVisitLog, replayVisit, saveVisit, type VisitLog, type VisitStep } from './resume';
import type { Family, Problem, Rule } from '../engine/types';
import { contentLang, hasRtl, tx } from '../i18n/tr';
import { langInfo, t, type UiKey } from '../i18n/ui';
import { CopyButton, sealCommand, systemHere, SYSTEMS, type System } from './Copy';
import { randomSalt } from './salt';
import { demoSeed } from './demo';
import { Bubble, Listen, focusMain } from './Say';
import { play } from './sound';
import { Envelope } from './Envelope';
import { BugFace, Confetti, Erra, bugColor, type ErraFace, type ErraPose } from './Erra';
import { usePoke } from './usePoke';
import type { SkillStatus } from './storage';

/** Spanish writes 3,6 and English 3.6. What is stored, sealed and parsed always uses the point. */
export const decimals = (text: string): string => (langInfo(contentLang()).comma ? text.replace(/(\d)\.(?=\d)/g, '$1,') : text);

/** Typographic minus and the language's decimal mark, for anything shown to people. */
export const pretty = (text: string): string => decimals(text.replace(/-(?=\d)/g, '−'));

const TERMINAL: Partial<Record<Phase, SkillStatus>> = { patched: 'patched', alive: 'alive', clean: 'clean', unsure: 'unsure' };
/** A large number as the language writes it (19,844 or 19.844), always with Western digits. */
const count = (n: number): string => n.toLocaleString(contentLang() === 'ar' ? 'ar-u-nu-latn' : contentLang());
/** Maths and exercises always read left to right, also inside a right-to-left language. */
/**
 * A fraction is drawn the way it is written in class, one number over the other. "3/4" stays
 * what is typed, sealed and read aloud; only the drawing changes. A number with a slash that is
 * part of something else ("km/h", "3/", "1/2/3") is left alone.
 */
function fractions(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /(\d+)\/(\d+)/g;
  let from = 0;
  for (let found = pattern.exec(text); found; found = pattern.exec(text)) {
    const before = text[found.index - 1] ?? ' ';
    const after = text[pattern.lastIndex] ?? ' ';
    if (/[\w/.,]/.test(before) || /[\w/]/.test(after)) continue;
    if (found.index > from) parts.push(text.slice(from, found.index));
    parts.push(
      <span className="frac" role="img" aria-label={found[0]} key={found.index}>
        <span>{found[1]}</span>
        <span>{found[2]}</span>
      </span>,
    );
    from = pattern.lastIndex;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

export const Ltr = ({ children }: { children: ReactNode }) => {
  // An exercise told in words in a right-to-left language reads right to left; the maths inside
  // it is already fenced (see bidi in tr.ts).
  const worded = Children.toArray(children).some((child) => typeof child === 'string' && hasRtl(child));
  return <bdi dir={worded ? 'rtl' : 'ltr'}>{Children.map(children, (child) => (typeof child === 'string' ? fractions(decimals(child)) : child))}</bdi>;
};

interface Props {
  family: Family;
  /** "Fool Erra": the player invents a wrong rule on purpose. Nothing is saved. */
  fool?: boolean;
  /** A mistake brought from class: the visit starts from it. */
  brought?: { problem: Problem; raw: string };
  /** A bug found on an earlier visit and still alive: the visit goes straight to patching it. */
  known?: string;
  /** What the way out is called, when it does not lead to the path. */
  back?: string;
  onExit: () => void;
  /** `own` is the code of a rule Erra worked out, when the bug is not in the library. */
  onResult: (status: SkillStatus, bugId: string | null, own?: string) => void;
  /**
   * Keep this visit, under this name, for this tab: a reload goes on from where it was (see
   * resume.ts). With `keepOnExit`, leaving the stop keeps it too, to carry on later.
   */
  resumeKey?: string;
  keepOnExit?: boolean;
  onRestart: () => void;
  /** Told, as the visit is left, what came of it (a class check collects these). */
  onSummary?: (summary: VisitSummary) => void;
  /** Once the bug is named, offer to move on as well as to fix it (a class check is short). */
  moveOnFromBug?: boolean;
  /** What leaving in the middle means here, and the button for it, when it is not the usual. */
  leaving?: { text: string; button: string };
}

/** What a visit came to, for a class check: the outcome and Erra's sealed predictions. */
export interface VisitSummary {
  outcome: StopOutcome;
  bugId: string | null;
  /** Predictions of a wrong answer sealed while diagnosing (the 'call' questions). */
  sealed: number;
  matched: boolean;
}

export function summarize(session: SkillSession): VisitSummary {
  const calls = session.turns.filter((turn) => turn.phase === 'call');
  const sealed = calls.length;
  const matched = calls.some((turn) => turn.matched && !turn.isRight);
  const custom = !!session.customRule && session.bugId === session.customRule.id;
  const phase = session.phase;
  if (custom && phase !== 'hunt' && phase !== 'call' && phase !== 'unsure') return { outcome: 'own', bugId: null, sealed, matched };
  if (phase === 'patched') return { outcome: 'patched', bugId: session.bugId, sealed, matched };
  if (phase === 'bug' || phase === 'teach' || phase === 'fix' || phase === 'retest' || phase === 'alive') return { outcome: 'bug', bugId: session.bugId, sealed, matched };
  if (phase === 'clean') return { outcome: 'clean', bugId: null, sealed, matched };
  if (phase === 'unsure') return { outcome: 'unsure', bugId: null, sealed, matched };
  return { outcome: 'unfinished', bugId: null, sealed, matched };
}

export function Session({ family, fool = false, brought, known, back, onExit: exitTo, onResult, onRestart: restartTo, onSummary, moveOnFromBug = false, leaving: leavingText, resumeKey, keepOnExit = false }: Props) {
  const backLabel = back ?? t('end.back');
  const ref = useRef<SkillSession | null>(null);
  const log = useRef<VisitLog | null>(null);
  /** Rules picked wrongly while correcting Erra, before a reload. */
  const replayedWrong = useRef<string[]>([]);
  /** This visit was going on before, and goes on now from where it was. */
  const continued = useRef(false);
  /** How many answers the visit had when it was taken up again: Erra says so until the next one. */
  const resumedAt = useRef(0);
  if (!ref.current) {
    const make = (kept: VisitLog) => {
      let next = 0;
      // The secrets of the seals already made come back from the log; new ones are fresh, and kept.
      const salt = () => {
        const secret = next < kept.salts.length ? kept.salts[next] : randomSalt();
        if (next >= kept.salts.length) kept.salts.push(secret);
        next++;
        return secret;
      };
      return new SkillSession(family, { salt, fool, brought, known, seed: kept.seed });
    };
    const saved = resumeKey && !fool && !brought && demoSeed === undefined ? loadVisit(resumeKey, family.id, known ?? null) : null;
    let session = null;
    if (saved) {
      session = make(saved);
      const wrong = replayVisit(session, family, saved.steps);
      if (wrong) {
        log.current = saved;
        replayedWrong.current = wrong;
        continued.current = saved.steps.length > 0;
        resumedAt.current = session.turns.length;
      } else session = null;
    }
    if (!session) {
      log.current = newVisitLog(family.id, known ?? null, demoSeed);
      session = make(log.current);
      if (resumeKey) clearVisit(resumeKey);
    }
    ref.current = session;
  }
  const session = ref.current;
  /** Each step the student takes is kept, so the visit can be played again after a reload. */
  const keep = (step: VisitStep) => {
    if (!resumeKey || !log.current || fool || brought || demoSeed !== undefined) return;
    log.current.steps.push(step);
    saveVisit(resumeKey, log.current);
  };
  const forget = () => {
    if (resumeKey) clearVisit(resumeKey);
  };
  // Every way out of the visit says first what came of it.
  const onExit = () => {
    onSummary?.(summarize(session));
    // A bug already found is saved again on the way out, so leaving can never lose it.
    const leavingWith = session.bug;
    if (!fool && leavingWith && !TERMINAL[session.phase] && (session.phase === 'bug' || session.phase === 'teach' || session.phase === 'fix' || session.phase === 'retest')) {
      const own = leavingWith === session.customRule;
      onResult('alive', own ? null : session.bugId, own ? leavingWith.code : undefined);
    }
    if (!keepOnExit) forget();
    exitTo();
  };
  const onRestart = () => {
    forget();
    restartTo();
  };

  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [value, setValue] = useState('');
  const [error, setError] = useState<UiKey | null>(null);
  /** A question just answered whose seal is being opened before moving on. */
  const [reveal, setReveal] = useState<Turn | null>(null);
  /** The way out was tapped in the middle of a visit: say what leaving means before leaving. */
  const [leaving, setLeaving] = useState(false);
  const [wrongGuesses, setWrongGuesses] = useState<string[]>(() => replayedWrong.current);
  const [hop, setHop] = useState(0);
  /** Erra says, once in a visit, that there is no hurry. */
  const [waiting, setWaiting] = useState(false);
  const waited = useRef(false);
  /** On the bug screen: the envelope first, then who did it. */
  const [unmasked, setUnmasked] = useState(false);
  /** Where Erra's eyes go for a moment after a key is pressed. */
  const [look, setLook] = useState<[number, number] | null>(null);
  const lookTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const glance = (key: string) => {
    setLook(glanceAt(key));
    clearTimeout(lookTimer.current);
    lookTimer.current = setTimeout(() => setLook(null), 650);
  };
  useEffect(() => () => clearTimeout(lookTimer.current), []);

  const phase = session.phase;
  const question = reveal ? null : session.question;
  // Each new step of the visit is a new screen for someone who cannot see it change.
  // An opened envelope takes the reading position itself (see Reveal).
  const stepKey = `${phase}|${question?.problem.prompt ?? ''}|${unmasked}`;
  const envelopeOpen = !!reveal || (phase === 'bug' && !unmasked);
  useEffect(() => {
    if (phase === 'patched' && !reveal) play('patched', 150);
  }, [phase, reveal]);
  useEffect(() => {
    if (!envelopeOpen) focusMain();
  }, [stepKey, envelopeOpen]);
  const bug = session.bug;
  const custom = !!bug && bug === session.customRule;
  /** Stuck with answers that fit no known bug: try to work the rule out. */
  const searching = !reveal && phase === 'unsure' ? session.searchExamples() : null;
  const done = !reveal && !searching && TERMINAL[phase];
  // Leaving now would lose something, or leave something half done.
  const midVisit = !done && !fool && (session.turns.length > 0 || session.resumed);

  useEffect(() => {
    // A finished visit is not kept: there is nothing left to carry on.
    if (done) {
      forget();
      if (resumeKey) forgetOpenVisit();
    }
    if (done && !fool) onResult(done, custom ? null : session.bugId, custom ? bug?.code : undefined);
    if (done === 'patched' || done === 'clean') setHop((n) => n + 1);
    // The patch is felt, on phones that can and once the page has been touched.
    if (done === 'patched' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && document.documentElement.dataset.calm !== '1') {
      if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) navigator.vibrate([10, 40, 20]);
    }
    // Reported once, when the visit reaches its end.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  // Twenty seconds on a question with nothing typed: Erra gives room, once. It never hurries.
  const idleKey = `${question?.problem.prompt ?? ''}|${value}`;
  useEffect(() => {
    if (!question || waited.current) return;
    const start = setTimeout(() => {
      waited.current = true;
      setWaiting(true);
    }, 20000);
    return () => clearTimeout(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idleKey]);
  useEffect(() => {
    if (!waiting) return;
    const stop = setTimeout(() => setWaiting(false), 4000);
    return () => clearTimeout(stop);
  }, [waiting]);

  // A bug belongs to the student from the moment it is found, even if they leave before patching
  // it. So does a rule of their own that Erra worked out: a tester left from its card and lost it.
  const found = phase === 'bug' && !fool && bug ? (custom ? `own:${bug.code}` : session.bugId) : null;
  useEffect(() => {
    if (found && bug) onResult('alive', custom ? null : session.bugId, custom ? bug.code : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found]);

  // Every new step starts at the top of the screen, where Erra is.
  const step = `${phase}-${session.turns.length}-${reveal ? 'reveal' : 'ask'}`;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  function submit(raw: string) {
    if (!session.question) return;
    const asked = session.question.phase;
    if (raw !== '' && parseAnswer(raw, family.answerKind).length === 0) {
      setError('q.badNumber');
      return;
    }
    const turn = session.answer(raw);
    keep(['answer', raw]);
    setValue('');
    setError(null);
    if (asked === 'retest' || (asked === 'call' && session.phase !== 'bug')) setReveal(turn);
    if (asked === 'call' && session.phase === 'bug') {
      setUnmasked(false);
      setHop((n) => n + 1);
    }
    refresh();
  }

  const submitRef = useRef(() => {});
  submitRef.current = () => {
    if (value.trim()) submit(value.trim());
    else setError('q.empty');
  };

  useNumberKeys(!!question && !leaving && family.answerKind === 'number', setValue, () => submitRef.current());

  // ---------- what Erra looks like and says ----------

  let pose: ErraPose = 'idle';
  let shape: 'x' | 'check' = 'x';
  let line: UiKey = 'erra.hunt.0';
  /** The expression, when the pose's own is not the one for this moment. */
  let face: ErraFace | undefined;
  if (reveal) {
    if (reveal.phase === 'call') [pose, line] = ['oops', 'erra.reveal.surprise'];
    else if (reveal.isRight) [pose, line] = ['oops', session.phase === 'patched' ? 'erra.reveal.losing' : session.streak >= 2 ? 'erra.reveal.right2' : 'erra.reveal.right'];
    else if (reveal.matched) [pose, line] = ['smug', 'erra.reveal.still'];
    else [pose, line] = ['think', 'erra.reveal.other'];
  } else if (searching) {
    [pose, line] = ['think', 'erra.searching'];
  } else if (phase === 'hunt') {
    // Erra reacts to the answer just given, never to what is being typed: that would give it away.
    const last = session.turns[session.turns.length - 1];
    const turn = session.turns.length;
    pose = 'think';
    if (fool) line = (['erra.fool.0', 'erra.fool.1', 'erra.fool.2'] as const)[Math.min(turn, 2)];
    else if (!last) line = 'erra.hunt.0';
    else if (continued.current && turn === resumedAt.current) [pose, line] = ['wave', 'erra.continued'];
    else if (session.startedFromMistake && turn === 1) line = 'erra.brought';
    else if (last.raw === '') [pose, face, line] = ['oops', 'flat', 'erra.react.skip'];
    else {
      // What Erra says while it watches never depends on whether the answer was right. Until the
      // review the student is told nothing about that, not even by a look: ten simulated users
      // out of ten were fine with the silence, and four were put off by lines that gave it away.
      // "One more, and I decide" only when it is true: before the last question Erra may ask.
      line = turn >= HUNT_MAX - 1 ? 'erra.hunt.5' : (['erra.hunt.1', 'erra.hunt.2', 'erra.hunt.3'] as const)[(turn - 1) % 3];
    }
  } else if (phase === 'call') {
    // In "Fool Erra" a rule it worked out is announced, and shown once the seal comes true.
    [pose, line] = ['smug', custom ? (fool ? 'erra.call.foolCustom' : 'erra.call.custom') : fool ? 'erra.call.fool' : 'erra.call'];
  } else if (phase === 'bug') {
    [pose, line] = unmasked ? ['smug', custom ? 'erra.bug.custom' : 'erra.bug'] : ['cheer', 'erra.caught'];
  } else if (phase === 'teach') {
    [pose, line] = wrongGuesses.length ? ['oops', 'erra.teach.miss'] : ['wave', session.resumed ? 'erra.teach.again' : 'erra.teach'];
  } else if (phase === 'fix') {
    [pose, line] = ['idle', 'erra.fix'];
  } else if (phase === 'retest') {
    pose = 'think';
    face = session.bugStrength >= PATCH_STREAK ? 'smirk' : session.bugStrength === 2 ? 'flat' : 'worried';
    const lastRetest = session.retestTurns[session.retestTurns.length - 1];
    line = lastRetest?.matched ? 'erra.retest.back' : (['erra.retest.0', 'erra.retest.1', 'erra.retest.2'] as const)[Math.min(session.streak, 2)];
  } else if (phase === 'patched') {
    [pose, shape, line] = ['cheer', 'check', 'erra.patched'];
  } else if (phase === 'alive') {
    [pose, line] = ['smug', 'erra.alive'];
  } else if (phase === 'clean') {
    [pose, shape, line] = ['cheer', 'check', fool ? 'erra.clean.fool' : 'erra.clean'];
  } else if (phase === 'unsure') {
    [pose, line] = session.rulesTried > 0 ? ['oops', 'erra.beaten'] : ['think', 'erra.unsure'];
  }

  // ---------- the progress meter ----------

  let meter: ReactNode;
  if (phase === 'hunt' || phase === 'call') {
    // One mark for each answer and one for the question on screen. Erra watches for as long as
    // it needs, so the row does not promise a number of questions that may never be asked.
    // In "Fool Erra" the deal is three examples. Otherwise Erra watches for as long as it needs:
    // one mark for each answer given and one for the question on screen, and no total to promise.
    // Once it has sealed a prediction the row says so.
    const answered = session.turns.length;
    const total = fool && phase === 'hunt' ? HUNT_MIN : answered + (question ? 1 : 0);
    // No total is promised, because Erra asks for as long as it needs; but the student is told
    // which question this is and how long a visit usually takes (testers asked for it).
    const label = phase === 'call' ? t('seal.sealed') : fool ? t('meter.invented') : t('meter.question', answered + (question ? 1 : 0));
    meter = <Meter label={label} total={total} on={Math.min(answered, total)} spoken={fool && phase === 'hunt' ? undefined : label} count={!(fool && phase === 'hunt')} />;
  } else if (phase === 'retest' || (reveal && reveal.phase === 'retest')) {
    meter = <Meter label={t('meter.strength')} total={PATCH_STREAK} on={session.bugStrength} bug />;
  } else if (bug) {
    meter = <div className="meter"><div className="meter-label">{t('meter.bug')}</div><div className="subtitle">{custom ? t('bug.ownRule') : tx(bug.name)}</div></div>;
  } else {
    meter = <div className="meter"><div className="meter-label">{tx(family.title)}</div></div>;
  }

  // From the moment it is caught until it is patched, Erra wears the bug's colour, and loses
  // it, an arm and its nerve as the bug loses strength.
  const wearing = !!bug && !custom && ((phase === 'bug' && unmasked) || phase === 'teach' || phase === 'fix' || phase === 'retest' || phase === 'alive' || (!!reveal && reveal.phase === 'retest' && shape === 'x'));
  const fighting = phase === 'retest' || (!!reveal && reveal.phase === 'retest');
  const strength = fighting && shape === 'x' ? session.bugStrength / PATCH_STREAK : 1;
  const { poked, onPoke } = usePoke();
  const lineText = t(poked ?? (waiting && question ? 'erra.wait' : line));
  /** The question on screen carries a visible seal: Erra stamps it. */
  const sealing = !!question && (question.phase === 'call' || question.phase === 'retest');
  return (
    <>
      <header className="top">
        <button className="icon-btn" onClick={() => (midVisit ? setLeaving(true) : onExit())} aria-label={t('nav.close')}>✕</button>
        {meter}
      </header>

      {/* With a question on screen Erra steps aside, so the question, the keypad and the button fit. */}
      <section className={`stage${question ? (sealing ? ' sealing' : ' side') : phase === 'bug' && !reveal ? ' side' : ''}`}>
        <Bubble text={lineText} />
        <div className="erra-wrap">
          <Erra
            shape={shape}
            pose={sealing ? 'stamp' : pose}
            // Stamping a first seal, Erra is sure of itself; in the re-test its face follows its strength.
            face={sealing && phase !== 'retest' ? undefined : face}
            hop={hop}
            look={question ? look : null}
            tint={wearing && bug ? bugColor(bug.id) : undefined}
            strength={strength}
            lostArm={fighting && strength < 1 && shape === 'x'}
            sweat={fighting && strength <= 1 / PATCH_STREAK && strength > 0 && shape === 'x'}
            onPoke={onPoke}
            size={question ? (sealing ? 92 : 96) : phase === 'bug' ? 104 : done ? 170 : 150}
          />
          <Confetti burst={phase === 'patched' && !reveal ? hop : 0} />
        </div>
        {question && sealing && <Envelope key={question.seal.hash} state="sealed" hash={question.seal.hash} size="s" caption={false} />}
      </section>

      <main className="content">
        {question && <h1 className="sr-only">{tx(family.title)}</h1>}
        {reveal && <Reveal turn={reveal} family={family} onNext={() => { setReveal(null); refresh(); }} />}

        {searching && (
          <Thinking
            family={family}
            examples={searching}
            onDone={(outcome) => {
              if (outcome.rule) session.adoptRule(outcome.rule, outcome.tried);
              else session.searchFailed(outcome.tried);
              keep(['search']);
              refresh();
            }}
          />
        )}

        {/* In "Fool Erra" the rule Erra worked out is shown before the seal: the game is to see it guessed. */}
        {question && fool && custom && phase === 'call' && bug && (
          <div className="card stack-s">
            <span className="eyebrow">{t('fool.guess')}</span>
            <div className="code" dir="ltr">{bug.code}</div>
          </div>
        )}
        {question && (
          <QuestionCard
            family={family}
            question={question}
            value={value}
            error={error ? t(error) : ''}
            onChange={(next) => { setValue(next); setError(null); }}
            onSubmit={() => submitRef.current()}
            onSkip={() => submit('')}
            onKey={glance}
            note={question.phase === 'hunt' && !fool ? t('q.later') : question.phase === 'retest' ? t('retest.rule') : undefined}
          />
        )}

        {!reveal && phase === 'bug' && bug && (
          <BugCard
            session={session}
            bug={bug}
            custom={custom}
            fool={fool}
            family={family}
            backLabel={backLabel}
            moveOn={moveOnFromBug}
            unmasked={unmasked}
            onUnmask={() => { setUnmasked(true); setHop((n) => n + 1); window.scrollTo(0, 0); }}
            onNext={() => { session.startTeaching(); keep(['teach']); refresh(); }}
            onRestart={onRestart}
            onExit={onExit}
          />
        )}

        {!reveal && phase === 'teach' && bug && session.teachProblem && (
          <div className="card stack">
            <div className="stack-s">
              <span className="eyebrow">{t('teach.working')}</span>
              <div className="prompt"><Ltr>{session.teachProblem.prompt}</Ltr></div>
              <div className="working"><Ltr>{pretty(bug.working(session.teachProblem))}</Ltr></div>
            </div>
            <p className="subtitle">{t('teach.ask')}</p>
            <div className="stack-s">
              {session.teachOptions.map((option, place) => (
                <button
                  key={option.id}
                  className={`option${wrongGuesses.includes(option.id) ? ' wrong' : ''}`}
                  disabled={wrongGuesses.includes(option.id)}
                  onClick={() => {
                    if (session.guessRule(option.id)) setWrongGuesses([]);
                    else setWrongGuesses((list) => [...list, option.id]);
                    keep(['guess', String(place)]);
                    refresh();
                  }}
                >
                  {decimals(tx(option.plain))}
                </button>
              ))}
            </div>
          </div>
        )}

        {!reveal && phase === 'fix' && bug && session.teachProblem && (
          <div className="card stack">
            <div className="stack-s">
              <span className="eyebrow">{t('fix.title')}</span>
              <p className="subtitle">{decimals(tx(bug.fix))}</p>
            </div>
            <div className="stack-s">
              <span className="eyebrow">{t('fix.rightWay', session.teachProblem.prompt)}</span>
              <Steps family={family} problem={session.teachProblem} />
            </div>
            <button className="btn primary" onClick={() => { session.startRetest(); keep(['retest']); refresh(); }}>{t('fix.try')}</button>
          </div>
        )}

        {done === 'patched' && bug && (
          <div className="card stack center late">
            <span className="eyebrow">{t('end.patched')}</span>
            <h1 className="title">{custom ? t('bug.ownRule') : tx(bug.name)}</h1>
            <p>{t('end.patchedText', session.retestTurns.filter((turn) => turn.isRight).length)}</p>
            <div className="no-guess">
              <Envelope state="sealed" size="s" caption={false} unknown />
              <span>{t('end.noGuess')}</span>
            </div>
            <p className="note">{t('end.comeBack')}</p>
            {/* Erra promised, while hunting, to correct every answer at the end: this is the end.
                The re-test answers were marked as they came, so these are the ones before it. */}
            <div className="end-review stack-s">
              <span className="eyebrow">{t('end.corrected')}</span>
              <Review family={family} turns={session.turns.filter((turn) => turn.phase !== 'retest')} />
            </div>
            <button className="btn go" onClick={onExit}>{backLabel}</button>
          </div>
        )}

        {done === 'alive' && bug && (
          <div className="card stack">
            <span className="eyebrow">{t('end.alive')}</span>
            <h1 className="title">{custom ? t('bug.ownRule') : tx(bug.name)}</h1>
            <p className="subtitle">{decimals(tx(bug.fix))}</p>
            <span className="eyebrow">{t('end.corrected')}</span>
            <Review family={family} turns={session.turns} />
            <button className="btn primary" onClick={onRestart}>{t('end.again')}</button>
            <button className="link" onClick={onExit}>{backLabel}</button>
          </div>
        )}

        {done === 'clean' && (
          <div className="card stack center">
            <span className="eyebrow">{t('end.clean')}</span>
            <h1 className="title">{tx(family.title)}</h1>
            <p>{t('end.cleanText', session.turns.filter((turn) => turn.isRight).length, session.turns.length)}</p>
            {!fool && <Review family={family} turns={session.turns} slips />}
            {fool && <p>{t('fool.clean')}</p>}
            {fool && <button className="btn primary" onClick={onRestart}>{t('end.invent')}</button>}
            <button className="btn go" onClick={onExit}>{backLabel}</button>
          </div>
        )}

        {done === 'unsure' && (
          <div className="card stack">
            <span className="eyebrow">{t(session.rulesTried > 0 ? 'end.noRule' : 'end.noSingle')}</span>
            <p className="subtitle">{session.rulesTried > 0 ? t('end.noRuleText', count(session.rulesTried)) : t('end.noSingleText')}</p>
            {session.rulesTried > 0 && <p className="note">{family.answerKind === 'text' ? t('end.limitWords') : t('end.limit', MAX_NUMBERS)}</p>}
            <Review family={family} turns={session.turns} />
            <button className="btn primary" onClick={onRestart}>{t('end.retry')}</button>
            <button className="link" onClick={onExit}>{backLabel}</button>
          </div>
        )}
      </main>
      {leaving && (
        <div className="sheet-back" onClick={() => setLeaving(false)}>
          <div className="sheet card stack" role="dialog" aria-modal="true" aria-label={t('exit.title')} onClick={(event) => event.stopPropagation()}>
            <h2 className="subtitle">{t('exit.title')}</h2>
            <p>{leavingText ? leavingText.text : bug && phase !== 'hunt' && phase !== 'call' ? t('exit.bug', custom ? t('bug.ownRule') : tx(bug.name)) : t(keepOnExit && resumeKey ? 'exit.keep' : 'exit.hunt')}</p>
            <button type="button" className="btn primary" autoFocus onClick={() => setLeaving(false)}>{t('exit.stay')}</button>
            <button type="button" className="btn" onClick={onExit}>{leavingText ? leavingText.button : t('exit.leave')}</button>
          </div>
        </div>
      )}
    </>
  );
}

/** Typing on a real keyboard works too, while a number question is on screen. */
export function useNumberKeys(active: boolean, setValue: (change: (value: string) => string) => void, onEnter: () => void): void {
  const enter = useRef(onEnter);
  enter.current = onEnter;
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[0-9]$/.test(event.key) || ['/', '.', ',', '-', ' '].includes(event.key)) setValue((v) => (v + event.key).slice(0, 14));
      else if (event.key === 'Backspace') setValue((v) => v.slice(0, -1));
      else if (event.key === 'Enter') enter.current();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // setValue is a state setter: it never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
}

function Meter({ label, total, on, bug = false, spoken, count = false }: { label: string; total: number; on: number; bug?: boolean; spoken?: string; count?: boolean }) {
  return (
    <div className="meter">
      <div className="meter-label">{label}</div>
      <div className={`dots${bug ? ' bug' : ''}${count ? ' count' : ''}`} role="img" aria-label={spoken ?? `${label}: ${on} / ${total}`}>
        {Array.from({ length: total }, (_, i) => <i key={i} className={i < on ? 'on' : bug ? 'gone' : ''} />)}
      </div>
    </div>
  );
}

/**
 * The letters of a rule Erra wrote itself, with what they stood for in the last question
 * ("a = 3 · e = 2"), so that "a ** e + 1" means something to a student.
 */
function letters(code: string, problem: Problem): string | null {
  const used = [...new Set(code.match(/\b[a-z]\b/g) ?? [])].filter((name) => typeof problem.data[name] === 'number');
  return used.length ? used.map((name) => `${name} = ${pretty(String(problem.data[name]))}`).join(' · ') : null;
}

export function Steps({ family, problem }: { family: Family; problem: Problem }) {
  return (
    <ol className="steps">
      {family.solve(problem).map((line) => <li key={line}>{pretty(line)}</li>)}
    </ol>
  );
}

/** What was inside the envelope, in the words of the letter. */
function SealedAnswer({ turn }: { turn: Question }) {
  const text = pretty(turn.sealed.show);
  return (
    <>
      <span className="env-cap">{t(turn.phase === 'retest' ? 'reveal.bugSaid' : 'reveal.sealed')}</span>
      <strong className={`env-answer${text.length > 6 ? ' long' : ''}`}><Ltr>{text}</Ltr></strong>
    </>
  );
}

function VerifySeal({ turn }: { turn: Turn }) {
  const valid = verifySeal(turn.seal, turn.problem, turn.sealed);
  const [system, setSystem] = useState<System>(systemHere);
  const command = sealCommand(turn.seal.text, system);
  return (
    <details className="verify">
      <summary>{t('seal.why')}</summary>
      <p>{t('seal.explain')}</p>
      <code dir="ltr">{turn.seal.hash}</code>
      <p className={valid ? 'tick' : ''}><strong>{t(valid ? 'seal.ok' : 'seal.bad')}</strong></p>
      <p>{t('seal.outside')}</p>
      <code dir="ltr">{turn.seal.text}</code>
      <p>{t('seal.command')}</p>
      <div className="looks" role="group" aria-label={t('seal.system')}>
        {SYSTEMS.map((name) => (
          <button key={name} type="button" className="look-chip" aria-pressed={name === system} onClick={() => setSystem(name)}>
            {t(`seal.on.${name}`)}
          </button>
        ))}
      </div>
      <code dir="ltr">{command}</code>
      <CopyButton text={command} />
    </details>
  );
}

/** Where each key sits on the keypad, so Erra can glance at the one just pressed. */
const KEY_ROWS = [['7', '8', '9', '⌫'], ['4', '5', '6', '/'], ['1', '2', '3', '−'], ['.', '0', '0', 'C']];
export function glanceAt(key: string): [number, number] | null {
  const row = KEY_ROWS.findIndex((keys) => keys.includes(key === '-' ? '−' : key));
  if (row < 0) return null;
  const column = key === '0' ? 1.5 : KEY_ROWS[row].indexOf(key === '-' ? '−' : key);
  return [(column - 1.5) * 3.2, 3 + row * 1.2];
}

export function QuestionCard(props: {
  family: Family;
  question: { problem: Problem };
  value: string;
  error: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  /** Without it there is no "I don't know": a mistake brought from class has an answer. */
  onSkip?: () => void;
  /** Other words for the line above the exercise and for the button. */
  instruction?: string;
  submit?: string;
  /** A key of the keypad was pressed. */
  onKey?: (key: string) => void;
  /** A line under the button, for the bet of the first visit. */
  note?: string;
}) {
  const { family, question, value, error } = props;
  const press = (key: string) => {
    props.onKey?.(key);
    play('key');
    if (key === '⌫') props.onChange(value.slice(0, -1));
    else if (key === 'C') props.onChange('');
    else props.onChange((value + (key === '−' ? '-' : key)).slice(0, 14));
  };
  const label = (key: string): string => (key === '⌫' ? t('key.delete') : key === '/' ? t('key.fraction') : key === '−' ? t('key.minus') : key);
  // "Which is bigger" has two possible answers, and both are on the screen: they are tapped, not typed.
  const pair = /^(\S+) ○ (\S+)$/.exec(question.problem.prompt);
  const instruction = props.instruction ?? (pair ? t('q.choose') : tx(family.instruction));
  return (
    <div className="card stack question">
      <div className="stack-s">
        <div className="q-head">
          <span className="instruction">{instruction}</span>
          <Listen text={`${instruction}${family.answerKind === 'text' ? ` ${question.problem.prompt}` : ''}`} />
          {props.onSkip && <button type="button" className="q-skip" onClick={props.onSkip}>{t('q.skip')}</button>}
        </div>
        {!pair && <div key={question.problem.prompt} className={`prompt swap${question.problem.prompt.length > 14 ? ' wordy' : ''}`}><Ltr>{question.problem.prompt}</Ltr></div>}
      </div>
      {pair ? (
        <div className="pair swap" key={question.problem.prompt} role="group" aria-label={instruction} dir="ltr">
          {[pair[1], pair[2]].map((option) => (
            <button key={option} type="button" className="pair-card" aria-pressed={value === option} onClick={() => { play('key'); props.onChange(option); }}>
              <Ltr>{option}</Ltr>
            </button>
          ))}
        </div>
      ) : family.answerKind === 'number' ? (
        <div>
          <div className={`answer-box${value ? '' : ' empty'}`} aria-live="polite">{value ? <Ltr>{pretty(value)}</Ltr> : t('q.yourAnswer')}</div>
          <div className="keypad" dir="ltr">
            {['7', '8', '9', '⌫', '4', '5', '6', '/', '1', '2', '3', '−'].map((key) => (
              <button key={key} type="button" className={`key${/\d/.test(key) ? '' : ' soft'}`} onClick={() => press(key)} aria-label={label(key)}>
                {key}
              </button>
            ))}
            <button type="button" className="key soft" onClick={() => press('.')} aria-label={t('key.point')}>{langInfo(contentLang()).comma ? ',' : '.'}</button>
            <button type="button" className="key wide" onClick={() => press('0')}>0</button>
            <button type="button" className="key soft" onClick={() => press('C')} aria-label={t('key.clear')}>C</button>
          </div>
        </div>
      ) : (
        <form onSubmit={(event) => { event.preventDefault(); props.onSubmit(); }}>
          <input
            className="text-answer"
            dir="ltr"
            value={value}
            onChange={(event) => props.onChange(event.target.value)}
            aria-label={t('q.yourAnswer')}
            placeholder={t('q.yourAnswer')}
            autoFocus
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={40}
            // The phone's keyboard takes half the screen: once it is up, the button goes back into view.
            onFocus={(event) => {
              const button = event.currentTarget.closest('.card')?.querySelector('.btn.primary');
              setTimeout(() => button?.scrollIntoView({ block: 'nearest' }), 350);
            }}
          />
        </form>
      )}
      <div className="error" role="alert">{error}</div>
      <button className={`btn primary${value.trim() ? ' ready' : ''}`} onClick={props.onSubmit}>{props.submit ?? t('q.answer')}</button>
      {props.note && <p className="tiny muted center">{props.note}</p>}
    </div>
  );
}

/**
 * The card with an opened envelope. This is the moment of the app, so for someone who cannot see
 * the envelope open it takes the reading position and says at once what was sealed and what
 * they wrote.
 */
function OpenedCard({ turn, children }: { turn: Turn; children: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    card.current?.focus({ preventScroll: true });
    // Once the flap is up: caught, or right.
    if (turn.isRight) play('right', 450);
    else if (turn.matched) play('caught', 450);
  }, [turn]);
  const heard = `${t(turn.phase === 'retest' ? 'reveal.bugSaid' : 'reveal.sealed')}: ${pretty(turn.sealed.show)}. ${t('reveal.you')}: ${turn.raw === '' ? '?' : pretty(turn.raw)}.`;
  return <div className="card stack" ref={card} tabIndex={-1} role="group" aria-label={heard}>{children}</div>;
}

/** After an answer that had a visible seal: what was sealed against what was written. */
export function Reveal({ turn, family, onNext, next }: { turn: Turn; family: Family; onNext: () => void; next?: string }) {
  const skipped = turn.raw === '';
  return (
    <OpenedCard turn={turn}>
      <Envelope state="open" hash={turn.seal.hash}><SealedAnswer turn={turn} /></Envelope>
      <div className="versus">
        <div className={turn.matched ? 'hit' : ''}>
          <div className="eyebrow">{t(turn.phase === 'retest' ? 'reveal.bugSaid' : 'reveal.sealed')}</div>
          <div className="big"><Ltr>{pretty(turn.sealed.show)}</Ltr></div>
        </div>
        <div className={turn.isRight ? 'good' : ''}>
          <div className="eyebrow">{t('reveal.you')}</div>
          <div className="big"><Ltr>{skipped ? '?' : pretty(turn.raw)}</Ltr></div>
        </div>
      </div>
      <p className="subtitle center">{turn.isRight ? t('reveal.right') : t('reveal.rightWas', pretty(turn.right.show))}</p>
      {!turn.isRight && <Steps family={family} problem={turn.problem} />}
      {/* The way on stays in reach; the proof of the seal comes right after it, never under it. */}
      <button className="btn primary stick" onClick={onNext}>{next ?? t('q.next')}</button>
      <VerifySeal turn={turn} />
    </OpenedCard>
  );
}

/** The search for a rule that is not in the library, shown while it runs. */
function Thinking({ family, examples, onDone }: { family: Family; examples: SynthExample[]; onDone: (outcome: SynthOutcome) => void }) {
  const [tried, setTried] = useState(0);
  const finish = useRef(onDone);
  finish.current = onDone;
  useEffect(() => {
    const steps = synthesizeSteps(family, examples);
    const started = performance.now();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Between slices the screen gets a turn. A message is used instead of a timer because
    // browsers slow timers down to one per second in a tab that is not in front.
    const channel = new MessageChannel();
    const work = () => {
      if (cancelled) return;
      const sliceEnd = performance.now() + 14;
      let step = steps.next();
      while (!step.done && performance.now() < sliceEnd) step = steps.next();
      if (!step.done) {
        setTried(step.value);
        channel.port2.postMessage(0);
        return;
      }
      const outcome = step.value;
      setTried(outcome.tried);
      // Long enough to read the counter, even when the search takes milliseconds.
      timer = setTimeout(() => !cancelled && finish.current(outcome), Math.max(0, 1300 - (performance.now() - started)));
    };
    channel.port1.onmessage = work;
    channel.port2.postMessage(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      channel.port1.close();
    };
    // The search runs once, on the answers given when it started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="card stack center">
      <span className="eyebrow">{t('think.title')}</span>
      <div className="counter" aria-live="polite" dir="ltr">{count(tried)}</div>
      <p className="subtitle">{t('think.tried')}</p>
      <p className="small muted">{t('think.text', examples.length)}</p>
    </div>
  );
}

function BugCard({ session, bug, custom, fool, family, backLabel, unmasked, onUnmask, onNext, onRestart, onExit, moveOn = false }: {
  session: SkillSession;
  bug: Rule;
  custom: boolean;
  fool: boolean;
  /** First the opened envelope, then who did it. */
  unmasked: boolean;
  onUnmask: () => void;
  family: Family;
  backLabel: string;
  onNext: () => void;
  onRestart: () => void;
  onExit: () => void;
  moveOn?: boolean;
}) {
  const proof = session.proof();
  const called = session.turns[session.turns.length - 1];
  // Only the answers the rule speaks about: a rule Erra worked out covers one kind of exercise.
  const wrong = proof.filter((line) => !line.turn.isRight && line.applies);
  const reproduced = wrong.filter((line) => line.reproduces).length;
  if (!unmasked) {
    return (
      <OpenedCard turn={called}>
        <Envelope state="open" hash={called.seal.hash}><SealedAnswer turn={called} /></Envelope>
        <div className="versus">
          <div className="hit">
            <div className="eyebrow">{t('reveal.sealed')}</div>
            <div className="big"><Ltr>{pretty(called.sealed.show)}</Ltr></div>
          </div>
          <div className="hit">
            <div className="eyebrow">{t('reveal.you')}</div>
            <div className="big"><Ltr>{pretty(called.raw)}</Ltr></div>
          </div>
        </div>
        <button className="btn primary stick" onClick={onUnmask}>{t('bug.who')}</button>
        <VerifySeal turn={called} />
      </OpenedCard>
    );
  }
  return (
    <>
      <div className="card stack">
        <div className="stack-s">
          <span className="eyebrow">{t(custom ? 'bug.unlisted' : 'bug.yours')}</span>
          <div className="bug-head">
            <BugFace id={bug.id} size={54} />
            <h1 className="title">{custom ? t('bug.ownRule') : tx(bug.name)}</h1>
          </div>
          {!custom && <p className="subtitle">{decimals(tx(bug.plain))} <Listen text={tx(bug.plain)} /></p>}
        </div>
        <div className="stack-s">
          <span className="eyebrow">{t(custom ? 'bug.wroteCode' : 'bug.asCode')}</span>
          <div className="code" dir="ltr">{bug.code}</div>
          {/* The rule's own steps on the last question, for every bug: the code alone reads like a template. */}
          <p className="small">{t('bug.lastQuestion')} <strong><Ltr>{pretty(bug.working(called.problem))}</Ltr></strong></p>
          {custom && letters(bug.code, called.problem) && <p className="tiny muted">{t('bug.letters', letters(bug.code, called.problem)!)}</p>}
        </div>
        {/* The proof is one tap away, with its result always in sight. */}
        <details className="verify proof-fold">
          <summary><strong>{t(custom ? 'bug.reproducesKind' : 'bug.reproduces', reproduced, wrong.length)}</strong></summary>
          <span className="eyebrow">{t('bug.proof')}</span>
          <table className="proof">
            <thead><tr><th>{t('table.question')}</th><th>{t('table.you')}</th><th>{t('table.rule')}</th><th /></tr></thead>
            <tbody>
              {proof.map((line) => (
                <tr key={line.turn.problem.prompt}>
                  <td><Ltr>{line.turn.problem.prompt}</Ltr></td>
                  <td><Ltr>{line.turn.raw === '' ? '?' : pretty(line.turn.raw)}</Ltr></td>
                  <td>{line.applies ? <Ltr>{pretty(line.bugAnswer.show)}</Ltr> : <span className="muted" aria-label={t('bug.otherKind')}>—</span>}</td>
                  <td className={line.reproduces ? 'tick' : 'cross'}>{line.reproduces ? '✓' : '·'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!fool && (
            <details className="verify">
              <summary>{t('bug.rights')}</summary>
              <Review family={family} turns={proof.map((line) => line.turn)} />
            </details>
          )}
        </details>
        {custom && <p className="note">{t('bug.searched', count(session.rulesTried))}</p>}
        {fool ? (
          <>
            <button className="btn primary" onClick={onRestart}>{t('bug.another')}</button>
            <button className="link" onClick={onExit}>{backLabel}</button>
          </>
        ) : (
          <>
            <p className="note">{t('bug.notYou')}</p>
            <button className="btn primary" onClick={onNext}>{t('bug.fix')}</button>
            {moveOn && <button className="link" onClick={onExit}>{backLabel}</button>}
          </>
        )}
      </div>
    </>
  );
}

/**
 * Every answer of the visit against the right one, and each wrong one opened up: how it is done,
 * and which bug it looks like. With `slips`, a wrong answer that did not come back is called
 * what it is: a slip, not a bug.
 */
function Review({ family, turns, slips = false }: { family: Family; turns: Turn[]; slips?: boolean }) {
  const wrong = turns.filter((turn) => !turn.isRight);
  return (
    <div className="stack-s review">
      <table className="proof">
        <thead><tr><th>{t('table.question')}</th><th>{t('table.you')}</th><th>{t('table.right')}</th><th /></tr></thead>
        <tbody>
          {turns.map((turn) => (
            <tr key={turn.problem.prompt}>
              <td><Ltr>{turn.problem.prompt}</Ltr></td>
              <td><Ltr>{turn.raw === '' ? '?' : pretty(turn.raw)}</Ltr></td>
              <td><Ltr>{pretty(turn.right.show)}</Ltr></td>
              {/* "I don't know" is not a mistake, and is not marked as one. */}
              <td className={turn.isRight ? 'tick' : 'cross'}>{turn.isRight ? '✓' : turn.raw === '' ? '·' : '✗'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {turns.some((turn) => turn.raw === '') && <p className="tiny muted">{t('review.skipLegend')}</p>}
      {wrong.map((turn) => {
        const suspect = turn.raw === '' ? undefined : readMistake(family, turn.problem, turn.raw).suspects[0];
        return (
          <details className="verify" key={turn.problem.prompt} open={wrong.length === 1}>
            <summary><Ltr>{turn.problem.prompt}</Ltr>: {t('review.why')}</summary>
            {suspect && (
              <p>
                {t('review.looks')} <strong>{tx(suspect.name)}</strong>. {decimals(tx(suspect.plain))}
                {slips && wrong.length === 1 && <> {t('review.slip')}</>}
              </p>
            )}
            {suspect && <div className="working"><Ltr>{pretty(suspect.working(turn.problem))}</Ltr></div>}
            {!suspect && turn.raw !== '' && <p>{t('review.unknown')}</p>}
            <p><strong>{t('fix.rightWay', turn.problem.prompt)}</strong></p>
            <Steps family={family} problem={turn.problem} />
          </details>
        );
      })}
    </div>
  );
}
