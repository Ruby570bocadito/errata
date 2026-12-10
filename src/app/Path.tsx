import { useState } from 'react';
import type { Family } from '../engine/types';
import { tx } from '../i18n/tr';
import { t, type UiKey } from '../i18n/ui';
import { STAGES, stageById, stageSkills, type StageId } from '../packs/curriculum';
import { familyById, ruleById } from '../packs/index';
import { betFamily } from './bet';
import { Envelope } from './Envelope';
import { examPlanOf, leftText } from './Exam';
import { Erra } from './Erra';
import type { Progress, SkillStatus } from './storage';
import { usePoke } from './usePoke';

// Home. Three things, top to bottom: what Erra says, the one thing to do today, and the stops
// of your own stage on a notebook page. The other stages are one tap away, not on screen.

type Status = SkillStatus | 'new';

const STATUS_KEY: Record<Status, UiKey> = {
  new: 'status.new', alive: 'status.alive', patched: 'status.patched', clean: 'status.clean', unsure: 'status.unsure',
};
/** Stickers are stuck by hand: none is quite straight. */
const TILT = [-5, 3, -2, 5, -4, 2];

interface Props {
  progress: Progress;
  onOpen: (familyId: string) => void;
  onStage: (stage: StageId) => void;
  onFool: () => void;
  onMistake: () => void;
  onExam: () => void;
}

