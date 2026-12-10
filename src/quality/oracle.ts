/**
 * Independent answer key ("oracle") for the Errata micro-skills.
 *
 * Written only from what a student reads (the prompt text plus the skill
 * instruction), with no knowledge of how the app's own packs compute answers.
 * Used as a quality gate: run both solvers on many generated exercises and
 * compare. Self-contained on purpose: no imports.
 *
 * Number answers: exact rational arithmetic on bigint, formatted as "14",
 * "-9", "5/4" or "-3/2" (lowest terms, ASCII hyphen). Text answers: lowercase.
 * Every solver returns null when it cannot read the prompt (never guesses).
 */

// ---------------------------------------------------------------- rationals

interface Q {
  n: bigint;
  d: bigint; // always > 0, gcd(n, d) = 1
}

function bAbs(a: bigint): bigint {
  return a < 0n ? -a : a;
}

function gcd(a: bigint, b: bigint): bigint {
  a = bAbs(a);
  b = bAbs(b);
  while (b !== 0n) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

function q(n: bigint, d: bigint = 1n): Q {
  if (d === 0n) throw new Error('division by zero');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return g === 0n || g === 1n ? { n, d } : { n: n / g, d: d / g };
}

const ZERO = q(0n);
const ONE = q(1n);

const add = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Q, b: Q): Q => q(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d);
const div = (a: Q, b: Q): Q => {
  if (b.n === 0n) throw new Error('division by zero');
  return q(a.n * b.d, a.d * b.n);
};
const neg = (a: Q): Q => q(-a.n, a.d);
const isZero = (a: Q): boolean => a.n === 0n;

function powQ(base: Q, exp: Q): Q {
  if (exp.d !== 1n) throw new Error('non-integer exponent');
  let e = exp.n;
  if (e > 10000n || e < -10000n) throw new Error('exponent too large');
  let b = base;
  if (e < 0n) {
    b = div(ONE, base);
    e = -e;
  }
  let r = ONE;
  for (let i = 0n; i < e; i++) r = mul(r, b);
  return r; // 0^0 = 1 by convention
}

function fmt(a: Q): string {
  return a.d === 1n ? a.n.toString() : `${a.n.toString()}/${a.d.toString()}`;
}

/** "12", "2.5", "0,75" (decimal comma) → exact rational. */
function parseDecimal(s: string): Q | null {
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(s);
  if (!m) return null;
  const intPart = m[1];
  const frac = m[2] ?? '';
  return q(BigInt(intPart + frac), 10n ** BigInt(frac.length));
}

// ---------------------------------------------------------- normalisation

const SUPERSCRIPTS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-',
};

/** Typographic maths → ASCII: − → -, × → *, ÷ → /, superscripts → ^n. */
function normaliseMath(raw: string): string {
  let s = raw.normalize('NFC');
  s = s
    .replace(/[−‒–—﹣－]/g, '-')
    .replace(/[×✕✖⋅·∙]/g, '*')
    .replace(/[÷∶:]/g, '÷')
    .replace(/[    ]/g, ' ');
  // superscript runs → ^(digits)
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (run) => '^' + [...run].map((c) => SUPERSCRIPTS[c]).join(''));
  return s;
}

// ------------------------------------------------- arithmetic expressions

type Tok =
  | { t: 'num'; v: Q }
  | { t: 'op'; v: string }
  | { t: 'x' };

function tokenize(s: string, allowX: boolean): Tok[] | null {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    if (/\d/.test(c)) {
      let j = i;
      while (j < s.length && /[\d]/.test(s[j])) j++;
      if (j < s.length && s[j] === '.' && j + 1 < s.length && /\d/.test(s[j + 1])) {
        j++;
        while (j < s.length && /\d/.test(s[j])) j++;
      }
      let v = parseDecimal(s.slice(i, j));
      if (!v) return null;
      // A written fraction "3/5" (ASCII slash, no spaces, integer over integer)
      // is one number, so "3/5 ÷ 2/7" means (3/5) ÷ (2/7).
      const fm = /^\/(\d+)(?![\d.^])/.exec(s.slice(j));
      if (fm && /^\d+$/.test(s.slice(i, j))) {
        const d = BigInt(fm[1]);
        if (d === 0n) return null;
        v = q(v.n, d);
        j += fm[0].length;
      }
      out.push({ t: 'num', v });
      i = j;
      continue;
    }
    if ('+-*/^()÷'.includes(c)) {
      out.push({ t: 'op', v: c === '÷' ? '/' : c });
      i++;
      continue;
    }
    if (c === '[' || c === '{') {
      out.push({ t: 'op', v: '(' });
      i++;
      continue;
    }
    if (c === ']' || c === '}') {
      out.push({ t: 'op', v: ')' });
      i++;
      continue;
    }
    if (allowX && (c === 'x' || c === 'X')) {
      out.push({ t: 'x' });
      i++;
      continue;
    }
    return null;
  }
  // implicit multiplication: 5x, 2(…), )(, x(, )x, )5
  const res: Tok[] = [];
  for (let k = 0; k < out.length; k++) {
    const cur = out[k];
    const prev = res[res.length - 1];
    if (prev) {
      const prevEndsOperand =
        prev.t === 'num' || prev.t === 'x' || (prev.t === 'op' && prev.v === ')');
      const curStartsOperand =
        cur.t === 'x' || (cur.t === 'op' && cur.v === '(') || (cur.t === 'num' && prev.t !== 'num');
      if (prevEndsOperand && curStartsOperand) {
        if (prev.t === 'num' && cur.t === 'num') return null;
        // a number directly after ')' or 'x' (e.g. "x2") is ambiguous: refuse
        if (cur.t === 'num') return null;
        res.push({ t: 'op', v: '*' });
      }
    }
    res.push(cur);
  }
  return res;
}

