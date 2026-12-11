import { Component, type ReactNode } from 'react';
import { t } from '../i18n/ui';
import { clearProgress } from './storage';

/**
 * The net under the whole app. If a screen fails while drawing, React removes everything, and a
 * student would be left with a blank page that comes back blank on every visit. This shows a way
 * out instead: try again, or erase what this device stores and start over. It uses nothing but
 * plain text and two buttons, so that whatever broke the app cannot break this too.
 */
export class Rescue extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true };
  }

  render(): ReactNode {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="content stack rescue" role="alert">
        <h1 className="title">{t('rescue.title')}</h1>
        <p className="subtitle">{t('rescue.text')}</p>
        <button type="button" className="btn primary" onClick={() => location.reload()}>{t('rescue.retry')}</button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            clearProgress();
            location.reload();
          }}
        >
          {t('rescue.erase')}
        </button>
        <p className="tiny muted">{t('rescue.note')}</p>
      </main>
    );
  }
}
