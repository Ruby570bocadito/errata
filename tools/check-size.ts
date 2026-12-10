// The weight a first visit downloads, against a budget. Run after a build: npm run size
// A learning app for a cheap phone on a slow connection has to stay small.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = { script: 160, style: 12, total: 230 };
const kb = (bytes: number): number => Math.round(bytes / 102.4) / 10;
const gzip = (file: string): number => gzipSync(readFileSync(file)).length;

const page = readFileSync('dist/index.html', 'utf8');
const assets = readdirSync('dist/assets');
const scripts = assets.filter((f) => f.endsWith('.js'));
// What the page itself asks for is what every visit downloads. The rest is fetched when needed
// (the content of a language other than English).
const first = scripts.filter((f) => page.includes(f));
const later = scripts.filter((f) => !page.includes(f));
const sizes = {
  page: gzipSync(page).length,
  script: first.reduce((sum, f) => sum + gzip(`dist/assets/${f}`), 0),
  later: later.reduce((sum, f) => sum + gzip(`dist/assets/${f}`), 0),
  style: assets.filter((f) => f.endsWith('.css')).reduce((sum, f) => sum + gzip(`dist/assets/${f}`), 0),
  // Fonts are already compressed.
  fonts: assets.filter((f) => f.endsWith('.woff2')).reduce((sum, f) => sum + readFileSync(`dist/assets/${f}`).length, 0),
};
const total = sizes.page + sizes.script + sizes.style + sizes.fonts;

console.log(`page ${kb(sizes.page)} KB · script ${kb(sizes.script)} KB · style ${kb(sizes.style)} KB · fonts ${kb(sizes.fonts)} KB`);
console.log(`first visit ${kb(total)} KB compressed in English; another language adds its content, ${kb(sizes.later)} KB at most → ${kb(total + sizes.later)} KB`);
const over = [
  kb(sizes.script) > BUDGET_KB.script && `script over ${BUDGET_KB.script} KB`,
  kb(sizes.style) > BUDGET_KB.style && `style over ${BUDGET_KB.style} KB`,
  kb(total + sizes.later) > BUDGET_KB.total && `first visit over ${BUDGET_KB.total} KB`,
].filter(Boolean);
if (over.length) {
  console.error(`Over budget: ${over.join(', ')}`);
  process.exit(1);
}
console.log(`Within budget (script ${BUDGET_KB.script}, style ${BUDGET_KB.style}, first visit in any language ${BUDGET_KB.total} KB).`);
