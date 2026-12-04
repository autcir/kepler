import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { privateOverlay } from './scripts/privateOverlay';

function keplerWebPlugin(): Plugin {
  const virtualNullModule = '\0kepler-web-noop';
  return {
    name: 'kepler-web-html',
    enforce: 'pre',
    transformIndexHtml(html) {
      return html.replace(/<meta\s+http-equiv="Content-Security-Policy"\s+content="%YOJI_CSP%"\s*\/?>\s*/i, '');
    },
    resolveId(source, importer) {
      if (!importer) return null;
      const normalized = importer.replaceAll('\\', '/');
      if (
        (source === './TrayApp' || source === './QuickWindow' || source === './data' || source === './store') &&
        (normalized.endsWith('/src/renderer/src/main.tsx') || normalized.endsWith('/src/renderer/src/theme.ts'))
      ) {
        return virtualNullModule;
      }
      return null;
    },
    load(id) {
      if (id === virtualNullModule) {
        return [
          'export const TrayApp = () => null;',
          'export const QuickWindow = () => null;',
          'export const connect = () => undefined;',
          'export const toast = () => undefined;',
          'export const errorText = (e) => (e instanceof Error ? e.message : String(e));',
        ].join('\n');
      }
      return null;
    },
  };
}

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: '/',
  plugins: [privateOverlay(__dirname), keplerWebPlugin(), react()],
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
    },
  },
  server: {
    hmr: false,
    ws: false,
  },
  build: {
    outDir: resolve(__dirname, 'out/web'),
    emptyOutDir: true,
    sourcemap: false,
  },
});
