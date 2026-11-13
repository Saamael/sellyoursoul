// Parse and validate the Worker's vars. Errors name the variable and what is wrong with its shape.
// They never repeat a value, so a secret that ends up in the wrong place is not printed.

import type { Env, SecretName } from "./env.ts";

export interface Config {
  siteUrl: string;
  answerModel: string;
  pickModel: string;
  checkModel: string;
  fallbackModel: string;
  /** Monthly Anthropic spend cap in nano-USD. */
  monthlyCapNusd: number;
  /** Price of one answer in micro-USD. */
  priceMicro: number;
  payoutsEnabled: boolean;
  mapMode: boolean;
  houseWallet: string;
  stripeApiVersion: string;
  modelStub: boolean;
}

export class ConfigError extends Error {
  readonly names: string[];
  constructor(names: string[], what: string) {
    super(`Config problem: ${what}: ${names.join(", ")}. The Worker did not start. Set the name${names.length === 1 ? "" : "s"} in wrangler.jsonc or as secrets, then deploy again.`);
    this.name = "ConfigError";
    this.names = names;
  }
}

const MODEL_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const PRICE_MIN = 20_000; // 2¢, matches the souls.price_micro CHECK
const PRICE_MAX = 200_000; // 20¢
const NANO_PER_USD = 1_000_000_000;

function digits(v: unknown): number | null {
  if (typeof v !== "string" || !/^\d{1,12}$/.test(v)) return null;
  const n = Number(v);
  return Number.isSafeInteger(n) ? n : null;
}

/** Validate the vars. Secrets are checked separately by `requireSecrets`, because not every path needs all of them. */
export function parseConfig(env: Partial<Env>): Config {
  const bad: string[] = [];
  const missing: string[] = [];

  const text = (name: keyof Env): string => {
    const v = env[name];
    if (typeof v !== "string" || v.trim() === "") {
      missing.push(name);
      return "";
    }
    return v;
  };

  const model = (name: "ANSWER_MODEL" | "PICK_MODEL" | "CHECK_MODEL" | "FALLBACK_MODEL"): string => {
    const v = text(name);
    if (v !== "" && !MODEL_RE.test(v)) bad.push(name);
    return v;
  };

  const flag = (name: "PAYOUTS_ENABLED"): boolean => {
    const v = text(name);
    if (v !== "" && v !== "true" && v !== "false") bad.push(name);
    return v === "true";
  };

  const siteUrl = text("SITE_URL").replace(/\/+$/, "");
  if (siteUrl !== "" && !/^https?:\/\/[^\s/]+$/.test(siteUrl)) bad.push("SITE_URL");

  const answerModel = model("ANSWER_MODEL");
  const pickModel = model("PICK_MODEL");
  const checkModel = model("CHECK_MODEL");
  const fallbackModel = model("FALLBACK_MODEL");

  const capRaw = text("MONTHLY_SPEND_CAP_USD");
  const capUsd = capRaw === "" ? 0 : digits(capRaw);
  if (capRaw !== "" && (capUsd === null || capUsd < 1 || capUsd > 100_000)) bad.push("MONTHLY_SPEND_CAP_USD");

  const priceRaw = text("PRICE_MICRO");
  const priceMicro = priceRaw === "" ? 0 : digits(priceRaw);
  if (priceRaw !== "" && (priceMicro === null || priceMicro < PRICE_MIN || priceMicro > PRICE_MAX)) bad.push("PRICE_MICRO");

  const payoutsEnabled = flag("PAYOUTS_ENABLED");

  const mapRaw = text("MAP_MODE");
  if (mapRaw !== "" && mapRaw !== "on" && mapRaw !== "off") bad.push("MAP_MODE");

  const houseWallet = text("HOUSE_WALLET");
  const stripeApiVersion = text("STRIPE_API_VERSION");

  if (missing.length > 0) throw new ConfigError(missing, "missing var");
  if (bad.length > 0) throw new ConfigError(bad, "value has the wrong shape for");

  return {
    siteUrl,
    answerModel,
    pickModel,
    checkModel,
    fallbackModel,
    monthlyCapNusd: (capUsd ?? 0) * NANO_PER_USD,
    priceMicro: priceMicro ?? 0,
    payoutsEnabled,
    mapMode: mapRaw === "on",
    houseWallet,
    stripeApiVersion,
    modelStub: env.MODEL_STUB === "1"
  };
}

/** Secrets every request path needs. `ANTHROPIC_API_KEY` is not needed while the model stub is on. */
export function coreSecrets(env: Partial<Env>): SecretName[] {
  return env.MODEL_STUB === "1" ? ["KEY_PEPPER", "IP_SALT"] : ["ANTHROPIC_API_KEY", "KEY_PEPPER", "IP_SALT"];
}

/** Throw when a named secret is missing or empty. The message names the variable, never a value. */
export function requireSecrets(env: Partial<Env>, names: readonly SecretName[]): void {
  const missing = names.filter((n) => {
    const v = env[n];
    return typeof v !== "string" || v.length === 0;
  });
  if (missing.length > 0) throw new ConfigError(missing, "missing secret");
}

/** Whether the Stripe key is a live key. Top-up routes refuse to start with one (design 10). */
export function stripeKeyIsLive(env: Partial<Env>): boolean {
  const k = env.STRIPE_SECRET_KEY;
  return typeof k === "string" && (k.startsWith("sk_live_") || k.startsWith("rk_live_"));
}
