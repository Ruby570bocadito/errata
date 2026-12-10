import { CORRECT, Diagnoser, UNKNOWN } from '../src/engine/diagnoser';
import { parseAnswer } from '../src/engine/answers';
import { makeRng, pick } from '../src/engine/rng';
import type { Family, Problem, Rule } from '../src/engine/types';
import { familyById, ruleById } from '../src/packs/index';
import { AGES, FAMILY, INSTRUCTION, RULE } from './es';
import {
  QUIZ, ROLE_FAMILIES, encodeSession, quizStats, replayQuiz, replayRole,
  type QuizSession, type RoleItem, type RoleSession, type Session,
} from './replay';

const STORE = 'errata-gate-v1';
const ROLE_ROUNDS = 5;
const ROLE_QUESTIONS = 4;

const app = document.getElementById('app')!;
const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
let age = AGES[0];

// ---------- storage: only on this device ----------

function loadSessions(): Session[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveSession(session: Session): void {
  try {
    localStorage.setItem(STORE, JSON.stringify([...loadSessions(), session]));
  } catch {
    // Private windows may refuse storage; the code on screen still carries the answers.
  }
}

function copy(text: string, button: HTMLButtonElement): void {
  const done = () => { button.textContent = 'Copiado ✓'; };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => fallback());
  else fallback();
  function fallback() {
    const area = document.querySelector<HTMLTextAreaElement>('textarea');
    area?.select();
    try { document.execCommand('copy'); done(); } catch { button.textContent = 'Selecciona el texto y cópialo'; }
  }
}

// ---------- screens ----------

