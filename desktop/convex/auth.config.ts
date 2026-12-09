// The issuer Convex trusts for signed-in calls: this deployment's own Convex Auth (convex/auth.ts), which signs its
// JWTs with JWT_PRIVATE_KEY and publishes the matching JWKS at /.well-known/jwks.json.
declare const process: { env: Record<string, string | undefined> };

export default {
  providers: [{ domain: process.env.CONVEX_SITE_URL, applicationID: 'convex' }],
};
