import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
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

  // And on Windows, where PowerShell is at hand.
  const hasPowerShell = (() => {
    try {
      execFileSync('powershell', ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.Major'], { stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  })();
  it.runIf(hasPowerShell)('the Windows command, run in PowerShell, prints the same fingerprint', () => {
    for (const text of [betQuestion('a1b2c3d4').seal.text, "9f|it's 3/4 − (−2)² → ?|−13/4"]) {
      // Sent as base64 of UTF-16, the way PowerShell takes a command whose letters must arrive untouched.
      const encoded = Buffer.from(sealCommand(text, 'windows'), 'utf16le').toString('base64');
      const printed = execFileSync('powershell', ['-NoProfile', '-EncodedCommand', encoded], { encoding: 'utf8' });
      expect(printed.trim()).toBe(createHash('sha256').update(text, 'utf8').digest('hex'));
    }
  }, 30000);

  it('the secret in a seal is 128 bits from the cryptographic source', async () => {
    const { randomSalt } = await import('./salt');
    const a = randomSalt();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(randomSalt()).not.toBe(a);
  });
});
