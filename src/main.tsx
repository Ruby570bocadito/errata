import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { watchNetwork } from './app/net';
import './app/styles.css';

// From the first moment, so nothing is missed.
watchNetwork();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Keep a copy of the app on the device, so it opens with no connection. Only on a real site:
// a page opened from a file cannot do this, and while developing it would get in the way.
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // The app works the same without it; it just needs a connection to open.
    });
  });
}