/** Linear form a·x + b over the rationals (a = 0 for plain arithmetic). */
interface Lin {
  a: Q;
  b: Q;
}

const lin = (b: Q, a: Q = ZERO): Lin => ({ a, b });
const isConst = (l: Lin): boolean => isZero(l.a);

/**
 * Recursive-descent parser with standard precedence:
 *   expr  := term (('+'|'-') term)*            left-assoc
 *   term  := unary (('*'|'/') unary)*          left-assoc
 *   unary := ('-'|'+') unary | power           so -3^2 = -(3^2)
 *   power := primary ('^' unary)?              right-assoc
 *   primary := number | x | '(' expr ')'
 */
function parseExpr(toks: Tok[]): Lin | null {
  let p = 0;
  const peekOp = (): string | null => {
    const t = toks[p];
    return t && t.t === 'op' ? t.v : null;
  };

  function expr(): Lin {
    let left = term();
    for (;;) {
      const op = peekOp();
      if (op === '+' || op === '-') {
        p++;
        const right = term();
        left =
          op === '+'
            ? { a: add(left.a, right.a), b: add(left.b, right.b) }
            : { a: sub(left.a, right.a), b: sub(left.b, right.b) };
      } else return left;
    }
  }

  function term(): Lin {
    let left = unary();
    for (;;) {
      const op = peekOp();
      if (op === '*' || op === '/') {
        p++;
        const right = unary();
        if (op === '*') {
          if (isConst(left)) left = { a: mul(left.b, right.a), b: mul(left.b, right.b) };
          else if (isConst(right)) left = { a: mul(left.a, right.b), b: mul(left.b, right.b) };
          else throw new Error('non-linear');
        } else {
          if (!isConst(right)) throw new Error('non-linear');
          left = { a: div(left.a, right.b), b: div(left.b, right.b) };
        }
      } else return left;
    }
  }

  function unary(): Lin {
    const op = peekOp();
    if (op === '-') {
      p++;
      const v = unary();
      return { a: neg(v.a), b: neg(v.b) };
    }
    if (op === '+') {
      p++;
      return unary();
    }
    return power();
  }

  function power(): Lin {
    const base = primary();
    if (peekOp() === '^') {
      p++;
      const e = unary();
      if (!isConst(e)) throw new Error('non-linear');
      if (!isConst(base)) {
        if (e.b.n === 1n && e.b.d === 1n) return base;
        throw new Error('non-linear');
      }
      return lin(powQ(base.b, e.b));
    }
    return base;
  }

  function primary(): Lin {
    const t = toks[p];
    if (!t) throw new Error('unexpected end');
    if (t.t === 'num') {
      p++;
      return lin(t.v);
    }
    if (t.t === 'x') {
      p++;
      return lin(ZERO, ONE);
    }
    if (t.v === '(') {
      p++;
      const v = expr();
      if (peekOp() !== ')') throw new Error('missing )');
      p++;
      return v;
    }
    throw new Error('unexpected token');
  }

  try {
    if (toks.length === 0) return null;
    const v = expr();
    if (p !== toks.length) return null;
    return v;
  } catch {
    return null;
  }
}

/** Strip a trailing "= ?" / "=" and evaluate a pure arithmetic expression. */
function evalArithmetic(prompt: string): string | null {
  let s = normaliseMath(prompt).trim();
  s = s.replace(/=\s*\??\s*$/, '').trim();
  if (s.includes('=')) return null;
  const toks = tokenize(s, false);
  if (!toks) return null;
  const v = parseExpr(toks);
  if (!v || !isConst(v)) return null;
  return fmt(v.b);
}

// ------------------------------------------------------- linear equations

function solveLinear(prompt: string): string | null {
  const s = normaliseMath(prompt).trim();
  const sides = s.split('=');
  if (sides.length !== 2) return null;
  const lt = tokenize(sides[0].trim(), true);
  const rt = tokenize(sides[1].trim(), true);
  if (!lt || !rt) return null;
  if (!lt.some((t) => t.t === 'x') && !rt.some((t) => t.t === 'x')) return null;
  const L = parseExpr(lt);
  const R = parseExpr(rt);
  if (!L || !R) return null;
  const a = sub(L.a, R.a);
  const b = sub(R.b, L.b);
  if (isZero(a)) return null; // no solution or every x works
  return fmt(div(b, a));
}

// ------------------------------------------------------------ unit tools

/** Metric prefixes as powers of ten for length-like units. */
const LENGTH_EXP: Record<string, number> = {
  mm: -3, cm: -2, dm: -1, m: 0, dam: 1, hm: 2, km: 3,
};

function pow10(e: number): Q {
  return e >= 0 ? q(10n ** BigInt(e)) : q(1n, 10n ** BigInt(-e));
}

/** Parse a quantity like "8", "2.5", "3/4", "-6" (already normalised). */
function parseQuantity(s: string): Q | null {
  const t = s.replace(/\s+/g, '');
  const m = /^(-?)(\d+(?:[.,]\d+)?)(?:\/(\d+(?:[.,]\d+)?))?$/.exec(t);
  if (!m) return null;
  const a = parseDecimal(m[2]);
  if (!a) return null;
  let v = a;
  if (m[3] !== undefined) {
    const d = parseDecimal(m[3]);
    if (!d || isZero(d)) return null;
    v = div(a, d);
  }
  return m[1] === '-' ? neg(v) : v;
}

