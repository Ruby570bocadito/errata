import { useEffect, useState } from 'react';

// "Install" puts Errata on the home screen, where it opens like any app and works with no
// connection. Browsers that can do it say so with an event; the app keeps it until the student
// asks. On an iPhone there is no such event, only a menu, so the app can only say where it is.

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallEvent;
    tell();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    tell();
  });
}

const standalone = (): boolean =>
  typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const iPhone = (): boolean => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

export type InstallState = 'installed' | 'ready' | 'ios' | 'no';

export function useInstall(): { state: InstallState; install: () => void } {
  const [, redraw] = useState(0);
  useEffect(() => {
    const listener = () => redraw((n) => n + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  const state: InstallState = standalone() ? 'installed' : offer ? 'ready' : iPhone() ? 'ios' : 'no';
  const install = () => {
    const asked = offer;
    if (!asked) return;
    void asked.prompt().then(() => asked.userChoice).then(() => {
      offer = null;
      tell();
    });
  };
  return { state, install };
}
