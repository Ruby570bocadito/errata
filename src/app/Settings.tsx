import { useState } from 'react';
import type { Lang } from '../i18n/tr';
import { LANGS, t, type UiKey } from '../i18n/ui';
import type { StageId } from '../packs/curriculum';
import { useInstall } from './install';
import { useNetCount } from './net';
import type { Settings } from './storage';

// Settings: language, stage, text size, calm and reading modes, sound; the counter of requests
// to other servers; what Errata is; the class check for teachers; erasing progress.
// Fetched when it is opened (see App.tsx): nobody needs it on a first visit.

const STAGE_IDS: StageId[] = ['primary', 'secondary', 'upper'];

export function SettingsScreen({ settings, hasProgress, onSettings, onBack, onIntro, onTeacher, onErase, langFailed }: {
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
            <select name="lang" value={settings.lang} onChange={(event) => onSettings({ lang: event.target.value as Lang })}>
              {LANGS.map((lang) => <option key={lang.id} value={lang.id}>{lang.name}{lang.beta ? ' (beta)' : ''}</option>)}
            </select>
          </label>
          {langFailed && <p className="error" role="alert">{t('lang.offline')}</p>}
          <label className="field">
            <span className="field-label">{t('settings.stage')}</span>
            <select name="stage" value={settings.stage} onChange={(event) => onSettings({ stage: event.target.value as StageId })}>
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
        <p className="tiny muted center" dir="ltr">{t('settings.version', typeof __ERRATA_VERSION__ === 'string' ? __ERRATA_VERSION__ : '?')}</p>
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
