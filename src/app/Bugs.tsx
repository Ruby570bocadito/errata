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
  // A library bug, or a rule of the student's own that Erra worked out (kept as its code).
  const bugs = Object.entries(progress.skills)
    .filter(([, record]) => record.bugId || record.own)
    .map(([familyId, record]) => {
      const rule = record.bugId ? ruleById(record.bugId) : undefined;
      return {
        id: rule?.id ?? `${familyId}/own`,
        family: families.find((f) => f.id === familyId),
        record,
        name: rule ? tx(rule.name) : t('bug.ownRule'),
        plain: rule ? decimals(tx(rule.plain)) : t('bugs.ownPlain'),
        code: rule?.code ?? record.own ?? '',
        known: !!rule,
      };
    })
    .filter((entry) => entry.family && (entry.known || entry.code))
    .sort((a, b) => Number(a.record.status === 'patched') - Number(b.record.status === 'patched'));
  const patched = bugs.filter((b) => b.record.status === 'patched').length;
  const [openId, setOpenId] = useState<string | null>(null);
  const open = bugs.find((b) => b.id === openId) ?? bugs[0];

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
            {bugs.map(({ id, record, name }, i) => (
              <button key={id} className={`bug-sticker${open?.id === id ? ' on' : ''}`} style={{ ['--tilt' as string]: `${[-3, 2, -1, 3, -2][i % 5]}deg` }} onClick={() => setOpenId(id)} aria-pressed={open?.id === id}>
                <BugFace id={id} patched={record.status === 'patched'} size={56} />
                <span>{name}</span>
              </button>
            ))}
          </div>
          {open && (
            <div className="card stack-s" key={open.id}>
              <div className="bug-head">
                <BugFace id={open.id} patched={open.record.status === 'patched'} size={48} />
                <div>
                  <h2 className="subtitle">{open.name}</h2>
                  <div className="tiny muted">{tx(open.family!.title)} · {t(open.record.status === 'patched' ? 'bugs.patched' : 'bugs.alive')} · {shortDay(open.record.day, progress.settings.lang)}</div>
                </div>
              </div>
              <p>{open.plain}</p>
              <details className="verify" open={!open.known}>
                <summary>{t('bugs.code')}</summary>
                <div className="code" dir="ltr">{open.code}</div>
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
export const aliveCount = (progress: Progress): number => Object.values(progress.skills).filter((record) => (record.bugId || record.own) && record.status === 'alive').length;