/** Splits "8 km² = ? m²" (or "? m² = 8 km²") into value, from-unit, to-unit. */
function splitConversion(prompt: string): { value: Q; from: string; to: string } | null {
  const s = prompt
    .replace(/[−–—]/g, '-')
    .replace(/[   ]/g, ' ')
    .trim();
  const parts = s.split('=');
  if (parts.length !== 2) return null;
  const qty = /^\s*(-?\s*\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?)\s*(\S.*?)\s*$/;
  const unk = /^\s*[?？_…]+\s*(\S.*?)\s*$/;
  let known = qty.exec(parts[0]);
  let unknown = unk.exec(parts[1]);
  if (!known || !unknown) {
    known = qty.exec(parts[1]);
    unknown = unk.exec(parts[0]);
  }
  if (!known || !unknown) return null;
  const value = parseQuantity(known[1]);
  if (!value) return null;
  return { value, from: known[2].trim(), to: unknown[1].trim() };
}

/** "km²" / "km2" / "km^2" → { exp: 3, dim: 2 }; "ha" and "a" are areas. */
function parseMetricPowerUnit(u: string): { exp: number; dim: number } | null {
  const t = u.replace(/\s+/g, '').replace(/\.$/, '');
  if (t === 'ha') return { exp: 2, dim: 2 }; // hectare = hm²
  if (t === 'a') return { exp: 1, dim: 2 }; // are = dam²
  const m = /^(mm|cm|dm|dam|hm|km|m)(?:\^?([²³23]))?$/.exec(t);
  if (!m) return null;
  const sup = m[2];
  const dim = sup === '²' || sup === '2' ? 2 : sup === '³' || sup === '3' ? 3 : 1;
  return { exp: LENGTH_EXP[m[1]], dim };
}

function convertArea(prompt: string): string | null {
  const c = splitConversion(prompt);
  if (!c) return null;
  const from = parseMetricPowerUnit(c.from);
  const to = parseMetricPowerUnit(c.to);
  if (!from || !to || from.dim !== to.dim) return null;
  return fmt(mul(c.value, pow10(from.dim * (from.exp - to.exp))));
}

/** Time units in seconds. */
const TIME_S: Record<string, bigint> = {
  s: 1n, sec: 1n, seg: 1n, min: 60n, h: 3600n, hr: 3600n,
};

/** "km/h" → metres per second factor; also "kph", "kmh". */
function speedFactor(u: string): Q | null {
  const t = u.replace(/\s+/g, '').toLowerCase();
  if (t === 'kph' || t === 'kmh') return q(1000n, 3600n);
  if (t === 'mps') return ONE;
  const m = /^(mm|cm|dm|dam|hm|km|m)\/(s|sec|seg|min|h|hr)$/.exec(t);
  if (!m) return null;
  return div(pow10(LENGTH_EXP[m[1]]), q(TIME_S[m[2]]));
}

function convertSpeed(prompt: string): string | null {
  const c = splitConversion(prompt);
  if (!c) return null;
  const f = speedFactor(c.from);
  const t = speedFactor(c.to);
  if (!f || !t) return null;
  return fmt(div(mul(c.value, f), t));
}

// ------------------------------------------------------- English: verbs

/**
 * Irregular past simple forms. Where British and American usage differ,
 * the American form is used (learned, dreamed, burned, spelled…).
 */
