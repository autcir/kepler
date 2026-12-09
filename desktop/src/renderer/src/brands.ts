// Third-party marks: Capy, the integrations (Google Calendar, Slack, Asana, ElevenLabs), Claude and the model companies
// ProviderMark draws. Each is its owner's mark as the brand publishes it, kept in src/shared/brands so the Mac, the
// phone and the open-source build all draw the same files (TRADEMARKS.md, Third-party marks).
const files = import.meta.glob<string>('../../shared/brands/*.{svg,png}', { eager: true, import: 'default' });
const byName = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')), url]));

export const BRANDS = [
  'google',
  'slack',
  'asana',
  'elevenlabs',
  'claude',
  'claude-clay',
  'capy-light',
  'capy-dark',
  'anthropic',
  'openai',
  'openai-light',
  'openai-dark',
  'gemini',
  'grok',
  'kimi-light',
  'kimi-dark',
  'zai',
  'deepseek',
  'qwen-light',
  'qwen-dark',
  'minimax',
  'xiaomi',
  'hunyuan',
  'longcat',
  'meta',
  'nvidia',
  'mistral',
  'particle',
] as const;
export type Brand = (typeof BRANDS)[number];

/** The URL of a brand's file, an SVG or, where the brand publishes only an image, a PNG. brands.test.ts checks that every Brand has its file. */
export const brandLogo = (brand: Brand): string => byName[brand]!;
