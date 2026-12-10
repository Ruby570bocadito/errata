// Looks for keys and tokens in the files git tracks. Run: npm run secrets
// Errata has no server and needs no key, so anything that looks like one is a mistake.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PATTERNS: Array<[name: string, pattern: RegExp]> = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ['OpenAI-style key', /\bsk-[A-Za-z0-9_-]{32,}\b/],
  ['model API key', /\bLLM_\d{6,}_[A-Za-z0-9]{16,}\b/],
  ['key assigned in code', /\b(api[_-]?key|secret|token|password)\b\s*[:=]\s*['"][A-Za-z0-9_\-/+]{20,}['"]/i],
];
const SKIP = /(^|\/)(package-lock\.json|node_modules\/|dist[^/]*\/)|\.(png|woff2|webp|jpg)$/;

const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter((f) => f && !SKIP.test(f));
const found: string[] = [];
for (const file of files) {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue; // listed by git but deleted in the working copy
  }
  text.split('\n').forEach((line, i) => {
    for (const [name, pattern] of PATTERNS) if (pattern.test(line)) found.push(`${file}:${i + 1}  looks like a ${name}`);
  });
}
if (found.length) {
  console.error(found.join('\n'));
  console.error(`\n${found.length} possible secret(s) in tracked files.`);
  process.exit(1);
}
console.log(`No keys or tokens in ${files.length} tracked files.`);