const IRREGULAR: Record<string, string> = {
  arise: 'arose', awake: 'awoke', babysit: 'babysat', be: 'was', bear: 'bore',
  beat: 'beat', become: 'became', befall: 'befell', begin: 'began', behold: 'beheld',
  bend: 'bent', beset: 'beset', bet: 'bet', bid: 'bid', bind: 'bound',
  bite: 'bit', bleed: 'bled', blow: 'blew', break: 'broke', breed: 'bred',
  bring: 'brought', broadcast: 'broadcast', build: 'built', burn: 'burned', burst: 'burst',
  buy: 'bought', cast: 'cast', catch: 'caught', choose: 'chose', cling: 'clung',
  come: 'came', cost: 'cost', creep: 'crept', cut: 'cut', deal: 'dealt',
  dig: 'dug', dive: 'dove', do: 'did', draw: 'drew', dream: 'dreamed',
  drink: 'drank', drive: 'drove', dwell: 'dwelt', eat: 'ate', fall: 'fell',
  feed: 'fed', feel: 'felt', fight: 'fought', find: 'found', flee: 'fled',
  fling: 'flung', fly: 'flew', forbid: 'forbade', forecast: 'forecast', foresee: 'foresaw',
  foretell: 'foretold', forget: 'forgot', forgive: 'forgave', forsake: 'forsook', freeze: 'froze',
  get: 'got', give: 'gave', go: 'went', grind: 'ground', grow: 'grew',
  hang: 'hung', have: 'had', hear: 'heard', hide: 'hid', hit: 'hit',
  hold: 'held', hurt: 'hurt', input: 'input', keep: 'kept', kneel: 'knelt',
  knit: 'knitted', know: 'knew', lay: 'laid', lead: 'led', lean: 'leaned',
  leap: 'leaped', learn: 'learned', leave: 'left', lend: 'lent', let: 'let',
  lie: 'lay', light: 'lit', lose: 'lost', make: 'made', mean: 'meant',
  meet: 'met', mishear: 'misheard', mislay: 'mislaid', mislead: 'misled', misspell: 'misspelled',
  mistake: 'mistook', misunderstand: 'misunderstood', outdo: 'outdid', outgrow: 'outgrew', outrun: 'outran',
  overcome: 'overcame', overdo: 'overdid', overhear: 'overheard', override: 'overrode', overrun: 'overran',
  oversee: 'oversaw', oversleep: 'overslept', overtake: 'overtook', overthrow: 'overthrew', partake: 'partook',
  pay: 'paid', put: 'put', quit: 'quit', read: 'read', rebuild: 'rebuilt',
  redo: 'redid', remake: 'remade', repay: 'repaid', rethink: 'rethought', retell: 'retold',
  rewind: 'rewound', rewrite: 'rewrote', rid: 'rid', ride: 'rode', ring: 'rang',
  rise: 'rose', run: 'ran', say: 'said', see: 'saw', seek: 'sought',
  sell: 'sold', send: 'sent', set: 'set', shake: 'shook', shed: 'shed',
  shine: 'shone', shoot: 'shot', shrink: 'shrank', shut: 'shut', sing: 'sang',
  sink: 'sank', sit: 'sat', slay: 'slew', sleep: 'slept', slide: 'slid',
  sling: 'slung', slit: 'slit', smell: 'smelled', speak: 'spoke', speed: 'sped',
  spell: 'spelled', spend: 'spent', spill: 'spilled', spin: 'spun', spit: 'spat',
  split: 'split', spoil: 'spoiled', spread: 'spread', spring: 'sprang', stand: 'stood',
  steal: 'stole', stick: 'stuck', sting: 'stung', stink: 'stank', stride: 'strode',
  strike: 'struck', string: 'strung', strive: 'strove', sublet: 'sublet', swear: 'swore',
  sweep: 'swept', swim: 'swam', swing: 'swung', take: 'took', teach: 'taught',
  tear: 'tore', tell: 'told', think: 'thought', throw: 'threw', thrust: 'thrust',
  tread: 'trod', undergo: 'underwent', understand: 'understood', undertake: 'undertook', undo: 'undid',
  unwind: 'unwound', uphold: 'upheld', upset: 'upset', wake: 'woke', wear: 'wore',
  weave: 'wove', weep: 'wept', wet: 'wet', win: 'won', wind: 'wound',
  withdraw: 'withdrew', withhold: 'withheld', withstand: 'withstood', wring: 'wrung', write: 'wrote',
  forego: 'forewent', mistype: 'mistyped', proofread: 'proofread', inlay: 'inlaid', outbid: 'outbid',
  outsell: 'outsold', offset: 'offset', overpay: 'overpaid', overfeed: 'overfed', reset: 'reset',
  resell: 'resold', resit: 'resat', retake: 'retook', telecast: 'telecast', typeset: 'typeset',
  unbind: 'unbound', underpay: 'underpaid', undersell: 'undersold', unfreeze: 'unfroze', upend: 'upended',
};
// "upend" and "mistype" are regular; keep them out of the irregular set.
delete IRREGULAR.upend;
delete IRREGULAR.mistype;

/** Multi-syllable verbs stressed on the last syllable: final consonant doubles. */
const DOUBLE_MULTI = new Set<string>([
  'abhor', 'abet', 'acquit', 'admit', 'allot', 'annul', 'append', 'barrel', 'befit', 'commit',
  'compel', 'concur', 'confer', 'control', 'debar', 'defer', 'demur', 'deter', 'dispel', 'embed',
  'emit', 'enrol', 'enthral', 'equip', 'excel', 'expel', 'extol', 'format', 'handicap', 'impel',
  'incur', 'infer', 'inter', 'kidnap', 'occur', 'omit', 'outwit', 'overlap', 'patrol', 'permit',
  'prefer', 'program', 'propel', 'rebel', 'recur', 'refer', 'regret', 'remit', 'repel', 'submit',
  'transfer', 'transmit', 'unpin', 'unplug', 'unwrap', 'unzip', 'upset', 'compel', 'distil',
  'instil', 'fulfil', 'befog', 'begin', 'forget', 'forbid', 'bedim', 'decontrol', 'unclog',
  'unblock', 'catnap', 'backflip', 'sidestep', 'outstrip', 'zigzag', 'humbug', 'hiccup',
  'nonplus', 'outfit', 'refit', 'retrofit', 'readmit', 'recommit', 'resubmit', 'gossip',
]);
// Words in the set above that actually do NOT double (kept out explicitly).
for (const w of ['append', 'barrel', 'unblock', 'gossip', 'hiccup']) DOUBLE_MULTI.delete(w);

