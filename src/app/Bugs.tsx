import { useState } from 'react';
import { tx } from '../i18n/tr';
import { t } from '../i18n/ui';
import { families, ruleById } from '../packs/index';
import { BugFace, Erra } from './Erra';
import type { Progress } from './storage';
import { decimals } from './Session';

// The bugs Erra has caught you with, as a sheet of stickers: the ones still alive first.
// Tapping one opens it. Nothing here is a score: there is no total to reach.

/** "10 dic": a day the way people say it. */
const shortDay = (day: string, lang: string): string => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(lang, { day: 'numeric', month: 'short' });
};

interface Props {
  progress: Progress;
  onOpen: (familyId: string) => void;
  onToday: () => void;
  onFool: () => void;
}

export function BugsScreen({ progress, onOpen, onToday, onFool }: Props) {
  const bugs = Object.entries(progress.skills)
    .filter(([, record]) => record.bugId)
    .map(([familyId, record]) => ({ family: families.find((f) => f.id === familyId), record, rule: ruleById(record.bugId!) }))
    .filter((entry) => entry.family && entry.rule)
    .sort((a, b) => Number(a.record.status === 'patched') - Number(b.record.status === 'patched'));
  const patched = bugs.filter((b) => b.record.status === 'patched').length;
  const [openId, setOpenId] = useState<string | null>(null);
  const open = bugs.find((b) => b.rule!.id === openId) ?? bugs[0];

  return (
    <main className="content with-tabs">
      <div className="stack-s">
        <h1 className="title">{t('bugs.title')}</h1>
        {bugs.length > 0 && <p className="muted">{t('bugs.summary', patched, bugs.length - patched)}</p>}
      </div>

      {bugs.length === 0 ? (
        <div className="card stack center">
          <div className="center-row"><Erra pose="idle" face="flat" size={110} /></div>
          <p className="subtitle">{t('bugs.none')}</p>
          <p className="muted">{t('bugs.noneHint')}</p>
          <button className="btn primary" onClick={onToday}>{t('bugs.pick')}</button>
        </div>
      ) : (
        <>
          <div className="stickers">
            {bugs.map(({ record, rule }, i) => (
              <button key={rule!.id} className={`bug-sticker${open?.rule === rule ? ' on' : ''}`} style={{ ['--tilt' as string]: `${[-3, 2, -1, 3, -2][i % 5]}deg` }} onClick={() => setOpenId(rule!.id)} aria-pressed={open?.rule === rule}>
                <BugFace id={rule!.id} patched={record.status === 'patched'} size={56} />
                <span>{tx(rule!.name)}</span>
              </button>
            ))}
          </div>
          {open && (
            <div className="card stack-s" key={open.rule!.id}>
              <div className="bug-head">
                <BugFace id={open.rule!.id} patched={open.record.status === 'patched'} size={48} />
                <div>
                  <h2 className="subtitle">{tx(open.rule!.name)}</h2>
                  <div className="tiny muted">{tx(open.family!.title)} · {t(open.record.status === 'patched' ? 'bugs.patched' : 'bugs.alive')} · {shortDay(open.record.day, progress.settings.lang)}</div>
                </div>
              </div>
              <p>{decimals(tx(open.rule!.plain))}</p>
              <details className="verify">
                <summary>{t('bugs.code')}</summary>
                <div className="code" dir="ltr">{open.rule!.code}</div>
              </details>
              <button className={open.record.status === 'patched' ? 'btn' : 'btn primary'} onClick={() => onOpen(open.family!.id)}>
                {t(open.record.status === 'patched' ? 'bugs.rematch' : 'bugs.patch')}
              </button>
            </div>
          )}
        </>
      )}

      <button className="bring" onClick={onFool}>
        <span className="bring-mark" aria-hidden="true">!</span>
        <span className="grow">
          <strong>{t('fool.banner')}</strong>
          <span className="small">{t('fool.bannerHint')}</span>
        </span>
        <span className="arrow" aria-hidden="true">›</span>
      </button>
    </main>
  );
}

/** Used by the tab bar: how many bugs are still alive. */
export const aliveCount = (progress: Progress): number => Object.values(progress.skills).filter((record) => record.bugId && record.status === 'alive').length;

