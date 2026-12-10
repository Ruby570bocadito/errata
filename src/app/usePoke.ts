import { useEffect, useRef, useState } from 'react';
import type { UiKey } from '../i18n/ui';

// Erra answers back when it is poked: something different each time, and one line it keeps for
// whoever insists. The line replaces whatever Erra was saying for a moment, then gives way.

const LINES: UiKey[] = ['erra.poke.0', 'erra.poke.1', 'erra.poke.2', 'erra.poke.3', 'erra.poke.4'];
const INSIST_AT = 8;

export function usePoke(): { poked: UiKey | null; onPoke: () => void } {
  const [count, setCount] = useState(0);
  const [poked, setPoked] = useState<UiKey | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onPoke = () => {
    const next = count + 1;
    setCount(next);
    setPoked(next % INSIST_AT === 0 ? 'erra.poke.insist' : LINES[(next - 1) % LINES.length]);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPoked(null), 2600);
  };
  return { poked, onPoke };
}
