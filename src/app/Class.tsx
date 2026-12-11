import { useEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { tx } from '../i18n/tr';
import { t, type UiKey } from '../i18n/ui';
import { stageById, type StageId } from '../packs/curriculum';
import { familyById, ruleById } from '../packs/index';
import { CODE_TABLE_V1, checkLinkText, checkNumberFor, encodeClassCode, findClassCodes, oneCheck, type CheckLink, type Recognised, type StopResult } from './classCode';
import { CopyButton } from './Copy';
import { BugFace, Erra } from './Erra';
import { Bubble } from './Say';
import { Session, decimals, type VisitSummary } from './Session';
import type { SkillStatus } from './storage';

// A class check, on both sides.
//
// The student opens a link their teacher shared (#clase=skill.skill), does one visit per stop,
// says whether they recognise the rule Erra named, and ends with a short code. The code holds the
// results and nothing else; it leaves the phone only if the student sends it.
//
// The teacher picks the stops, shares the link (or shows its QR), and later pastes the codes, or
// the whole class chat, to see the class: which bugs, how many, what to explain again, and how
// many of Erra's sealed predictions came true. Nothing is stored and nothing is sent.

const STAGE_IDS: StageId[] = ['primary', 'secondary', 'upper'];

/** A random number from 0 to 65535 for the code's tag, from the browser's cryptographic source. */
function randomTag(): number {
  const word = new Uint16Array(1);
  crypto.getRandomValues(word);
  return word[0];
}


/**
 * A check in progress survives a reload of the page (a phone short of memory reloads a tab the
 * student left for a moment): the stops done so far, kept for this tab only and checked when read
 * back, like everything the app stores. The stop being played starts again.
 */
interface SavedCheck {
  step: Step;
  results: StopResult[];
  summaries: Record<number, VisitSummary>;
  tag: number;
}
const savedKey = (skills: string[], check: number) => `errata-class:${skills.join('.')}:${check}`;

function loadCheck(skills: string[], check: number): SavedCheck | null {
  try {
    const raw = sessionStorage.getItem(savedKey(skills, check));
    if (!raw) return null;
    const saved = JSON.parse(raw) as SavedCheck;
    const step = saved?.step;
    const index = step && 'index' in step ? step.index : 0;
    const steps = ['intro', 'visit', 'recognise', 'code'];
    if (!step || !steps.includes(step.name) || !Number.isInteger(index) || index < 0 || index >= skills.length) return null;
    if (!Number.isInteger(saved.tag) || saved.tag < 0 || saved.tag > 0xffff) return null;
    if (!Array.isArray(saved.results) || saved.results.some((r, i) => r && r.skill !== skills[i])) return null;
    if (typeof saved.summaries !== 'object' || saved.summaries === null) return null;
    // Back to the start of the stop that was being played.
    return { ...saved, step: step.name === 'visit' ? { name: 'visit', index, run: 0 } : step };
  } catch {
    return null;
  }
}

function saveCheck(skills: string[], number: number, check: SavedCheck | null): void {
  try {
    if (check) sessionStorage.setItem(savedKey(skills, number), JSON.stringify(check));
    else sessionStorage.removeItem(savedKey(skills, number));
  } catch {
    // Private mode or storage switched off: the check still works, it just won't survive a reload.
  }
}

const share = (text: string) => {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') void navigator.share({ text }).catch(() => {});
};
const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

// ---------------------------------------------------------------- the student

type Step = { name: 'intro' } | { name: 'visit'; index: number; run: number } | { name: 'recognise'; index: number } | { name: 'code' };

export function ClassCheck({ skills, check, onResult, onDone }: {
  skills: string[];
  /** The check's number, from the teacher's link (0 when it had none). */
  check: number;
  onResult: (familyId: string, status: SkillStatus, bugId: string | null, own?: string) => void;
  onDone: () => void;
}) {
  const [saved] = useState(() => (skills.length ? loadCheck(skills, check) : null));
  const [step, setStep] = useState<Step>(saved?.step ?? { name: 'intro' });
  const [results, setResults] = useState<StopResult[]>(saved?.results ?? []);
  const summaries = useRef<Record<number, VisitSummary>>(saved?.summaries ?? {});
  const [tag] = useState(() => saved?.tag ?? randomTag());
  const last = skills.length - 1;
  useEffect(() => {
    if (skills.length) saveCheck(skills, check, { step, results, summaries: summaries.current, tag });
  }, [skills, check, step, results, tag]);
  const finish = () => {
    saveCheck(skills, check, null);
    onDone();
  };

  const next = (index: number) => setStep(index >= last ? { name: 'code' } : { name: 'visit', index: index + 1, run: 0 });
  const record = (index: number, recognised: Recognised) => {
    const summary = summaries.current[index] ?? { outcome: 'unfinished', bugId: null, sealed: 0, matched: false };
    const result: StopResult = { skill: skills[index], outcome: summary.outcome, bugId: summary.bugId, sealed: summary.sealed, matched: summary.matched, recognised };
    setResults((all) => {
      const copy = [...all];
      copy[index] = result;
      return copy;
    });
    next(index);
  };
  const afterVisit = (index: number) => {
    const summary = summaries.current[index];
    // When Erra named a bug, the student says whether they recognise it: what a teacher, and
    // the people who made Errata, most want to know.
    if (summary && (summary.outcome === 'bug' || summary.outcome === 'patched') && summary.bugId) setStep({ name: 'recognise', index });
    else record(index, 'not asked');
  };

  if (skills.length === 0) {
    // A class link that names nothing usable: say so, and let the student into the app.
    return (
      <>
        <section className="stage side">
          <Bubble text={t('class.invalid')} />
          <Erra pose="oops" size={96} />
        </section>
        <main className="content">
          <button className="btn primary" onClick={onDone}>{t('class.code.done')}</button>
        </main>
      </>
    );
  }

  if (step.name === 'visit') {
    const id = skills[step.index];
    return (
      <Session
        key={`${id}-${step.run}`}
        family={familyById(id)}
        back={t(step.index === last ? 'class.toCode' : 'class.next')}
        moveOnFromBug
        resumeKey={`class:${skills.join('.')}:${check}:${step.index}:${step.run}`}
        leaving={{ text: t('class.leave.text'), button: t(step.index === last ? 'class.toCode' : 'class.leave.button') }}
        onSummary={(summary) => {
          summaries.current[step.index] = summary;
          saveCheck(skills, check, { step, results, summaries: summaries.current, tag });
        }}
        onExit={() => afterVisit(step.index)}
        onResult={(status, bugId, own) => onResult(id, status, bugId, own)}
        onRestart={() => setStep({ name: 'visit', index: step.index, run: step.run + 1 })}
      />
    );
  }

  const header = (
    <header className="top">
      <button className="icon-btn" onClick={finish} aria-label={t('nav.close')}>✕</button>
      <div className="meter">
        <div className="meter-label">{t('class.title')}</div>
        <h1 className="subtitle">{step.name === 'code' ? t('class.code.title') : step.name === 'recognise' ? tx(familyById(skills[step.index]).title) : t('class.stops', skills.length)}</h1>
      </div>
    </header>
  );

  if (step.name === 'recognise') {
    const summary = summaries.current[step.index];
    const rule = summary?.bugId ? ruleById(summary.bugId) : undefined;
    return (
      <>
        {header}
        <section className="stage side">
          <Bubble text={t('class.recognise.erra')} />
          <Erra pose="think" size={96} />
        </section>
        <main className="content">
          <div className="card stack">
            {rule && (
              <div className="stack-s">
                <span className="eyebrow">{t('class.recognise.said')}</span>
                <div className="bug-head">
                  <BugFace id={rule.id} size={48} />
                  <h2 className="title">{tx(rule.name)}</h2>
                </div>
                <p className="subtitle">{decimals(tx(rule.plain))}</p>
              </div>
            )}
            <h3 className="subtitle">{t('class.recognise.question')}</h3>
            <div className="stack-s">
              <button className="btn primary" onClick={() => record(step.index, 'yes')}>{t('class.recognise.yes')}</button>
              <button className="btn" onClick={() => record(step.index, 'no')}>{t('class.recognise.no')}</button>
              <button className="link" onClick={() => record(step.index, 'not sure')}>{t('class.recognise.unsure')}</button>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (step.name === 'code') {
    const done = skills.map((skill, index) => results[index] ?? { skill, outcome: 'unfinished' as const, bugId: null, sealed: 0, matched: false, recognised: 'not asked' as const });
    const code = encodeClassCode(done, tag, check);
    return (
      <>
        {header}
        <section className="stage side">
          <Bubble text={t('class.code.erra')} />
          <Erra pose="cheer" size={96} />
        </section>
        <main className="content">
          <div className="card stack">
            <span className="eyebrow">{t('class.code.yours')}</span>
            <div className="class-code" dir="ltr">{code}</div>
            <div className="class-actions">
              <CopyButton text={code} />
              {canShare && <button type="button" className="copy-btn" onClick={() => share(t('class.code.message', code))}>{t('class.code.share')}</button>}
            </div>
            <div className="stack-s">
              <span className="eyebrow">{t('class.code.says')}</span>
              <ul className="class-says">
                {done.map((stop) => <li key={stop.skill}>{t('class.says.line', tx(familyById(stop.skill).title), outcomeText(stop))}</li>)}
              </ul>
            </div>
            <p className="note">{t('class.code.private')}</p>
            <button className="btn go" onClick={finish}>{t('class.code.done')}</button>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      {header}
      <section className="stage side">
        <Bubble text={t('class.hello')} />
        <Erra pose="wave" size={96} />
      </section>
      <main className="content">
        <div className="card stack">
          <span className="eyebrow">{t('class.intro.title')}</span>
          <ol className="class-stops">
            {skills.map((id) => <li key={id}>{tx(familyById(id).title)}</li>)}
          </ol>
          <p className="small muted">{t('class.intro.how')}</p>
          <button className="btn primary" onClick={() => setStep({ name: 'visit', index: 0, run: 0 })}>{t('class.intro.start')}</button>
        </div>
      </main>
    </>
  );
}

/** One stop of a code, in words. */
function outcomeText(stop: StopResult): string {
  const rule = stop.bugId ? ruleById(stop.bugId) : undefined;
  const name = rule ? tx(rule.name) : '';
  const sealed = stop.sealed === 0 ? '' : ` ${t(stop.matched ? 'class.says.hit' : 'class.says.miss', stop.sealed)}`;
  // The answer to "is this how you did it?" travels in the code, so it is said here too.
  const said = stop.recognised === 'yes' ? ` ${t('class.says.saidYes')}` : stop.recognised === 'no' ? ` ${t('class.says.saidNo')}` : stop.recognised === 'not sure' ? ` ${t('class.says.saidUnsure')}` : '';
  if (stop.outcome === 'bug') return t('class.says.bug', name) + sealed + said;
  if (stop.outcome === 'patched') return t('class.says.patched', name) + sealed + said;
  if (stop.outcome === 'clean') return t('class.says.clean');
  if (stop.outcome === 'own') return t('class.says.own') + sealed;
  if (stop.outcome === 'unsure') return t('class.says.unsure') + sealed;
  return t('class.says.unfinished');
}

// ---------------------------------------------------------------- the teacher

export function ClassRoom({ stage: startStage, prepared, onExit }: { stage: StageId; prepared?: CheckLink; onExit: () => void }) {
  const [stage, setStage] = useState<StageId>(startStage);
  const [chosen, setChosen] = useState<string[]>(prepared?.skills ?? []);
  // The check's number travels in the link and comes back in every code. It comes from the stops
  // and the week, so picking the same stops again this week is the same check; a link kept from
  // before keeps its own number while its stops are the ones picked.
  const check = useMemo(() => {
    const same = !!prepared && prepared.check !== null && [...prepared.skills].sort().join('.') === [...chosen].sort().join('.');
    return same && prepared?.check ? prepared.check : checkNumberFor(chosen);
  }, [prepared, chosen]);
  const [pasted, setPasted] = useState('');
  const toggle = (id: string) => setChosen((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length >= 3 ? now : [...now, id]));
  const link = chosen.length ? `${location.href.split('#')[0]}#clase=${checkLinkText(chosen, check)}` : '';
  // The check being prepared stays in the address, so a reload, or coming back in the afternoon
  // to paste the codes, finds it as it was. Nothing is stored.
  useEffect(() => {
    history.replaceState(null, '', `${location.pathname}${location.search}#profe${chosen.length ? `=${checkLinkText(chosen, check)}` : ''}`);
  }, [chosen, check]);
  const found = useMemo(() => (pasted.trim() ? findClassCodes(pasted) : null), [pasted]);

  return (
    <>
      <header className="top">
        <button className="icon-btn" onClick={onExit} aria-label={t('nav.close')}>✕</button>
        <div className="meter"><h1 className="subtitle">{t('room.title')}</h1></div>
      </header>
      <section className="stage side">
        <Bubble text={t('room.hello')} />
        <Erra pose="point" size={96} />
      </section>
      <main className="content">
        <div className="card stack">
          <span className="eyebrow">{t('room.step1')}</span>
          <div className="tabs" role="group" aria-label={t('settings.stage')}>
            {STAGE_IDS.map((id) => (
              <button key={id} type="button" className="tab" aria-pressed={stage === id} onClick={() => setStage(id)}>{t(`stage.${id}` as UiKey)}</button>
            ))}
          </div>
          {stageById(stage).units.map((unit) => (
            <div key={unit.id} className="stack-s">
              <span className="tiny muted">{tx(unit.title)}</span>
              <div className="looks">
                {unit.skills.map((id) => (
                  <button key={id} type="button" className="look-chip" aria-pressed={chosen.includes(id)} disabled={!chosen.includes(id) && chosen.length >= 3} onClick={() => toggle(id)}>
                    {tx(familyById(id).title)}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="tiny muted">{t('room.picked', chosen.length)} · {t('room.pickHint')}</p>
        </div>

        {link && (
          <div className="card stack">
            <span className="eyebrow">{t('room.step2')}</span>
            <Qr text={link} />
            <code className="room-link" dir="ltr">{link}</code>
            <div className="class-actions">
              <CopyButton text={link} />
              {canShare && <button type="button" className="copy-btn" onClick={() => share(t('room.shareText', link))}>{t('class.code.share')}</button>}
            </div>
            <p className="small muted">{t('room.step2Hint')}</p>
          </div>
        )}

        <div className="card stack">
          <span className="eyebrow">{t('room.step3')}</span>
          <textarea className="paste" rows={5} value={pasted} onChange={(event) => setPasted(event.target.value)} placeholder={t('room.pastePlaceholder')} aria-label={t('room.step3')} />
          <p className="tiny muted">{t('room.pasteHint')}</p>
          {found && <Results found={found} chosen={chosen} check={check} />}
        </div>

        <p className="tiny muted center">{t('room.private')}</p>
      </main>
    </>
  );
}

/** What a class's codes add up to: only the codes of one check count (`oneCheck`). */
function Results({ found, chosen, check }: { found: ReturnType<typeof findClassCodes>; chosen: string[]; check: number }) {
  const { unreadable, repeated } = found;
  const { codes, elsewhere } = oneCheck(found.codes, chosen, check);
  if (codes.length === 0) {
    return (
      <p className="subtitle">
        {unreadable ? t('room.noneValid', unreadable) : t('room.none')}
        {elsewhere ? ` ${t('room.otherCheck', elsewhere)}` : ''}
      </p>
    );
  }

  const stops = codes.flatMap((code) => code.stops);
  const sealed = stops.reduce((sum, stop) => sum + stop.sealed, 0);
  const matched = stops.filter((stop) => stop.matched).length;
  const asked = stops.filter((stop) => stop.recognised !== 'not asked');
  const yes = asked.filter((stop) => stop.recognised === 'yes').length;
  // The skills in the order the table has them, which is the order of the path.
  const skills = CODE_TABLE_V1.map(([id]) => id).filter((id) => stops.some((stop) => stop.skill === id));

  return (
    <div className="stack">
      <p className="subtitle">
        {t('room.read', codes.length)}
        {unreadable ? ` ${t('room.unreadable', unreadable)}` : ''}
        {repeated ? ` ${t('room.repeated', repeated)}` : ''}
        {elsewhere ? ` ${t('room.otherCheck', elsewhere)}` : ''}
      </p>
      <div className="room-record">
        <strong>{t('room.record', sealed, matched)}</strong>
        {asked.length > 0 && <span>{t('room.recognised', yes, asked.length)}</span>}
        <span className="tiny muted">{t('room.recordNote')}</span>
      </div>
      {skills.map((skill) => {
        const here = stops.filter((stop) => stop.skill === skill);
        const finished = here.filter((stop) => stop.outcome !== 'unfinished');
        // Each bug: how many students Erra found it in, and how many of them patched it there and then.
        const bugs = new Map<string, { found: number; patched: number }>();
        for (const stop of here) {
          if (!stop.bugId) continue;
          const row = bugs.get(stop.bugId) ?? { found: 0, patched: 0 };
          row.found++;
          if (stop.outcome === 'patched') row.patched++;
          bugs.set(stop.bugId, row);
        }
        const ranked = [...bugs].sort((a, b) => b[1].found - a[1].found);
        const clean = here.filter((stop) => stop.outcome === 'clean').length;
        const unclear = here.filter((stop) => stop.outcome === 'unsure' || stop.outcome === 'own').length;
        const unfinished = here.filter((stop) => stop.outcome === 'unfinished').length;
        // What to explain again is what is still alive: a bug patched during the check is not.
        const alive = ranked.filter(([, row]) => row.found > row.patched).sort((a, b) => b[1].found - b[1].patched - (a[1].found - a[1].patched));
        const top = alive[0] ? ruleById(alive[0][0]) : undefined;
        return (
          <div key={skill} className="room-skill stack-s">
            <h3 className="subtitle">{tx(familyById(skill).title)} <span className="tiny muted">{t('room.did', finished.length)}</span></h3>
            {ranked.map(([bugId, row]) => {
              const rule = ruleById(bugId);
              return (
                <div key={bugId} className="room-row">
                  <BugFace id={bugId} size={28} patched={row.patched === row.found} />
                  <span className="room-name">{rule ? tx(rule.name) : bugId}{row.patched ? <span className="tiny muted"> · {t('room.patchedCount', row.patched)}</span> : null}</span>
                  <span className="room-bar" aria-hidden="true"><i style={{ width: `${Math.round((row.found / Math.max(1, finished.length)) * 100)}%` }} /></span>
                  <strong>{row.found}</strong>
                </div>
              );
            })}
            <span className="small muted">{t('room.counts', clean, unclear, unfinished)}</span>
            {top && (
              <div className="note">
                <strong>{t('room.tomorrow', tx(top.name))}</strong> {decimals(tx(top.fix))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A QR code, drawn as one SVG path from the library's grid. No image and no outside service. */
function Qr({ text }: { text: string }) {
  const path = useMemo(() => {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    const size = code.getModuleCount();
    let d = '';
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) if (code.isDark(row, col)) d += `M${col + 4} ${row + 4}h1v1h-1z`;
    return { d, size: size + 8 };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${path.size} ${path.size}`} role="img" aria-label={t('room.qr')} shapeRendering="crispEdges">
      <rect width={path.size} height={path.size} fill="#fff" />
      <path d={path.d} fill="#1E1B22" />
    </svg>
  );
}
