// Where a saved result comes from: the commit it was run on, and whether the code had changes
// not yet committed. Every benchmark writes this into its JSON, so any number in the README can
// be traced back to the exact code that produced it.
import { execSync } from 'node:child_process';

export function provenance(): { commit: string; uncommittedChanges: boolean; node: string } {
  const run = (command: string): string => {
    try {
      return execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return '';
    }
  };
  return {
    commit: run('git rev-parse --short HEAD') || 'unknown',
    // Only changes to the code count: the app, the tools and the build settings, not documents
    // or results.
    uncommittedChanges: run('git status --porcelain').split('\n').some((line) => /^.. (src\/|tools\/|package|vite\.config|tsconfig)/.test(line)),
    node: process.version,
  };
}