/** Multi-syllable verbs that are explicitly NOT doubled (first-syllable stress). */
const NO_DOUBLE_MULTI = new Set<string>([
  'answer', 'open', 'visit', 'listen', 'happen', 'offer', 'enter', 'order', 'suffer', 'differ',
  'wonder', 'gather', 'deliver', 'remember', 'consider', 'discover', 'cover', 'recover', 'bother',
  'limit', 'edit', 'credit', 'exhibit', 'inhabit', 'inherit', 'prohibit', 'profit', 'benefit',
  'budget', 'target', 'market', 'develop', 'envelop', 'gallop', 'gossip', 'hiccup', 'worship',
  'travel', 'cancel', 'label', 'model', 'signal', 'quarrel', 'fuel', 'level', 'marvel', 'dial',
  'total', 'channel', 'tunnel', 'shovel', 'equal', 'pedal', 'panel', 'rival', 'label', 'counsel',
  'murmur', 'whisper', 'water', 'flower', 'power', 'shower', 'lower', 'wander', 'render', 'surrender',
  'gallop', 'summon', 'reckon', 'beckon', 'fasten', 'soften', 'happen', 'threaten', 'widen', 'darken',
  'sharpen', 'lessen', 'harden', 'deepen', 'frighten', 'lighten', 'listen', 'chasten', 'awaken',
  'abandon', 'pardon', 'question', 'mention', 'fashion', 'cushion', 'audit', 'orbit', 'vomit',
  'blossom', 'ransom', 'button', 'reason', 'season', 'poison', 'imprison', 'quiver', 'shiver',
  'hover', 'sever', 'utter', 'mutter', 'stutter', 'flutter', 'clatter', 'chatter', 'scatter',
  'shatter', 'batter', 'flatter', 'matter', 'alter', 'filter', 'shelter', 'falter', 'master',
  'plaster', 'foster', 'bolster', 'pilot', 'riot', 'pivot', 'ballot', 'blanket', 'bucket',
  'carpet', 'interpret', 'covet', 'rivet', 'ferret', 'herald', 'kidnap', 'gamble', 'iron',
]);
NO_DOUBLE_MULTI.delete('kidnap');
NO_DOUBLE_MULTI.delete('gamble');

/** Verbs ending in -c that take -cked. */
const C_TO_CK = new Set<string>(['panic', 'picnic', 'mimic', 'traffic', 'frolic', 'politic', 'bivouac']);

const isVowel = (c: string | undefined): boolean => c !== undefined && 'aeiou'.includes(c);

function countSyllables(w: string): number {
  // vowel groups; 'y' is a vowel when not word-initial; silent final 'e'
  let s = w.replace(/^y/, '#');
  s = s.replace(/qu/g, 'qw');
  const groups = s.match(/[aeiouy]+/g) ?? [];
  let n = groups.length;
  if (/[^aeiouy]e$/.test(s) && !/[^aeiouy]le$/.test(s) && n > 1) n--;
  return Math.max(1, n);
}

/** Ends consonant-vowel-consonant with a single vowel letter (w, x, y never double). */
function endsCVC(w: string): boolean {
  const s = w.replace(/qu/g, 'qw');
  const n = s.length;
  if (n < 2) return false;
  const last = s[n - 1];
  const v = s[n - 2];
  const before = s[n - 3];
  if (isVowel(last) || 'wxy'.includes(last)) return false;
  if (!isVowel(v)) return false;
  if (before !== undefined && (isVowel(before) || before === 'y')) return false;
  return true;
}

function regularPast(w: string): string {
  if (C_TO_CK.has(w)) return w + 'ked';
  if (w.endsWith('e')) return w + 'd'; // like → liked, agree → agreed, die → died
  if (w.endsWith('y')) {
    const prev = w[w.length - 2];
    return prev !== undefined && !isVowel(prev) ? w.slice(0, -1) + 'ied' : w + 'ed';
  }
  if (endsCVC(w)) {
    const syl = countSyllables(w);
    const dbl = syl === 1 ? true : DOUBLE_MULTI.has(w) && !NO_DOUBLE_MULTI.has(w);
    if (dbl) return w + w[w.length - 1] + 'ed';
  }
  return w + 'ed';
}

/** Reads "verb →" (also "verb ->", "to verb", trailing punctuation). */
function readVerb(prompt: string): string | null {
  let s = prompt
    .replace(/→|->|=>|⟶|:\s*$/g, ' ')
    .replace(/[   ]/g, ' ')
    .trim()
    .toLowerCase();
  s = s.replace(/^to\s+/, '').replace(/[?.!]+$/, '').trim();
  if (!/^[a-z]+$/.test(s)) return null;
  return s;
}

function pastSimple(prompt: string): string | null {
  const v = readVerb(prompt);
  if (!v) return null;
  return IRREGULAR[v] ?? regularPast(v);
}

function irregularPast(prompt: string): string | null {
  const v = readVerb(prompt);
  if (!v) return null;
  // Unknown verbs in the irregular skill: don't guess a regular form.
  return IRREGULAR[v] ?? null;
}

// ------------------------------------------------------------ percentages

const NUM_RE = '(-?\\d+(?:[.,]\\d+)?(?:\\/\\d+)?)';

/** "20 % of 150", "Increase 80 by 25 %", "Decrease 60 by 10 %". */
function percentChange(prompt: string): string | null {
  const s = prompt
    .replace(/[−–—]/g, '-')
    .replace(/[   ]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*[=?.]+\s*$/, '')
    .trim()
    .toLowerCase()
    .replace(/^(?:find|work out|calculate|what is)\s+/, '');
  let m = new RegExp(`^${NUM_RE} ?% of ${NUM_RE}$`).exec(s);
  if (m) {
    const p = parseQuantity(m[1]);
    const n = parseQuantity(m[2]);
    if (!p || !n) return null;
    return fmt(div(mul(p, n), q(100n)));
  }
  m = new RegExp(`^(increase|decrease|reduce) ${NUM_RE} by ${NUM_RE} ?%$`).exec(s);
  if (m) {
    const n = parseQuantity(m[2]);
    const p = parseQuantity(m[3]);
    if (!n || !p) return null;
    const factor = m[1] === 'increase' ? add(ONE, div(p, q(100n))) : sub(ONE, div(p, q(100n)));
    return fmt(mul(n, factor));
  }
  return null;
}

// ------------------------------------------------------- volume, time, mass

