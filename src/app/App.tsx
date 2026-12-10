import { useMemo, useState } from 'react';
import { makeRng } from '../engine/rng';
import type { Family, Pack } from '../engine/types';
import { families, familyById, ruleById } from '../packs/index';
import { Erra, Mark } from './Erra';
import { Session, pretty } from './Session';
import { clearProgress, loadProgress, saveProgress, type Progress, type SkillStatus } from './storage';

type View =
  | { name: 'home' }
  | { name: 'session'; familyId: string; visit: number; fool: boolean }
  | { name: 'collection' }
  | { name: 'fool' };

const PACKS: Array<{ id: Pack; label: string }> = [
  { id: 'math', label: 'Maths' },
  { id: 'science', label: 'Science' },
  { id: 'english', label: 'English' },
];

const CHIP: Record<SkillStatus | 'new', { text: string; tone: string }> = {
  new: { text: 'New', tone: 'new' },
  alive: { text: '× Bug found', tone: 'bug' },
  patched: { text: '✓ Patched', tone: 'ok' },
  clean: { text: '✓ No bug', tone: 'ok' },
  unsure: { text: 'No pattern', tone: '' },
};

const today = (): string => new Date().toISOString().slice(0, 10);

export function App() {
  const [view, setView] = useState<View>({ name: 'home' });
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const [pack, setPack] = useState<Pack>('math');

  const update = (next: Progress) => {
    setProgress(next);
    saveProgress(next);
  };

  if (view.name === 'session') {
    const family = familyById(view.familyId);
    return (
      <div className="app">
        <Session
          key={`${view.familyId}-${view.visit}`}
          family={family}
          fool={view.fool}
          onExit={() => setView(view.fool ? { name: 'fool' } : { name: 'home' })}
          onRestart={() => setView({ ...view, visit: view.visit + 1 })}
          onResult={(status, bugId) =>
            update({ ...progress, seenIntro: true, skills: { ...progress.skills, [family.id]: { status, bugId, day: today() } } })
          }
        />
      </div>
    );
  }

  if (view.name === 'collection') {
    return (
      <div className="app">
        <Collection progress={progress} onBack={() => setView({ name: 'home' })} onReset={() => { clearProgress(); setProgress(loadProgress()); }} />
      </div>
    );
  }

  if (view.name === 'fool') {
    return (
      <div className="app">
        <header className="top">
          <button className="icon-btn" onClick={() => setView({ name: 'home' })} aria-label="Back to skills">✕</button>
          <div className="meter">
            <div className="meter-label">Fool Erra</div>
            <div className="subtitle">Invent your own wrong rule</div>
          </div>
        </header>
        <section className="stage">
          <div className="bubble">Make up a wrong rule and stick to it for three questions. I’ll write it as code, then seal your next answer.</div>
          <Erra pose="smug" size={140} />
        </section>
        <main className="content">
          <p className="eyebrow">Pick where to try</p>
          <div className="stack">
            {families.map((family) => (
              <SkillButton key={family.id} family={family} status={null} onOpen={() => setView({ name: 'session', familyId: family.id, visit: 0, fool: true })} />
            ))}
          </div>
        </main>
      </div>
    );
  }

  const found = Object.values(progress.skills).filter((s) => s.bugId).length;
  return (
    <div className="app">
      <header className="top">
        <div className="brand"><Mark />errata</div>
        <div className="spacer" />
        <button className="pill-btn" onClick={() => setView({ name: 'collection' })}>
          Bugs <strong>{found}</strong>
        </button>
      </header>

      <section className="stage">
        <div className="bubble">
          {progress.seenIntro
            ? 'Back for more? Pick a skill and I’ll look for your bug.'
            : 'I’m Erra, the bug behind your mistakes. Pick a skill: I’ll guess your wrong answer before you write it.'}
        </div>
        <Erra pose="wave" size={150} />
      </section>

      <main className="content">
        <button className="fool" onClick={() => setView({ name: 'fool' })}>
          <span><strong>Think you can fool me?</strong>Invent your own wrong rule. I’ll write it as code.</span>
          <span className="arrow" aria-hidden="true">→</span>
        </button>
        <div className="tabs" role="tablist" aria-label="Subjects">
          {PACKS.map((p) => (
            <button key={p.id} role="tab" className="tab" aria-selected={pack === p.id} onClick={() => setPack(p.id)}>{p.label}</button>
          ))}
        </div>
        <div className="stack" role="tabpanel">
          {families.filter((f) => f.pack === pack).map((family) => (
            <SkillButton
              key={family.id}
              family={family}
              status={progress.skills[family.id]?.status ?? 'new'}
              onOpen={() => setView({ name: 'session', familyId: family.id, visit: 0, fool: false })}
            />
          ))}
        </div>
        <p className="tiny muted center">No account. Nothing you type leaves this device.</p>
      </main>
    </div>
  );
}

function SkillButton({ family, status, onOpen }: { family: Family; status: SkillStatus | 'new' | null; onOpen: () => void }) {
  // One example exercise, always the same for a given skill.
  const sample = useMemo(() => family.generate(makeRng(family.id.length * 97 + 5)).prompt, [family]);
  const chip = status ? CHIP[status] : null;
  return (
    <button className="skill" onClick={onOpen}>
      <span className="skill-main">
        <span className="skill-title">{family.title}</span>
        <br />
        <span className="skill-sample">{sample}{family.answerKind === 'text' ? ' ?' : ' = ?'}</span>
      </span>
      {chip && <span className={`chip ${chip.tone}`}>{chip.text}</span>}
    </button>
  );
}

function Collection({ progress, onBack, onReset }: { progress: Progress; onBack: () => void; onReset: () => void }) {
  const [armed, setArmed] = useState(false);
  const bugs = Object.entries(progress.skills)
    .filter(([, record]) => record.bugId)
    .map(([familyId, record]) => ({ family: familyById(familyId), record, rule: ruleById(record.bugId!) }))
    .filter((entry) => entry.rule);
  const patched = bugs.filter((b) => b.record.status === 'patched').length;

  return (
    <>
      <header className="top">
        <button className="icon-btn" onClick={onBack} aria-label="Back to skills">✕</button>
        <div className="meter">
          <div className="meter-label">Bug collection</div>
          <div className="subtitle">{patched} patched · {bugs.length - patched} alive</div>
        </div>
      </header>
      <main className="content">
        {bugs.length === 0 ? (
          <div className="card stack center">
            <Erra pose="think" size={130} />
            <p className="subtitle">No bugs yet.</p>
            <p className="muted">Practise a skill and the bugs I find will live here until you patch them.</p>
            <button className="btn primary" onClick={onBack}>Pick a skill</button>
          </div>
        ) : (
          <div className="card">
            {bugs.map(({ family, record, rule }) => (
              <div className="bug-row" key={family.id}>
                <span className={`bug-mark ${record.status === 'patched' ? 'patched' : 'alive'}`} aria-hidden="true">
                  {record.status === 'patched' ? '✓' : '×'}
                </span>
                <div className="stack-s">
                  <div>
                    <div className="skill-title">{rule!.name}</div>
                    <div className="tiny muted">{family.title} · {record.status === 'patched' ? 'patched' : 'still alive'} · {record.day}</div>
                  </div>
                  <div className="small">{rule!.plain}</div>
                  <div className="small muted">{pretty(rule!.code)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {Object.keys(progress.skills).length > 0 && (
          <button className="link" onClick={() => (armed ? (onReset(), setArmed(false)) : setArmed(true))}>
            {armed ? 'Tap again to erase everything on this device' : 'Erase my progress'}
          </button>
        )}
      </main>
    </>
  );
}
