import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Builds the volunteer test page into one self-contained HTML file that can be sent as an attachment.
export default defineConfig({
  root: 'gate',
  plugins: [viteSingleFile()],
  build: { outDir: '../dist-gate', emptyOutDir: true, target: 'es2020' },
});