/** Volume unit → cubic metres. Litres: L = dm³, mL = cm³. */
function volumeFactor(u: string): Q | null {
  const t = u.replace(/\s+/g, '').replace(/\.$/, '');
  const lit = /^(m|c|d|h)?(?:l|L|ℓ|litres?|liters?)$/.exec(t);
  if (lit) {
    const pre: Record<string, number> = { m: -3, c: -2, d: -1, h: 2 };
    const e = lit[1] ? pre[lit[1]] : 0;
    return mul(q(1n, 1000n), pow10(e));
  }
  const pu = parseMetricPowerUnit(t);
  if (!pu || pu.dim !== 3) return null;
  return pow10(3 * pu.exp);
}

function convertVolume(prompt: string): string | null {
  const c = splitConversion(prompt);
  if (!c) return null;
  const f = volumeFactor(c.from);
  const t = volumeFactor(c.to);
  if (!f || !t) return null;
  return fmt(div(mul(c.value, f), t));
}

/** Time unit → seconds. */
function timeFactor(u: string): Q | null {
  const t = u.replace(/\s+/g, '').replace(/\.$/, '').toLowerCase();
  const table: Record<string, bigint> = {
    s: 1n, sec: 1n, secs: 1n, second: 1n, seconds: 1n,
    min: 60n, mins: 60n, minute: 60n, minutes: 60n,
    h: 3600n, hr: 3600n, hrs: 3600n, hour: 3600n, hours: 3600n,
    d: 86400n, day: 86400n, days: 86400n,
  };
  const v = table[t];
  return v === undefined ? null : q(v);
}

function convertTime(prompt: string): string | null {
  const c = splitConversion(prompt);
  if (!c) return null;
  const f = timeFactor(c.from);
  const t = timeFactor(c.to);
  if (!f || !t) return null;
  return fmt(div(mul(c.value, f), t));
}

/** Mass unit → kilograms. */
function massFactor(u: string): Q | null {
  const t = u.replace(/\s+/g, '');
  const table: Record<string, Q> = {
    mg: q(1n, 1000000n), g: q(1n, 1000n), kg: ONE, t: q(1000n),
  };
  return table[t] ?? null;
}

/** "g/cm³" → kg per m³. */
function densityFactor(u: string): Q | null {
  const parts = u.replace(/\s+/g, '').split('/');
  if (parts.length !== 2) return null;
  const m = massFactor(parts[0]);
  const v = volumeFactor(parts[1]);
  if (!m || !v) return null;
  return div(m, v);
}

/** "m = 500 g, V = 100 cm³ → d = ? g/cm³" (also find m, find V). */
function solveDensity(prompt: string): string | null {
  const s = prompt
    .replace(/[   ]/g, ' ')
    .replace(/ρ/g, 'd');
  const halves = s.split(/→|->|⟶|;\s*(?=[a-zA-Zρ]\s*=\s*\?)/);
  if (halves.length !== 2) return null;
  const known: Record<string, Q> = {};
  for (const part of halves[0].split(/[,;]\s+|\s+and\s+/)) {
    const m = /^\s*([mVvd])\s*=\s*(\d+(?:[.,]\d+)?(?:\/\d+)?)\s*(\S+)\s*$/.exec(part);
    if (!m) return null;
    const sym = m[1].toLowerCase();
    const val = parseQuantity(m[2]);
    if (!val) return null;
    const f = sym === 'm' ? massFactor(m[3]) : sym === 'v' ? volumeFactor(m[3]) : densityFactor(m[3]);
    if (!f) return null;
    known[sym] = mul(val, f);
  }
  const tm = /^\s*([mVvd])\s*=\s*\?\s*(\S+)\s*$/.exec(halves[1]);
  if (!tm) return null;
  const target = tm[1].toLowerCase();
  if (known[target]) return null;
  let si: Q;
  let f: Q | null;
  try {
    if (target === 'd' && known.m && known.v) {
      si = div(known.m, known.v);
      f = densityFactor(tm[2]);
    } else if (target === 'm' && known.d && known.v) {
      si = mul(known.d, known.v);
      f = massFactor(tm[2]);
    } else if (target === 'v' && known.m && known.d) {
      si = div(known.m, known.d);
      f = volumeFactor(tm[2]);
    } else return null;
  } catch {
    return null;
  }
  if (!f) return null;
  return fmt(div(si, f));
}

// ------------------------------------------------------ English: plurals

