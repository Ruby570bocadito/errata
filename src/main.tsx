import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { DEMO, demoLang } from './app/demo';
import { Rescue } from './app/Rescue';
import { watchNetwork } from './app/net';
import { loadProgress } from './app/storage';
import { deviceLang, loadLang } from './i18n/ui';
import { reloadForUpdate, updateLoaded } from './app/update';
import './app/styles.css';

// From the first moment, so nothing is missed.
watchNetwork();

// The language the student uses is fetched before the first screen is drawn, so nothing flashes
// in another language. If it cannot be fetched because a new version was published since this
// page was opened, the page reloads once into it (update.ts); otherwise the app starts anyway,
// in English.
const draw = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Rescue>
        <App />
      </Rescue>
    </StrictMode>,
  );
loadLang(DEMO ? demoLang : loadProgress(deviceLang()).settings.lang).then(
  () => {
    updateLoaded();
    draw();
  },
  () => {
    if (!reloadForUpdate()) draw();
  },
);

// Keep a copy of the app on the device, so it opens with no connection. Only on a real site:
// a page opened from a file cannot do this, and while developing it would get in the way.
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // The app works the same without it; it just needs a connection to open.
    });
    // On a first visit the language's words arrive before the copy-keeper is in charge, so it
    // never saw them. Once it is, they are asked for again (the browser already has them, so
    // this costs nothing) and it keeps them: the next visit works offline in that language.
    const keepWords = () => {
      for (const entry of performance.getEntriesByType('resource')) {
        if (/\/(?:ui|content)\.[a-z]{2}-[^/]+\.js$/.test(entry.name)) void fetch(entry.name).catch(() => {});
      }
    };
    if (navigator.serviceWorker.controller) keepWords();
    else navigator.serviceWorker.addEventListener('controllerchange', keepWords, { once: true });
  });
}
