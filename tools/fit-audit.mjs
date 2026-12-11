// Walks the app's main screens in a real Chrome set up as a phone of a given size and reports,
// for each screen: is anything wider than the screen, is the page zoomed, and can the main
// button be reached without scrolling.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
// Run: node tools/fit-audit.mjs <address> <width> <height> <name> [language]
//      node tools/fit-audit.mjs http://localhost:5173/ 393 720 pixel
// Needs Chrome. Set CHROME to its path if it is not in the usual place. Pictures and a throwaway
// browser profile go to the system's temporary folder.
import { tmpdir } from 'node:os';
const [url, W, H, tag, lang = 'es'] = process.argv.slice(2);
if (!url || !W || !H || !tag) { console.log('Usage: node tools/fit-audit.mjs <address> <width> <height> <name> [language]'); process.exit(1); }
const HOME = tmpdir().replace(/\\/g, '/') + '/errata-fit';
const port = 9500 + Math.floor(Math.random() * 400);
const CHROME = process.env.CHROME ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
mkdirSync(HOME, { recursive: true });
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${HOME}/p-${tag}-${port}`, '--no-first-run', `--lang=${lang}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 40 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d.result ?? d.error); waiting.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => (await send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true })).result?.value;
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: Number(W), height: Number(H), deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
await send('Page.navigate', { url }); await sleep(4500);

const rows = [];
const measure = async (name, shot = false) => {
  const m = await run(`
    const vw = innerWidth, vh = innerHeight;
    const wide = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > vw + 1 || r.left < -1) && getComputedStyle(e).position !== 'fixed' && !e.closest('.confetti'); }).slice(0, 3).map((e) => (e.tagName + '.' + (e.className?.baseVal ?? e.className)).slice(0, 34) + ':' + Math.round(e.getBoundingClientRect().left) + '..' + Math.round(e.getBoundingClientRect().right));
    const main = [...document.querySelectorAll('.btn.primary, .btn.go')].filter((e) => e.offsetParent).pop();
    const bottom = main ? Math.round(main.getBoundingClientRect().bottom + scrollY) : null;
    return { vw, vh, sw: document.documentElement.scrollWidth, scale: Math.round(visualViewport.scale * 100) / 100, docH: document.documentElement.scrollHeight, button: main ? main.textContent.trim().slice(0, 16) : '', bottom, wide };
  `);
  rows.push({ name, ...m, under: m.bottom ? Math.max(0, m.bottom - m.vh) : 0 });
  if (shot) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${HOME}/${tag}-${name}.png`, Buffer.from(r.data, 'base64')); }
};
const tap = (re) => run(`const b = [...document.querySelectorAll('button')].find((e) => e.offsetParent && ${re}.test(e.textContent)); if (b) b.click(); return !!b;`);
const type = async (text) => { await run(`for (const ch of ${JSON.stringify(text)}) window.dispatchEvent(new KeyboardEvent('keydown', { key: ch })); await new Promise((r) => setTimeout(r, 120)); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));`); await sleep(1100); };

await measure('1-apuesta', true);
await type('100'); await measure('2-apuesta-abierta', true);
await run(`[...document.querySelectorAll('.btn.primary')].pop()?.click()`); await sleep(900); await measure('3-como');
for (let i = 0; i < 4; i++) { await run(`[...document.querySelectorAll('.btn.primary')].pop()?.click()`); await sleep(700); if (await run(`return !!document.querySelector('.choice.big')`)) break; }
await measure('4-etapa', true);
await run(`document.querySelectorAll('.choice.big')[1]?.click()`); await sleep(1200); await measure('5-hoy', true);
await run(`document.querySelectorAll('.tabbar-btn')[1]?.click()`); await sleep(700); await measure('6-camino');
await run(`for (const d of document.querySelectorAll('details.unit')) d.open = true; [...document.querySelectorAll('.stop')].find((b) => /fracciones|fractions/i.test(b.textContent))?.click()`); await sleep(1200);
await measure('7-pregunta', true);
for (let i = 0; i < 8; i++) {
  // Fractions are drawn stacked; each one carries "a/b" in its label, so the prompt is read from there.
  const p = await run(`const el = document.querySelector('.question .prompt'); if (!el) return ''; const c = el.cloneNode(true); for (const f of c.querySelectorAll('.frac')) f.replaceWith(f.getAttribute('aria-label') ?? f.textContent); return c.textContent.replace(/\\s+/g, ' ')`);
  const m = /(\d+)\/(\d+) \+ (\d+)\/(\d+)/.exec(p);
  if (!m) break;
  if (await run(`return !!document.querySelector('.stage.sealing')`)) await measure('8-sellada', true);
  await type(`${+m[1] + +m[3]}/${+m[2] + +m[4]}`);
}
await measure('9-sobre-abierto', true);
await run(`[...document.querySelectorAll('.btn.primary')].pop()?.click()`); await sleep(900); await measure('10-tu-bug', true);
await run(`[...document.querySelectorAll('.btn.primary, .btn.go')].pop()?.click()`); await sleep(900); await measure('11-ensenar', true);
await run(`document.querySelector('.top .icon-btn')?.click()`); await sleep(500); await run(`[...document.querySelectorAll('.sheet .btn')].pop()?.click()`); await sleep(800);
await run(`document.querySelectorAll('.tabbar-btn')[0]?.click()`); await sleep(500); await run(`document.querySelector('.top .icon-btn')?.click()`); await sleep(700); await measure('12-ajustes', true);
console.log(`${tag}  ${W}x${H}`);
for (const r of rows) console.log(`  ${r.name.padEnd(18)} wide ${String(r.sw).padStart(4)}/${r.vw} zoom ${r.scale}  page ${String(r.docH).padStart(4)}/${r.vh}  main button "${r.button}" ${r.under ? `is ${r.under}px BELOW the screen` : 'in view'}${r.wide.length ? '  OVERFLOW: ' + r.wide.join(' | ') : ''}`);
ws.close(); proc.kill();
