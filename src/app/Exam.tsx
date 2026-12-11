import { useMemo, useState } from 'react';
import { addDays, daysBetween, examDayIn, localDay, readExam, type Exam, type ExamPlan, type ExamReading } from '../engine/exam';
import { contentLang, tx } from '../i18n/tr';
import { t } from '../i18n/ui';
import { stageById, type StageId } from '../packs/curriculum';
import { familyById, ruleById } from '../packs/index';
import { TOPICS, UNCOVERED } from '../packs/topics';
import { BugFace, Erra, type ErraPose } from './Erra';
import type { Progress } from './storage';
import { examPlanOf, leftText } from './examPlan';
import { usePoke } from './usePoke';
import { Bubble } from './Say';
import { decimals } from './Session';

// Exam mode. The student says when the exam is and what is on it (by pasting the teacher's
// words, or by tapping topics). Errata answers honestly: these I have, these I don't. Then a
// short plan, and on the day one screen with the bugs to watch.

interface Props {
  progress: Progress;
  onSave: (exam: Exam | null) => void;
  onOpen: (familyId: string) => void;
  onMistake: () => void;
  onExit: () => void;
}

export const uncoveredName = (key: string): string => {
  const topic = UNCOVERED.find((u) => u.name.en === key);
  return topic ? (contentLang() === 'es' ? topic.name.es : topic.name.en) : key;
};

const dayText = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(contentLang(), { weekday: 'long', day: 'numeric', month: 'long' });
};

export function ExamScreen({ progress, onSave, onOpen, onMistake, onExit }: Props) {
  const [editing, setEditing] = useState(!progress.exam);
  const plan = examPlanOf(progress);
  const showSetup = editing || !progress.exam || !plan;

  const { poked, onPoke } = usePoke();
  let pose: ErraPose = 'think';
  let line = t('exam.hello.setup');
  if (!showSetup && plan) {
    if (plan.daysLeft > 1) [pose, line] = ['wave', t('exam.hello.days', plan.daysLeft)];
    else if (plan.daysLeft === 1) [pose, line] = ['smug', t('exam.hello.tomorrow')];
    else if (plan.daysLeft === 0) [pose, line] = ['cheer', t('exam.hello.today')];
    else [pose, line] = ['wave', t('exam.hello.after')];
  }

  return (
    <>
      <header className="top">
        <button className="icon-btn" onClick={() => (editing && progress.exam ? setEditing(false) : onExit())} aria-label={t('nav.close')}>✕</button>
        <div className="meter"><h1 className="subtitle">{t('exam.title')}</h1></div>
      </header>
      <section className="stage side">
        <Bubble text={poked ? t(poked) : line} />
        <Erra pose={pose} size={96} onPoke={onPoke} />
      </section>
      <main className="content">
        {showSetup ? (
          <Setup stage={progress.settings.stage} exam={progress.exam} onSave={(exam) => { onSave(exam); setEditing(false); window.scrollTo(0, 0); }} />
        ) : (
          <Plan
            exam={progress.exam!}
            plan={plan!}
            progress={progress}
            onOpen={onOpen}
            onMistake={onMistake}
            onChange={() => { setEditing(true); window.scrollTo(0, 0); }}
            onRemove={() => { onSave(null); onExit(); }}
          />
        )}
      </main>
    </>
  );
}

// ---------- when it is and what is on it ----------

