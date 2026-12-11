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

/** Exact integer k-th root of n ≥ 0, or null if n is not a perfect k-th power. */
function exactRoot(n: bigint, k: bigint): bigint | null {
  if (n < 0n) return null;
  let lo = 0n;
  let hi = 1n;
  while (hi ** k <= n) hi *= 2n;
  while (lo < hi) {
    const mid = (lo + hi + 1n) / 2n;
    if (mid ** k <= n) lo = mid;
    else hi = mid - 1n;
  }
  return lo ** k === n ? lo : null;
}

/** base^(p/q) exactly; throws when the result is irrational or undefined. */
function powRational(base: Q, exp: Q): Q {
  if (exp.d === 1n) return powQ(base, exp);
  if (exp.d > 64n) throw new Error('root too deep');
  const k = exp.d;
  const negBase = base.n < 0n;
  if (negBase && k % 2n === 0n) throw new Error('even root of negative');
  const rn = exactRoot(bAbs(base.n), k);
  const rd = exactRoot(base.d, k);
  if (rn === null || rd === null) throw new Error('irrational');
  return powQ(q(negBase ? -rn : rn, rd), q(exp.n));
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
function parseExpr(toks: Tok[], allowRoots = false): Lin | null {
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
      return lin(allowRoots ? powRational(base.b, e.b) : powQ(base.b, e.b));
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
function evalArithmetic(prompt: string, allowRoots = false): string | null {
  let s = normaliseMath(prompt).trim();
  s = s.replace(/=\s*\??\s*$/, '').trim();
  if (s.includes('=')) return null;
  const toks = tokenize(s, false);
  if (!toks) return null;
  const v = parseExpr(toks, allowRoots);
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

// ------------------------------------------------- upper secondary: maths

/** "3⁻³", "(1/4)⁻²", "25^(1/2)": integer and unit-fraction exponents. */
function expNegative(prompt: string): string | null {
  return evalArithmetic(prompt, true);
}

const SUBSCRIPTS: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
};

/** Exact rational log_b(a), or null when it is not a rational number. */
function logExact(b: Q, a: Q): Q | null {
  if (b.n <= 0n || a.n <= 0n || (b.n === b.d)) return null;
  // try integer exponents first, then p/q with small q
  for (let qd = 1n; qd <= 12n; qd++) {
    for (let pn = -200n; pn <= 200n; pn++) {
      if (gcd(pn, qd) !== 1n && !(pn === 0n && qd === 1n)) continue;
      try {
        const v = powRational(b, q(pn, qd));
        if (v.n === a.n && v.d === a.d) return q(pn, qd);
      } catch {
        // irrational power: skip
      }
    }
  }
  return null;
}

/** "log₃ 27", "log₁₀ (10 × 100)", "log₂ (1/32)"; plain "log 100" is base 10. */
function logBasic(prompt: string): string | null {
  const s = prompt
    .replace(/[₀-₉]+/g, (run) => '_' + [...run].map((c) => SUBSCRIPTS[c]).join(''))
    .trim();
  const m = /^log(?:_(\d+))?\s*(.+?)\s*(?:=\s*\??\s*)?$/i.exec(s);
  if (!m) return null;
  const base = q(BigInt(m[1] ?? '10'));
  const argStr = evalArithmetic(m[2]);
  if (argStr === null) return null;
  const arg = parseQuantity(argStr.replace(/^-/, '')) ;
  if (!arg || argStr.startsWith('-')) return null;
  const r = logExact(base, arg);
  return r ? fmt(r) : null;
}

/** Polynomial in x: coefficient by degree. */
type Poly = Q[];

function pTrim(p: Poly): Poly {
  const r = p.slice();
  while (r.length > 0 && isZero(r[r.length - 1])) r.pop();
  return r;
}
function pAdd(a: Poly, b: Poly, sign: 1 | -1 = 1): Poly {
  const r: Poly = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? ZERO;
    const y = b[i] ?? ZERO;
    r.push(sign === 1 ? add(x, y) : sub(x, y));
  }
  return pTrim(r);
}
function pMul(a: Poly, b: Poly): Poly {
  const r: Poly = [];
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) r[i + j] = add(r[i + j] ?? ZERO, mul(a[i], b[j]));
  for (let i = 0; i < r.length; i++) r[i] = r[i] ?? ZERO;
  return pTrim(r);
}
const pConst = (c: Q): Poly => pTrim([c]);
const pIsConst = (p: Poly): boolean => p.length <= 1;
const pConstVal = (p: Poly): Q => p[0] ?? ZERO;

