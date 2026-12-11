// The whole app, played in a real browser, checked against the engine.
//
// For every skill it plays a visit as a student who follows each bug of the library (then
// learns and patches it), as one who knows the skill, and as one who answers "I don't know" to
// everything; in Spanish, and with the first bug of each skill in the four other languages too.
// Alongside each visit the same session runs here, in Node, with the same seed (the app's
// recording mode, #demo, fixes it). So for every screen the sweep knows what should be on it,
// and checks: the exercise shown is the engine's; the sealed answer and the bug named are the
// engine's; the visit reaches the end it should; no error is thrown; nothing is wider than the
// phone. Anything else is written down as a failure with a picture.
//
// Run:  npx tsx tools/sweep.ts <address> [workers] [only]
//       npx tsx tools/sweep.ts https://errata-two.vercel.app/ 6
//       npx tsx tools/sweep.ts http://localhost:4173/ 4 frac-add
// Needs Chrome (set CHROME if it is not in the usual place). Results go to the system's
// temporary folder: a report, and a picture of every failure.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SkillSession } from '../src/engine/session';
import { synthesize } from '../src/engine/synth';
import type { Family, Problem, Rule } from '../src/engine/types';
import { bidi, registerCatalog, setContentLang, tx, type Lang } from '../src/i18n/tr';
import { STAGES } from '../src/packs/curriculum';
import { families } from '../src/packs/index';

const [base = 'https://errata-two.vercel.app/', workersArg = '6', only] = process.argv.slice(2);
const WORKERS = Number(workersArg);
const SEED = 20261218; // src/app/demo.ts
const OUT = join(tmpdir(), 'errata-sweep');
mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

for (const lang of ['es', 'fr', 'pt', 'ar'] as const) registerCatalog(lang, JSON.parse(readFileSync(new URL(`../src/i18n/content.${lang}.json`, import.meta.url), 'utf8')));
const shown = (lang: Lang, english: string): string => {
  setContentLang(lang);
  const text = tx(english);
  setContentLang('en');
  return text;
};
/** What a person reads, without the invisible marks, the typographic minus or the decimal comma. */
const plain = (text: string): string =>
  text.replace(/[\u2066-\u2069\u200e\u200f]/g, '').replace(/−/g, '-').replace(/(\d),(?=\d)/g, '$1.').replace(/\s+/g, ' ').trim();
const digits = (text: string): string => (plain(text).match(/\d+/g) ?? []).join(' ');

// ---------------------------------------------------------------- jobs

type Student = { kind: 'bug'; rule: Rule } | { kind: 'right' } | { kind: 'skip' };
interface Job { family: Family; lang: Lang; student: Student; name: string }
const jobs: Job[] = [];
for (const family of families) {
  if (only && family.id !== only) continue;
  for (const rule of family.rules) jobs.push({ family, lang: 'es', student: { kind: 'bug', rule }, name: `es ${rule.id}` });
  jobs.push({ family, lang: 'es', student: { kind: 'right' }, name: `es ${family.id} right` });
  jobs.push({ family, lang: 'es', student: { kind: 'skip' }, name: `es ${family.id} skip` });
  for (const lang of ['en', 'fr', 'pt', 'ar'] as const) jobs.push({ family, lang, student: { kind: 'bug', rule: family.rules[0] }, name: `${lang} ${family.rules[0].id}` });
}

// ---------------------------------------------------------------- a browser

class Phone {
  private ws!: WebSocket;
  private id = 0;
  private waiting = new Map<number, (value: any) => void>();
  errors: string[] = [];
  constructor(private proc: ChildProcess) {}