function Setup({ stage, exam, onSave }: { stage: StageId; exam: Exam | null; onSave: (exam: Exam) => void }) {
  const today = localDay();
  const [date, setDate] = useState(exam?.date ?? addDays(today, 1));
  const [other, setOther] = useState(!!exam && ![1, 2, 3].includes(daysBetween(today, exam.date)));
  const [text, setText] = useState('');
  const [reading, setReading] = useState<ExamReading | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set(exam?.skills ?? []));
  const [uncovered, setUncovered] = useState<string[]>(exam?.uncovered ?? []);
  /** Found in the text, but Errata has it in another stage: said, not hidden. */
  const [elsewhere, setElsewhere] = useState<string[]>([]);
  /** Stops marked before reading the text that the text does not name: they were taken out. */
  const [replaced, setReplaced] = useState(0);
  const units = useMemo(() => stageById(stage).units, [stage]);
  const inStage = useMemo(() => new Set(units.flatMap((unit) => unit.skills)), [units]);

  const read = () => {
    const result = readExam(text, TOPICS, UNCOVERED);
    // Only what this stage has: the rest would be stops the student cannot see.
    const mine = { ...result, skills: result.skills.filter((skill) => inStage.has(skill.id)) };
    setReading(mine);
    // What the text says replaces what was marked before (a tester changed an exam and got both).
    // More can be added below.
    const fromText = new Set(mine.skills.map((skill) => skill.id));
    setReplaced([...chosen].filter((id) => !fromText.has(id)).length);
    setChosen(fromText);
    setUncovered(mine.uncovered.map((u) => UNCOVERED[u.index].name.en));
    setElsewhere(result.skills.filter((skill) => !inStage.has(skill.id)).map((skill) => skill.id));
    // "el viernes", "mañana", "on Friday": the day the text names becomes the exam's day.
    const named = examDayIn(text, today);
    if (named) {
      setDate(named);
      setOther(![1, 2, 3].includes(daysBetween(today, named)));
    }
  };
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChosen(next);
  };
  const days = daysBetween(today, date);

  return (
    <>
      <div className="card stack">
        <span className="eyebrow">{t('exam.when')}</span>
        <div className="looks">
          {[1, 2, 3].map((n) => (
            <button key={n} type="button" className="look-chip" aria-pressed={!other && days === n} onClick={() => { setOther(false); setDate(addDays(today, n)); }}>
              {n === 1 ? t('exam.tomorrow') : t('exam.inDays', n)}
            </button>
          ))}
          <button type="button" className="look-chip" aria-pressed={other} onClick={() => setOther(true)}>{t('exam.otherDay')}</button>
        </div>
        {other && <input className="date" type="date" value={date} min={today} onChange={(event) => event.target.value && setDate(event.target.value)} aria-label={t('exam.when')} />}
      </div>

      <div className="card stack">
        <span className="eyebrow">{t('exam.what')}</span>
        <textarea className="paste" rows={4} value={text} onChange={(event) => { setText(event.target.value); setReading(null); }} placeholder={t('exam.paste')} aria-label={t('exam.paste')} />
        <p className="tiny muted">{t('exam.hint')} {t('exam.private')}</p>
        <button type="button" className="btn" disabled={!text.trim()} onClick={read}>{t('exam.read')}</button>
        {contentLang() !== 'en' && contentLang() !== 'es' && <p className="tiny muted">{t('exam.reads')}</p>}

        {reading && (
          <div className="stack-s" aria-live="polite">
            <p className="subtitle">{reading.skills.length === 0 ? t('exam.foundNone') : t('exam.found', reading.skills.filter((skill) => chosen.has(skill.id)).length, reading.skills.length)}</p>
            {replaced > 0 && <p className="tiny muted">{t('exam.replaced', replaced)}</p>}
            {/* One line for each piece of the text, and under it what it gave away: tap to take one out. */}
            {[...new Set(reading.skills.map((skill) => skill.evidence[0]))].map((evidence) => (
              <div key={evidence} className="stack-s">
                <span className="small muted">{t('exam.sawIt')} «{evidence}»</span>
                <div className="looks">
                  {reading.skills.filter((skill) => skill.evidence[0] === evidence).map((skill) => (
                    <button key={skill.id} type="button" className="look-chip" aria-pressed={chosen.has(skill.id)} onClick={() => toggle(skill.id)}>
                      {tx(familyById(skill.id).title)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {uncovered.length > 0 && (
          <div className="note stack-s">
            <span>{t('exam.notMine')}</span>
            <strong>{uncovered.map(uncoveredName).join(' · ')}</strong>
          </div>
        )}
        {reading && elsewhere.length > 0 && (
          <p className="tiny muted">{t('exam.elsewhere')} {elsewhere.map((id) => tx(familyById(id).title)).join(' · ')}</p>
        )}
      </div>

      <details className="card pick" open={!reading}>
        <summary className="eyebrow">{t(reading ? 'exam.more' : 'exam.pick')}</summary>
        {units.filter((unit) => unit.skills.some((id) => !reading?.skills.some((skill) => skill.id === id))).map((unit) => (
          <div key={unit.id} className="stack-s">
            <span className="tiny muted">{tx(unit.title)}</span>
            <div className="looks">
              {/* What the text already gave away is listed above, with its switch: not twice. */}
              {unit.skills.filter((id) => !reading?.skills.some((skill) => skill.id === id)).map((id) => (
                <button key={id} type="button" className="look-chip" aria-pressed={chosen.has(id)} onClick={() => toggle(id)}>{tx(familyById(id).title)}</button>
              ))}
            </div>
          </div>
        ))}
      </details>

      <button className="btn primary" disabled={chosen.size === 0 || days < 0} onClick={() => onSave({ date, skills: units.flatMap((unit) => unit.skills).filter((id) => chosen.has(id)), uncovered })}>
        {t('exam.save')}{chosen.size > 0 ? ` (${chosen.size})` : ''}
      </button>
    </>
  );
}

// ---------- the plan, and what will try to catch you ----------

function Plan({ exam, plan, progress, onOpen, onMistake, onChange, onRemove }: {
  exam: Exam;
  plan: ExamPlan;
  progress: Progress;
  onOpen: (familyId: string) => void;
  onMistake: () => void;
  onChange: () => void;
  onRemove: () => void;
}) {
  const visited = exam.skills.filter((id) => progress.skills[id]).length;
  const watch = (
    <div className="card stack">
      <span className="eyebrow">{t('exam.watch')}</span>
      {plan.watch.length === 0 && <p>{t(visited >= exam.skills.length ? 'exam.watchClean' : plan.daysLeft <= 0 ? 'exam.watchNoneToday' : 'exam.watchNone')}</p>}
      {plan.watch.map(({ bugId, patched }) => {
        const rule = ruleById(bugId);
        if (!rule) return null;
        return (
          <div key={bugId} className="watch">
            <BugFace id={bugId} patched={patched} size={44} />
            <div className="stack-s grow">
              <div>
                <strong>{tx(rule.name)}</strong> <span className="tiny muted">· {t(patched ? 'exam.watch.patched' : 'exam.watch.alive')}</span>
              </div>
              <p className="small">{decimals(tx(rule.fix))}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
  const stops = (ids: string[]) => (
    <div className="stack-s">
      {ids.map((id) => {
        const status = progress.skills[id]?.status;
        return (
          <button key={id} className="skill" onClick={() => onOpen(id)}>
            <span className="skill-main"><span className="skill-title">{tx(familyById(id).title)}</span></span>
            {status === 'alive' && <span className="chip bug">{t('status.alive')}</span>}
            {status === 'unsure' && <span className="chip">{t('status.unsure')}</span>}
            <span className="arrow" aria-hidden="true">›</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <div className="card exam-head">
        <div>
          <span className="eyebrow">{t('exam.on', dayText(exam.date))}</span>
          <h2 className="title">{leftText(plan.daysLeft)}</h2>
        </div>
        <p className="small muted">{t('exam.done', visited, exam.skills.length)}</p>
      </div>

      {plan.daysLeft <= 0 && watch}
      {plan.daysLeft < 0 && <button className="btn primary" onClick={onMistake}>{t('exam.after')}</button>}

      {plan.today.length > 0 && (
        <div className="stack-s">
          <h2 className="unit-title plain">{t('exam.today')}</h2>
          {stops(plan.today)}
        </div>
      )}
      {plan.daysLeft >= 0 && plan.today.length === 0 && <p className="note">{t('exam.allDone')}</p>}
      {plan.later.length > 0 && (
        <div className="stack-s">
          <h2 className="unit-title plain">{t(plan.daysLeft <= 1 ? 'exam.noTime' : 'exam.later')}</h2>
          {stops(plan.later)}
        </div>
      )}

      {plan.daysLeft > 0 && watch}

      {exam.uncovered.length > 0 && (
        <div className="note stack-s">
          <span>{t('exam.notMine')}</span>
          <strong>{exam.uncovered.map(uncoveredName).join(' · ')}</strong>
        </div>
      )}
      <button className="link" onClick={onChange}>{t('exam.change')}</button>
      <button className="link" onClick={onRemove}>{t('exam.remove')}</button>
    </>
  );
}
