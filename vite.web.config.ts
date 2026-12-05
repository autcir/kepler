import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { privateOverlay } from './scripts/privateOverlay';
import { rendererCspPlugin } from './scripts/rendererCsp';

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  envDir: resolve(__dirname),
  plugins: [privateOverlay(__dirname), rendererCspPlugin(), react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
  build: {
    outDir: resolve(__dirname, 'out/web'),
    emptyOutDir: true,
  },
});
