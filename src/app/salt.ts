/**
 * The secret that goes into a seal, so that nobody can open the envelope early by trying
 * every possible answer against its fingerprint: 16 random bytes (128 bits) from the browser's
 * cryptographic source. There is no weaker fallback on purpose. A browser without that source
 * gets an error screen instead of a seal that only looks sealed.
 */
export function randomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
