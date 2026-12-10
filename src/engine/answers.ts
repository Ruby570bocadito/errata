import { keyOf, q, type Q } from './rational';

// Turns what a student typed into answer keys.
// A typed number can be ambiguous ("30.000" is thirty thousand in Spain and thirty in the US),
// so parsing returns every reasonable reading, most likely first. The diagnoser picks the reading
// that matches a known answer, if any.

function decimalToQ(text: string): Q | null {
  const m = /^(-?)(\d*)(?:\.(\d+))?$/.exec(text);
  if (!m || (m[2] === '' && m[3] === undefined)) return null;
  const whole = m[2] || '0';
  const frac = m[3] ?? '';
  if (whole.length + frac.length > 15) return null;
  const value = q(Number(whole + frac), 10 ** frac.length);
  return m[1] ? q(-value.n, value.d) : value;
}

function numberReadings(raw: string): Q[] {
  const s = raw
    .trim()
    .replace(/[−–]/g, '-')
    .replace(/\s+/g, ' ');
  if (!s) return [];

  const mixed = /^(-?)(\d+) (\d+)\s*\/\s*(\d+)$/.exec(s);
  if (mixed) {
    const d = Number(mixed[4]);
    if (d === 0) return [];
    const value = q(Number(mixed[2]) * d + Number(mixed[3]), d);
    return [mixed[1] ? q(-value.n, value.d) : value];
  }

  const fraction = /^(-?\d+)\s*\/\s*(-?\d+)$/.exec(s);
  if (fraction) {
    const d = Number(fraction[2]);
    return d === 0 ? [] : [q(Number(fraction[1]), d)];
  }

  const t = s.replace(/ /g, '');
  const out: Q[] = [];
  const push = (text: string) => {
    const value = decimalToQ(text);
    if (value && !out.some((o) => keyOf(o) === keyOf(value))) out.push(value);
  };

  const hasDot = t.includes('.');
  const hasComma = t.includes(',');
  if (hasDot && hasComma) {
    // The last separator is the decimal one; the other groups thousands.
    const decimalSep = t.lastIndexOf('.') > t.lastIndexOf(',') ? '.' : ',';
    const thousandSep = decimalSep === '.' ? ',' : '.';
    push(t.split(thousandSep).join('').replace(decimalSep, '.'));
  } else if (hasDot || hasComma) {
    const sep = hasDot ? '.' : ',';
    const grouped = new RegExp(`^-?[1-9]\\d{0,2}(\\${sep}\\d{3})+$`).test(t);
    if (grouped) push(t.split(sep).join('')); // 30.000 → 30000
    if (t.split(sep).length === 2) push(t.replace(sep, '.')); // 30.000 → 30, 0,5 → 0.5
  } else {
    push(t);
  }
  return out;
}

/** Every reasonable reading of a typed answer, as comparison keys. Empty when it cannot be read. */
export function parseAnswer(raw: string, kind: 'number' | 'text'): string[] {
  if (kind === 'text') {
    const text = raw.trim().toLowerCase().replace(/\s+/g, ' ');
    return text ? [text] : [];
  }
  return numberReadings(raw).map(keyOf);
}