const IRREGULAR_PLURAL: Record<string, string> = {
  man: 'men', woman: 'women', child: 'children', foot: 'feet', tooth: 'teeth',
  goose: 'geese', mouse: 'mice', louse: 'lice', person: 'people', ox: 'oxen',
  die: 'dice', policeman: 'policemen', policewoman: 'policewomen', fireman: 'firemen',
  postman: 'postmen', businessman: 'businessmen', gentleman: 'gentlemen', snowman: 'snowmen',
  fisherman: 'fishermen', grandchild: 'grandchildren',
  cactus: 'cacti', fungus: 'fungi', nucleus: 'nuclei', radius: 'radii', stimulus: 'stimuli',
  crisis: 'crises', analysis: 'analyses', thesis: 'theses', basis: 'bases', oasis: 'oases',
  diagnosis: 'diagnoses', hypothesis: 'hypotheses', parenthesis: 'parentheses',
  phenomenon: 'phenomena', criterion: 'criteria', bacterium: 'bacteria', medium: 'media',
  curriculum: 'curricula', datum: 'data', appendix: 'appendices', index: 'indices',
  // f / fe → ves
  knife: 'knives', wife: 'wives', life: 'lives', leaf: 'leaves', loaf: 'loaves',
  half: 'halves', calf: 'calves', shelf: 'shelves', wolf: 'wolves', thief: 'thieves',
  sheaf: 'sheaves', elf: 'elves', self: 'selves', scarf: 'scarves', hoof: 'hooves',
  wharf: 'wharves', midwife: 'midwives', housewife: 'housewives',
  // -o + es
  potato: 'potatoes', tomato: 'tomatoes', hero: 'heroes', echo: 'echoes', veto: 'vetoes',
  torpedo: 'torpedoes', volcano: 'volcanoes', mosquito: 'mosquitoes', domino: 'dominoes',
  tornado: 'tornadoes', buffalo: 'buffaloes', embargo: 'embargoes', mango: 'mangoes',
  // -ch pronounced /k/
  stomach: 'stomachs', monarch: 'monarchs', epoch: 'epochs', patriarch: 'patriarchs',
  matriarch: 'matriarchs', eunuch: 'eunuchs', loch: 'lochs', czech: 'czechs',
  // single -s / -z doubling
  quiz: 'quizzes', fez: 'fezzes',
};

/** Same in singular and plural. */
const UNCHANGED_PLURAL = new Set<string>([
  'sheep', 'deer', 'fish', 'series', 'species', 'aircraft', 'spacecraft', 'hovercraft',
  'moose', 'salmon', 'trout', 'bison', 'swine', 'cod', 'shrimp', 'offspring', 'means',
  'headquarters', 'crossroads', 'news', 'information', 'advice', 'furniture', 'luggage',
  'equipment', 'rice', 'money', 'music', 'police', 'cattle', 'scissors', 'trousers',
  'glasses', 'jeans', 'pants', 'shorts', 'clothes', 'people', 'children', 'men', 'women',
]);

function pluralOf(w: string): string {
  if (UNCHANGED_PLURAL.has(w)) return w;
  const irr = IRREGULAR_PLURAL[w];
  if (irr) return irr;
  if (/(s|x|z|ch|sh)$/.test(w)) return w + 'es';
  if (w.endsWith('y')) {
    const prev = w[w.length - 2];
    return prev !== undefined && !isVowel(prev) ? w.slice(0, -1) + 'ies' : w + 's';
  }
  return w + 's'; // includes photo → photos, roof → roofs, chief → chiefs
}

function plural(prompt: string): string | null {
  const w = readVerb(prompt);
  return w ? pluralOf(w) : null;
}

// -------------------------------------------- English: third person singular

const IRREGULAR_THIRD: Record<string, string> = {
  be: 'is', have: 'has', do: 'does', go: 'goes', undo: 'undoes', redo: 'redoes',
  outdo: 'outdoes', overdo: 'overdoes', undergo: 'undergoes', forgo: 'forgoes',
  can: 'can', must: 'must', will: 'will', shall: 'shall', may: 'may', might: 'might',
  could: 'could', would: 'would', should: 'should',
  quiz: 'quizzes', whiz: 'whizzes',
};

function thirdOf(w: string): string {
  const irr = IRREGULAR_THIRD[w];
  if (irr) return irr;
  if (/(s|x|z|ch|sh)$/.test(w) || /[^aeiou]o$/.test(w)) return w + 'es'; // echo → echoes
  if (w.endsWith('y')) {
    const prev = w[w.length - 2];
    return prev !== undefined && !isVowel(prev) ? w.slice(0, -1) + 'ies' : w + 's';
  }
  return w + 's'; // includes moo → moos, boo → boos, taboo → taboos
}

function thirdPerson(prompt: string): string | null {
  const w = readVerb(prompt);
  return w ? thirdOf(w) : null;
}

// ------------------------------------------------- English: comparatives

const IRREGULAR_COMPARATIVE: Record<string, string> = {
  good: 'better', well: 'better', bad: 'worse', ill: 'worse', far: 'farther',
  little: 'less', much: 'more', many: 'more',
  // monosyllables ending in y that keep the y
  shy: 'shyer', sly: 'slyer', spry: 'spryer', coy: 'coyer', grey: 'greyer', gray: 'grayer',
  // two-syllable adjectives that commonly take -er
  clever: 'cleverer', narrow: 'narrower', shallow: 'shallower', quiet: 'quieter',
  simple: 'simpler', gentle: 'gentler', humble: 'humbler', noble: 'nobler', subtle: 'subtler',
  able: 'abler', mellow: 'mellower',
  // un- + -y
  unhappy: 'unhappier', untidy: 'untidier', unlucky: 'unluckier', unhealthy: 'unhealthier',
  unfriendly: 'unfriendlier',
};

/** Short adjectives that nevertheless take "more". */
const MORE_SHORT = new Set<string>([
  'fun', 'real', 'right', 'wrong', 'just', 'bored', 'scared', 'pleased', 'tired',
  'worn', 'lost', 'spoilt', 'shocked', 'stressed', 'prized', 'loved',
]);

