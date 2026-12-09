import { build } from 'vite';

await build({
  configFile: false,
  mode: 'production',
  ssr: { noExternal: true },
  build: {
    ssr: 'scripts/vdo-browser-mcp.mjs',
    outDir: 'out/vdo-tools',
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: 'vdo-browser-mcp.mjs' } },
  },
});