function home(): void {
  app.innerHTML = `
    <h1>Prueba de Erra</h1>
    <p>Erra intenta adivinar tus fallos <strong>antes</strong> de que los cometas. Son 16 preguntas cortas, unos 4 minutos.</p>
    <p>Contesta como lo harías en clase: sin calculadora y sin mirar nada. Si te equivocas, mejor, de eso va.</p>
    <p class="small">Es anónimo. No se pide tu nombre y las respuestas se quedan en este dispositivo.</p>
    <label class="field">Tu edad (opcional)
      <select id="age">${AGES.map((a) => `<option${a === age ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>
    </label>
    <button class="btn primary" id="start">Empezar</button>
    <button class="btn" id="role">Reto: sigue una regla falsa</button>
    <button class="link" id="report">Informe (para Rafa)</button>`;
  const select = document.querySelector<HTMLSelectElement>('#age')!;
  select.onchange = () => { age = select.value; };
  document.getElementById('start')!.onclick = () => quiz([]);
  document.getElementById('role')!.onclick = () => roleIntro();
  document.getElementById('report')!.onclick = () => report();
}

/** One question. Calls back with what was typed; empty string means "I don't know". */
function ask(options: { header: string; top?: string; family: Family; problem: Problem; onAnswer: (raw: string) => void }): void {
  const { family, problem } = options;
  const numeric = family.answerKind === 'number';
  app.innerHTML = `
    <p class="small">${esc(options.header)}</p>
    ${options.top ?? ''}
    <p class="instruction">${esc(INSTRUCTION[family.id] ?? '')}</p>
    <p class="prompt">${esc(problem.prompt)}</p>
    <form id="form" autocomplete="off">
      <input id="answer" type="text" inputmode="text" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Tu respuesta" placeholder="Tu respuesta">
      ${numeric ? '<div class="keys"><button type="button" data-k="/">/</button><button type="button" data-k="-">−</button><button type="button" data-k=",">,</button></div>' : ''}
      <p class="error" id="error" role="alert"></p>
      <button class="btn primary" type="submit">Siguiente</button>
      <button class="link" type="button" id="skip">No lo sé</button>
    </form>`;
  const input = document.querySelector<HTMLInputElement>('#answer')!;
  input.focus();
  document.querySelectorAll<HTMLButtonElement>('.keys button').forEach((key) => {
    key.onclick = () => { input.value += key.dataset.k; input.focus(); };
  });
  document.querySelector<HTMLFormElement>('#form')!.onsubmit = (event) => {
    event.preventDefault();
    const raw = input.value.trim();
    if (!raw) { document.getElementById('error')!.textContent = 'Escribe una respuesta, o pulsa «No lo sé».'; return; }
    if (parseAnswer(raw, family.answerKind).length === 0) {
      document.getElementById('error')!.textContent = 'No entiendo ese número. Ejemplos: 7, −3, 5/4, 0,25';
      return;
    }
    options.onAnswer(raw);
  };
  document.getElementById('skip')!.onclick = () => options.onAnswer('');
}

function quiz(answers: string[]): void {
  if (answers.length === QUIZ.length) return quizEnd(answers);
  const problem = QUIZ[answers.length];
  ask({
    header: `Pregunta ${answers.length + 1} de ${QUIZ.length}`,
    family: familyById(problem.family),
    problem,
    onAnswer: (raw) => quiz([...answers, raw]),
  });
}

function quizEnd(answers: string[]): void {
  const session: QuizSession = { v: 1, t: 'quiz', age, a: answers };
  saveSession(session);
  const rows = replayQuiz(answers);
  const stats = quizStats(rows);
  const code = encodeSession(session);

  const headline = stats.wrong === 0
    ? 'No has fallado ninguna. Erra no tenía nada que adivinar.'
    : `Erra había sellado <strong>${stats.exact} de tus ${stats.wrong} fallos</strong>, con la respuesta exacta.`;
  const sealedCell = (row: (typeof rows)[number]): string => {
    if (row.prediction.kind === 'unsure') return '<span class="muted">no estaba segura</span>';
    if (row.prediction.kind === 'correct') return row.isRight ? 'que acertabas ✓' : 'que acertabas';
    const hit = row.prediction.answer.key === row.key;
    return `<span class="${hit ? 'hit' : ''}">${esc(row.prediction.answer.show)}${hit ? ' ✓' : ''}</span>`;
  };

  app.innerHTML = `
    <h1>Hecho. Gracias.</h1>
    <p class="big">${headline}</p>
    <h2>Envía este código a Rafa</h2>
    <textarea readonly rows="4">${esc(code)}</textarea>
    <button class="btn primary" id="copy">Copiar código</button>
    <h2>Pregunta a pregunta</h2>
    <div class="scroll"><table>
      <tr><th>Pregunta</th><th>Tú</th><th>Correcta</th><th>Erra selló</th></tr>
      ${rows.map((row) => `<tr class="${row.isRight ? '' : 'wrong'}">
        <td>${esc(row.problem.prompt)}</td>
        <td>${row.skipped ? '<span class="muted">no lo sé</span>' : esc(row.raw)}</td>
        <td>${esc(row.right.show)}</td>
        <td>${sealedCell(row)}</td></tr>`).join('')}
    </table></div>
    <p class="small">Erra sella su predicción antes de ver tu respuesta. En la primera pregunta de cada tipo aún no sabe nada de ti.</p>
    <button class="btn" id="again">Que la haga otra persona</button>`;
  const copyButton = document.querySelector<HTMLButtonElement>('#copy')!;
  copyButton.onclick = () => copy(code, copyButton);
  document.getElementById('again')!.onclick = () => home();
}

// ---------- challenge: follow a false rule on purpose ----------

interface RoleState {
  round: number;
  families: string[];
  results: Array<{ family: string; rule: string; identified: boolean; guess: string }>;
}

function roleIntro(): void {
  app.innerHTML = `
    <h1>Reto: engaña a Erra</h1>
    <p>Te doy una <strong>regla falsa</strong>. Contesta ${ROLE_QUESTIONS} preguntas siguiéndola, como si de verdad calcularas así.</p>
    <p>Erra no sabe qué regla te ha tocado. Al final dice cuál cree que es. Son ${ROLE_ROUNDS} rondas.</p>
    <button class="btn primary" id="go">Empezar</button>
    <button class="link" id="back">Volver</button>`;
  const rng = makeRng(Date.now());
  const families = [...ROLE_FAMILIES].sort(() => rng() - 0.5).slice(0, ROLE_ROUNDS);
  document.getElementById('go')!.onclick = () => roleRound({ round: 0, families, results: [] });
  document.getElementById('back')!.onclick = () => home();
}

function examples(family: Family, rule: Rule, rng: () => number): string {
  const lines: string[] = [];
  for (let tries = 0; tries < 200 && lines.length < 2; tries++) {
    const p = family.generate(rng);
    const out = rule.apply(p);
    if (out && out.key !== family.correct(p).key) lines.push(`${esc(p.prompt)} &nbsp;→&nbsp; <strong>${esc(out.show)}</strong>`);
  }
  return lines.join('<br>');
}

function roleRound(state: RoleState): void {
  if (state.round === state.families.length) return roleEnd(state);
  const rng = makeRng(Date.now() + state.round * 101);
  const family = familyById(state.families[state.round]);
  const rule = pick(rng, family.rules);
  const card = `<div class="card"><p class="small">Ronda ${state.round + 1} de ${state.families.length} · ${esc(FAMILY[family.id] ?? family.title)}</p>
    <p><strong>Tu regla falsa:</strong> ${esc(RULE[rule.id] ?? rule.plain)}</p>
    <p class="small">Ejemplos:<br>${examples(family, rule, rng)}</p></div>`;
  const diagnoser = new Diagnoser(family);
  const items: RoleItem[] = [];

  const next = (): void => {
    if (items.length === ROLE_QUESTIONS) {
      const session: RoleSession = { v: 1, t: 'role', age, f: family.id, r: rule.id, i: items };
      saveSession(session);
      const result = replayRole(session);
      state.results.push({ family: family.id, rule: rule.id, identified: result.identified, guess: result.guess });
      const guessText = result.guess === CORRECT ? 'que lo haces bien, sin regla falsa'
        : result.guess === UNKNOWN ? 'una regla que no conoce'
        : RULE[result.guess] ?? ruleById(result.guess)?.plain ?? result.guess;
      app.innerHTML = `
        <h1>${result.identified ? 'Te ha pillado ✓' : 'No ha acertado ✗'}</h1>
        <p><strong>Erra cree que tu regla es:</strong> ${esc(guessText)} <span class="muted">(${Math.round(result.prob * 100)} % segura)</span></p>
        <p><strong>La regla que te tocó:</strong> ${esc(RULE[rule.id] ?? rule.plain)}</p>
        <p class="small">Seguiste la regla en ${result.followed} de ${items.length} respuestas.</p>
        <button class="btn primary" id="more">Siguiente ronda</button>`;
      document.getElementById('more')!.onclick = () => roleRound({ ...state, round: state.round + 1 });
      return;
    }
    const candidates = Array.from({ length: 12 }, () => family.generate(rng));
    const problem = items.length === 0
      ? candidates.find((c) => (rule.apply(c)?.key ?? '') !== family.correct(c).key && rule.apply(c)) ?? candidates[0]
      : diagnoser.pickNext(candidates);
    ask({
      header: `Pregunta ${items.length + 1} de ${ROLE_QUESTIONS}`,
      top: card,
      family,
      problem,
      onAnswer: (raw) => {
        diagnoser.observe(problem, parseAnswer(raw, family.answerKind));
        items.push({ tpl: problem.tpl, prompt: problem.prompt, data: problem.data, raw });
        next();
      },
    });
  };
  next();
}

function roleEnd(state: RoleState): void {
  const identified = state.results.filter((r) => r.identified).length;
  app.innerHTML = `
    <h1>Reto terminado</h1>
    <p class="big">Erra identificó <strong>${identified} de ${state.results.length}</strong> reglas falsas.</p>
    <p class="small">Guardado en este dispositivo. Rafa lo ve en «Informe».</p>
    <button class="btn primary" id="home">Volver al inicio</button>`;
  document.getElementById('home')!.onclick = () => home();
}

// ---------- report for Rafa ----------

function report(): void {
  const sessions = loadSessions();
  const quizzes = sessions.filter((s): s is QuizSession => s.t === 'quiz');
  const roles = sessions.filter((s): s is RoleSession => s.t === 'role');
  const totals = quizzes.map((s) => quizStats(replayQuiz(s.a))).reduce(
    (sum, s) => ({ wrong: sum.wrong + s.wrong, exact: sum.exact + s.exact, afterOne: sum.afterOne + s.wrongAfterOne, exactAfterOne: sum.exactAfterOne + s.exactAfterOne, baseline: sum.baseline + s.baselineAfterOne }),
    { wrong: 0, exact: 0, afterOne: 0, exactAfterOne: 0, baseline: 0 },
  );
  const identified = roles.filter((s) => replayRole(s).identified).length;
  const text = JSON.stringify(sessions);
  app.innerHTML = `
    <h1>Informe de este dispositivo</h1>
    <ul>
      <li><strong>${quizzes.length}</strong> personas hicieron la prueba.</li>
      <li>Fallos: <strong>${totals.wrong}</strong>. Sellados con la respuesta exacta: <strong>${totals.exact}</strong>.</li>
      <li>Fallos cuando Erra ya había visto alguna respuesta de ese tipo: <strong>${totals.afterOne}</strong>. Sellados: <strong>${totals.exactAfterOne}</strong>. Apostando al error más típico: <strong>${totals.baseline}</strong>.</li>
      <li>Reto de la regla falsa: identificó <strong>${identified} de ${roles.length}</strong>.</li>
    </ul>
    <h2>Pega esto en el chat</h2>
    <textarea readonly rows="6">${esc(text)}</textarea>
    <button class="btn primary" id="copy">Copiar informe</button>
    <button class="link" id="clear">Borrar los datos de este dispositivo</button>
    <button class="link" id="back">Volver</button>`;
  const copyButton = document.querySelector<HTMLButtonElement>('#copy')!;
  copyButton.onclick = () => copy(text, copyButton);
  document.getElementById('back')!.onclick = () => home();
  const clear = document.querySelector<HTMLButtonElement>('#clear')!;
  let armed = false;
  clear.onclick = () => {
    if (!armed) { armed = true; clear.textContent = 'Pulsa otra vez para borrar todo'; return; }
    try { localStorage.removeItem(STORE); } catch { /* nothing to clear */ }
    report();
  };
}

home();
