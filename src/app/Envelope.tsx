import { useEffect, useState, type ReactNode } from 'react';
import { t } from '../i18n/ui';
import { CopyButton } from './Copy';
import { play } from './sound';

// The sealed prediction, as an object: an envelope closed with a wax seal. The seal carries the
// first characters of the prediction's fingerprint (its SHA-256 hash), so the proof that Erra
// could not change its mind is something you can see and tap, not a line of small print.

/** The device asks for less movement, or the student chose calm mode. */
const still = (): boolean =>
  (typeof document !== 'undefined' && document.documentElement.dataset.calm === '1') ||
  (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/** A slightly uneven blob of wax, the same every time. */
const WAX = (() => {
  const radii = [27, 24.5, 27.5, 25, 26.5, 24, 27, 25.5, 26, 24.5, 27.5, 25];
  const point = (i: number, r: number): string => {
    const angle = (i / radii.length) * Math.PI * 2;
    return `${(30 + Math.cos(angle) * r).toFixed(1)} ${(30 + Math.sin(angle) * r).toFixed(1)}`;
  };
  let path = `M${point(0, radii[0])}`;
  for (let i = 1; i <= radii.length; i++) path += `Q${point(i - 0.5, 29.5)} ${point(i, radii[i % radii.length])}`;
  return `${path}Z`;
})();

interface Props {
  state: 'sealed' | 'open';
  /** The fingerprint of what is inside. Without it the seal shows Erra's mark (a decorative envelope). */
  hash?: string;
  /** What the letter says once the envelope is open. */
  children?: ReactNode;
  size?: 's' | 'm' | 'l';
  /** Play the closing (or opening) movement when it appears. */
  animate?: boolean;
  /** Show the line under the envelope that says whether it is sealed or open. */
  caption?: boolean;
  /** A seal with a question mark: there is no prediction inside. */
  unknown?: boolean;
}

export function Envelope({ state, hash, children, size = 'm', animate = true, caption = true, unknown = false }: Props) {
  const [showHash, setShowHash] = useState(false);
  const sealed = state === 'sealed';

  // The stamp is felt as well as seen, on phones that can.
  useEffect(() => {
    if (!sealed || !animate || !hash || still()) return;
    const timer = setTimeout(() => {
      // Browsers only let a page vibrate once it has been touched; before that, asking is an error.
      const touched = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
      if (touched && typeof navigator.vibrate === 'function') navigator.vibrate(12);
    }, 700);
    return () => clearTimeout(timer);
  }, [sealed, animate, hash]);

  // And heard: the wax going down, the flap coming up.
  useEffect(() => {
    if (animate && hash) play(sealed ? 'stamp' : 'open', sealed ? 700 : 220);
  }, [sealed, animate, hash]);

  const classes = ['env-wrap', `env-${size}`, sealed ? 'is-sealed' : 'is-open', animate ? 'fresh' : ''].filter(Boolean).join(' ');
  const wax = (
    <>
      <svg viewBox="0 0 60 60" aria-hidden="true">
        <path d={WAX} fill="#D7281E" stroke="#1E1B22" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="30" cy="30" r="18" fill="none" stroke="#A91C14" strokeWidth="2.2" />
        <path d="M17 21c3-5 8-8 13-8" stroke="#FF9186" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        {!hash && !unknown && <path d="M23 23l14 14M37 23L23 37" stroke="#7A120C" strokeWidth="4.5" strokeLinecap="round" />}
        {unknown && <path d="M24.5 25.5c0-7 11-7 11 0 0 5-5.5 5-5.5 9.5M30 40.5v.2" fill="none" stroke="#7A120C" strokeWidth="4.2" strokeLinecap="round" />}
      </svg>
      {hash && <span className="env-mark" dir="ltr">{hash.slice(0, 4)}</span>}
    </>
  );

  return (
    <div className={classes}>
      {/* A group, not a picture: the seal is a button and the letter has to be readable once the
          envelope is open. While it is sealed the letter is kept from screen readers too. */}
      <div className="env" role="group" aria-label={t(sealed ? 'seal.sealed' : 'seal.opened')}>
        <div className="env-back" />
        <div className="env-letter" aria-hidden={sealed}>{children}</div>
        <svg className="env-front" viewBox="0 0 220 140" preserveAspectRatio="none" aria-hidden="true">
          <path d="M1 1L110 80L219 1V131Q219 139 211 139H9Q1 139 1 131Z" fill="#FFEFD8" stroke="#1E1B22" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d="M3 137L86 63M217 137L134 63" fill="none" stroke="#1E1B22" strokeWidth="2" strokeLinecap="round" opacity=".28" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="env-flap" aria-hidden="true">
          <svg viewBox="0 0 220 84" preserveAspectRatio="none">
            <path d="M1 1H219L116 80Q110 84 104 80Z" fill="#FFE2B4" stroke="#1E1B22" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        {hash && sealed ? (
          <button type="button" className="env-seal" onClick={() => setShowHash((shown) => !shown)} aria-expanded={showHash} aria-label={`${hash.slice(0, 4)}: ${t('seal.show')}`}>
            {wax}
          </button>
        ) : (
          <span className="env-seal" aria-hidden="true">{wax}</span>
        )}
      </div>
      {caption && (
        <div className="env-caption" aria-live="polite">
          <span>{t(sealed ? 'seal.sealed' : 'seal.opened')}</span>
          {/* Once the wax has fallen off there is no seal to tap: the fingerprint opens from here. */}
          {hash && (
            <button type="button" className="env-print" onClick={() => setShowHash((shown) => !shown)} aria-expanded={showHash} aria-label={`#${hash.slice(0, 8)}: ${t('seal.show')}`}>
              <code dir="ltr">#{hash.slice(0, 8)}</code>
            </button>
          )}
        </div>
      )}
      {hash && showHash && (
        <div className="env-hash">
          <span>{t('seal.fingerprint')}</span>
          <code dir="ltr">{hash}</code>
          <CopyButton text={hash} />
        </div>
      )}
    </div>
  );
}
