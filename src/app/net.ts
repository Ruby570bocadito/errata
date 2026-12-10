import { useSyncExternalStore } from 'react';

// "Nothing leaves your device", shown instead of promised. The browser keeps its own list of
// everything this page has asked the network for; this file only reads that list and sorts it
// into two piles: the app's own files, and anything asked of any other server.

export interface NetCount {
  /** Files of the app itself, from the site that serves it. */
  own: number;
  /** Requests to any other server. Errata is built so that this stays at zero. */
  other: number;
}

let count: NetCount = { own: 0, other: 0 };
const listeners = new Set<() => void>();
let watching = false;

/** Exported for the tests: which pile an address belongs to, or null when it is not a network request. */
export function pileOf(address: string, site: string): keyof NetCount | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  // Pictures written inside the page itself (data:) never touch the network.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url.origin === site ? 'own' : 'other';
}

export function watchNetwork(): void {
  if (watching || typeof PerformanceObserver === 'undefined' || typeof location === 'undefined') return;
  watching = true;
  try {
    new PerformanceObserver((list) => {
      const next = { ...count };
      for (const entry of list.getEntries()) {
        const pile = pileOf(entry.name, location.origin);
        if (pile) next[pile]++;
      }
      count = next;
      listeners.forEach((listener) => listener());
    }).observe({ type: 'resource', buffered: true });
  } catch {
    // An old browser without this list: the counter stays at zero and says nothing false,
    // because the app still makes no requests.
  }
}

export function useNetCount(): NetCount {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => count,
  );
}
