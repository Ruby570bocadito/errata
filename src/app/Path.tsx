import { useState } from 'react';
import type { Family } from '../engine/types';
import { tx } from '../i18n/tr';
import { t, type UiKey } from '../i18n/ui';
import { STAGES, stageById, stageSkills, type StageId } from '../packs/curriculum';
import { familyById, ruleById } from '../packs/index';
import { betFamily } from './bet';
import { Envelope } from './Envelope';
import { keptStops } from './resume';
import { examPlanOf, leftText } from './examPlan';
import { Erra } from './Erra';
import type { Progress, SkillStatus } from './storage';
import { usePoke } from './usePoke';
import { Bubble } from './Say';
import { DEMO } from './demo';

// Two screens that look at the same things from different distances.
// Today: what Erra says, the one thing to do, three doors (exam, a mistake from class, fool
// Erra) and where you are. Path: every stop of your stage on a notebook page, a unit at a time.

type Status = SkillStatus | 'new';

const STATUS_KEY: Record<Status, UiKey> = {
  new: 'status.new', alive: 'status.alive', patched: 'status.patched', clean: 'status.clean', unsure: 'status.unsure',
};
/** Stickers are stuck by hand: none is quite straight. */
const TILT = [-5, 3, -2, 5, -4, 2];

/** From eleven at night to six in the morning. The address ending in #night shows it at any time. */
const isNight = (): boolean => {
  // Never while filming.
  if (DEMO) return false;
  const hour = new Date().getHours();
  return hour >= 23 || hour < 6 || (typeof location !== 'undefined' && location.hash === '#night');
};

/** Where the student is: their stage, what is still alive, and the next stop. */
function whereOf(progress: Progress) {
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
  const unit = stage.units.find((u) => next && u.skills.includes(next.id)) ?? stage.units[0];
  return { stage, skills, statusOf, alive, visited, fromBet, plan, next, unit };
}

// ---------- today ----------

interface TodayProps {
  progress: Progress;
  onOpen: (familyId: string) => void;
  onStage: (stage: StageId) => void;
  onFool: () => void;
  onMistake: () => void;
  onExam: () => void;
  onPath: () => void;
}

