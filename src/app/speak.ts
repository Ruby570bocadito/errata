import { useEffect, useState } from 'react';
import type { Lang } from '../i18n/tr';

// Reading aloud, for whoever reads slowly, is learning the language or cannot see the screen
// well. It uses the voices that live on the device and only those: a voice that sends the text
// to a server to be spoken is never used, because nothing a student reads here leaves the phone.

const SPEECH: Record<Lang, string> = { en: 'en', es: 'es', fr: 'fr', pt: 'pt', ar: 'ar' };

/** The device's own voice for a language, if it has one. Exported for the tests. */
export function pickVoice<V extends { lang: string; localService: boolean; default?: boolean }>(voices: V[], lang: Lang): V | null {
  const mine = voices.filter((voice) => voice.localService && voice.lang.toLowerCase().replace('_', '-').startsWith(SPEECH[lang]));
  return mine.find((voice) => voice.default) ?? mine[0] ?? null;
}

/** What is said for an exercise: the signs a voice would stumble on, in words it can read. */
export function sayable(text: string): string {
  return text.replace(/_{2,}/g, ' … ').replace(/→/g, ', ').replace(/\s+/g, ' ').trim();
}

const synth = (): SpeechSynthesis | null => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

/** Whether this device can read this language aloud by itself. Voices arrive a moment after the page. */
export function useCanSpeak(lang: Lang): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => {
    const engine = synth();
    if (!engine) return;
    const look = () => setCan(pickVoice(engine.getVoices(), lang) !== null);
    look();
    engine.addEventListener('voiceschanged', look);
    return () => engine.removeEventListener('voiceschanged', look);
  }, [lang]);
  return can;
}

export function speak(text: string, lang: Lang, onEnd?: () => void): void {
  const engine = synth();
  if (!engine) return;
  const voice = pickVoice(engine.getVoices(), lang);
  if (!voice) return;
  engine.cancel();
  const line = new SpeechSynthesisUtterance(sayable(text));
  line.voice = voice;
  line.lang = voice.lang;
  line.rate = 0.95;
  if (onEnd) {
    line.onend = onEnd;
    line.onerror = onEnd;
  }
  engine.speak(line);
}

export function hush(): void {
  synth()?.cancel();
}
