// The external web origins the apps link to, in one place. The Mac app, the phone app and Convex share this file. The Convex backend
// reads its own API origins from the deployment env (convex/config.ts); these are the pages people open. The agent's
// own pages come from the deployment, with its connection (Connection.web).
/** Capy's web app: threads, issues and Captain avatars. */
export const CAPY_WEB = 'https://capy.ai';

/** Capy's REST API, when neither the Capy connection's server (capyServer.ts) nor CAPY_API_URL names another. */
export const CAPY_API = 'https://api.capy.ai/api/v1';

let web = CAPY_WEB;

/**
 * The Capy web app this app links to: CAPY_WEB, or the web address of the Capy server the connection was saved with
 * (Settings → Agents → Capy → Advanced), which each app sets with setCapyWeb as the connection loads. Convex never sets
 * it: what the backend builds takes the connection's own server (adapters/capy.ts).
 */
export const capyWeb = (): string => web;

/** Points capyWeb at a Capy server's web address, or back at CAPY_WEB with none. */
export function setCapyWeb(origin?: string | null): void {
  web = origin || CAPY_WEB;
}