  static async open(index: number): Promise<Phone> {
    const port = 9600 + index;
    const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(OUT, `profile-${index}-${Date.now()}`)}`, '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
    const phone = new Phone(proc);
    let target: { webSocketDebuggerUrl: string } | undefined;
    for (let i = 0; i < 60 && !target; i++) {
      await sleep(250);
      try {
        target = ((await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as Array<{ type: string; webSocketDebuggerUrl: string }>).find((t) => t.type === 'page');
      } catch {
        // not up yet
      }
    }
    if (!target) throw new Error('Chrome did not start');
    phone.ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve) => (phone.ws.onopen = resolve));
    phone.ws.onmessage = (message) => {
      const data = JSON.parse(String(message.data));
      if (data.id && phone.waiting.has(data.id)) {
        phone.waiting.get(data.id)!(data.result ?? data.error);
        phone.waiting.delete(data.id);
      } else if (data.method === 'Runtime.exceptionThrown') phone.errors.push(`exception: ${data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text}`.slice(0, 300));
      else if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') phone.errors.push(`console.error: ${data.params.args.map((a: { value?: string; description?: string }) => a.value ?? a.description).join(' ')}`.slice(0, 300));
      else if (data.method === 'Log.entryAdded' && data.params.entry.level === 'error') phone.errors.push(`log: ${data.params.entry.text}`.slice(0, 300));
    };
    await phone.send('Page.enable');
    await phone.send('Runtime.enable');
    await phone.send('Log.enable');
    await phone.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 667, deviceScaleFactor: 2, mobile: true });
    return phone;
  }

  send(method: string, params: object = {}): Promise<any> {
    return new Promise((resolve) => {
      this.waiting.set(++this.id, resolve);
      this.ws.send(JSON.stringify({ id: this.id, method, params }));
    });
  }

  async run<T>(body: string): Promise<T> {
    const result = await this.send('Runtime.evaluate', { expression: `(async () => { ${body} })()`, awaitPromise: true, returnByValue: true });
    if (result?.exceptionDetails) throw new Error(`in page: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
    return result?.result?.value as T;
  }

  /** Waits until the screen stops changing (or gives up after a while). */
  async settle(maxMs = 4000): Promise<void> {
    let last = '';
    let stableSince = Date.now();
    const start = Date.now();
    while (Date.now() - start < maxMs) {
      const now = await this.run<string>(`return (document.querySelector('main')?.innerText ?? '') + '|' + document.querySelectorAll('button').length;`);
      if (now !== last) {
        last = now;
        stableSince = Date.now();
      } else if (Date.now() - stableSince > 280) return;
      await sleep(90);
    }
  }

  async photo(file: string): Promise<void> {
    const shot = await this.send('Page.captureScreenshot', { format: 'png' });
    if (shot?.data) writeFileSync(file, Buffer.from(shot.data, 'base64'));
  }

  close(): void {
    try {
      this.ws.close();
    } catch {
      // gone
    }
    this.proc.kill();
  }
}

// What is on the screen, read the way a person reads it: a fraction drawn as two numbers is read
// from its label.
const READ = `
  const read = (el) => {
    if (!el) return null;
    const copy = el.cloneNode(true);
    copy.querySelectorAll('.frac').forEach((f) => f.replaceWith(document.createTextNode(f.getAttribute('aria-label'))));
    return copy.textContent.replace(/\\s+/g, ' ').trim();
  };`;

interface Screen {
  question: boolean;
  prompt: string | null;
  pair: string[];
  text: boolean;
  opened: boolean;
  sealedShown: string | null;
  bugName: string | null;
  options: string[];
  fix: boolean;
  thinking: boolean;
  end: string | null;
  wide: boolean;
  primary: string | null;
}

const look = (phone: Phone) =>
  phone.run<Screen>(`${READ}
    const main = document.querySelector('main');
    const q = document.querySelector('.question');
    const opened = main?.querySelector('.card[role="group"]');
    const primaries = [...(main?.querySelectorAll('.btn.primary, .btn.go') ?? [])].filter((b) => b.offsetParent);
    return {
      question: !!q,
      prompt: q ? read(q.querySelector('.prompt')) : null,
      pair: [...document.querySelectorAll('.pair-card')].map((c) => read(c)),
      text: !!document.querySelector('input.text-answer'),
      opened: !!opened && !q,
      sealedShown: read(document.querySelector('.env-answer')),
      bugName: read(document.querySelector('.bug-head h1')),
      options: [...document.querySelectorAll('button.option')].map((b) => read(b)),
      fix: !!main?.querySelector('ol.steps') && !q && !opened && primaries.length > 0 && !document.querySelector('button.option'),
      thinking: !!document.querySelector('.counter'),
      end: null,
      wide: document.documentElement.scrollWidth > innerWidth + 1,
      primary: primaries.length ? primaries[primaries.length - 1].textContent : null,
    };`);

