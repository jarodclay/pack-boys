import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The bundled SDK contains a literal U+FFFD inside a JS string; write it as an escape
// so the single HTML file is clean UTF-8 text for any host that validates it.
const escapeReplacementChar = () => ({
  name: 'escape-replacement-char',
  enforce: 'post',
  writeBundle(opts) {
    const file = resolve(opts.dir || 'dist', 'index.html');
    const html = readFileSync(file, 'utf8');
    if (html.includes('�')) writeFileSync(file, html.replaceAll('�', '\\uFFFD'));
  },
});

export default defineConfig({
  base: './',
  plugins: [viteSingleFile(), escapeReplacementChar()],
  build: { outDir: 'dist', assetsInlineLimit: 100000000, chunkSizeWarningLimit: 4000 },
  server: { host: '127.0.0.1', port: 5173 },
});
