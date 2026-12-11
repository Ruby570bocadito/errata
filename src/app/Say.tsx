import { useEffect } from 'react';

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
  }, [text]);
  return <div className="bubble" key={text}>{text}</div>;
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
