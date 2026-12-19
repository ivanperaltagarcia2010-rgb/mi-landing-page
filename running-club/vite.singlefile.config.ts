import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';

// Builds the whole app into ONE self-contained HTML file (JS, CSS, fonts inlined).
// Useful to upload a single file to Netlify. GPS works once served over HTTPS.
const inlineIcons = (): Plugin => ({
  name: 'inline-icons',
  transformIndexHtml(html) {
    const svg = readFileSync(new URL('./public/icon.svg', import.meta.url), 'utf8');
    const png = readFileSync(new URL('./public/icon-192.png', import.meta.url)).toString('base64');
    return html
      .replace('href="./icon.svg"', `href="data:image/svg+xml,${encodeURIComponent(svg)}"`)
      .replace('href="./icon-192.png"', `href="data:image/png;base64,${png}"`);
  },
});

export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'virtual:pwa-register': fileURLToPath(new URL('./build/pwa-stub.ts', import.meta.url)),
    },
  },
  plugins: [react(), viteSingleFile(), inlineIcons()],
  publicDir: false,
  build: { outDir: 'dist-single', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});
