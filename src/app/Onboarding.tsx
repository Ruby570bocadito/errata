import { useEffect, useMemo, useRef, useState } from 'react';
import type { Turn } from '../engine/session';
import type { Lang } from '../i18n/tr';
import { LANGS, t, type UiKey } from '../i18n/ui';
import { STAGES, stageSkills, type StageId } from '../packs/curriculum';
import { betFamily, betOutcome, betQuestion, betTurn } from './bet';
import { randomSalt } from './salt';
import { Bubble } from './Say';
import { Envelope } from './Envelope';
import { Erra, Mark, type ErraPose } from './Erra';
import { Ltr, QuestionCard, Reveal, glanceAt, useNumberKeys } from './Session';
import type { BetOutcome, Settings } from './storage';

// The first visit, in four screens and under a minute:
//   Erra draws itself → a bet, sealed before Errata knows anything about you → what this is,
//   in three pictures → your stage. The bet comes first because doing it explains the app
//   better than any description of it.

type Step = 'draw' | 'bet' | 'how' | 'stage';

const OUTCOME: Record<BetOutcome, { pose: ErraPose; line: UiKey }> = {
  fell: { pose: 'smug', line: 'intro.fell' },
  right: { pose: 'surprise', line: 'intro.right' },
  other: { pose: 'think', line: 'intro.other' },
};

interface Props {
  settings: Settings;
  onSettings: (patch: Partial<Settings>) => void;
  /** `bet` is null when the bet was skipped. */
  /** The intro is being seen again: the stage is already chosen and can be kept. */
  replay?: boolean;
  onDone: (bet: BetOutcome | null) => void;
}

export function Onboarding({ settings, onSettings, replay = false, onDone }: Props) {
  const [step, setStep] = useState<Step>('draw');
  const [bet, setBet] = useState<BetOutcome | null>(null);

  // Erra needs a moment to draw itself; a tap skips it.
  useEffect(() => {
    if (step !== 'draw') return;
    const timer = setTimeout(() => setStep('bet'), 1900);
    return () => clearTimeout(timer);
  }, [step]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  if (step === 'draw') {
    return (
      <button className="intro-draw" onClick={() => setStep('bet')} aria-label={t('intro.skip')}>
        <Erra pose="draw" size={210} />
        <span className="intro-wordmark"><Mark />errata</span>
      </button>
    );
  }

  const position = step === 'bet' ? 0 : step === 'how' ? 1 : 2;
  return (
    <>
      <header className="top">
        <h1 className="sr-only">Errata</h1>
        <div className="brand" aria-hidden="true"><Mark />errata</div>
        <div className="dots first-dots" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i <= position ? 'on' : ''} />)}</div>
        <div className="spacer" />
        <select name="lang" className="lang-chip" value={settings.lang} onChange={(event) => onSettings({ lang: event.target.value as Lang })} aria-label={t('intro.language')}>
          {LANGS.map((lang) => <option key={lang.id} value={lang.id}>{lang.name}</option>)}
        </select>
      </header>

      {step === 'bet' && <Bet onDone={(outcome) => { setBet(outcome); setStep('how'); }} />}
      {step === 'how' && <How onDone={() => setStep('stage')} />}
      {step === 'stage' && <StagePick onPick={(stage) => { onSettings({ stage }); onDone(bet); }} onKeep={replay ? () => onDone(bet) : undefined} />}
    </>
  );
}

// ---------- the bet ----------

function Bet({ onDone }: { onDone: (outcome: BetOutcome | null) => void }) {
  const family = betFamily();
  const question = useMemo(() => betQuestion(randomSalt()), []);
  const [value, setValue] = useState('');
  const [error, setError] = useState<UiKey | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [look, setLook] = useState<[number, number] | null>(null);

  const answer = (raw: string) => {
    const next = betTurn(question, raw);
    // Something was typed that is not a number: ask again instead of judging it.
    if (raw !== '' && next.key === '') return setError('q.badNumber');
    setError(null);
    setTurn(next);
  };
  // The opened envelope is at the top of the screen.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [turn]);
  const submit = useRef(() => {});
  submit.current = () => (value.trim() ? answer(value.trim()) : setError('q.empty'));
  useNumberKeys(!turn, setValue, () => submit.current());

  const outcome = turn ? betOutcome(turn) : null;
  const { pose, line } = outcome ? OUTCOME[outcome] : { pose: 'smug' as ErraPose, line: 'intro.bet' as UiKey };
  const lineText = t(line);

  return (
    <>
      <section className={`stage ${turn ? 'side' : 'sealing'}`}>
        <Bubble text={lineText} />
        <Erra pose={turn ? pose : 'stamp'} size={turn ? 104 : 96} hop={outcome === 'fell' ? 1 : 0} look={turn ? null : look} />
        {!turn && <Envelope state="sealed" hash={question.seal.hash} size="m" caption={false} />}
      </section>
      <main className="content">
        {turn ? (
          <Reveal turn={turn} family={family} next={t('intro.toHow')} onNext={() => onDone(outcome)} />
        ) : (
          <>
            <QuestionCard
              family={family}
              question={question}
              value={value}
              error={error ? t(error) : ''}
              onChange={(next) => { setValue(next); setError(null); }}
              onSubmit={() => submit.current()}
              onSkip={() => answer('')}
              note={t('intro.betNote')}
              onKey={(key) => setLook(glanceAt(key))}
            />
            <button className="link" onClick={() => onDone(null)}>{t('intro.skip')}</button>
          </>
        )}
      </main>
    </>
  );
}

