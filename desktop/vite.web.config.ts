import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const WEB_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' ws: wss: https:",
].join('; ');

function cspTransformPlugin(): Plugin {
  return {
    name: 'kepler-web-csp',
    transformIndexHtml(html) {
      return html.replace(/%YOJI_CSP%/g, WEB_CSP);
    },
  };
}

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  envDir: __dirname,
  plugins: [react(), cspTransformPlugin()],
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
    ws: false,
  },
  build: {
    outDir: resolve(__dirname, 'out/web'),
    emptyOutDir: true,
    sourcemap: false,
  },
});