/** Same grammar as parseExpr, but over polynomials in x. */
function parsePoly(toks: Tok[]): Poly | null {
  let p = 0;
  const peekOp = (): string | null => {
    const t = toks[p];
    return t && t.t === 'op' ? t.v : null;
  };
  function expr(): Poly {
    let left = term();
    for (;;) {
      const op = peekOp();
      if (op === '+' || op === '-') {
        p++;
        left = pAdd(left, term(), op === '+' ? 1 : -1);
      } else return left;
    }
  }
  function term(): Poly {
    let left = unary();
    for (;;) {
      const op = peekOp();
      if (op === '*') {
        p++;
        left = pMul(left, unary());
      } else if (op === '/') {
        p++;
        const r = unary();
        if (!pIsConst(r)) throw new Error('rational function');
        left = pMul(left, pConst(div(ONE, pConstVal(r))));
      } else return left;
    }
  }
  function unary(): Poly {
    const op = peekOp();
    if (op === '-') {
      p++;
      return pMul(pConst(q(-1n)), unary());
    }
    if (op === '+') {
      p++;
      return unary();
    }
    return power();
  }
  function power(): Poly {
    const base = primary();
    if (peekOp() === '^') {
      p++;
      const e = unary();
      if (!pIsConst(e)) throw new Error('x in exponent');
      const ev = pConstVal(e);
      if (pIsConst(base)) return pConst(powQ(pConstVal(base), ev));
      if (ev.d !== 1n || ev.n < 0n || ev.n > 50n) throw new Error('bad exponent');
      let r: Poly = [ONE];
      for (let i = 0n; i < ev.n; i++) r = pMul(r, base);
      return r;
    }
    return base;
  }
  function primary(): Poly {
    const t = toks[p];
    if (!t) throw new Error('unexpected end');
    if (t.t === 'num') {
      p++;
      return pConst(t.v);
    }
    if (t.t === 'x') {
      p++;
      return [ZERO, ONE];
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
    return p === toks.length ? v : null;
  } catch {
    return null;
  }
}

function polyOf(s: string): Poly | null {
  const toks = tokenize(normaliseMath(s).trim(), true);
  return toks ? parsePoly(toks) : null;
}

/** "(5x − 1)² = 25x² + ?x + 1" → the number hidden by "?" (an identity in x). */
function binomialSquare(prompt: string): string | null {
  const s = prompt.replace(/[？]/g, '?');
  const sides = s.split('=');
  if (sides.length !== 2) return null;
  const qSide = sides[0].includes('?') ? 0 : 1;
  if (!sides[qSide].includes('?') || sides[1 - qSide].includes('?')) return null;
  if ((sides[qSide].match(/\?/g) ?? []).length !== 1) return null;
  const known = polyOf(sides[1 - qSide]);
  const at0 = polyOf(sides[qSide].replace('?', '(0)'));
  const at1 = polyOf(sides[qSide].replace('?', '(1)'));
  if (!known || !at0 || !at1) return null;
  // side with ? is linear in ?: at0 + ?·(at1 − at0) = known for every power of x
  const slope = pAdd(at1, at0, -1);
  const rest = pAdd(known, at0, -1);
  let ans: Q | null = null;
  const n = Math.max(slope.length, rest.length);
  for (let i = 0; i < n; i++) {
    const a = slope[i] ?? ZERO;
    const b = rest[i] ?? ZERO;
    if (isZero(a)) {
      if (!isZero(b)) return null; // the identity cannot hold
      continue;
    }
    const v = div(b, a);
    if (ans && sub(ans, v).n !== 0n) return null;
    ans = v;
  }
  return ans ? fmt(ans) : null;
}

/** "0.0000628 = 6.28 × 10^?", "(4 × 10⁴) × (2 × 10⁴) = 8 × 10^?" → the exponent. */
function sciNotation(prompt: string): string | null {
  const s = normaliseMath(prompt).replace(/[？]/g, '?').trim();
  const sides = s.split('=');
  if (sides.length !== 2) return null;
  let left = sides[0];
  let right = sides[1];
  if (left.includes('?')) [left, right] = [right, left];
  const m = /^\s*(.*?)\s*\*\s*10\s*\^\s*\(?\s*\?\s*\)?\s*$/.exec(right);
  const m2 = m ? null : /^\s*10\s*\^\s*\(?\s*\?\s*\)?\s*$/.exec(right);
  if (!m && !m2) return null;
  const vStr = evalArithmetic(left);
  const aStr = m ? evalArithmetic(m[1]) : '1';
  if (vStr === null || aStr === null) return null;
  const v = parseQuantity(vStr);
  const a = parseQuantity(aStr);
  if (!v || !a || isZero(a) || isZero(v)) return null;
  const r = div(v, a);
  // r must be an exact power of ten
  if (r.n < 0n) return null;
  const isPow10 = (x: bigint): number | null => {
    let k = 0;
    while (x > 1n && x % 10n === 0n) {
      x /= 10n;
      k++;
    }
    return x === 1n ? k : null;
  };
  if (r.d === 1n) {
    const k = isPow10(r.n);
    return k === null ? null : String(k);
  }
  if (r.n === 1n) {
    const k = isPow10(r.d);
    return k === null ? null : String(-k);
  }
  return null;
}

/** "f(x) = 5x² + 3, f′(3) = ?" → f′(3). */
function derivativeAt(prompt: string): string | null {
  const s = prompt.replace(/[   ]/g, ' ').trim();
  const m = /^\s*([a-z])\s*\(\s*x\s*\)\s*=\s*(.+?)\s*[,;]\s*([a-z])\s*(?:′|'|’|ʹ)\s*\(\s*(.+?)\s*\)\s*=\s*\??\s*$/.exec(s);
  if (!m || m[1] !== m[3]) return null;
  const f = polyOf(m[2]);
  const ptStr = evalArithmetic(m[4]);
  if (!f || ptStr === null) return null;
  const x0 = parseQuantity(ptStr);
  if (!x0) return null;
  let r = ZERO;
  for (let i = f.length - 1; i >= 1; i--) r = add(mul(r, x0), mul(f[i], q(BigInt(i))));
  return fmt(r);
}

/** Mass unit → grams. */
function gramFactor(u: string): Q | null {
  const t: Record<string, Q> = { mg: q(1n, 1000n), g: ONE, kg: q(1000n) };
  return t[u] ?? null;
}
/** Amount unit → moles. */
function molFactor(u: string): Q | null {
  const t: Record<string, Q> = { mol: ONE, mmol: q(1n, 1000n), kmol: q(1000n) };
  return t[u] ?? null;
}
/** Molar mass unit → g/mol. */
function molarFactor(u: string): Q | null {
  const parts = u.split('/');
  if (parts.length !== 2) return null;
  const g = gramFactor(parts[0]);
  const n = molFactor(parts[1]);
  return g && n ? div(g, n) : null;
}

/** "m = 160 g, n = 4 mol → M = ? g/mol" (n = m ÷ M and rearrangements). */
function moleCalc(prompt: string): string | null {
  const s = prompt.replace(/[   ]/g, ' ');
  const halves = s.split(/→|->|⟶/);
  if (halves.length !== 2) return null;
  const known: Record<string, Q> = {};
  const factorFor = (sym: string, u: string): Q | null =>
    sym === 'm' ? gramFactor(u) : sym === 'n' ? molFactor(u) : molarFactor(u);
  for (const part of halves[0].split(/[,;]\s+|\s+and\s+/)) {
    const m = /^\s*([mnM])\s*=\s*(\d+(?:[.,]\d+)?(?:\/\d+)?)\s*(\S+)\s*$/.exec(part);
    if (!m) return null;
    const val = parseQuantity(m[2]);
    const f = factorFor(m[1], m[3]);
    if (!val || !f) return null;
    known[m[1]] = mul(val, f);
  }
  const tm = /^\s*([mnM])\s*=\s*\?\s*(\S+)\s*$/.exec(halves[1]);
  if (!tm || known[tm[1]]) return null;
  const f = factorFor(tm[1], tm[2]);
  if (!f) return null;
  const { m, n, M } = known;
  try {
    let v: Q;
    if (tm[1] === 'm' && n && M) v = mul(n, M);
    else if (tm[1] === 'n' && m && M) v = div(m, M);
    else if (tm[1] === 'M' && m && n) v = div(m, n);
    else return null;
    return fmt(div(v, f));
  } catch {
    return null;
  }
}

// ------------------------------------------- upper secondary: English verbs

/** Pulls the single verb in brackets after the gap: "___ (earn)" → "earn". */
function bracketVerb(prompt: string): string | null {
  const m = /\(\s*([A-Za-z]+)\s*\)/.exec(prompt);
  return m ? m[1].toLowerCase() : null;
}

/** "If I ___ (earn) more money, …" → past simple; be → were (subjunctive). */
function secondConditional(prompt: string): string | null {
  if (!/_{2,}|…/.test(prompt)) return null;
  const v = bracketVerb(prompt);
  if (!v) return null;
  if (v === 'be') return 'were';
  if (v === 'can') return 'could';
  if (v === 'will') return 'would';
  return IRREGULAR[v] ?? regularPast(v);
}

/** Should the final consonant double before -ed / -ing? (same rule as regularPast). */
function doublesFinal(w: string): boolean {
  if (!endsCVC(w)) return false;
  return countSyllables(w) === 1 ? true : DOUBLE_MULTI.has(w) && !NO_DOUBLE_MULTI.has(w);
}

function ingForm(w: string): string {
  if (w === 'be') return 'being';
  if (C_TO_CK.has(w)) return w + 'king';
  if (w.endsWith('ie')) return w.slice(0, -2) + 'ying'; // lie → lying
  if (/[^eoy]e$/.test(w)) return w.slice(0, -1) + 'ing'; // make → making, argue → arguing
  // see → seeing, dye → dyeing, hoe → hoeing, be handled above
  if (doublesFinal(w)) return w + w[w.length - 1] + 'ing';
  return w + 'ing';
}

/** Verbs followed by the -ing form. */
const ING_VERBS = [
  'enjoy', 'mind', 'avoid', 'finish', 'keep', 'practise', 'practice', 'suggest', 'consider',
  'imagine', 'miss', 'deny', 'admit', 'risk', 'dislike', 'delay', 'postpone', 'quit',
  'recommend', 'involve', 'mention', 'resist', 'tolerate', 'appreciate', 'fancy', 'detest',
  'loathe', 'justify', 'anticipate', 'discuss', 'celebrate', 'escape', 'resent', 'excuse',
  'forgive', 'risk', 'understand', 'report', 'recall', 'endure', 'entail',
];
/** Verbs followed by to + infinitive. */
const TO_VERBS = [
  'want', 'decide', 'promise', 'need', 'hope', 'plan', 'agree', 'refuse', 'offer', 'expect',
  'learn', 'manage', 'fail', 'afford', 'choose', 'seem', 'appear', 'pretend', 'threaten',
  'attempt', 'arrange', 'deserve', 'tend', 'intend', 'wish', 'ask', 'prepare', 'aim',
  'claim', 'hesitate', 'struggle', 'volunteer', 'demand', 'swear', 'vow', 'wait', 'happen',
  'would like', 'would love', 'would hate', 'would prefer', 'long', 'neglect', 'proceed',
  'resolve', 'strive', 'determine', 'opt', 'yearn', 'beg', 'guarantee', 'undertake',
  'encourage', 'allow', 'persuade', 'remind', 'warn', 'order', 'force', 'teach', 'invite',
  'tell', 'get', 'expect', 'urge', 'enable', 'permit', 'require', 'instruct', 'train',
];
/** Verbs where both patterns are standard (often with a change of meaning): no single answer. */
const AMBIGUOUS_VERBS = [
  'like', 'love', 'hate', 'prefer', 'start', 'begin', 'continue', 'try', 'remember',
  'forget', 'stop', 'regret', 'mean', 'help', 'dare', 'propose', 'bother', 'advise',
  'go', 'come', 'see', 'hear', 'watch', 'feel', 'spend',
];
const BARE_VERBS = ['let', 'make', 'had better', 'would rather'];
const MODALS = new Set(['can', 'could', 'should', 'must', 'will', 'would', 'may', 'might', 'shall']);

/** Adjectives / nouns followed by to + infinitive ("happy to help", "ready to go"). */
const TO_ADJECTIVES = new Set([
  'happy', 'glad', 'sad', 'easy', 'hard', 'difficult', 'ready', 'able', 'unable', 'likely',
  'unlikely', 'pleased', 'surprised', 'determined', 'eager', 'willing', 'unwilling',
  'delighted', 'lucky', 'impossible', 'possible', 'important', 'necessary', 'nice', 'kind',
  'enough', 'first', 'last', 'decision', 'chance', 'way', 'time', 'reluctant', 'keen',
  'anxious', 'free',
]);
/** Words directly before the gap that call for -ing. */
const ING_TRIGGERS = new Set([
  'in', 'of', 'at', 'for', 'on', 'without', 'before', 'after', 'by', 'from', 'with',
  'against', 'despite', 'besides', 'upon', 'into', 'through', 'worth', 'busy', 'up',
  'imagine', 'mind', 'about',
]);
/** "X to ___" where "to" is a preposition. */
const TO_PREPOSITION_BEFORE = new Set([
  'forward', 'used', 'object', 'objected', 'objects', 'addicted', 'committed', 'devoted',
  'accustomed', 'opposed', 'dedicated', 'key', 'contribute', 'contributed', 'confess',
  'confessed', 'admit', 'admitted', 'resort', 'resorted',
]);
const OBJECT_PRONOUNS = new Set(['me', 'you', 'him', 'her', 'us', 'them', 'it', 'someone', 'everyone']);

/** Maps every form of a listed verb (base, -s, past, -ing) back to its pattern. */
function buildPatternIndex(): Map<string, 'ing' | 'to' | 'amb' | 'bare'> {
  const idx = new Map<string, 'ing' | 'to' | 'amb' | 'bare'>();
  const put = (list: string[], kind: 'ing' | 'to' | 'amb' | 'bare'): void => {
    for (const phrase of list) {
      const words = phrase.split(' ');
      const head = words[words.length - 1];
      const prefix = words.slice(0, -1).join(' ');
      const forms = [head, thirdOf(head), IRREGULAR[head] ?? regularPast(head), ingForm(head)];
      for (const f of forms) {
        const key = prefix ? `${prefix} ${f}` : f;
        const prev = idx.get(key);
        if (prev && prev !== kind) idx.set(key, 'amb');
        else idx.set(key, kind);
      }
    }
  };
  put(ING_VERBS, 'ing');
  put(TO_VERBS, 'to');
  put(BARE_VERBS, 'bare');
  put(AMBIGUOUS_VERBS, 'amb');
  return idx;
}
let PATTERN_INDEX: Map<string, 'ing' | 'to' | 'amb' | 'bare'> | null = null;

/** "He keeps ___ (forget) his keys." → "forgetting"; "He promised ___ (call) me" → "to call". */
function verbPattern(prompt: string): string | null {
  const gap = /_{2,}|…/.exec(prompt);
  if (!gap) return null;
  const v = bracketVerb(prompt.slice(gap.index));
  if (!v) return null;
  PATTERN_INDEX ??= buildPatternIndex();
  const before = prompt
    .slice(0, gap.index)
    .replace(/[’‘`´]/g, "'")
    .toLowerCase()
    .replace(/'d\b/g, ' would')
    .replace(/n't\b/g, ' not')
    .replace(/'(m|re|s|ve|ll)\b/g, ' $1')
    .replace(/[^a-z' ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w !== '');
  if (before.length === 0) return null;
  const ing = ingForm(v);
  const to = 'to ' + v;
  let i = before.length - 1;
  const last = before[i];
  if (last === 'to') {
    const prev = before[i - 1];
    return prev !== undefined && TO_PREPOSITION_BEFORE.has(prev) ? ing : v;
  }
  if (ING_TRIGGERS.has(last)) return ing;
  if (MODALS.has(last)) return v;
  if (last === 'too' || TO_ADJECTIVES.has(last)) return to;
  // skip one object pronoun: "asked him ___", "let me ___"
  if (OBJECT_PRONOUNS.has(last) && i > 0) i--;
  const w = before[i];
  const two = i > 0 ? `${before[i - 1]} ${w}` : '';
  const kind = (two && PATTERN_INDEX.get(two)) || PATTERN_INDEX.get(w);
  if (kind === 'ing') return ing;
  if (kind === 'to') return to;
  if (kind === 'bare') return v;
  return null; // ambiguous or unknown governing word: don't guess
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
  'exp-negative': expNegative,
  'log-basic': logBasic,
  'binomial-square': binomialSquare,
  'sci-notation': sciNotation,
  'derivative-power': derivativeAt,
  'mole-calc': moleCalc,
  'eng-second-conditional': secondConditional,
  'eng-verb-patterns': verbPattern,
};

/** Exposed for testing the spelling rules directly. */
export const _internals = { regularPast, IRREGULAR };

/** Exact-arithmetic and parsing helpers, shared with the blind mistake set (blind-bugs.ts). */
export type Rational = Q;
export const _lib = {
  q, add, sub, mul, div, neg, fmt, gcd, pow10, powQ,
  parseQuantity, normaliseMath, splitConversion, evalArithmetic, polyOf,
  readVerb, bracketVerb, regularPast, thirdOf, comparativeOf, IRREGULAR,
};