export function PathScreen({ progress, onOpen, onStage, onFool, onMistake, onExam }: Props) {
  const [picking, setPicking] = useState(false);
  const stage = stageById(progress.settings.stage);
  const skills = stageSkills(stage.id);
  const statusOf = (family: Family): Status => progress.skills[family.id]?.status ?? 'new';

  const alive = skills.find((f) => statusOf(f) === 'alive');
  const visited = skills.filter((f) => statusOf(f) !== 'new').length;
  // The bug of the opening bet is the natural first stop for whoever fell for it.
  const fromBet = progress.bet === 'fell' && visited === 0 ? skills.find((f) => f.id === betFamily().id) : undefined;
  // With an exam coming, today's stop is the exam's.
  const plan = examPlanOf(progress);
  const forExam = plan && plan.daysLeft >= 0 ? skills.find((f) => f.id === plan.today[0]) : undefined;
  const next = forExam ?? alive ?? fromBet ?? skills.find((f) => statusOf(f) === 'new') ?? skills.find((f) => statusOf(f) === 'unsure') ?? null;

  const hello: UiKey = skills.length === 0 ? 'path.empty' : alive ? 'path.hello.alive' : !next ? 'path.hello.done' : visited ? 'path.hello.back' : 'path.hello.first';
  const aliveBug = alive ? ruleById(progress.skills[alive.id]?.bugId ?? '') : undefined;
  const { poked, onPoke } = usePoke();
  let index = 0;

  return (
    <>
      <section className="stage side">
        <div className="bubble" key={(poked ?? hello) + stage.id} aria-live="polite">{t(poked ?? hello)}</div>
        <Erra pose={poked ? 'surprise' : next ? 'point' : 'think'} size={100} onPoke={onPoke} />
      </section>

      <main className="content with-tabs">
        {next && (
          <section className="today rise" aria-label={t('today.title')}>
            <div className="today-text">
              <span className="eyebrow">{t('today.title')}</span>
              <h1 className="today-title">{next === alive ? t('today.patch', aliveBug ? tx(aliveBug.name) : tx(next.title)) : next === fromBet ? t('today.first') : tx(next.title)}</h1>
              <p className="small">{next === alive || next === fromBet ? tx(next.title) : t('today.new')} · {t('today.minutes')}</p>
            </div>
            <div className="today-envelope" aria-hidden="true"><Envelope state="sealed" size="s" animate={false} caption={false} /></div>
            <button className="btn primary" onClick={() => onOpen(next.id)}>{t(next === alive ? 'bugs.patch' : 'today.start')}</button>
          </section>
        )}
        {!next && skills.length > 0 && <button className="btn primary" onClick={onFool}>{t('today.fool')}</button>}
        {skills.length === 0 && stage.id !== 'secondary' && <button className="btn primary" onClick={() => onStage('secondary')}>{t('path.emptyGo')}</button>}

        {skills.length > 0 && (
          <button className={`bring${plan ? ' exam-on' : ''}`} onClick={onExam}>
            <span className="bring-mark" aria-hidden="true">{plan ? (plan.daysLeft >= 0 ? plan.daysLeft : '✓') : '!'}</span>
            <span className="grow">
              <strong>{plan ? t('exam.strip', leftText(plan.daysLeft).toLowerCase()) : t('exam.cardTitle')}</strong>
              <span className="small">{plan && progress.exam ? t('exam.progress', progress.exam.skills.filter((id) => progress.skills[id]).length, progress.exam.skills.length) : t('exam.cardText')}</span>
            </span>
            <span className="arrow" aria-hidden="true">›</span>
          </button>
        )}
        {skills.length > 0 && (
          <button className="bring" onClick={onMistake}>
            <span className="bring-mark" aria-hidden="true">?</span>
            <span className="grow">
              <strong>{t('mistake.cardTitle')}</strong>
              <span className="small">{t('mistake.cardText')}</span>
            </span>
            <span className="arrow" aria-hidden="true">›</span>
          </button>
        )}

        <section className="sheet">
          <header className="sheet-head">
            <button className="pill-btn" onClick={() => setPicking(!picking)} aria-expanded={picking} aria-label={`${t('path.change')}: ${t(`stage.${stage.id}` as UiKey)}`}>
              {t(`stage.${stage.id}` as UiKey)} <span aria-hidden="true">{picking ? '▴' : '▾'}</span>
            </button>
            {skills.length > 0 && <span className="tiny muted">{t('path.count', visited, skills.length)}</span>}
          </header>
          {picking && (
            <div className="tabs rise" role="group" aria-label={t('path.change')}>
              {STAGES.map(({ id }) => (
                <button key={id} className="tab" aria-pressed={stage.id === id} onClick={() => { onStage(id); setPicking(false); }}>{t(`stage.${id}` as UiKey)}</button>
              ))}
            </div>
          )}

          {stage.units.map((unit) => (
            <div key={unit.id} className="unit">
              <h2 className="unit-title">{tx(unit.title)}</h2>
              <ol className="trail">
                {unit.skills.map((id) => {
                  const family = familyById(id);
                  const status = statusOf(family);
                  const here = next?.id === id;
                  const tilt = TILT[index++ % TILT.length];
                  return (
                    <li key={id}>
                      <button className={`stop${here ? ' current' : ''}`} onClick={() => onOpen(id)}>
                        <span className={`sticker ${status}`} style={{ ['--tilt' as string]: `${tilt}deg` }} aria-hidden="true"><Sticker status={status} /></span>
                        <span className="stop-text">
                          <span className="stop-label">{tx(family.title)}</span>
                          <span className={`stop-status ${status}`}>{t(STATUS_KEY[status])}</span>
                        </span>
                        <span className="arrow" aria-hidden="true">›</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </section>

        <p className="tiny muted center">{t('path.private')}</p>
      </main>
    </>
  );
}

/** What is stuck on each stop: a closed envelope until it is opened, then how it went. */
function Sticker({ status }: { status: Status }) {
  if (status === 'new') {
    return (
      <svg viewBox="0 0 32 32" fill="none" stroke="#1E1B22" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        <rect x="4" y="8" width="24" height="17" rx="3" fill="#FFEFD8" />
        <path d="M5 9.5l11 8 11-8" />
        <circle cx="16" cy="18" r="3.6" fill="#E8372C" />
      </svg>
    );
  }
  if (status === 'alive') {
    return (
      <svg viewBox="0 0 32 32" fill="none" strokeLinecap="round">
        <path d="M8 8l16 16M24 8L8 24" stroke="#fff" strokeWidth="6" />
        <circle cx="13.2" cy="12.4" r="1.7" fill="#1E1B22" />
        <circle cx="18.8" cy="12.4" r="1.7" fill="#1E1B22" />
      </svg>
    );
  }
  if (status === 'unsure') return <span className="sticker-char">?</span>;
  return (
    <svg viewBox="0 0 32 32" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 17l6 7L25 9" stroke={status === 'patched' ? '#fff' : '#0B7A51'} strokeWidth="5.5" />
    </svg>
  );
}
