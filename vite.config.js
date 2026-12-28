import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {readdirSync, readFileSync} from 'node:fs';

// pdf.js loads its image decoders by file name, so they keep their names (no hash) in dist/pdfjs-wasm.
const pdfjsWasm = () => ({
  name: 'pdfjs-wasm',
  apply: 'build',
  generateBundle() {
    const dir = new URL('./node_modules/pdfjs-dist/wasm/', import.meta.url);
    for (const file of readdirSync(dir)) this.emitFile({type: 'asset', fileName: `pdfjs-wasm/${file}`, source: readFileSync(new URL(file, dir))});
  },
});

// The Worker serves ./dist as static assets (see wrangler.toml). Everything runs in the browser.
export default defineConfig({
  plugins: [react(), pdfjsWasm()],
  build: {outDir: 'dist', chunkSizeWarningLimit: 4000},
});
