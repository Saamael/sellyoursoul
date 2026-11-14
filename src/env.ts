// The Worker's bindings, vars and secrets. Matches wrangler.jsonc and .dev.vars.example.
// Secrets may be missing at runtime, so they are typed as optional; src/config.ts checks them.

export interface Env {
  // Bindings
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: D1Database;
  SOULS: R2Bucket;
  RL_IP: RateLimit;
  RL_KEY: RateLimit;
  RL_MINT: RateLimit;
  RL_UP: RateLimit;

  // Vars (wrangler.jsonc). All strings.
  SITE_URL: string;
  ANSWER_MODEL: string;
  PICK_MODEL: string;
  CHECK_MODEL: string;
  FALLBACK_MODEL: string;
  MONTHLY_SPEND_CAP_USD: string;
  PRICE_MICRO: string;
  PAYOUTS_ENABLED: string;
  MAP_MODE: string;
  HOUSE_WALLET: string;
  STRIPE_API_VERSION: string;

  // Secrets (wrangler secret put, or .dev.vars locally)
  ANTHROPIC_API_KEY?: string;
  KEY_PEPPER?: string;
  IP_SALT?: string;
  TURNSTILE_SECRET_KEY?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  ADMIN_SECRET?: string;

  // Public, not secret: the Turnstile site key the pages show (GET /api/site). Set it as a var or a secret.
  TURNSTILE_SITE_KEY?: string;

  // Local and test only
  MODEL_STUB?: string;
}

export const SECRET_NAMES = [
  "ANTHROPIC_API_KEY",
  "KEY_PEPPER",
  "IP_SALT",
  "TURNSTILE_SECRET_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "ADMIN_SECRET"
] as const;

export type SecretName = (typeof SECRET_NAMES)[number];
