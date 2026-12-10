import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { parseAnswer } from '../engine/answers';
import { HUNT_MAX, PATCH_STREAK, SkillSession, verifySeal, type Phase, type Question, type Turn } from '../engine/session';
import type { Family, Rule } from '../engine/types';
import { Confetti, Erra, type ErraPose } from './Erra';
import type { SkillStatus } from './storage';

/** Typographic minus for anything shown to people. */
export const pretty = (text: string): string => text.replace(/-(?=\d)/g, '−');

const randomSalt = (): string => {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else bytes.forEach((_, i) => (bytes[i] = Math.floor(Math.random() * 256)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

const HUNT_LINES = [
  'Just answer. No right or wrong yet: I’m watching how you think.',
  'Hmm.',
  'Interesting…',
  'One more. I’m starting to see something.',
  'Keep going.',
  'Last one before I decide.',
];

const TERMINAL: Partial<Record<Phase, SkillStatus>> = { patched: 'patched', alive: 'alive', clean: 'clean', unsure: 'unsure' };

interface Props {
  family: Family;
  onExit: () => void;
  onResult: (status: SkillStatus, bugId: string | null) => void;
  onRestart: () => void;
}

export function Session({ family, onExit, onResult, onRestart }: Props) {
  const ref = useRef<SkillSession | null>(null);
  if (!ref.current) ref.current = new SkillSession(family, { salt: randomSalt });
  const session = ref.current;

  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  /** A question just answered whose seal is being opened before moving on. */
  const [reveal, setReveal] = useState<Turn | null>(null);
  const [wrongGuesses, setWrongGuesses] = useState<string[]>([]);
  const [hop, setHop] = useState(0);

  const phase = session.phase;
  const question = reveal ? null : session.question;
  const bug = session.bug;
  const done = !reveal && TERMINAL[phase];

  useEffect(() => {
    if (done) onResult(done, session.bugId);
    if (done === 'patched' || done === 'clean') setHop((n) => n + 1);
    // Reported once, when the visit reaches its end.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  // Every new step starts at the top of the screen, where Erra is.
  const step = `${phase}-${session.turns.length}-${reveal ? 'reveal' : 'ask'}`;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  function submit(raw: string) {
    if (!session.question) return;
    const asked = session.question.phase;
    if (raw !== '' && parseAnswer(raw, family.answerKind).length === 0) {
      setError('I can’t read that number. Try 7, −3, 5/4 or 0.25');
      return;
    }
    const turn = session.answer(raw);
    setValue('');
    setError('');
    if (asked === 'retest' || (asked === 'call' && session.phase !== 'bug')) setReveal(turn);
    if (asked === 'call' && session.phase === 'bug') setHop((n) => n + 1);
    refresh();
  }

  // Typing on a real keyboard works too.
  useEffect(() => {
    if (!question || family.answerKind !== 'number') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[0-9]$/.test(event.key) || ['/', '.', ',', '-', ' '].includes(event.key)) setValue((v) => (v + event.key).slice(0, 14));
      else if (event.key === 'Backspace') setValue((v) => v.slice(0, -1));
      else if (event.key === 'Enter') submitRef.current();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [question, family.answerKind]);
  const submitRef = useRef(() => {});
  submitRef.current = () => {
    if (value.trim()) submit(value.trim());
    else setError('Write an answer first, or tap “I don’t know”.');
  };

  // ---------- what Erra looks like and says ----------

  let pose: ErraPose = 'idle';
  let shape: 'x' | 'check' = 'x';
  let line = '';
  if (reveal) {
    if (reveal.phase === 'call') {
      pose = 'oops';
      line = 'Huh. You surprised me.';
    } else if (reveal.isRight) {
      pose = 'oops';
      line = session.phase === 'patched' ? 'Wrong again. I’m losing you…' : 'I was sure you’d write that. You didn’t.';
    } else if (reveal.matched) {
      pose = 'smug';
      line = 'Still me! That’s exactly what I’d write.';
    } else {
      pose = 'think';
      line = 'Not my answer, and not the right one either.';
    }
  } else if (phase === 'hunt') {
    pose = 'think';
    line = HUNT_LINES[Math.min(session.turns.length, HUNT_LINES.length - 1)];
  } else if (phase === 'call') {
    pose = 'smug';
    line = 'I know what you’ll write next. I’ve sealed it.';
  } else if (phase === 'bug') {
    pose = 'smug';
    line = 'Called it! Meet your bug: that’s me.';
  } else if (phase === 'teach') {
    pose = wrongGuesses.length ? 'oops' : 'wave';
    line = wrongGuesses.length ? 'Not that one. Look at my working again.' : 'Your turn to be the teacher. I solved this one my way.';
  } else if (phase === 'fix') {
    pose = 'idle';
    line = 'Fine, you caught me. Here’s how it should go.';
  } else if (phase === 'retest') {
    pose = 'think';
    line = session.streak === 0 ? 'Now prove it. I’ve sealed what I would write.' : session.streak === 1 ? 'Lucky. Again.' : 'One more and I’m gone…';
  } else if (phase === 'patched') {
    pose = 'cheer';
    shape = 'check';
    line = 'I can’t predict you anymore.';
  } else if (phase === 'alive') {
    pose = 'smug';
    line = 'I’m still here. That’s normal: bugs take a few rounds.';
  } else if (phase === 'clean') {
    pose = 'cheer';
    shape = 'check';
    line = 'Nothing to catch here. You’ve got this.';
  } else if (phase === 'unsure') {
    pose = 'think';
    line = 'I can’t call it. I’d rather say so than guess.';
  }

  // ---------- the progress meter ----------

  let meter: ReactNode = null;
  if (phase === 'hunt' || phase === 'call') {
    meter = <Meter label="Watching how you think" total={HUNT_MAX} on={session.turns.length} />;
  } else if (phase === 'retest' || (reveal && reveal.phase === 'retest')) {
    meter = <Meter label="Bug strength" total={PATCH_STREAK} on={session.bugStrength} bug />;
  } else if (bug) {
    meter = <div className="meter"><div className="meter-label">Your bug</div><div className="subtitle">{bug.name}</div></div>;
  } else {
    meter = <div className="meter"><div className="meter-label">{family.title}</div></div>;
  }

  return (
    <>
      <header className="top">
        <button className="icon-btn" onClick={onExit} aria-label="Back to skills">✕</button>
        {meter}
      </header>

      <section className="stage">
        <div className="bubble" aria-live="polite" key={line}>{line}</div>
        <div className="erra-wrap">
          <Erra shape={shape} pose={pose} hop={hop} size={phase === 'bug' || done ? 190 : 170} />
          <Confetti burst={phase === 'patched' && !reveal ? hop : 0} />
        </div>
      </section>

      <main className="content">
        {reveal && <Reveal turn={reveal} family={family} onNext={() => { setReveal(null); refresh(); }} />}

        {question && (
          <QuestionCard
            family={family}
            question={question}
            value={value}
            error={error}
            onChange={(next) => { setValue(next); setError(''); }}
            onSubmit={() => submitRef.current()}
            onSkip={() => submit('')}
          />
        )}

        {!reveal && phase === 'bug' && bug && (
          <BugCard session={session} bug={bug} onNext={() => { session.startTeaching(); refresh(); }} />
        )}

        {!reveal && phase === 'teach' && bug && session.teachProblem && (
          <div className="card stack">
            <div className="stack-s">
              <span className="eyebrow">Erra’s working</span>
              <div className="prompt">{session.teachProblem.prompt}</div>
              <div className="working">{pretty(bug.working(session.teachProblem))}</div>
            </div>
            <p className="subtitle">What would you tell Erra?</p>
            <div className="stack-s">
              {session.teachOptions.map((option) => (
                <button
                  key={option.id}
                  className={`option${wrongGuesses.includes(option.id) ? ' wrong' : ''}`}
                  disabled={wrongGuesses.includes(option.id)}
                  onClick={() => {
                    if (session.guessRule(option.id)) setWrongGuesses([]);
                    else setWrongGuesses((list) => [...list, option.id]);
                    refresh();
                  }}
                >
                  “{option.plain}”
                </button>
              ))}
            </div>
          </div>
        )}

        {!reveal && phase === 'fix' && bug && session.teachProblem && (
          <div className="card stack">
            <div className="stack-s">
              <span className="eyebrow">The fix</span>
              <p className="subtitle">{bug.fix}</p>
            </div>
            <div className="stack-s">
              <span className="eyebrow">The right way: {session.teachProblem.prompt}</span>
              <ol className="steps">
                {family.solve(session.teachProblem).map((step) => <li key={step}>{step}</li>)}
              </ol>
            </div>
            <button className="btn primary" onClick={() => { session.startRetest(); refresh(); }}>Try it yourself</button>
          </div>
        )}

        {done === 'patched' && bug && (
          <div className="card stack center">
            <span className="eyebrow">Bug patched</span>
            <h1 className="title">{bug.name}</h1>
            <p>{PATCH_STREAK} right answers in a row, each one against a sealed prediction of what your bug would write.</p>
            <p className="note">Come back in a few days. If I still can’t predict you, it’s really gone.</p>
            <button className="btn go" onClick={onExit}>Back to skills</button>
          </div>
        )}

        {done === 'alive' && bug && (
          <div className="card stack">
            <span className="eyebrow">Still alive</span>
            <h1 className="title">{bug.name}</h1>
            <p className="subtitle">{bug.fix}</p>
            <Review turns={session.retestTurns} />
            <button className="btn primary" onClick={onRestart}>Go again</button>
            <button className="link" onClick={onExit}>Back to skills</button>
          </div>
        )}

        {done === 'clean' && (
          <div className="card stack center">
            <span className="eyebrow">No bug found</span>
            <h1 className="title">{family.title}</h1>
            <p>I sealed “you’ll get it right” and you did, {session.turns.filter((t) => t.isRight).length} times out of {session.turns.length}.</p>
            <button className="btn go" onClick={onExit}>Back to skills</button>
          </div>
        )}

        {done === 'unsure' && (
          <div className="card stack">
            <span className="eyebrow">No single rule</span>
            <p className="subtitle">Your answers don’t follow one bug I know. Here is what happened.</p>
            <Review turns={session.turns} />
            <button className="btn primary" onClick={onRestart}>Try again</button>
            <button className="link" onClick={onExit}>Back to skills</button>
          </div>
        )}
      </main>
    </>
  );
}

function Meter({ label, total, on, bug = false }: { label: string; total: number; on: number; bug?: boolean }) {
  return (
    <div className="meter">
      <div className="meter-label">{label}</div>
      <div className={`dots${bug ? ' bug' : ''}`} role="img" aria-label={`${label}: ${on} of ${total}`}>
        {Array.from({ length: total }, (_, i) => <i key={i} className={i < on ? 'on' : bug ? 'gone' : ''} />)}
      </div>
    </div>
  );
}

function Lock() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2.5" y="7" width="11" height="7.5" rx="2" fill="#1E1B22" />
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="#1E1B22" strokeWidth="2" />
    </svg>
  );
}

function SealChip({ question, open = false }: { question: Question; open?: boolean }) {
  return (
    <div className={`seal${open ? ' open' : ''}`}>
      <Lock />
      <span>{open ? 'Seal opened' : 'Prediction sealed'}</span>
      <code>#{question.seal.hash.slice(0, 8)}</code>
    </div>
  );
}

function VerifySeal({ turn }: { turn: Turn }) {
  const valid = verifySeal(turn.seal, turn.problem, turn.sealed);
  return (
    <details className="verify">
      <summary>How do I know Erra didn’t cheat?</summary>
      <p>Before you answered, Erra showed the fingerprint (SHA-256) of its prediction. A fingerprint can’t be changed afterwards.</p>
      <code>{pretty(turn.seal.text)}</code>
      <code>{turn.seal.hash}</code>
      <p className={valid ? 'tick' : ''}><strong>{valid ? '✓ The fingerprint matches the sealed answer.' : '✗ The fingerprint does not match.'}</strong></p>
    </details>
  );
}

function QuestionCard(props: {
  family: Family;
  question: Question;
  value: string;
  error: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onSkip: () => void;
}) {
  const { family, question, value, error } = props;
  const sealedOpenly = question.phase === 'call' || question.phase === 'retest';
  const press = (key: string) => {
    if (key === '⌫') props.onChange(value.slice(0, -1));
    else if (key === 'C') props.onChange('');
    else props.onChange((value + (key === '−' ? '-' : key)).slice(0, 14));
  };
  return (
    <div className="card stack">
      <div className="stack-s">
        <span className="instruction">{family.instruction}</span>
        <div className={`prompt${question.problem.prompt.length > 14 ? ' wordy' : ''}`}>{question.problem.prompt}</div>
      </div>
      {sealedOpenly && <SealChip question={question} />}
      {family.answerKind === 'number' ? (
        <div>
          <div className={`answer-box${value ? '' : ' empty'}`} aria-live="polite">{value ? pretty(value) : 'Your answer'}</div>
          <div className="keypad">
            {['7', '8', '9', '⌫', '4', '5', '6', '/', '1', '2', '3', '−'].map((key) => (
              <button key={key} type="button" className={`key${/\d/.test(key) ? '' : ' soft'}`} onClick={() => press(key)} aria-label={key === '⌫' ? 'Delete' : key === '/' ? 'Fraction bar' : key === '−' ? 'Minus' : key}>
                {key}
              </button>
            ))}
            <button type="button" className="key soft" onClick={() => press('.')} aria-label="Decimal point">.</button>
            <button type="button" className="key wide" onClick={() => press('0')}>0</button>
            <button type="button" className="key soft" onClick={() => press('C')} aria-label="Clear">C</button>
          </div>
        </div>
      ) : (
        <form onSubmit={(event) => { event.preventDefault(); props.onSubmit(); }}>
          <input
            className="text-answer"
            value={value}
            onChange={(event) => props.onChange(event.target.value)}
            aria-label="Your answer"
            placeholder="Your answer"
            autoFocus
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
          />
        </form>
      )}
      <div className="error" role="alert">{error}</div>
      <button className="btn primary" onClick={props.onSubmit}>Answer</button>
      <button className="link" onClick={props.onSkip}>I don’t know</button>
    </div>
  );
}

/** After an answer that had a visible seal: what was sealed against what was written. */
function Reveal({ turn, family, onNext }: { turn: Turn; family: Family; onNext: () => void }) {
  const skipped = turn.raw === '';
  return (
    <div className="card stack">
      <SealChip question={turn} open />
      <div className="versus">
        <div className={turn.matched ? 'hit' : ''}>
          <div className="eyebrow">{turn.phase === 'retest' ? 'Your bug said' : 'Erra sealed'}</div>
          <div className="big">{pretty(turn.sealed.show)}</div>
        </div>
        <div className={turn.isRight ? 'good' : ''}>
          <div className="eyebrow">You wrote</div>
          <div className="big">{skipped ? '?' : pretty(turn.raw)}</div>
        </div>
      </div>
      <p className="subtitle center">
        {turn.isRight ? '✓ That’s right.' : <>The right answer was {pretty(turn.right.show)}.</>}
      </p>
      {!turn.isRight && (
        <ol className="steps">
          {family.solve(turn.problem).map((step) => <li key={step}>{step}</li>)}
        </ol>
      )}
      <VerifySeal turn={turn} />
      <button className="btn primary" onClick={onNext}>Next</button>
    </div>
  );
}

function BugCard({ session, bug, onNext }: { session: SkillSession; bug: Rule; onNext: () => void }) {
  const proof = session.proof();
  const called = session.turns[session.turns.length - 1];
  const wrong = proof.filter((line) => !line.turn.isRight);
  const reproduced = wrong.filter((line) => line.reproduces).length;
  return (
    <>
      <div className="card stack">
        <SealChip question={called} open />
        <div className="versus">
          <div className="hit">
            <div className="eyebrow">Erra sealed</div>
            <div className="big">{pretty(called.sealed.show)}</div>
          </div>
          <div className="hit">
            <div className="eyebrow">You wrote</div>
            <div className="big">{pretty(called.raw)}</div>
          </div>
        </div>
        <VerifySeal turn={called} />
      </div>

      <div className="card stack">
        <div className="stack-s">
          <span className="eyebrow">Your bug</span>
          <h1 className="title">{bug.name}</h1>
          <p className="subtitle">{bug.plain}</p>
        </div>
        <div className="stack-s">
          <span className="eyebrow">The same rule, as code</span>
          <div className="code">{bug.code}</div>
        </div>
        <div className="stack-s">
          <span className="eyebrow">Proof: the rule, run on your questions</span>
          <table className="proof">
            <thead><tr><th>Question</th><th>You</th><th>The rule</th><th /></tr></thead>
            <tbody>
              {proof.map((line) => (
                <tr key={line.turn.problem.prompt}>
                  <td>{line.turn.problem.prompt}</td>
                  <td>{line.turn.raw === '' ? '?' : pretty(line.turn.raw)}</td>
                  <td>{pretty(line.bugAnswer.show)}</td>
                  <td className={line.reproduces ? 'tick' : 'cross'}>{line.reproduces ? '✓' : '·'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small"><strong>It reproduces {reproduced} of your {wrong.length} wrong answers, exactly.</strong></p>
        </div>
        <p className="note">The mistake is the bug, not you. Bugs get patched.</p>
        <button className="btn primary" onClick={onNext}>Fix this bug</button>
      </div>
    </>
  );
}

function Review({ turns }: { turns: Turn[] }) {
  return (
    <table className="proof">
      <thead><tr><th>Question</th><th>You</th><th>Right answer</th><th /></tr></thead>
      <tbody>
        {turns.map((turn) => (
          <tr key={turn.problem.prompt}>
            <td>{turn.problem.prompt}</td>
            <td>{turn.raw === '' ? '?' : pretty(turn.raw)}</td>
            <td>{pretty(turn.right.show)}</td>
            <td className={turn.isRight ? 'tick' : 'cross'}>{turn.isRight ? '✓' : '✗'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
