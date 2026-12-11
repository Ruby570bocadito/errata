// npm run i18n:check -- fr
// Says whether a language's two files are complete: every line of the app and every phrase of
// the content, with the same {0}, {1}… as the English.
import { readFileSync } from 'node:fs';
import { checkWords, isClean } from '../src/i18n/check';
import { uiEnglish } from '../src/i18n/ui';

const lang = process.argv[2];
if (!lang) throw new Error('Which language? For example: npm run i18n:check -- fr');
const read = (file: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../src/i18n/${file}`, import.meta.url), 'utf8'));
const phrases = JSON.parse(readFileSync(new URL('../src/i18n/content.keys.json', import.meta.url), 'utf8')) as string[];

let clean = true;
for (const [name, source, file] of [
  ['app', uiEnglish(), `ui.${lang}.json`],
  ['content', Object.fromEntries(phrases.map((phrase) => [phrase, phrase])), `content.${lang}.json`],
] as const) {
  const report = checkWords(source, read(file));
  const total = Object.keys(source).length;
  console.log(`${file}: ${total - report.missing.length}/${total} ${name} lines`);
  for (const [problem, keys] of Object.entries(report)) {
    if (keys.length === 0) continue;
    clean = false;
    console.log(`  ${problem} (${keys.length}):`);
    for (const key of keys.slice(0, 15)) console.log(`    ${key}`);
    if (keys.length > 15) console.log(`    … and ${keys.length - 15} more`);
  }
}
console.log(clean ? 'Complete.' : 'Not complete yet.');
process.exit(clean ? 0 : 1);
