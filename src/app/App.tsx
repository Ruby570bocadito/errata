import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { makeRng } from '../engine/rng';
import type { Family, Problem } from '../engine/types';
import { setContentLang, tx, type Lang } from '../i18n/tr';
import { LANGS, deviceLang, langInfo, loadLang, t, type UiKey } from '../i18n/ui';
import { stageById, type StageId } from '../packs/curriculum';
import { families, familyById } from '../packs/index';
import { Erra, Mark } from './Erra';
import { useNetCount } from './net';
import { BugsScreen, aliveCount } from './Bugs';
import { examPlanOf } from './examPlan';
import { canReloadForUpdate, reloadForUpdate, updateLoaded } from './update';
import { OPEN_VISIT } from './resume';

// Screens most visits never open are fetched when they are opened, so the first download stays
// small. Once the app has been opened they are kept on the device like everything else.
//
// A page opened before a new version was published cannot fetch them any more (see update.ts):
// it then reloads once, into the new version, instead of showing the rescue screen. A shared link
// stays in the address and a class check in progress is kept for the tab, so nothing is lost.
function loadScreen<T>(load: () => Promise<T>): () => Promise<T> {
  return () =>
    load().then(
      (module) => {
        updateLoaded();
        return module;
      },
      (error: unknown) => {
        if (reloadForUpdate()) return new Promise<T>(() => {});
        throw error;
      },
    );
}
const ExamScreen = lazy(loadScreen(() => import('./Exam').then((m) => ({ default: m.ExamScreen }))));
const Mistake = lazy(loadScreen(() => import('./Mistake').then((m) => ({ default: m.Mistake }))));
const Gallery = lazy(loadScreen(() => import('./Gallery').then((m) => ({ default: m.Gallery }))));
const ClassCheck = lazy(loadScreen(() => import('./Class').then((m) => ({ default: m.ClassCheck }))));
const ClassRoom = lazy(loadScreen(() => import('./Class').then((m) => ({ default: m.ClassRoom }))));

/** The visit that was open in this tab before a reload, if it is one this version has. */
function openVisit(): View | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(OPEN_VISIT) ?? 'null') as { familyId?: unknown; from?: unknown } | null;
    if (!kept || typeof kept.familyId !== 'string' || !families.some((family) => family.id === kept.familyId)) return null;
    return { name: 'session', familyId: kept.familyId, visit: 0, fool: false, ...(kept.from === 'exam' ? { from: 'exam' as const } : {}) };
  } catch {
    return null;
  }
}

/** Where a shared link points: a class check (#clase=…) or the teacher's screen (#profe). */
function linkedView(): View | null {
  if (typeof location === 'undefined') return null;
  const check = readCheckLink(location.hash);
  if (check) return { name: 'class', skills: check.skills, check: check.check };
  const prepared = readTeacherLink(location.hash);
  if (prepared) return { name: 'teacher', prepared };
  return null;
}
/** Once a shared link has been used, it is taken off the address, so reopening the app does not start it again. */
const forgetLink = () => {
  if (typeof history !== 'undefined' && location.hash) history.replaceState(null, '', location.pathname + location.search);
};
import { Onboarding } from './Onboarding';
import { PathScreen, TodayScreen } from './Path';
import { Ltr, Session } from './Session';
import { DEMO, demoLang } from './demo';
import { useInstall } from './install';
import { readCheckLink, readTeacherLink, type CheckLink } from './classCode';
import { knownOnly } from './known';
import { setSound } from './sound';
import { Bubble, focusMain } from './Say';
import { clearProgress, emptyProgress, loadProgress, remember, saveProgress, type Progress, type Settings } from './storage';

type Tab = 'today' | 'path' | 'bugs';
/** Where a visit goes back to when it ends: home, or the exam it was part of. */
type From = 'tabs' | 'exam' | 'fool';
type View =
  | { name: 'tabs' }
  | { name: 'settings' }
  | { name: 'intro' }
  | { name: 'mistake' }
  | { name: 'exam' }
  | { name: 'fool' }
  /** A class check a teacher shared, and the teacher's own screen. */
  | { name: 'class'; skills: string[]; check: number | null }
  | { name: 'teacher'; prepared?: CheckLink }
  | { name: 'session'; familyId: string; visit: number; fool: boolean; from?: From; brought?: { problem: Problem; raw: string } };

