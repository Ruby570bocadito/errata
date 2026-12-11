import { useEffect, useState } from 'react';
import { t } from '../i18n/ui';

/** A button that copies a text and says so. Where the browser will not copy, the text can still be selected. */
export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  if (typeof navigator === 'undefined' || !navigator.clipboard) return null;
  return (
    <button type="button" className="copy-btn" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}>
      {t(copied ? 'seal.copied' : 'seal.copy')}
    </button>
  );
}

export const SYSTEMS = ['windows', 'mac', 'linux'] as const;
export type System = (typeof SYSTEMS)[number];

/** A guess at the computer this is running on, only to show its command first. */
export function systemHere(): System {
  const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/Windows/i.test(agent)) return 'windows';
  if (/Mac OS X|Macintosh/i.test(agent)) return 'mac';
  return 'linux';
}

/**
 * The command that gives the SHA-256 fingerprint of a sealed text, with what each system
 * already has: PowerShell on Windows, `shasum` on a Mac, `sha256sum` on Linux and in Git Bash.
 * The text goes between single quotes, so a quote inside it has to be escaped the way each
 * shell wants: doubled in PowerShell; closed, escaped and reopened in a POSIX shell.
 * PowerShell also takes the curly quotes ‘ ’ ‚ ‛ as single quotes, and English stops write
 * "it’s" with one, so those are doubled too: PowerShell keeps the second of each pair.
 */
export function sealCommand(text: string, system: System = 'linux'): string {
  if (system === 'windows') {
    const quoted = text.replace(/['\u2018\u2019\u201A\u201B]/g, (quote) => quote + quote);
    return `-join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes('${quoted}')) | ForEach-Object { $_.ToString('x2') })`;
  }
  const quoted = text.split("'").join("'\\''");
  return `printf '%s' '${quoted}' | ${system === 'mac' ? 'shasum -a 256' : 'sha256sum'}`;
}