const clickPrimary = (phone: Phone) => phone.run<boolean>(`const b = [...document.querySelectorAll('main .btn.primary, main .btn.go')].filter((e) => e.offsetParent).pop(); if (b) b.click(); return !!b;`);

// ---------------------------------------------------------------- one visit

interface Outcome { job: string; ok: boolean; problem?: string; end?: string; named?: string; questions: number; ms: number }

async function visit(phone: Phone, job: Job, index: number): Promise<Outcome> {
  const started = Date.now();
  const fail = async (problem: string, questions: number): Promise<Outcome> => {
    const file = join(OUT, `fail-${index}-${job.name.replace(/[^a-z0-9-]+/gi, '_')}.png`);
    await phone.photo(file);
    return { job: job.name, ok: false, problem: `${problem} (picture: ${file})`, questions, ms: Date.now() - started };
  };
  phone.errors = [];
  await phone.send('Page.navigate', { url: `${base}?sweep=${index}#demo=${job.lang}` });
  await sleep(1200);
  await phone.settle(5000);

  // The first-time screens, skipped; then the stage of this skill.
  const stage = STAGES.findIndex((s) => s.units.some((u) => u.skills.includes(job.family.id)));
  for (let i = 0; i < 14; i++) {
    const where = await phone.run<string>(`
      if (document.querySelector('.choice.big')) { document.querySelectorAll('.choice.big')[${stage}].click(); return 'stage'; }
      if (document.querySelector('.tabbar-btn')) return 'tabs';
      const draw = document.querySelector('.intro-draw'); if (draw) { draw.click(); return 'draw'; }
      const skip = [...document.querySelectorAll('main button.link')].pop(); if (skip) { skip.click(); return 'skip'; }
      const next = [...document.querySelectorAll('main .btn.primary')].pop(); if (next) { next.click(); return 'next'; }
      return 'wait';`);
    if (where === 'tabs') break;
    await sleep(where === 'wait' ? 400 : 250);
    await phone.settle(2500);
  }
  const title = plain(shown(job.lang, job.family.title));
  const opened = await phone.run<boolean>(`${READ}
    document.querySelectorAll('.tabbar-btn')[1]?.click();
    await new Promise((r) => setTimeout(r, 450));
    for (const d of document.querySelectorAll('details.unit')) d.open = true;
    const plain = (t) => t.replace(/[\\u2066-\\u2069]/g, '').replace(/\\s+/g, ' ').trim();
    const stop = [...document.querySelectorAll('.stop')].find((b) => plain(b.querySelector('.stop-label')?.textContent ?? '') === ${JSON.stringify(title)});
    if (stop) stop.click();
    return !!stop;`);
  if (!opened) return fail(`could not find the stop "${title}" on the path`, 0);
  await phone.settle();

  // The same visit, here.
  const session = new SkillSession(job.family, { seed: SEED, salt: () => '00' });
  let questions = 0;
  let unmasked = false;
  let lastRaw = '';
  for (let step = 0; step < 80; step++) {
    if (phone.errors.length) return fail(`error in the page: ${phone.errors[0]}`, questions);
    const screen = await look(phone);
    if (screen.wide) return fail('something is wider than the phone', questions);
    const phase = session.phase;

    if (screen.thinking) {
      await phone.settle(9000);
      continue;
    }
    if (phase === 'unsure' && session.searchExamples()) {
      // The app is searching for a rule of its own; so does the engine here.
      const examples = session.searchExamples()!;
      const found = synthesize(job.family, examples);
      if (found.rule) session.adoptRule(found.rule, found.tried);
      else session.searchFailed(found.tried);
      await phone.settle(9000);
      continue;
    }

    if (screen.question) {
      const question = session.question;
      if (!question) return fail(`the app asks a question the engine does not have (engine phase ${phase})`, questions);
      const expected = job.family.answerKind === 'text' ? plain(question.problem.prompt) : digits(question.problem.prompt);
      const seen = job.family.answerKind === 'text' ? plain(screen.prompt ?? '') : digits(screen.prompt ?? (screen.pair.join(' ') || ''));
      const pairPrompt = /○/.test(question.problem.prompt);
      if (!pairPrompt && expected !== seen) {
        const said = await phone.run<string>(`return document.querySelector('.error')?.textContent ?? '';`);
        return fail(`the exercise on screen is not the engine's: saw "${screen.prompt}", expected "${question.problem.prompt}" (last answer typed: "${lastRaw}"; message on screen: "${said}")`, questions);
      }
      // What this student writes.
      const p: Problem = question.problem;
      const right = job.family.correct(p).show;
      let raw: string;
      if (job.student.kind === 'skip') raw = '';
      else if (job.student.kind === 'right' || question.phase === 'retest') raw = right;
      else raw = job.student.rule.apply(p)?.show ?? right;
      if (raw === '') {
        await phone.run(`document.querySelector('.q-skip')?.click(); return true;`);
      } else if (pairPrompt) {
        const pick = await phone.run<boolean>(`${READ}
          const want = ${JSON.stringify(plain(raw))};
          const norm = (t) => t.replace(/[\\u2066-\\u2069]/g, '').replace(/−/g, '-').replace(/(\\d),(?=\\d)/g, '$1.').replace(/\\s+/g, '').trim();
          const card = [...document.querySelectorAll('.pair-card')].find((c) => norm(read(c)) === want.replace(/\\s+/g, ''));
          if (!card) return false;
          card.click();
          await new Promise((r) => setTimeout(r, 120));
          [...document.querySelectorAll('main .btn.primary')].pop()?.click();
          return true;`);
        if (!pick) return fail(`no card reads "${raw}" among ${JSON.stringify(screen.pair)}`, questions);
      } else if (screen.text) {
        await phone.run(`
          const box = document.querySelector('input.text-answer');
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, ${JSON.stringify(raw)});
          box.dispatchEvent(new Event('input', { bubbles: true }));
          box.form.requestSubmit();
          return true;`);
      } else {
        await phone.run(`
          for (const ch of ${JSON.stringify(raw)}) window.dispatchEvent(new KeyboardEvent('keydown', { key: ch }));
          await new Promise((r) => setTimeout(r, 60));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
          return true;`);
      }
      const before = question.phase;
      lastRaw = raw;
      session.answer(raw);
      questions++;
      if (before === 'call' && session.phase === 'bug') unmasked = false;
      await phone.settle();
      continue;
    }

    if (phase === 'bug') {
      if (!unmasked) {
        // The opened envelope: what was sealed must be what the engine sealed.
        const called = session.turns[session.turns.length - 1];
        if (screen.sealedShown !== null && plain(screen.sealedShown).replace(/\s/g, '') !== plain(called.sealed.show).replace(/\s/g, '')) {
          return fail(`the envelope shows "${screen.sealedShown}", the engine sealed "${called.sealed.show}"`, questions);
        }
        await clickPrimary(phone);
        unmasked = true;
        await phone.settle();
        continue;
      }
      const bug = session.bug!;
      const custom = bug === session.customRule;
      if (!custom) {
        const expected = plain(shown(job.lang, bug.name));
        if (plain(screen.bugName ?? '') !== expected) return fail(`the bug named on screen is "${screen.bugName}", the engine named "${expected}"`, questions);
      }
      await clickPrimary(phone);
      session.startTeaching();
      await phone.settle();
      continue;
    }

    if (phase === 'teach') {
      const want = plain(shown(job.lang, session.bug!.plain));
      const clicked = await phone.run<boolean>(`${READ}
        const norm = (t) => t.replace(/[\\u2066-\\u2069]/g, '').replace(/−/g, '-').replace(/(\\d),(?=\\d)/g, '$1.').replace(/\\s+/g, ' ').trim();
        const option = [...document.querySelectorAll('button.option')].find((b) => norm(read(b)) === ${JSON.stringify(want)});
        if (option) option.click();
        return !!option;`);
      if (!clicked) return fail(`no option reads the bug's rule "${want}"; options: ${JSON.stringify(screen.options)}`, questions);
      session.guessRule(session.bugId!);
      await phone.settle();
      continue;
    }

    if (phase === 'fix') {
      await clickPrimary(phone);
      session.startRetest();
      await phone.settle();
      continue;
    }

    if (screen.opened) {
      // A reveal between questions.
      await clickPrimary(phone);
      await phone.settle();
      continue;
    }

    if (phase === 'patched' || phase === 'alive' || phase === 'clean' || phase === 'unsure') {
      // The end. Is it the end this student should reach?
      const expected = job.student.kind === 'bug' ? ['patched'] : job.student.kind === 'right' ? ['clean'] : ['unsure'];
      const named = session.bugId ?? undefined;
      const ok = expected.includes(phase) || (job.student.kind === 'bug' && phase === 'alive');
      const endText = await phone.run<string>(`return document.querySelector('main')?.innerText.slice(0, 120) ?? '';`);
      if (!endText) return fail('the end screen is empty', questions);
      if (!ok) return { job: job.name, ok: false, problem: `ended "${phase}", expected ${expected.join(' or ')}`, end: phase, named, questions, ms: Date.now() - started };
      return { job: job.name, ok: true, end: phase, named, questions, ms: Date.now() - started };
    }
    // Nothing to do: wait a little.
    await sleep(300);
  }
  return fail(`stuck (engine phase ${session.phase})`, questions);
}

