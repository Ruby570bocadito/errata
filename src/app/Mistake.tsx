import { useMemo, useState } from 'react';
import { parseAnswer } from '../engine/answers';
import { fillLook, findWord, looksOf, readMistake, wordOf, type Reading, type Shape, type Slot } from '../engine/entry';
import { makeRng } from '../engine/rng';
import type { Family, Problem } from '../engine/types';
import { tx } from '../i18n/tr';
import { t, type UiKey } from '../i18n/ui';
import { stageById, type StageId } from '../packs/curriculum';
import { familyById } from '../packs/index';
import { BugFace, Erra, type ErraPose } from './Erra';
import { Ltr, QuestionCard, Steps, pretty, useNumberKeys } from './Session';
import { usePoke } from './usePoke';

// "I got this one wrong." The student brings one exercise from class and what they wrote.
// Erra answers with suspects, never with a verdict: one mistake is not proof. The proof is the
// next step, a sealed prediction on a question Errata chooses.

type Step =
  | { name: 'pick' }
  | { name: 'write'; family: Family }
  | { name: 'answer'; family: Family; problem: Problem }
  | { name: 'read'; family: Family; problem: Problem; raw: string; reading: Reading };

interface Props {
  stage: StageId;
  onExit: () => void;
  /** Go on to a visit that starts from this mistake. */
  onConfirm: (family: Family, problem: Problem, raw: string) => void;
}

/** A skill can take a brought exercise when its numbers can be changed, or when it is about words. */
const canBring = (family: Family): boolean => family.answerKind === 'text' || looksOf(family).length > 0;

export function Mistake({ stage, onExit, onConfirm }: Props) {
  const [step, setStep] = useState<Step>({ name: 'pick' });
  const back = () => {
    if (step.name === 'pick') onExit();
    else if (step.name === 'write') setStep({ name: 'pick' });
    else setStep({ name: 'write', family: step.family });
    window.scrollTo(0, 0);
  };
  const go = (next: Step) => {
    setStep(next);
    window.scrollTo(0, 0);
  };

  const { poked, onPoke } = usePoke();
  let pose: ErraPose = 'think';
  let line = t('mistake.pick');
  if (step.name === 'write') line = t(step.family.answerKind === 'text' ? 'mistake.word' : 'mistake.numbers');
  else if (step.name === 'answer') line = t('mistake.wroteLine');
  else if (step.name === 'read') {
    const count = step.reading.suspects.length;
    if (step.reading.right) [pose, line] = ['surprise', t('mistake.right')];
    else if (count === 0) [pose, line] = ['oops', t('mistake.none')];
    else [pose, line] = ['smug', count === 1 ? t('mistake.one') : t('mistake.many', count)];
  }

  return (
    <>
      <header className="top">
        <button className="icon-btn" onClick={back} aria-label={t(step.name === 'pick' ? 'nav.close' : 'nav.back')}>{step.name === 'pick' ? '✕' : '‹'}</button>
        <div className="meter"><div className="subtitle">{t('mistake.title')}</div></div>
      </header>
      <section className="stage side">
        <div className="bubble" aria-live="polite" key={poked ?? line}>{poked ? t(poked) : line}</div>
        <Erra pose={pose} size={96} onPoke={onPoke} />
      </section>
      <main className="content">
        {step.name === 'pick' && <Pick stage={stage} onPick={(family) => go({ name: 'write', family })} />}
        {step.name === 'write' && <Write key={step.family.id} family={step.family} onReady={(problem) => go({ name: 'answer', family: step.family, problem })} />}
        {step.name === 'answer' && (
          <Wrote
            family={step.family}
            problem={step.problem}
            onDone={(raw) => go({ name: 'read', family: step.family, problem: step.problem, raw, reading: readMistake(step.family, step.problem, raw) })}
          />
        )}
        {step.name === 'read' && (
          <Read
            family={step.family}
            problem={step.problem}
            raw={step.raw}
            reading={step.reading}
            onConfirm={() => onConfirm(step.family, step.problem, step.raw)}
            onAnother={() => go({ name: 'pick' })}
          />
        )}
      </main>
    </>
  );
}

// ---------- which skill ----------

function Pick({ stage, onPick }: { stage: StageId; onPick: (family: Family) => void }) {
  const units = stageById(stage).units
    .map((unit) => ({ unit, skills: unit.skills.map(familyById).filter(canBring) }))
    .filter((group) => group.skills.length > 0);
  return (
    <div className="stack">
      {units.map(({ unit, skills }) => (
        <section key={unit.id} className="stack-s">
          <h2 className="unit-title plain">{tx(unit.title)}</h2>
          {skills.map((family) => <SkillButton key={family.id} family={family} onOpen={() => onPick(family)} />)}
        </section>
      ))}
    </div>
  );
}

function SkillButton({ family, onOpen }: { family: Family; onOpen: () => void }) {
  const sample = useMemo(() => family.generate(makeRng(family.id.length * 97 + 5)).prompt, [family]);
  return (
    <button className="skill" onClick={onOpen}>
      <span className="skill-main">
        <span className="skill-title">{tx(family.title)}</span>
        <br />
        <span className="skill-sample"><Ltr>{sample}</Ltr></span>
      </span>
      <span className="arrow" aria-hidden="true">›</span>
    </button>
  );
}

// ---------- the exercise, with the student's own numbers or word ----------

