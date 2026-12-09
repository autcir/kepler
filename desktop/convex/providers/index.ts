import * as canvasAgent from './canvas';
import * as asana from './asana';
import * as google from './google';
import * as slack from './slack';
import type { Connected, Provider, Tokens } from './shared';
import { CANVAS } from '../../src/shared/canvasAgent';

export const providers: Record<Provider, {
  authorizeUrl: (state: string, clientId: string, challenge?: string) => string;
  exchange: (code: string, verifier?: string) => Promise<Connected>;
  refresh: (refreshToken: string) => Promise<Tokens>;
  /** Revokes the tokens at the provider when you disconnect; a provider without a revoke endpoint has none. */
  revoke?: (tokens: Tokens) => Promise<void>;
}> = { google, asana, slack, [CANVAS]: canvasAgent };

export { asana, canvasAgent, google, slack };
