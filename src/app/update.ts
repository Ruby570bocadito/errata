// A page opened before a new version was published still asks for the old version's files: a
// screen opened later, or the words of a language. The new version's service worker has cleared
// them, so they cannot be fetched. When that happens while the device is online, the page reloads
// once, into the new version. Found by testers: a phone left open across an update showed every
// word in English until it was reloaded by hand.

const RELOADED = 'errata-reloaded-for-update';

/** Reload into the new version, once per tab. False when it already did, or cannot: the caller goes on as before. */
export function reloadForUpdate(): boolean {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    if (sessionStorage.getItem(RELOADED)) return false;
    sessionStorage.setItem(RELOADED, '1');
    location.reload();
    return true;
  } catch {
    return false;
  }
}

/** Whether a reload into the new version is still possible in this tab. */
export function canReloadForUpdate(): boolean {
  try {
    return !(typeof navigator !== 'undefined' && navigator.onLine === false) && !sessionStorage.getItem(RELOADED);
  } catch {
    return false;
  }
}

/** A file of this version arrived, so a later update may reload the tab again. */
export function updateLoaded(): void {
  try {
    sessionStorage.removeItem(RELOADED);
  } catch {
    // Nothing to clear.
  }
}
