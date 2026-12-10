import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` makes the site in dist/.
// `npm run build:single` makes one self-contained HTML file in dist-single/, handy to send and try offline.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', target: 'es2020' },
  test: { include: ['src/**/*.test.ts'] },
}));