function comparativeOf(w: string): string {
  const irr = IRREGULAR_COMPARATIVE[w];
  if (irr) return irr;
  if (MORE_SHORT.has(w) || /(ed|ing|ful|less|ous|ive|ish|ic|al|ent|ant|ible|able)$/.test(w) && countSyllables(w) > 1) {
    return 'more ' + w;
  }
  // One-syllable participle adjectives (bored, scared, pleased): the part before
  // "-ed" must itself be a verb stem with a vowel. Plain adjectives like red,
  // wed or bred have no vowel before "-ed" and are compared normally.
  if (/ed$/.test(w) && countSyllables(w) === 1 && !/eed$/.test(w) && /[aeiouy]/.test(w.slice(0, -2))) {
    return 'more ' + w;
  }
  const syl = countSyllables(w);
  if (syl === 1) {
    if (w.endsWith('e')) return w + 'r'; // wide → wider, free → freer
    if (w.endsWith('y')) {
      const prev = w[w.length - 2];
      return prev !== undefined && !isVowel(prev) ? w.slice(0, -1) + 'ier' : w + 'er'; // dry → drier
    }
    if (endsCVC(w)) return w + w[w.length - 1] + 'er'; // hot → hotter
    return w + 'er';
  }
  if (syl === 2 && /[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ier'; // happy → happier
  return 'more ' + w;
}

function comparative(prompt: string): string | null {
  const w = readVerb(prompt);
  return w ? comparativeOf(w) : null;
}

// ------------------------------------------------------ primary arithmetic

/** "Round 385 to the nearest 10" → 390. Halves round up (towards +∞). */
function roundWhole(prompt: string): string | null {
  const s = prompt
    .replace(/[−–—]/g, '-')
    .replace(/[   ]/g, ' ')
    .replace(/(\d)[ ,](?=\d{3}\b)/g, '$1') // thousands separators: 3 951 / 3,951
    .replace(/\s+/g, ' ')
    .replace(/[.?]+$/, '')
    .trim()
    .toLowerCase();
  const m = /^round (-?\d+(?:\.\d+)?) to the nearest (\d+|ten|hundred|thousand)$/.exec(s);
  if (!m) return null;
  const words: Record<string, string> = { ten: '10', hundred: '100', thousand: '1000' };
  const x = parseQuantity(m[1]);
  const step = parseQuantity(words[m[2]] ?? m[2]);
  if (!x || !step || isZero(step)) return null;
  // floor(x/step + 1/2) · step
  const t = add(div(x, step), q(1n, 2n));
  let fl = t.n / t.d;
  if (t.n < 0n && t.n % t.d !== 0n) fl -= 1n;
  return fmt(mul(q(fl), step));
}

/** "3.7 ○ 3.46" or "3/5 ○ 2/7" → the bigger of the two (either one on a tie). */
function biggerOfTwo(prompt: string): string | null {
  const parts = prompt.split(/\s*[○◯⚪◦○□_?]+\s*|\s+(?:or|vs\.?)\s+/).filter((p) => p.trim() !== '');
  if (parts.length !== 2) return null;
  const vals: Q[] = [];
  for (const p of parts) {
    const toks = tokenize(normaliseMath(p).trim(), false);
    if (!toks) return null;
    const v = parseExpr(toks);
    if (!v || !isConst(v)) return null;
    vals.push(v.b);
  }
  const d = sub(vals[0], vals[1]);
  return fmt(d.n >= 0n ? vals[0] : vals[1]);
}

/** "Perimeter: 3 cm by 11 cm" / "Area: 5 m by 3 m" → the number only. */
function rectMeasure(prompt: string): string | null {
  const s = prompt.replace(/[   ]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const m = /^(perimeter|area)\s*:?\s*(\d+(?:[.,]\d+)?)\s*([a-z]*)\s*(?:by|×|x|\*)\s*(\d+(?:[.,]\d+)?)\s*([a-z]*)\.?$/.exec(s);
  if (!m) return null;
  const u1 = m[3];
  const u2 = m[5];
  if (u1 !== u2 && u1 !== '' && u2 !== '') return null; // mixed units: refuse
  const a = parseQuantity(m[2]);
  const b = parseQuantity(m[4]);
  if (!a || !b) return null;
  return fmt(m[1] === 'area' ? mul(a, b) : mul(q(2n), add(a, b)));
}

// ---------------------------------------------------------------- export

/** skill id → the right answer for an exercise, worked out from its prompt text alone. Returns null when the prompt cannot be read. */
export const oracle: Record<string, (prompt: string) => string | null> = {
  'frac-add': evalArithmetic,
  'order-ops': evalArithmetic,
  'neg-sq': evalArithmetic,
  'pow-basic': evalArithmetic,
  'int-sub-neg': evalArithmetic,
  'int-mult': evalArithmetic,
  'linear-eq': solveLinear,
  'area-units': convertArea,
  'speed-units': convertSpeed,
  'eng-irregular-past': irregularPast,
  'eng-doubling': pastSimple,
  'eng-y-past': pastSimple,
  'frac-sub': evalArithmetic,
  'frac-mult': evalArithmetic,
  'frac-div': evalArithmetic,
  'dec-mult': evalArithmetic,
  'pow-product': evalArithmetic,
  'eq-brackets': solveLinear,
  'eq-both-sides': solveLinear,
  'percent-change': percentChange,
  'volume-units': convertVolume,
  'time-units': convertTime,
  density: solveDensity,
  'eng-plural': plural,
  'eng-third-person': thirdPerson,
  'eng-comparative': comparative,
  'add-carry': evalArithmetic,
  'sub-borrow': evalArithmetic,
  'mult-carry': evalArithmetic,
  'round-whole': roundWhole,
  'dec-compare': biggerOfTwo,
  'dec-add': evalArithmetic,
  'frac-compare': biggerOfTwo,
  'rect-measure': rectMeasure,
};

/** Exposed for testing the spelling rules directly. */
export const _internals = { regularPast, IRREGULAR };
