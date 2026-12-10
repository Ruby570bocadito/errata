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

/**
 * The command that gives the fingerprint of a sealed text on any computer.
 * The text goes between single quotes, so a quote inside it has to be closed, escaped and reopened.
 */
export function sealCommand(text: string): string {
  const quoted = text.split("'").join("'\\''");
  return `printf '%s' '${quoted}' | sha256sum`;
}
