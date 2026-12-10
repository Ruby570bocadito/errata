import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { makeRng } from '../engine/rng';
import type { Family, Problem } from '../engine/types';
import { setContentLang, tx, type Lang } from '../i18n/tr';
import { LANGS, deviceLang, langInfo, t, type UiKey } from '../i18n/ui';
import { STAGES, stageSkills, type StageId } from '../packs/curriculum';
import { families, familyById, ruleById } from '../packs/index';
import { BugFace, Erra, Mark } from './Erra';
import { useNetCount } from './net';
import { ExamScreen, examPlanOf } from './Exam';
import { Gallery } from './Gallery';
import { Mistake } from './Mistake';
import { Onboarding } from './Onboarding';
import { PathScreen } from './Path';
import { Ltr, Session, pretty } from './Session';
import { clearProgress, emptyProgress, loadProgress, saveProgress, type Progress, type Settings } from './storage';

type Tab = 'path' | 'bugs' | 'fool';
/** Where a visit goes back to when it ends: home, or the exam it was part of. */
type From = 'tabs' | 'exam';
type View =
  | { name: 'tabs' }
  | { name: 'settings' }
  | { name: 'intro' }
  | { name: 'mistake' }
  | { name: 'exam' }
  | { name: 'session'; familyId: string; visit: number; fool: boolean; from?: From; brought?: { problem: Problem; raw: string } };

const STAGE_IDS: StageId[] = ['primary', 'secondary', 'upper'];
const TEXT_SCALE = { 1: 1, 2: 1.15, 3: 1.3 } as const;
const today = (): string => new Date().toISOString().slice(0, 10);

export function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(deviceLang()));
  const [tab, setTab] = useState<Tab>('path');
  // On the morning of an exam the app opens on what will try to catch you.
  const [view, setView] = useState<View>(() => (progress.onboarded && examPlanOf(progress)?.daysLeft === 0 ? { name: 'exam' } : { name: 'tabs' }));
  const { settings } = progress;

  // Set before anything is drawn, so every phrase of this render comes out in the right language.
  setContentLang(settings.lang);
  const info = langInfo(settings.lang);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.lang;
    root.dir = info.dir;
    root.dataset.calm = settings.calm ? '1' : '0';
    root.style.setProperty('--scale', String(TEXT_SCALE[settings.textSize]));
  }, [settings.lang, settings.calm, settings.textSize, info.dir]);

  // Every screen opens at its top, whatever the one before was scrolled to.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view.name, tab]);

  // Always from the latest state, so two quick changes never overwrite each other.
  const update = (change: (current: Progress) => Progress) =>
    setProgress((current) => {
      const next = change(current);
      saveProgress(next);
      return next;
    });
  const setSettings = (patch: Partial<Settings>) => update((p) => ({ ...p, settings: { ...p.settings, ...patch } }));
  const openSkill = (familyId: string, fool = false) => setView({ name: 'session', familyId, visit: 0, fool });

  let screen: ReactNode;
  if (typeof location !== 'undefined' && location.hash === '#erra') {
    screen = <Gallery />;
  } else if (!progress.onboarded || view.name === 'intro') {
    screen = (
      <Onboarding
        settings={settings}
        onSettings={setSettings}
        onDone={(bet) => {
          // Seeing the intro again keeps the first bet, unless this time there was one.
          update((p) => ({ ...p, onboarded: true, bet: bet ?? p.bet }));
          setTab('path');
          setView({ name: 'tabs' });
        }}
      />
    );
  } else if (view.name === 'session') {
    const family = familyById(view.familyId);
    screen = (
      <Session
        key={`${view.familyId}-${view.visit}-${settings.lang}`}
        family={family}
        fool={view.fool}
        brought={view.brought}
        // The way out says where it leads: the path only when the visit started there.
        back={view.fool || view.from === 'exam' || view.brought ? t('nav.backShort') : undefined}
        onExit={() => setView(view.from === 'exam' ? { name: 'exam' } : { name: 'tabs' })}
        // Going again is a fresh visit: the mistake from class has already been looked at.
        onRestart={() => setView({ ...view, brought: undefined, visit: view.visit + 1 })}
        onResult={(status, bugId) => update((p) => ({ ...p, skills: { ...p.skills, [family.id]: { status, bugId, day: today() } } }))}
      />
    );
  } else if (view.name === 'exam') {
    screen = (
      <ExamScreen
        progress={progress}
        onSave={(exam) => update((p) => ({ ...p, exam }))}
        onOpen={(familyId) => setView({ name: 'session', familyId, visit: 0, fool: false, from: 'exam' })}
        onMistake={() => setView({ name: 'mistake' })}
        onExit={() => setView({ name: 'tabs' })}
      />
    );
  } else if (view.name === 'mistake') {
    screen = (
      <Mistake
        stage={settings.stage}
        onExit={() => setView({ name: 'tabs' })}
        onConfirm={(family, problem, raw) => setView({ name: 'session', familyId: family.id, visit: 0, fool: false, brought: { problem, raw } })}
      />
    );
  } else if (view.name === 'settings') {
    screen = (
      <SettingsScreen
        settings={settings}
        hasProgress={Object.keys(progress.skills).length > 0}
        onSettings={setSettings}
        onBack={() => setView({ name: 'tabs' })}
        onIntro={() => setView({ name: 'intro' })}
        onErase={() => {
          clearProgress();
          update((p) => ({ ...emptyProgress(p.settings.lang), onboarded: true, bet: p.bet, settings: p.settings }));
        }}
      />
    );
  } else {
    screen = (
      <>
        <header className="top">
          <div className="brand"><Mark />errata</div>
          <div className="spacer" />
          <button className="icon-btn" onClick={() => setView({ name: 'settings' })} aria-label={t('nav.settings')}><Gear /></button>
        </header>
        {tab === 'path' && <PathScreen progress={progress} onOpen={openSkill} onStage={(stage) => setSettings({ stage })} onFool={() => setTab('fool')} onMistake={() => setView({ name: 'mistake' })} onExam={() => setView({ name: 'exam' })} />}
        {tab === 'bugs' && <BugsScreen progress={progress} onOpen={openSkill} onPath={() => setTab('path')} />}
        {tab === 'fool' && <FoolScreen onOpen={(id) => openSkill(id, true)} />}
        <nav className="tabbar" aria-label="Errata">
          <TabButton active={tab === 'path'} label={t('nav.path')} onClick={() => setTab('path')}><PathIcon /></TabButton>
          <TabButton active={tab === 'bugs'} label={t('nav.bugs')} onClick={() => setTab('bugs')}><BugIcon /></TabButton>
          <TabButton active={tab === 'fool'} label={t('nav.fool')} onClick={() => setTab('fool')}><FoolIcon /></TabButton>
        </nav>
      </>
    );
  }

  return <div className={`app${settings.calm ? ' calm' : ''}`}>{screen}</div>;
}