// ---------- what this is, in three pictures ----------

/** One bug (adding tops and bottoms), three times; and the same three sums once it is patched. */
const SLIPS = ['1/2 + 1/3 = 2/5', '1/4 + 2/3 = 3/7', '3/5 + 1/2 = 4/7'];
const FIXED = ['1/2 + 1/3 = 5/6', '1/4 + 2/3 = 11/12', '3/5 + 1/2 = 11/10'];
const HOW: Array<{ line: UiKey; pose: ErraPose }> = [
  { line: 'intro.how1', pose: 'oops' },
  { line: 'intro.how2', pose: 'smug' },
  { line: 'intro.how3', pose: 'cheer' },
];

function How({ onDone }: { onDone: () => void }) {
  const [page, setPage] = useState(0);
  const [patched, setPatched] = useState(false);

  // On the last picture Erra turns into a tick, a moment after it appears.
  useEffect(() => {
    setPatched(false);
    if (page !== 2) return;
    const timer = setTimeout(() => setPatched(true), 900);
    return () => clearTimeout(timer);
  }, [page]);

  const next = () => (page < 2 ? setPage(page + 1) : onDone());
  return (
    <>
      <section className="stage">
        <Erra shape={patched ? 'check' : 'x'} pose={page === 2 && !patched ? 'idle' : HOW[page].pose} size={132} hop={patched ? 1 : 0} />
      </section>
      <main className="content">
        <div className="card stack how" key={page}>
          <div className="how-picture">
            {page === 1 ? (
              <Envelope state="sealed" size="m" caption={false} />
            ) : (
              <div className={`how-notes${page === 2 ? ' fixed' : ''}`}>
                {page === 0 && <span className="eyebrow">{t('intro.how1.cap')}</span>}
                {page === 2 && <span className="eyebrow">{t('intro.how3.cap')}</span>}
                {(page === 0 ? SLIPS : FIXED).map((sum) => <div key={sum} className="how-slip"><Ltr>{sum}</Ltr><i aria-hidden="true">{page === 0 ? '×' : '✓'}</i></div>)}
              </div>
            )}
          </div>
          <p className="subtitle center">{t(HOW[page].line)}</p>
          {page === 2 && <p className="small muted center">{t('intro.colors')}</p>}
          {page === 2 && <p className="note center">{t('first.calm')}</p>}
          <div className="dots how-dots" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i <= page ? 'on' : ''} />)}</div>
          <button className="btn primary" onClick={next}>{t('first.next')}</button>
        </div>
        <button className="link" onClick={onDone}>{t('intro.skip')}</button>
      </main>
    </>
  );
}

// ---------- your stage ----------

function StagePick({ onPick, onKeep }: { onPick: (stage: StageId) => void; onKeep?: () => void }) {
  return (
    <>
      <section className="stage"><Erra pose="wave" size={130} /></section>
      <main className="content">
        <h1 className="title center">{t('first.stage')}</h1>
        <div className="stack">
          {STAGES.map(({ id }) => (
            <button key={id} className="choice big" onClick={() => onPick(id)}>
              <span>
                <span className="choice-title">{t(`stage.${id}` as UiKey)}</span>
                <span className="small muted">{t(`stage.${id}.ages` as UiKey)}</span>
              </span>
              {stageSkills(id).length === 0 ? <span className="chip new">{t('stage.soon')}</span> : <span className="arrow" aria-hidden="true">›</span>}
            </button>
          ))}
        </div>
        <p className="small muted center">{t('first.stageHint')}</p>
        {onKeep && <button className="link" onClick={onKeep}>{t('intro.skip')}</button>}
      </main>
    </>
  );
}