function Write({ family, onReady }: { family: Family; onReady: (problem: Problem) => void }) {
  const looks = useMemo(() => looksOf(family), [family]);
  const [chosen, setChosen] = useState(0);
  const [typed, setTyped] = useState<Record<number, string>>({});
  const [word, setWord] = useState('');
  const [error, setError] = useState<UiKey | null>(null);
  const example = useMemo(() => wordOf(family.generate(makeRng(11))), [family]);

  if (family.answerKind === 'text') {
    const send = () => {
      const problem = findWord(family, word);
      if (problem) onReady(problem);
      else setError('mistake.noWord');
    };
    return (
      <form className="card stack" onSubmit={(event) => { event.preventDefault(); send(); }}>
        <span className="eyebrow">{tx(family.title)}</span>
        <input
          className="text-answer"
          dir="ltr"
          value={word}
          onChange={(event) => { setWord(event.target.value); setError(null); }}
          placeholder={example}
          aria-label={t('mistake.word')}
          autoFocus
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
        />
        <div className="error" role="alert">{error ? t(error) : ''}</div>
        <button className="btn primary" disabled={!word.trim()}>{t('first.next')}</button>
      </form>
    );
  }

  const shape: Shape = looks[chosen].shapes[0];
  const boxes = shape.parts.filter((part): part is Slot => typeof part !== 'string');
  const filled = boxes.every((_, i) => /^\d+$/.test(typed[i] ?? ''));
  const send = () => {
    const problem = fillLook(family, looks[chosen].shapes, boxes.map((_, i) => Number(typed[i])));
    if (problem) onReady(problem);
    else setError('mistake.cant');
  };
  let box = -1;
  return (
    <form className="card stack" onSubmit={(event) => { event.preventDefault(); if (filled) send(); }}>
      {looks.length > 1 && (
        <div className="stack-s">
          <span className="eyebrow">{t('mistake.kind')}</span>
          <div className="looks">
            {looks.map((look, i) => (
              <button key={look.skeleton} type="button" className="look-chip" aria-pressed={i === chosen} onClick={() => { setChosen(i); setTyped({}); setError(null); }}>
                <Ltr>{look.shapes[0].sample.prompt}</Ltr>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="stack-s">
        <span className="eyebrow">{t('mistake.yours')}</span>
        <div className="boxes" dir="ltr">
          {shape.parts.map((part, i) => {
            if (typeof part === 'string') return <span key={i}>{part}</span>;
            const index = ++box;
            return (
              <input
                key={i}
                className={`box${part.raised ? ' raised' : ''}`}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={part.raised ? 1 : 4}
                value={typed[index] ?? ''}
                placeholder={String(part.sample)}
                onChange={(event) => { setTyped({ ...typed, [index]: event.target.value.replace(/\D/g, '') }); setError(null); }}
                aria-label={`${index + 1}`}
                autoFocus={index === 0}
              />
            );
          })}
        </div>
      </div>
      <div className="error" role="alert">{error ? t(error) : ''}</div>
      <button className="btn primary" disabled={!filled}>{t('first.next')}</button>
    </form>
  );
}

// ---------- what the student wrote ----------

function Wrote({ family, problem, onDone }: { family: Family; problem: Problem; onDone: (raw: string) => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<UiKey | null>(null);
  const submit = () => {
    const raw = value.trim();
    if (!raw) setError('q.empty');
    else if (parseAnswer(raw, family.answerKind).length === 0) setError('q.badNumber');
    else onDone(raw);
  };
  useNumberKeys(family.answerKind === 'number', setValue, submit);
  return (
    <QuestionCard
      family={family}
      question={{ problem }}
      value={value}
      error={error ? t(error) : ''}
      onChange={(next) => { setValue(next); setError(null); }}
      onSubmit={submit}
      instruction={t('mistake.wrote')}
      submit={t('mistake.look')}
    />
  );
}

// ---------- suspects, not a verdict ----------

function Read({ family, problem, raw, reading, onConfirm, onAnother }: {
  family: Family;
  problem: Problem;
  raw: string;
  reading: Reading;
  onConfirm: () => void;
  onAnother: () => void;
}) {
  const right = family.correct(problem);
  const count = reading.suspects.length;
  return (
    <>
      <div className="card stack">
        <div className="versus">
          <div className={reading.right ? 'good' : 'hit'}>
            <div className="eyebrow">{t('reveal.you')}</div>
            <div className="big"><Ltr>{pretty(raw)}</Ltr></div>
          </div>
          <div className="good">
            <div className="eyebrow">{t('table.right')}</div>
            <div className="big"><Ltr>{pretty(right.show)}</Ltr></div>
          </div>
        </div>
        <div className="stack-s">
          <span className="eyebrow">{t('fix.rightWay', problem.prompt)}</span>
          <Steps family={family} problem={problem} />
        </div>
      </div>

      {reading.suspects.map((rule) => (
        <div className="card stack-s" key={rule.id}>
          <span className="eyebrow">{t('mistake.suspect')}</span>
          <div className="bug-head">
            <BugFace id={rule.id} size={48} />
            <h2 className="subtitle">{tx(rule.name)}</h2>
          </div>
          <p>{tx(rule.plain)}</p>
          <p className="small muted">{t('mistake.withRule')}</p>
          <div className="working"><Ltr>{pretty(rule.working(problem))}</Ltr></div>
        </div>
      ))}

      {!reading.right && count === 0 && <p className="note">{t('mistake.noneText')}</p>}
      {!reading.right && <button className="btn primary" onClick={onConfirm}>{t(count === 1 ? 'mistake.prove' : count > 1 ? 'mistake.which' : 'mistake.more')}</button>}
      <button className={reading.right ? 'btn primary' : 'link'} onClick={onAnother}>{t('mistake.another')}</button>
    </>
  );
}