// ---------- bugs ----------

/** "10 dic": a day the way people say it. */
const shortDay = (day: string, lang: string): string => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(lang, { day: 'numeric', month: 'short' });
};

function BugsScreen({ progress, onOpen, onPath }: { progress: Progress; onOpen: (familyId: string) => void; onPath: () => void }) {
  const { settings } = progress;
  const bugs = Object.entries(progress.skills)
    .filter(([, record]) => record.bugId)
    .map(([familyId, record]) => ({ family: families.find((f) => f.id === familyId), record, rule: ruleById(record.bugId!) }))
    .filter((entry) => entry.family && entry.rule);
  const patched = bugs.filter((b) => b.record.status === 'patched').length;

  return (
    <main className="content with-tabs">
      <div className="stack-s">
        <h1 className="title">{t('bugs.title')}</h1>
        <p className="muted">{t('bugs.summary', patched, bugs.length - patched)}</p>
      </div>
      {bugs.length === 0 ? (
        <div className="card stack center">
          <div className="center-row"><Erra pose="think" size={120} /></div>
          <p className="subtitle">{t('bugs.none')}</p>
          <p className="muted">{t('bugs.noneHint')}</p>
          <button className="btn primary" onClick={onPath}>{t('bugs.pick')}</button>
        </div>
      ) : (
        <div className="card">
          {bugs.map(({ family, record, rule }) => (
            <div className="bug-row" key={family!.id}>
              <BugFace id={rule!.id} patched={record.status === 'patched'} size={48} />
              <div className="stack-s grow">
                <div>
                  <div className="skill-title">{tx(rule!.name)}</div>
                  <div className="tiny muted">{tx(family!.title)} · {t(record.status === 'patched' ? 'bugs.patched' : 'bugs.alive')} · {shortDay(record.day, settings.lang)}</div>
                </div>
                <div className="small">{tx(rule!.plain)}</div>
                <div className="small muted"><Ltr>{pretty(rule!.code)}</Ltr></div>
                {record.status !== 'patched' && <button className="pill-btn" onClick={() => onOpen(family!.id)}>{t('bugs.patch')}</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

// ---------- fool Erra ----------

function FoolScreen({ onOpen }: { onOpen: (familyId: string) => void }) {
  return (
    <>
      <section className="stage">
        <div className="bubble">{t('fool.hello')}</div>
        <Erra pose="smug" size={130} />
      </section>
      <main className="content with-tabs">
        <h1 className="subtitle">{t('fool.pick')}</h1>
        <div className="stack">
          {STAGES.flatMap((stage) => stageSkills(stage.id)).map((family) => <SkillRow key={family.id} family={family} onOpen={() => onOpen(family.id)} />)}
        </div>
      </main>
    </>
  );
}

function SkillRow({ family, onOpen }: { family: Family; onOpen: () => void }) {
  // One example exercise, always the same for a given skill.
  const sample = useMemo(() => family.generate(makeRng(family.id.length * 97 + 5)).prompt, [family]);
  return (
    <button className="skill" onClick={onOpen}>
      <span className="skill-main">
        <span className="skill-title">{tx(family.title)}</span>
        <br />
        <span className="skill-sample"><Ltr>{/[=→?]/.test(sample) ? sample : `${sample} = ?`}</Ltr></span>
      </span>
      <span className="arrow" aria-hidden="true">›</span>
    </button>
  );
}

// ---------- settings ----------

function SettingsScreen({ settings, hasProgress, onSettings, onBack, onIntro, onErase }: {
  settings: Settings;
  hasProgress: boolean;
  onSettings: (patch: Partial<Settings>) => void;
  onBack: () => void;
  onIntro: () => void;
  onErase: () => void;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <>
      <header className="top">
        <button className="icon-btn" onClick={onBack} aria-label={t('nav.back')}>✕</button>
        <div className="meter"><div className="subtitle">{t('nav.settings')}</div></div>
      </header>
      <main className="content">
        <div className="card stack">
          <label className="field">
            <span className="field-label">{t('settings.language')}</span>
            <select value={settings.lang} onChange={(event) => onSettings({ lang: event.target.value as Lang })}>
              {LANGS.map((lang) => <option key={lang.id} value={lang.id}>{lang.name}{lang.beta ? ' (beta)' : ''}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('settings.stage')}</span>
            <select value={settings.stage} onChange={(event) => onSettings({ stage: event.target.value as StageId })}>
              {STAGE_IDS.map((id) => <option key={id} value={id}>{t(`stage.${id}` as UiKey)} · {t(`stage.${id}.ages` as UiKey)}</option>)}
            </select>
          </label>
          <div className="field">
            <span className="field-label">{t('settings.text')}</span>
            <div className="tabs" role="group" aria-label={t('settings.text')}>
              {([1, 2, 3] as const).map((size) => (
                <button key={size} className="tab" aria-pressed={settings.textSize === size} aria-selected={settings.textSize === size} onClick={() => onSettings({ textSize: size })}>
                  {t(`settings.text.${size}` as UiKey)}
                </button>
              ))}
            </div>
          </div>
          <div className="field row">
            <span>
              <span className="field-label">{t('settings.calm')}</span>
              <span className="small muted">{t('settings.calmHint')}</span>
            </span>
            <button className="switch" role="switch" aria-checked={settings.calm} aria-label={t('settings.calm')} onClick={() => onSettings({ calm: !settings.calm })}>
              <i />
            </button>
          </div>
        </div>

        <NetCard />

        <div className="card stack">
          <details className="verify"><summary>{t('settings.seal')}</summary><p>{t('settings.sealText')}</p></details>
          <details className="verify"><summary>{t('settings.privacy')}</summary><p>{t('settings.privacyText')}</p></details>
          <details className="verify"><summary>{t('settings.about')}</summary><p>{t('settings.aboutText')}</p></details>
        </div>

        <button className="btn" onClick={onIntro}>{t('intro.again')}</button>

        {hasProgress && (
          <button className="link" onClick={() => (armed ? (onErase(), setArmed(false)) : setArmed(true))}>
            {t(armed ? 'settings.eraseSure' : 'settings.erase')}
          </button>
        )}
      </main>
    </>
  );
}

/** "Nothing leaves your device", as a number the browser counts. */
function NetCard() {
  const net = useNetCount();
  return (
    <div className="card net">
      <div className={`net-count${net.other ? ' bad' : ''}`} aria-hidden="true">{net.other}</div>
      <div className="stack-s">
        <p className="field-label">{t('net.title')}: <span className="sr-only">{net.other}</span></p>
        <p className="small muted">{t('net.own', net.own)}</p>
        <p className="tiny muted">{t('net.why')}</p>
      </div>
    </div>
  );
}

// ---------- small pieces ----------

function TabButton({ active, label, onClick, children }: { active: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className={`tabbar-btn${active ? ' on' : ''}`} onClick={onClick} aria-current={active ? 'page' : undefined}>
      {children}
      <span>{label}</span>
    </button>
  );
}

const iconProps = { viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
const PathIcon = () => <svg {...iconProps}><circle cx="6" cy="19" r="2.2" /><circle cx="18" cy="12" r="2.2" /><circle cx="7" cy="5" r="2.2" /><path d="M8 18l8-5M16 11L9 6" /></svg>;
const BugIcon = () => <svg {...iconProps}><rect x="4" y="4" width="16" height="16" rx="5" /><path d="M9 9l6 6M15 9l-6 6" /></svg>;
const FoolIcon = () => <svg {...iconProps}><path d="M5 5h14v10H11l-4 4v-4H5z" /><path d="M10.2 8.6a1.9 1.9 0 1 1 2.6 1.8c-.5.3-.8.7-.8 1.2" /><path d="M12 13.6v.1" /></svg>;
const Gear = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" />
  </svg>
);
