import { useEffect, useState } from 'react';
import { contentLang } from '../i18n/tr';
import { t } from '../i18n/ui';
import { speak, useCanSpeak } from './speak';

// What a screen reader needs and the eye gets for free: to hear what Erra says, and to be taken
// to the new screen when the screen changes.

/**
 * Says a line through the one live region of the page (`#say` in index.html). The region is
 * there from the first moment and only its text changes: a region that is created together with
 * its text, as each speech bubble is, is usually not read at all.
 */
export function say(text: string): void {
  const region = typeof document === 'undefined' ? null : document.getElementById('say');
  if (!region) return;
  // The same line twice in a row has to be heard twice: an invisible difference makes it new.
  region.textContent = region.textContent === text ? `${text} ` : text;
}

/** Erra's speech bubble: drawn again for each new line, and said aloud. */
export function Bubble({ text }: { text: string }) {
  useEffect(() => {
    say(text);
    // A screen where Erra says nothing must not keep repeating its last line, in whatever
    // language it was said.
    return () => say('');
  }, [text]);
  return (
    <div className="bubble" key={text}>
      <span className="bubble-text">{text}</span>
      <Listen text={text} />
    </div>
  );
}

/**
 * A small button that reads a text aloud with the device's own voice. It only appears when the
 * device has a voice of its own for the language in use.
 */
export function Listen({ text }: { text: string }) {
  const lang = contentLang();
  const can = useCanSpeak(lang);
  // While the voice is reading, the button shows it: on a phone with the sound off, a button
  // that seems to do nothing looks broken.
  const [speaking, setSpeaking] = useState(false);
  if (!can) return null;
  const read = () => {
    setSpeaking(true);
    speak(text, lang, () => setSpeaking(false));
  };
  return (
    <button type="button" className={`listen${speaking ? ' on' : ''}`} aria-label={t('listen')} aria-pressed={speaking} onClick={(event) => { event.stopPropagation(); read(); }}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor" />
        <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
      </svg>
    </button>
  );
}

/**
 * Moves the reading position to the start of the screen's content, without scrolling. Someone
 * typing in a field is left where they are.
 */
export function focusMain(): void {
  const active = document.activeElement;
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) return;
  const main = document.querySelector<HTMLElement>('main');
  if (!main) return;
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
}