export function TodayScreen({ progress, onOpen, onStage, onFool, onMistake, onExam, onPath }: TodayProps) {
  const { stage, skills, statusOf, alive, visited, fromBet, plan, next, unit } = whereOf(progress);
  const aliveBug = alive ? ruleById(progress.skills[alive.id]?.bugId ?? '') : undefined;
  // A visit left halfway, kept in this tab, and every bug still alive, not only the first.
  const [kept] = useState(() => keptStops().map((id) => skills.find((f) => f.id === id)).find((f): f is Family => !!f));
  const otherAlive = skills.filter((f) => statusOf(f) === 'alive' && f !== next);
  // Erra greets whoever comes back with what it remembers of them: the bug that is still alive,
  // by name; how many they have patched; the hour. One greeting per day, so it does not change
  // while the screen is open.
  const patched = skills.filter((f) => statusOf(f) === 'patched').length;
  const now = new Date();
  const returning: string[] = [t('path.hello.back')];
  if (patched > 0) returning.push(t('path.hello.count', patched));
  if (now.getHours() < 9) returning.push(t('path.hello.morning'));
  if (now.getHours() >= 20) returning.push(t('path.hello.evening'));
  const hello: string =
    skills.length === 0 ? t('path.empty')
    : alive ? (aliveBug ? t('path.hello.aliveNamed', tx(aliveBug.name)) : t('path.hello.alive'))
    : !next ? t('path.hello.done')
    : visited ? returning[now.getDate() % returning.length]
    : t('path.hello.first');
  const { poked, onPoke } = usePoke();
  // Late at night Erra is asleep. It does not ask you to study: it waits until you wake it.
  const [asleep, setAsleep] = useState(isNight);
  const [justWoke, setJustWoke] = useState(false);
  const poke = () => {
    setJustWoke(asleep);
    setAsleep(false);
    onPoke();
  };
  const line: string = asleep ? t('erra.sleep') : poked ? t(justWoke ? 'erra.woke' : poked) : hello;

  return (
    <>
      <section className="stage side">
        <Bubble text={line} />
        <Erra pose={asleep ? 'sleep' : poked ? 'surprise' : next ? 'point' : 'think'} size={96} onPoke={poke} />
      </section>

      <main className="content with-tabs">
        {kept && (
          <button className="bring" onClick={() => onOpen(kept.id)}>
            <span className="bring-mark" aria-hidden="true">↺</span>
            <span className="grow">
              <strong>{t('today.continue')}</strong>
              <span className="small">{tx(kept.title)}</span>
            </span>
            <span className="arrow" aria-hidden="true">›</span>
          </button>
        )}
        {next && (
          <section className="today rise" aria-label={t('today.title')}>
            <div className="today-text">
              <span className="eyebrow">{t('today.title')}</span>
              <h1 className="today-title">{next === alive ? t('today.patch', aliveBug ? tx(aliveBug.name) : tx(next.title)) : next === fromBet ? t('today.first') : tx(next.title)}</h1>
              <p className="small">{next === alive || next === fromBet ? tx(next.title) : t('today.new')}</p>
            </div>
            <div className="today-envelope" aria-hidden="true"><Envelope state="sealed" size="s" animate={false} caption={false} /></div>
            <button className="btn primary" onClick={() => onOpen(next.id)}>{t(next === alive ? 'bugs.patch' : 'today.start')}</button>
          </section>
        )}
        {otherAlive.length > 0 && (
          <div className="stack-s">
            <span className="small muted">{t('today.alsoAlive')}</span>
            <div className="looks">
              {otherAlive.map((family) => {
                const record = progress.skills[family.id];
                const rule = record?.bugId ? ruleById(record.bugId) : undefined;
                return <button key={family.id} type="button" className="look-chip" onClick={() => onOpen(family.id)}>{rule ? tx(rule.name) : t('bug.ownRule')} · {tx(family.title)}</button>;
              })}
            </div>
          </div>
        )}
        {skills.length === 0 && stage.id !== 'secondary' && <button className="btn primary" onClick={() => onStage('secondary')}>{t('path.emptyGo')}</button>}

        {skills.length > 0 && (
          <div className="tiles">
            <button className={`tile${plan ? ' on' : ''}`} onClick={onExam}>
              <span className="tile-mark" aria-hidden="true">{plan ? (plan.daysLeft >= 0 ? plan.daysLeft : '✓') : <CalendarIcon />}</span>
              <span>{plan ? leftText(plan.daysLeft) : t('tile.exam')}</span>
            </button>
            <button className="tile" onClick={onMistake}>
              <span className="tile-mark" aria-hidden="true">?</span>
              <span>{t('mistake.title')}</span>
            </button>
            <button className="tile" onClick={onFool}>
              <span className="tile-mark" aria-hidden="true"><MaskIcon /></span>
              <span>{t('nav.fool')}</span>
            </button>
          </div>
        )}

        {unit && (
          <button className="unit-card" onClick={onPath}>
            <span className="grow">
              <span className="eyebrow">{t('today.unit')}</span>
              <strong>{tx(unit.title)}</strong>
            </span>
            <span className="unit-stickers" aria-hidden="true">
              {unit.skills.slice(0, 5).map((id) => {
                const status = statusOf(familyById(id));
                return <span key={id} className={`sticker mini ${status}`}><Sticker status={status} /></span>;
              })}
            </span>
            <span className="arrow" aria-hidden="true">›</span>
            <span className="sr-only">{t('today.all', skills.length)}</span>
          </button>
        )}
      </main>
    </>
  );
}

// ---------- the path ----------

interface PathProps {
  progress: Progress;
  onOpen: (familyId: string) => void;
  onStage: (stage: StageId) => void;
}

export function PathScreen({ progress, onOpen, onStage }: PathProps) {
  const [picking, setPicking] = useState(false);
  const { stage, skills, statusOf, visited, next, unit: current } = whereOf(progress);
  let index = 0;

  return (
    <main className="content with-tabs">
      <h1 className="sr-only">{t('nav.path')}</h1>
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
        {skills.length === 0 && <p className="note">{t('path.empty')}</p>}
        {skills.length > 0 && (
          <p className="path-legend tiny muted">
            <span className="sticker mini new" aria-hidden="true"><Sticker status="new" /></span> {t('path.envelope')}
          </p>
        )}

        {/* One unit open at a time by default: the one you are in. The rest are a tap away. */}
        {stage.units.map((unit) => {
          const done = unit.skills.filter((id) => statusOf(familyById(id)) !== 'new').length;
          return (
            <details key={unit.id} className="unit" open={unit === current}>
              <summary className="unit-title">
                <span>{tx(unit.title)}</span>
                <span className="unit-count">{done}/{unit.skills.length}</span>
              </summary>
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
            </details>
          );
        })}
      </section>
    </main>
  );
}

const tileIcon = { viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const CalendarIcon = () => <svg {...tileIcon}><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>;
const MaskIcon = () => <svg {...tileIcon}><path d="M4 7c5-2 11-2 16 0 0 6-3 10-8 10S4 13 4 7z" /><path d="M9 11h.1M15 11h.1" /></svg>;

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