// ---------------------------------------------------------------- run

async function main() {
  console.log(`Sweep of ${base}: ${jobs.length} visits, ${WORKERS} browsers. Results in ${OUT}`);
  const results: Outcome[] = [];
  let next = 0;
  const work = async (worker: number) => {
    let phone = await Phone.open(worker);
    while (next < jobs.length) {
      const index = next++;
      const job = jobs[index];
      let outcome: Outcome;
      try {
        outcome = await visit(phone, job, index);
      } catch (error) {
        outcome = { job: job.name, ok: false, problem: `the sweep itself failed: ${String(error).slice(0, 200)}`, questions: 0, ms: 0 };
        phone.close();
        phone = await Phone.open(worker + 20 + index);
      }
      results.push(outcome);
      const done = results.length;
      if (!outcome.ok) console.log(`✗ ${outcome.job}: ${outcome.problem}`);
      if (done % 20 === 0) console.log(`  ${done}/${jobs.length} done, ${results.filter((r) => !r.ok).length} failed`);
    }
    phone.close();
  };
  await Promise.all(Array.from({ length: WORKERS }, (_, i) => work(i)));
  const failed = results.filter((r) => !r.ok);
  const bugVisits = results.filter((r) => r.ok && r.job.startsWith('es ') && !/ (right|skip)$/.test(r.job));
  const namedOwn = bugVisits.filter((r) => r.named && r.job.endsWith(r.named)).length;
  const summary = {
    base,
    date: new Date().toISOString(),
    visits: results.length,
    passed: results.length - failed.length,
    failed: failed.length,
    meanSeconds: Math.round(results.reduce((s, r) => s + r.ms, 0) / Math.max(1, results.length) / 100) / 10,
    spanishBugVisitsNamingTheStudentsOwnRule: `${namedOwn} of ${bugVisits.length}`,
    failures: failed,
  };
  writeFileSync(join(OUT, 'report.json'), JSON.stringify({ summary, results }, null, 2));
  console.log(`\n${summary.passed} of ${summary.visits} visits passed. ${summary.failed} failed. Report: ${join(OUT, 'report.json')}`);
  console.log(`In Spanish, the bug Erra named was the student's own rule in ${summary.spanishBugVisitsNamingTheStudentsOwnRule} bug visits (the rest: a rule that writes the same answers on the questions asked).`);
  process.exit(0);
}

void main();
