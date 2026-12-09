// The deployment's external origins, read from its Convex env (npx convex env set). Each is read when it is used, so
// a missing one fails only the feature that needs it, with an error that names the variable.
import { CAPY_API } from '../src/shared/config';

declare const process: { env: Record<string, string | undefined> };

function env(name: string, fallback?: string): string {
  const value = process.env[name] || fallback;
  if (!value) throw new Error(`${name} is not set`);
  return value.replace(/\/+$/, '');
}

/** This deployment's HTTP actions origin (https://<deployment>.convex.site), which Convex sets on every deployment. */
export const siteUrl = (): string => env('CONVEX_SITE_URL');

/**
 * Capy's REST API for a connection with no Capy server set: CAPY_API_URL, else Capy's own (CAPY_API). A Capy server set in
 * Settings → Agents comes first (adapters/capy.ts capyApiOf).
 */
export const capyApi = (): string => env('CAPY_API_URL', CAPY_API);