const STAGE_IDS: StageId[] = ['primary', 'secondary', 'upper'];
const TEXT_SCALE = { 1: 1, 2: 1.15, 3: 1.3 } as const;
const today = (): string => new Date().toISOString().slice(0, 10);

export function App() {
  const [progress, setProgress] = useState<Progress>(() => (DEMO ? emptyProgress(demoLang) : knownOnly(loadProgress(deviceLang()))));
  const [tab, setTab] = useState<Tab>('today');
  // On the morning of an exam the app opens on what will try to catch you.
  const [view, setView] = useState<View>(() => linkedView() ?? openVisit() ?? (progress.onboarded && examPlanOf(progress)?.daysLeft === 0 ? { name: 'exam' } : { name: 'tabs' }));
  // A reload in the middle of a visit comes back to it, not to the start (see resume.ts).
  useEffect(() => {
    try {
      if (view.name === 'session' && !view.fool && !view.brought && !DEMO) sessionStorage.setItem(OPEN_VISIT, JSON.stringify({ familyId: view.familyId, from: view.from ?? null }));
      else sessionStorage.removeItem(OPEN_VISIT);
    } catch {
      // No storage: a reload starts at the beginning, as it always did.
    }
  }, [view]);
  const { settings } = progress;

  // Set before anything is drawn, so every phrase of this render comes out in the right language.
  setContentLang(settings.lang);
  setSound(settings.sound);
  const info = langInfo(settings.lang);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.lang;
    root.dir = info.dir;
    root.dataset.calm = settings.calm ? '1' : '0';
    root.dataset.easy = settings.easy ? '1' : '0';
    root.style.setProperty('--scale', String(TEXT_SCALE[settings.textSize]));
  }, [settings.lang, settings.calm, settings.easy, settings.textSize, info.dir]);

  // A language chosen later is fetched then; the screen is drawn again once it is there.
  const [, setFetched] = useState(0);
  useEffect(() => {
    let alive = true;
    loadLang(settings.lang).then(() => alive && setFetched((n) => n + 1), () => {});
    return () => {
      alive = false;
    };
  }, [settings.lang]);

  // A class link can arrive while the app is already open (a phone that keeps the app in a tab,
  // or an installed app that receives the link): it opens the check there and then.
  useEffect(() => {
    const onHash = () => {
      const linked = linkedView();
      if (linked) setView(linked);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Every screen opens at its top, whatever the one before was scrolled to.
  const opened = useRef(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    // And the reading position goes with it, except on the very first screen.
    if (opened.current) focusMain();
    opened.current = true;
  }, [view.name, tab]);

  // Always from the latest state, so two quick changes never overwrite each other.
  const update = (change: (current: Progress) => Progress) =>
    setProgress((current) => {
      const next = change(current);
      if (!DEMO) saveProgress(next);
      return next;
    });
  const [langFailed, setLangFailed] = useState(false);
  const setSettings = (patch: Partial<Settings>) => {
    // A language is switched on only once its words are here. Offline, the first time, they
    // cannot be fetched: the app stays in the language it was in and says why.
    if (patch.lang && patch.lang !== settings.lang) {
      const wanted = patch.lang;
      loadLang(wanted).then(
        () => {
          setLangFailed(false);
          update((p) => ({ ...p, settings: { ...p.settings, ...patch } }));
        },
        () => {
          // Online, the words may be missing only because a new version was published since this
          // page was opened: the choice is saved and the page reloads into the new version.
          if (!DEMO && canReloadForUpdate()) {
            saveProgress({ ...progress, settings: { ...progress.settings, ...patch } });
            reloadForUpdate();
            return;
          }
          setLangFailed(true);
        },
      );
      return;
    }
    update((p) => ({ ...p, settings: { ...p.settings, ...patch } }));
  };
  const openSkill = (familyId: string) => setView({ name: 'session', familyId, visit: 0, fool: false });

  let screen: ReactNode;
  if (typeof location !== 'undefined' && location.hash === '#erra') {
    screen = <Gallery />;
  } else if (view.name === 'class') {
    // A class check comes before everything else, the first-time screens included: the teacher
    // is waiting. Whatever Erra finds is also kept in the student's own app.
    screen = (
      <ClassCheck
        skills={view.skills}
        check={view.check ?? 0}
        onResult={(familyId, status, bugId, own) => update((p) => ({ ...p, skills: { ...p.skills, [familyId]: remember(p.skills[familyId], status, bugId, today(), own) } }))}
        onDone={() => {
          forgetLink();
          setTab('today');
          setView({ name: 'tabs' });
        }}
      />
    );
  } else if (view.name === 'teacher') {
    screen = <ClassRoom stage={settings.stage} prepared={view.prepared} onExit={() => { forgetLink(); setView(progress.onboarded ? { name: 'settings' } : { name: 'tabs' }); }} />;
  } else if (!progress.onboarded || view.name === 'intro') {
    screen = (
      <Onboarding
        settings={settings}
        onSettings={setSettings}
        replay={progress.onboarded}
        onDone={(bet) => {
          // Seeing the intro again keeps the first bet, unless this time there was one.
          update((p) => ({ ...p, onboarded: true, bet: bet ?? p.bet }));
          setTab('today');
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
        // A bug that is still alive is not looked for again: the visit goes straight to patching it.
        known={!view.fool && !view.brought && progress.skills[family.id]?.status === 'alive' ? progress.skills[family.id]?.bugId ?? undefined : undefined}
        // The way out says where it leads: the path only when the visit started there.
        back={view.fool || view.from === 'exam' || view.brought ? t('nav.backShort') : undefined}
        onExit={() => setView(view.from === 'exam' ? { name: 'exam' } : view.from === 'fool' ? { name: 'fool' } : { name: 'tabs' })}
        // Going again is a fresh visit: the mistake from class has already been looked at.
        onRestart={() => setView({ ...view, brought: undefined, visit: view.visit + 1 })}
        onResult={(status, bugId, own) => update((p) => ({ ...p, skills: { ...p.skills, [family.id]: remember(p.skills[family.id], status, bugId, today(), own) } }))}
        // A visit to a stop is kept for the tab: a reload, a change of language, or leaving for a
        // while and coming back to the same stop goes on from where it was.
        resumeKey={view.fool || view.brought ? undefined : `stop:${family.id}`}
        keepOnExit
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
  } else if (view.name === 'fool') {
    screen = <FoolScreen stage={settings.stage} onBack={() => setView({ name: 'tabs' })} onOpen={(familyId) => setView({ name: 'session', familyId, visit: 0, fool: true, from: 'fool' })} />;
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
        onTeacher={() => setView({ name: 'teacher' })}
        langFailed={langFailed}
        onErase={() => {
          if (!DEMO) clearProgress();
          // The bet is progress too: after erasing, nothing may say "I just caught you".
          update((p) => ({ ...emptyProgress(p.settings.lang), onboarded: true, bet: null, settings: p.settings }));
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
        {tab === 'today' && (
          <TodayScreen
            progress={progress}
            onOpen={openSkill}
            onStage={(stage) => setSettings({ stage })}
            onFool={() => setView({ name: 'fool' })}
            onMistake={() => setView({ name: 'mistake' })}
            onExam={() => setView({ name: 'exam' })}
            onPath={() => setTab('path')}
          />
        )}
        {tab === 'path' && <PathScreen progress={progress} onOpen={openSkill} onStage={(stage) => setSettings({ stage })} />}
        {tab === 'bugs' && <BugsScreen progress={progress} onOpen={openSkill} onToday={() => setTab('today')} onFool={() => setView({ name: 'fool' })} />}
      </>
    );
  }

  const inTabs = progress.onboarded && view.name === 'tabs' && !(typeof location !== 'undefined' && location.hash === '#erra');
  const alive = aliveCount(progress);
  return (
    <>
    <Sides onTeacher={() => setView({ name: 'teacher' })} />
    <div className={`app${settings.calm ? ' calm' : ''}`}>
      {/* A new screen fades in; the bar below stays where it is. */}
      <div className="screen" key={view.name === 'tabs' ? `tab-${tab}` : view.name === 'session' ? `session-${view.familyId}-${view.visit}` : view.name}>
        <Suspense fallback={<section className="stage"><Erra pose="think" size={120} /></section>}>{screen}</Suspense>
      </div>
      {inTabs && (
        <nav className="tabbar" aria-label="Errata">
          <TabButton active={tab === 'today'} label={t('nav.today')} onClick={() => setTab('today')}><TodayIcon /></TabButton>
          <TabButton active={tab === 'path'} label={t('nav.path')} onClick={() => setTab('path')}><PathIcon /></TabButton>
          <TabButton active={tab === 'bugs'} label={t('nav.bugs')} onClick={() => setTab('bugs')} badge={alive}><BugIcon /></TabButton>
        </nav>
      )}
    </div>
    </>
  );
}


// ---------- fool Erra ----------

/** Text compared without case or accents, so "fraccion" finds "Fracciones". */
const folded = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function FoolScreen({ stage, onOpen, onBack }: { stage: StageId; onOpen: (familyId: string) => void; onBack: () => void }) {
  // The stops of the student's stage, by unit as on the path, so maths and English are not mixed;
  // and a box to find one by name (testers asked for both).
  const [query, setQuery] = useState('');
  const wanted = folded(query.trim());
  const units = stageById(stage).units
    .map((unit) => ({ unit, skills: unit.skills.map((id) => familyById(id)).filter((family) => !wanted || folded(tx(family.title)).includes(wanted)) }))
    .filter((entry) => entry.skills.length > 0);
  return (
    <>
      <header className="top">
        <button className="icon-btn" onClick={onBack} aria-label={t('nav.back')}>✕</button>
        <div className="meter"><h1 className="subtitle">{t('nav.fool')}</h1></div>
      </header>
      <section className="stage side">
        <Bubble text={t('fool.hello')} />
        <Erra pose="smug" size={96} />
      </section>
      <main className="content">
        <h2 className="subtitle">{t('fool.pick')}</h2>
        <input className="paste search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('fool.search')} aria-label={t('fool.search')} maxLength={40} />
        {/* The student's own stage: a 13-year-old asked to pick among logarithms and derivatives is being scared, not invited. */}
        {units.map(({ unit, skills }) => (
          <div key={unit.id} className="stack-s">
            <span className="eyebrow">{tx(unit.title)}</span>
            <div className="stack list">
              {skills.map((family) => <SkillRow key={family.id} family={family} onOpen={() => onOpen(family.id)} />)}
            </div>
          </div>
        ))}
        {units.length === 0 && <p className="muted">{t('fool.none')}</p>}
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

function SettingsScreen({ settings, hasProgress, onSettings, onBack, onIntro, onTeacher, onErase, langFailed }: {
  settings: Settings;
  hasProgress: boolean;
  onSettings: (patch: Partial<Settings>) => void;
  onBack: () => void;
  onIntro: () => void;
  onTeacher: () => void;
  langFailed: boolean;
  onErase: () => void;
}) {
  const [armed, setArmed] = useState(false);
  const [erased, setErased] = useState(false);
  return (
    <>
      <header className="top">
        <button className="icon-btn" onClick={onBack} aria-label={t('nav.back')}>✕</button>
        <div className="meter"><h1 className="subtitle">{t('nav.settings')}</h1></div>
      </header>
      <main className="content">
        <div className="card stack">
          <label className="field">
            <span className="field-label">{t('settings.language')}</span>
            <select value={settings.lang} onChange={(event) => onSettings({ lang: event.target.value as Lang })}>
              {LANGS.map((lang) => <option key={lang.id} value={lang.id}>{lang.name}{lang.beta ? ' (beta)' : ''}</option>)}
            </select>
          </label>
          {langFailed && <p className="error" role="alert">{t('lang.offline')}</p>}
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
          {(['calm', 'sound', 'easy'] as const).map((name) => (
            <div className="field row" key={name}>
              <span>
                <span className="field-label">{t(`settings.${name}`)}</span>
                <span className="small muted">{t(`settings.${name}Hint`)}</span>
              </span>
              <button className="switch" role="switch" aria-checked={settings[name]} aria-label={t(`settings.${name}`)} onClick={() => onSettings({ [name]: !settings[name] })}>
                <i />
              </button>
            </div>
          ))}
        </div>

        <InstallCard />

        <NetCard />

        <div className="card stack">
          <details className="verify"><summary>{t('settings.seal')}</summary><p>{t('settings.sealText')}</p></details>
          <details className="verify"><summary>{t('settings.privacy')}</summary><p>{t('settings.privacyText')}</p></details>
          <details className="verify"><summary>{t('settings.families')}</summary><p>{t('settings.familiesText')}</p></details>
          <details className="verify"><summary>{t('settings.about')}</summary><p>{t('settings.aboutText')}</p></details>
        </div>

        <div className="card stack-s">
          <span className="field-label">{t('room.forTeachers')}</span>
          <span className="small muted">{t('room.hello')}</span>
          <button className="btn" onClick={onTeacher}>{t('room.open')}</button>
        </div>

        <button className="btn" onClick={onIntro}>{t('intro.again')}</button>

        <button className="link" onClick={() => (armed ? (onErase(), setArmed(false), setErased(true)) : setArmed(true))}>
          {t(armed ? 'settings.eraseSure' : 'settings.erase')}
        </button>
        <p className="small center" role="status">{erased ? t('settings.erased') : ''}</p>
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

function TabButton({ active, label, onClick, badge = 0, children }: { active: boolean; label: string; onClick: () => void; badge?: number; children: ReactNode }) {
  return (
    <button className={`tabbar-btn${active ? ' on' : ''}`} onClick={onClick} aria-current={active ? 'page' : undefined}>
      {children}
      {badge > 0 && <span className="tab-badge" aria-hidden="true">{badge}</span>}
      <span>{label}</span>
    </button>
  );
}

const iconProps = { viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
const TodayIcon = () => <svg {...iconProps}><rect x="3.5" y="6" width="17" height="12.5" rx="2.5" /><path d="M4.5 7.5l7.5 6 7.5-6" /></svg>;
const PathIcon = () => <svg {...iconProps}><rect x="5" y="3.5" width="14" height="17" rx="2.5" /><path d="M9 9h6M9 12.5h6M9 16h3.5" /></svg>;
const BugIcon = () => <svg {...iconProps}><path d="M6 6l12 12M18 6L6 18" strokeWidth="4.2" /><path d="M9.6 9.2v.1M14.4 9.2v.1" stroke="var(--paper)" strokeWidth="1.8" /></svg>;
const Gear = () => (
  <svg {...iconProps}>
    {/* A cog: a ring, a hub and eight teeth. Thin rays around a circle read as a sun. */}
    <circle cx="12" cy="12" r="6.2" />
    <circle cx="12" cy="12" r="2.1" />
    <path strokeWidth="3.4" strokeLinecap="butt" d="M19 12h2.8M5 12H2.2M12 19v2.8M12 5V2.2M16.95 16.95l1.98 1.98M7.05 16.95l-1.98 1.98M7.05 7.05L5.07 5.07M16.95 7.05l1.98-1.98" />
  </svg>
);

/**
 * On a wide screen the app is a column in the middle, as on a phone. The space beside it says
 * what this is and that it is made for a phone. On a phone none of this exists.
 */
function Sides({ onTeacher }: { onTeacher: () => void }) {
  const host = typeof location !== 'undefined' && location.protocol.startsWith('http') ? location.host : '';
  return (
    <>
      <aside className="wing wing-start">
        <div className="wing-brand"><Mark />errata</div>
        <p className="wing-tagline">{t('side.tagline')}</p>
        <ul className="wing-facts">
          <li>{t('side.fact1')}</li>
          <li>{t('side.fact2')}</li>
          <li>{t('side.fact3')}</li>
        </ul>
      </aside>
      {host && (
        <aside className="wing wing-end">
          <p>{t('side.phone')}</p>
          <code dir="ltr">{host}</code>
          <p className="wing-teacher">{t('room.forTeachers')}</p>
          <button type="button" className="btn" onClick={onTeacher}>{t('room.open')}</button>
        </aside>
      )}
    </>
  );
}

function InstallCard() {
  const { state, install } = useInstall();
  if (state === 'no') return null;
  return (
    <div className="card stack-s">
      <span className="field-label">{t('install.title')}</span>
      <span className="small muted">{t(state === 'installed' ? 'install.done' : state === 'ios' ? 'install.ios' : 'install.hint')}</span>
      {state === 'ready' && <button type="button" className="btn" onClick={install}>{t('install.button')}</button>}
    </div>
  );
}
