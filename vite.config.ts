import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { execSync } from 'node:child_process';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` makes the site in dist/.
// `npm run build:single` makes one self-contained HTML file in dist-single/, handy to send and try offline.

/**
 * Writes the service worker that makes the site work with no connection. It knows the exact list
 * of files of this build, keeps them, and answers from that copy. A new build has a new list,
 * so the copy is replaced as a whole.
 */
function serviceWorker(): Plugin {
  return {
    name: 'errata-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((file) => !file.endsWith('.map'));
      const extra = existsSync('public') ? readdirSync('public') : [];
      const files = [...new Set(['index.html', ...built, ...extra])].sort();
      const hash = createHash('sha256').update(files.join('|'));
      for (const file of extra) hash.update(readFileSync(`public/${file}`));
      for (const file of built) {
        const item = bundle[file];
        hash.update(item.type === 'asset' ? String(item.source).length.toString() : item.code);
      }
      const version = hash.digest('hex').slice(0, 12);
      // The words of each language are not kept in advance: a student uses one language, and
      // keeping five would spend their data on four they never open. The one in use is kept the
      // first time it is fetched (see the fetch handler below).
      const assets = ['./', ...files.filter((file) => !/\/(?:ui|content)\.[a-z]{2}-/.test(file)).map((file) => `./${file}`)];
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `// Errata works with no connection: this keeps a copy of the app's own files.
// It never stores what you type and never talks to any other server.
const CACHE = 'errata-${version}';
const FILES = ${JSON.stringify(assets)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith('errata-') && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  // Matched by address alone: servers add "Vary" headers that would make an identical file look different.
  const kept = (address) => caches.match(address, { ignoreSearch: true, ignoreVary: true });
  // The page itself comes from the network when there is one, so a new version is used as soon
  // as it is published: a page from the old copy would ask for files the new version no longer
  // has. With no connection, or none within three seconds, it comes from the copy kept here.
  if (request.mode === 'navigate') {
    event.respondWith(new Promise((resolve) => {
      let done = false;
      const fallback = () => { if (!done) { done = true; resolve(kept('./index.html').then((page) => page || fetch(request))); } };
      const timer = setTimeout(fallback, 3000);
      fetch(request).then((answer) => {
        if (!answer.ok) return fallback();
        clearTimeout(timer);
        if (!done) { done = true; resolve(answer); }
      }, fallback);
    }));
    return;
  }
  event.respondWith(kept(request.url).then((hit) => hit || fetch(request).then((answer) => {
    // A language's words, fetched for the first time: keep them, so that language works offline too.
    if (answer.ok && /\\/(?:ui|content)\\.[a-z]{2}-[^/]+\\.js$/.test(request.url)) {
      const copy = answer.clone();
      caches.open(CACHE).then((cache) => cache.put(request.url, copy));
    }
    return answer;
  })));
});
`,
      });
    },
  };
}

/** The security headers the published site is served with, also used by \`npm run preview\`. */
function securityHeaders(): Record<string, string> {
  const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> };
  const all = config.headers.find((rule) => rule.source === '/(.*)');
  return Object.fromEntries((all?.headers ?? []).filter((h) => h.key !== 'Strict-Transport-Security').map((h) => [h.key, h.value]));
}

/**
 * Which version this is, shown in Settings, so that before filming or a class it is easy to see
 * that a phone has the newest one: the build's date and time, and the commit when git is at hand.
 */
function buildVersion(): string {
  let commit = '';
  try {
    commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    // Built without git (Vercel's builder gets the files, not the history): the deploy passes it in.
    commit = (process.env.ERRATA_COMMIT ?? process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7);
  }
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  return commit ? `${stamp} UTC · ${commit}` : `${stamp} UTC`;
}

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __ERRATA_VERSION__: JSON.stringify(buildVersion()) },
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [serviceWorker()])],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', target: 'es2020' },
  preview: { headers: securityHeaders() },
  test: { include: ['src/**/*.test.ts'] },
}));
