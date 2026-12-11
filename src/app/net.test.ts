import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../engine/rng';
import { families } from '../packs';
import { betQuestion } from './bet';
import { sealCommand } from './Copy';
import { pileOf } from './net';

describe('the count of what leaves the device', () => {
  const site = 'https://errata.example';
  it('tells the app’s own files from requests to any other server', () => {
    expect(pileOf('https://errata.example/assets/index.js', site)).toBe('own');
    expect(pileOf('https://tracker.example/pixel.gif', site)).toBe('other');
    expect(pileOf('http://errata.example/assets/index.js', site)).toBe('other');
  });
  it('does not count what never touches the network', () => {
    expect(pileOf('data:image/svg+xml,%3Csvg/%3E', site)).toBe(null);
    expect(pileOf('blob:https://errata.example/1234', site)).toBe(null);
    expect(pileOf('not an address', site)).toBe(null);
  });
});

describe('checking a seal outside the app', () => {
  it('quotes the sealed text so a shell reads it back unchanged', () => {
    expect(sealCommand('ab|1 m² = ? cm²|100')).toBe("printf '%s' 'ab|1 m² = ? cm²|100' | sha256sum");
    expect(sealCommand("ab|it's →|its")).toBe("printf '%s' 'ab|it'\\''s →|its' | sha256sum");
  });

  /**
   * Real sealed texts: a few questions from every stop, each with the right answer and every
   * bug's answer, the way a visit seals them. English stops write "it’s" with a curly quote.
   */
  const QUOTES = /['\u2018\u2019\u201A\u201B]/;
  const realTexts = (() => {
    const rng = makeRng(20261211);
    const texts = new Set<string>();
    for (const family of families) {
      // The first questions of each stop, and up to five more that have a quote in them.
      let quoted = 0;
      for (let i = 0; i < 80; i++) {
        const problem = family.generate(rng);
        const hasQuote = QUOTES.test(problem.prompt);
        if (i >= 3 && !(hasQuote && quoted < 5)) continue;
        if (hasQuote) quoted++;
        const answers = [family.correct(problem), ...family.rules.map((rule) => rule.apply(problem))];
        for (const answer of answers) if (answer) texts.add(`0123456789abcdef|${problem.prompt}|${answer.show}`);
      }
    }
    return [...texts];
  })();
  /** For the real shells, which start a program per text: one text per stop, and every text with a quote. */
  const shellTexts = (() => {
    const seen = new Set<string>();
    return realTexts.filter((text) => {
      const stop = text.split('|')[1].replace(/[0-9]+/g, '#');
      const keep = QUOTES.test(text) || !seen.has(stop);
      seen.add(stop);
      return keep;
    }).slice(0, 400);
  })();

  /** What PowerShell reads back from a single-quoted literal: any of ' ‘ ’ ‚ ‛ closes it, two in a row are one. */
  const powerShellReads = (command: string): string => {
    const start = command.indexOf("GetBytes('") + "GetBytes('".length;
    const quote = QUOTES;
    let out = '';
    for (let i = start; i < command.length; i++) {
      if (quote.test(command[i])) {
        if (!quote.test(command[i + 1] ?? '')) return out;
        i++;
      }
      out += command[i];
    }
    throw new Error('the literal never closes');
  };

  it('PowerShell reads every real sealed text back unchanged, curly quotes included', () => {
    expect(realTexts.some((text) => text.includes('\u2019'))).toBe(true);
    for (const text of realTexts) expect(powerShellReads(sealCommand(text, 'windows'))).toBe(text);
  });

  it('has a command for each system, each with its own quoting', () => {
    expect(sealCommand("ab|it's|its", 'mac')).toBe("printf '%s' 'ab|it'\\''s|its' | shasum -a 256");
    expect(sealCommand("ab|it's|its", 'windows')).toContain("GetBytes('ab|it''s|its')");
  });

  it('gives the same fingerprint as a standard SHA-256', () => {
    const question = betQuestion('a1b2c3d4');
    expect(createHash('sha256').update(question.seal.text, 'utf8').digest('hex')).toBe(question.seal.hash);
  });

  // The real thing, where a POSIX shell with sha256sum is at hand (Linux, CI, Git Bash).
  const hasShell = (() => {
    try {
      execFileSync('sh', ['-c', 'command -v sha256sum'], { stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  })();
  it.runIf(hasShell)('the command, run in a real shell, prints the fingerprint on the seal', () => {
    for (const text of [betQuestion('a1b2c3d4').seal.text, "9f|it's 3/4 − (−2)² → ?|−13/4"]) {
      const printed = execFileSync('sh', ['-c', sealCommand(text)], { encoding: 'utf8' });
      expect(printed.split(' ')[0]).toBe(createHash('sha256').update(text, 'utf8').digest('hex'));
    }
  });

  it.runIf(hasShell)('and for real sealed texts from every stop', () => {
    // The commands go in as a script on standard input: a command line has a length limit.
    const printed = execFileSync('sh', ['-s'], { input: shellTexts.map((text) => sealCommand(text)).join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 24 });
    const prints = printed.trim().split('\n').map((line) => line.split(' ')[0]);
    expect(prints).toEqual(shellTexts.map((text) => createHash('sha256').update(text, 'utf8').digest('hex')));
  }, 120000);

  // And in PowerShell: Windows PowerShell on Windows, or PowerShell 7 ("pwsh"), which the Linux
  // machines of the CI have too, so this runs on every push and not only on Windows.
  const powerShell = (() => {
    for (const name of ['powershell', 'pwsh']) {
      try {
        execFileSync(name, ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.Major'], { stdio: 'pipe' });
        return name;
      } catch {
        // Not here: try the next one.
      }
    }
    return null;
  })();
  const hasPowerShell = powerShell !== null;
  it.runIf(hasPowerShell)('the Windows command, run in PowerShell, prints the same fingerprint', () => {
    for (const text of [betQuestion('a1b2c3d4').seal.text, "9f|it's 3/4 − (−2)² → ?|−13/4"]) {
      // Sent as base64 of UTF-16, the way PowerShell takes a command whose letters must arrive untouched.
      const encoded = Buffer.from(sealCommand(text, 'windows'), 'utf16le').toString('base64');
      const printed = execFileSync(powerShell!, ['-NoProfile', '-EncodedCommand', encoded], { encoding: 'utf8' });
      expect(printed.trim()).toBe(createHash('sha256').update(text, 'utf8').digest('hex'));
    }
  }, 30000);

  it.runIf(hasPowerShell)('and for real sealed texts from every stop, curly quotes included', () => {
    // A script file with a byte order mark, so that PowerShell reads every letter as UTF-8.
    const dir = mkdtempSync(join(tmpdir(), 'errata-seal-'));
    const file = join(dir, 'check.ps1');
    writeFileSync(file, '\ufeff' + shellTexts.map((text) => sealCommand(text, 'windows')).join('\r\n'), 'utf8');
    try {
      const printed = execFileSync(powerShell!, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { encoding: 'utf8', maxBuffer: 1 << 24 });
      expect(printed.trim().split(/\r?\n/)).toEqual(shellTexts.map((text) => createHash('sha256').update(text, 'utf8').digest('hex')));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120000);

  it('the secret in a seal is 128 bits from the cryptographic source', async () => {
    const { randomSalt } = await import('./salt');
    const a = randomSalt();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(randomSalt()).not.toBe(a);
  });
});
