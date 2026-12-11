import { describe, expect, it } from 'vitest';
import { pickVoice, sayable } from './speak';

describe('reading aloud', () => {
  const voices = [
    { name: 'Cloud English', lang: 'en-US', localService: false, default: true },
    { name: 'Device English', lang: 'en_GB', localService: true },
    { name: 'Device Spanish', lang: 'es-ES', localService: true },
    { name: 'Device Spanish (default)', lang: 'es-MX', localService: true, default: true },
  ];

  it('only ever uses a voice that lives on the device', () => {
    expect(pickVoice(voices, 'en')?.name).toBe('Device English');
    expect(pickVoice([voices[0]], 'en')).toBe(null);
  });

  it('prefers the device’s default voice for the language, and says so when there is none', () => {
    expect(pickVoice(voices, 'es')?.name).toBe('Device Spanish (default)');
    expect(pickVoice(voices, 'ar')).toBe(null);
  });

  it('turns the signs of an exercise into something a voice can read', () => {
    expect(sayable('If I ___ (earn) more money, I would travel.')).toBe('If I … (earn) more money, I would travel.');
    expect(sayable('sing →')).toBe('sing ,');
  });
});
