// The Worker's bindings, vars and secrets. Matches wrangler.jsonc and .dev.vars.example.
// Secrets may be missing at runtime, so they are typed as optional; src/config.ts checks them.
// Payment settings (x402, top-ups, PayPal, payouts) are read by src/payments/config.ts and listed in PaymentsEnv.

import type { PaymentsEnv } from "./payments/config.ts";

export interface Env extends PaymentsEnv {
  // Bindings
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: D1Database;
  SOULS: R2Bucket;
  RL_IP: RateLimit;
  RL_KEY: RateLimit;
  RL_MINT: RateLimit;
  RL_UP: RateLimit;
  /** Cloudflare Images: shrinks a generated soul picture to a small WebP (src/souls/look-jobs.ts). Optional. */
  IMAGES?: ImagesBinding;
  /** The key door's storage: OAuth clients, grants and tokens (src/mcp/door.ts). Without it the door is shut and /mcp takes keys only. */
  OAUTH_KV?: KVNamespace;

  // Vars (wrangler.jsonc). All strings.
  SITE_URL: string;
  VISION_MCP_URL?: string;
  VISION_MCP_BEARER_TOKEN?: string;
  VISION_EDGE_WASM?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** HMAC key for stored email digests (security.md). Different from KEY_PEPPER. */
  EMAIL_PEPPER?: string;
  KOTSU_ALLOW_DEV_GOOGLE_MOCK?: string;
  ANSWER_MODEL: string;
  PICK_MODEL: string;
  CHECK_MODEL: string;
  FALLBACK_MODEL: string;
  MONTHLY_SPEND_CAP_USD: string;
  PRICE_MICRO: string;
  PAYOUTS_ENABLED: string;
  MAP_MODE: string;
  HOUSE_WALLET: string;

  // Secrets (wrangler secret put, or .dev.vars locally)
  ANTHROPIC_API_KEY?: string;
  KEY_PEPPER?: string;
  IP_SALT?: string;
  /** Free keys agents may take for themselves per UTC day, for everyone (POST /api/keys/agent). Default 25; 0 switches it off. */
  AGENT_KEYS_PER_DAY?: string;
  /** Free starts for new x402 wallets, all together, per UTC day (src/api/x402.ts). 0 switches them off. */
  X402_FREE_STARTS_PER_DAY?: string;
  /** Free browser keys per UTC day, for everyone (POST /api/keys/demo). Default 50; 0 switches them off. */
  BROWSER_KEYS_PER_DAY?: string;
  /** Ask the page for a device mark before a free key: "off", "non_eu" (default) or "all". */
  DEVICE_MARK?: string;
  /** "on" (default) refuses free browser keys on hosting and VPN networks; "off" does not. */
  CANDLE_HOSTING_BLOCK?: string;
  TURNSTILE_SECRET_KEY?: string;
  ADMIN_SECRET?: string;
  /** Leonardo's API key. With it, every new public soul gets its own picture (src/souls/look-jobs.ts). Without it, none is made. */
  LEONARDO_API_KEY?: string;
  /** The most soul pictures started in one UTC day, for everyone. Default 20; 0 switches pictures off. */
  LOOKS_PER_DAY?: string;
  /** The farming watch's email to the founder (src/watch/notify.ts): Loops (key, template id, ALERT_EMAIL_TO) or Resend (key, ALERT_EMAIL_TO, ALERT_EMAIL_FROM). */
  LOOPS_API_KEY?: string;
  LOOPS_ALERT_TEMPLATE_ID?: string;
  RESEND_API_KEY?: string;
  ALERT_EMAIL_TO?: string;
  ALERT_EMAIL_FROM?: string;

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
  "ADMIN_SECRET",
  "CDP_API_KEY_ID",
  "CDP_API_KEY_SECRET",
  "PAYPAL_CLIENT_ID",
  "PAYPAL_CLIENT_SECRET",
  "PAYPAL_WEBHOOK_ID",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET"
] as const;

export type SecretName = (typeof SECRET_NAMES)[number];
