import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { makeRng } from '../engine/rng';
import type { Family } from '../engine/types';
import { setContentLang, tx, type Lang } from '../i18n/tr';
import { LANGS, deviceLang, langInfo, t, type UiKey } from '../i18n/ui';
import { STAGES, stageById, stageSkills, type StageId } from '../packs/curriculum';
import { families, familyById, ruleById } from '../packs/index';
import { Erra, Mark } from './Erra';
import { Ltr, Session, pretty } from './Session';
import { clearProgress, emptyProgress, loadProgress, saveProgress, type Progress, type Settings, type SkillStatus } from './storage';

type Tab = 'path' | 'bugs' | 'fool';
type View = { name: 'tabs' } | { name: 'settings' } | { name: 'session'; familyId: string; visit: number; fool: boolean };

const STAGE_IDS: StageId[] = ['primary', 'secondary', 'upper'];
const TEXT_SCALE = { 1: 1, 2: 1.15, 3: 1.3 } as const;
const today = (): string => new Date().toISOString().slice(0, 10);

export function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(deviceLang()));
  const [tab, setTab] = useState<Tab>('path');
  const [view, setView] = useState<View>({ name: 'tabs' });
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
  if (!progress.onboarded) {
    screen = <FirstTime settings={settings} onSettings={setSettings} onDone={() => update((p) => ({ ...p, onboarded: true }))} />;
  } else if (view.name === 'session') {
    const family = familyById(view.familyId);
    screen = (
      <Session
        key={`${view.familyId}-${view.visit}-${settings.lang}`}
        family={family}
        fool={view.fool}
        onExit={() => setView({ name: 'tabs' })}
        onRestart={() => setView({ ...view, visit: view.visit + 1 })}
        onResult={(status, bugId) => update((p) => ({ ...p, skills: { ...p.skills, [family.id]: { status, bugId, day: today() } } }))}
      />
    );
  } else if (view.name === 'settings') {
    screen = (
      <SettingsScreen
        settings={settings}
        hasProgress={Object.keys(progress.skills).length > 0}
        onSettings={setSettings}
        onBack={() => setView({ name: 'tabs' })}
        onErase={() => {
          clearProgress();
          update((p) => ({ ...emptyProgress(p.settings.lang), onboarded: true, settings: p.settings }));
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
        {tab === 'path' && <PathScreen progress={progress} onOpen={openSkill} onStage={(stage) => setSettings({ stage })} />}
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

// ---------- first time ----------

function FirstTime({ settings, onSettings, onDone }: { settings: Settings; onSettings: (patch: Partial<Settings>) => void; onDone: () => void }) {
  const [step, setStep] = useState(0);
  return (
    <>
      <header className="top">
        <div className="brand"><Mark />errata</div>
        <div className="spacer" />
        <div className="dots first-dots" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>
      </header>

      {step === 0 && (
        <main className="content">
          <section className="stage"><Erra pose="wave" size={150} /></section>
          <h1 className="title center">{t('first.language')}</h1>
          <div className="stack">
            {LANGS.map((lang) => (
              <button key={lang.id} className={`choice${settings.lang === lang.id ? ' on' : ''}`} onClick={() => onSettings({ lang: lang.id })} aria-pressed={settings.lang === lang.id}>
                <span className="choice-title" lang={lang.id}>{lang.name}</span>
                {lang.beta && <span className="chip">beta</span>}
              </button>
            ))}
          </div>
          <button className="btn primary" onClick={() => setStep(1)}>{t('first.next')}</button>
        </main>
      )}

      {step === 1 && (
        <main className="content">
          <section className="stage"><Erra pose="think" size={150} /></section>
          <h1 className="title center">{t('first.stage')}</h1>
          <div className="stack">
            {STAGE_IDS.map((id) => (
              <button key={id} className={`choice${settings.stage === id ? ' on' : ''}`} onClick={() => onSettings({ stage: id })} aria-pressed={settings.stage === id}>
                <span className="choice-title">{t(`stage.${id}` as UiKey)}</span>
                <span className="small muted">{t(`stage.${id}.ages` as UiKey)}</span>
              </button>
            ))}
          </div>
          <p className="small muted center">{t('first.stageHint')}</p>
          <button className="btn primary" onClick={() => setStep(2)}>{t('first.next')}</button>
        </main>
      )}

      {step === 2 && (
        <main className="content">
          <section className="stage">
            <div className="bubble">{t('first.hello')}</div>
            <Erra pose="smug" size={170} />
          </section>
          <div className="card stack">
            <ol className="steps">
              <li>{t('first.deal1')}</li>
              <li>{t('first.deal2')}</li>
              <li>{t('first.deal3')}</li>
            </ol>
            <p className="note">{t('first.calm')}</p>
            <button className="btn primary" onClick={onDone}>{t('first.start')}</button>
          </div>
        </main>
      )}
    </>
  );
}

// ---------- the path ----------

const STATUS_KEY: Record<SkillStatus | 'new', UiKey> = {
  new: 'status.new', alive: 'status.alive', patched: 'status.patched', clean: 'status.clean', unsure: 'status.unsure',
};
/** How far each stop sits from the centre line, so the path winds. */
const SWAY = [0, 52, 76, 52, 0, -52, -76, -52];

function PathScreen({ progress, onOpen, onStage }: { progress: Progress; onOpen: (familyId: string) => void; onStage: (stage: StageId) => void }) {
  const stage = stageById(progress.settings.stage);
  const skills = stageSkills(stage.id);
  const statusOf = (family: Family): SkillStatus | 'new' => progress.skills[family.id]?.status ?? 'new';
  const alive = skills.find((f) => statusOf(f) === 'alive');
  const next = alive ?? skills.find((f) => statusOf(f) === 'new') ?? skills.find((f) => statusOf(f) === 'unsure') ?? null;
  const visited = skills.some((f) => statusOf(f) !== 'new');

  const hello: UiKey = skills.length === 0 ? 'path.empty' : alive ? 'path.hello.alive' : !next ? 'path.hello.done' : visited ? 'path.hello.back' : 'path.hello.first';
  let index = 0;

  return (
    <>
      <section className="stage">
        <div className="bubble" key={hello + stage.id}>{t(hello)}</div>
        <Erra pose={alive ? 'smug' : next ? 'wave' : 'think'} size={130} />
      </section>

      <main className="content with-tabs">
        {next && <button className="btn primary" onClick={() => onOpen(next.id)}>{t(visited ? 'path.continue' : 'path.start', tx(next.title))}</button>}

        <div className="tabs" role="tablist" aria-label={t('settings.stage')}>
          {STAGE_IDS.map((id) => (
            <button key={id} role="tab" className="tab" aria-selected={stage.id === id} onClick={() => onStage(id)}>{t(`stage.${id}` as UiKey)}</button>
          ))}
        </div>

        {skills.length === 0 && stage.id !== 'secondary' && (
          <button className="btn" onClick={() => onStage('secondary')}>{t('path.emptyGo')}</button>
        )}

        {stage.units.map((unit) => (
          <section key={unit.id} className="unit">
            <h2 className="unit-title">{tx(unit.title)}</h2>
            <div className="trail">
              {unit.skills.map((id) => {
                const family = familyById(id);
                const status = statusOf(family);
                const sway = SWAY[index++ % SWAY.length];
                const here = next?.id === id;
                return (
                  <div key={id} className="stop" style={{ ['--sway' as string]: `${sway}px` }}>
                    {here && <span className={`here ${sway > 0 ? 'before' : 'after'}`} aria-hidden="true"><Erra pose="idle" size={58} /></span>}
                    <button className={`node ${status}${here ? ' current' : ''}`} onClick={() => onOpen(id)} aria-label={`${tx(family.title)}: ${t(STATUS_KEY[status])}`}>
                      {status === 'alive' ? '×' : status === 'patched' || status === 'clean' ? '✓' : status === 'unsure' ? '?' : index}
                    </button>
                    <span className="stop-label">{tx(family.title)}</span>
                    {status !== 'new' && <span className={`chip ${status === 'alive' ? 'bug' : status === 'unsure' ? '' : 'ok'}`}>{t(STATUS_KEY[status])}</span>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        <p className="tiny muted center">{t('path.private')}</p>
      </main>
    </>
  );
}

// ---------- bugs ----------

function BugsScreen({ progress, onOpen, onPath }: { progress: Progress; onOpen: (familyId: string) => void; onPath: () => void }) {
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
              <span className={`bug-mark ${record.status === 'patched' ? 'patched' : 'alive'}`} aria-hidden="true">{record.status === 'patched' ? '✓' : '×'}</span>
              <div className="stack-s grow">
                <div>
                  <div className="skill-title">{tx(rule!.name)}</div>
                  <div className="tiny muted">{tx(family!.title)} · {t(record.status === 'patched' ? 'bugs.patched' : 'bugs.alive')} · <Ltr>{record.day}</Ltr></div>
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
        <span className="skill-sample"><Ltr>{sample}{family.answerKind === 'text' ? ' ?' : ' = ?'}</Ltr></span>
      </span>
      <span className="arrow" aria-hidden="true">›</span>
    </button>
  );
}

// ---------- settings ----------

function SettingsScreen({ settings, hasProgress, onSettings, onBack, onErase }: {
  settings: Settings;
  hasProgress: boolean;
  onSettings: (patch: Partial<Settings>) => void;
  onBack: () => void;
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

        <div className="card stack">
          <details className="verify"><summary>{t('settings.seal')}</summary><p>{t('settings.sealText')}</p></details>
          <details className="verify"><summary>{t('settings.privacy')}</summary><p>{t('settings.privacyText')}</p></details>
          <details className="verify"><summary>{t('settings.about')}</summary><p>{t('settings.aboutText')}</p></details>
        </div>

        {hasProgress && (
          <button className="link" onClick={() => (armed ? (onErase(), setArmed(false)) : setArmed(true))}>
            {t(armed ? 'settings.eraseSure' : 'settings.erase')}
          </button>
        )}
      </main>
    </>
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
