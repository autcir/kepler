// Speech-to-text services voice input can use: ElevenLabs Scribe on the user's own key (Settings › Integrations) and
// Gemini Flash on the deployment's GEMINI_API_KEY. Each takes one recorded clip and answers its text.
import { fetchText, MB } from '../net';
import { ProviderError } from './shared';

const ELEVENLABS = 'https://api.elevenlabs.io/v1';
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
/** Scribe's newest batch model. */
export const SCRIBE_MODEL = 'scribe_v3';
/** The Flash model Gemini transcribes with. Google routes a retired Flash to its successor. */
export const GEMINI_MODEL = 'gemini-3.8-flash';

/** A clip's text; `truncated` when the service's output cap cut it. */
export interface Heard { text: string; truncated?: true }

/** A service's refusal as a ProviderError, keeping its status and, when it names one, its reason. */
function refusal(name: string, status: number, text: string, retryAfter: string | null): ProviderError {
  let message = text.slice(0, 200), code: string | undefined;
  try {
    const j = JSON.parse(text) as { detail?: { status?: string; message?: string } | string; error?: { message?: string; status?: string } };
    if (typeof j.detail === 'object') ({ status: code, message = message } = j.detail);
    else if (typeof j.detail === 'string') message = j.detail;
    else if (j.error) ({ status: code, message = message } = j.error);
  } catch { /* not JSON */ }
  return new ProviderError(`${name} answered ${status}${message ? `: ${message}` : ''}`, status, code, Number(retryAfter) || undefined);
}

async function send<T>(name: string, url: string, init: RequestInit & { headers: Record<string, string> }, timeoutMs = 120_000): Promise<T> {
  const { res, text } = await fetchText(url, init, { name, timeoutMs, maxBytes: 4 * MB });
  if (!res.ok) throw refusal(name, res.status, text, res.headers.get('retry-after'));
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ProviderError(`${name} sent an unreadable reply`, 502);
  }
}

/**
 * Proves an ElevenLabs key before it's saved, by reading the account it belongs to. A key limited to speech to text
 * may lack the account permission: ElevenLabs still names it as missing_permissions rather than invalid, so it passes.
 */
export async function checkElevenLabsKey(apiKey: string): Promise<void> {
  try {
    await send('ElevenLabs', `${ELEVENLABS}/user`, { headers: { 'xi-api-key': apiKey } }, 20_000);
  } catch (e) {
    if (e instanceof ProviderError && e.code === 'missing_permissions') return;
    if (e instanceof ProviderError && (e.status === 401 || e.status === 403)) throw new ProviderError('ElevenLabs refused that key', e.status, e.code);
    throw e;
  }
}

/** One clip through Scribe. Audio events such as (laughter) are left out, since the text goes into a message. */
export async function scribe(apiKey: string, audio: ArrayBuffer, mimeType: string): Promise<Heard> {
  const body = new FormData();
  body.append('model_id', SCRIBE_MODEL);
  body.append('tag_audio_events', 'false');
  body.append('timestamps_granularity', 'none');
  body.append('file', new Blob([audio], { type: mimeType }), `clip.${mimeType.includes('mp4') ? 'm4a' : mimeType.split('/')[1]?.split(';')[0] || 'audio'}`);
  const r = await send<{ text?: unknown }>('ElevenLabs', `${ELEVENLABS}/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': apiKey }, body });
  if (typeof r.text !== 'string') throw new ProviderError('ElevenLabs sent no transcript', 502);
  return { text: r.text };
}

const ASK = 'Transcribe the speech in this recording word for word, in the language spoken. Reply with the transcript only, with no notes or labels. If nobody speaks, reply with nothing.';

/** One clip through Gemini Flash, sent inline (a clip stays far under its 20 MB request limit). */
export async function gemini(apiKey: string, audio: ArrayBuffer, mimeType: string): Promise<Heard> {
  const r = await send<{ candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[] }>('Gemini', `${GEMINI}/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: ASK }, { inline_data: { mime_type: mimeType.split(';')[0], data: base64(audio) } }] }], generationConfig: { temperature: 0 } }),
  });
  const c = r.candidates?.[0];
  if (!c) throw new ProviderError('Gemini sent no transcript', 502);
  const text = (c.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  return c.finishReason === 'MAX_TOKENS' ? { text, truncated: true } : { text };
}

export function base64(audio: ArrayBuffer): string {
  const bytes = new Uint8Array(audio);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
