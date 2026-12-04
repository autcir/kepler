import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { privateOverlay } from './scripts/privateOverlay';
import { rendererCspPlugin } from './scripts/rendererCsp';

function webFontsCspPlugin(): Plugin {
  return {
    name: 'kepler-web-fonts-csp',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html
          .replace("style-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com")
          .replace("font-src 'self'", "font-src 'self' https://fonts.gstatic.com");
      },
    },
  };
}

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  envDir: resolve(__dirname),
  plugins: [privateOverlay(__dirname), rendererCspPlugin(), webFontsCspPlugin(), react()],
  build: {
    outDir: resolve(__dirname, 'out/web'),
    emptyOutDir: true,
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
