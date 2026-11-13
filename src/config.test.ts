import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, coreSecrets, parseConfig, requireSecrets, stripeKeyIsLive } from "./config.ts";
import type { Env } from "./env.ts";

const good: Partial<Env> = {
  SITE_URL: "https://sellyoursoul.dev/",
  ANSWER_MODEL: "claude-opus-5-5",
  PICK_MODEL: "claude-haiku-5-5",
  CHECK_MODEL: "claude-opus-5-5",
  FALLBACK_MODEL: "claude-haiku-5-5",
  MONTHLY_SPEND_CAP_USD: "200",
  PRICE_MICRO: "50000",
  PAYOUTS_ENABLED: "false",
  MAP_MODE: "off",
  HOUSE_WALLET: "placeholder-address",
  STRIPE_API_VERSION: "2026-10-28.endive"
};

test("config: good vars parse; the cap is nano-USD and the price micro-USD", () => {
  const c = parseConfig(good);
  assert.equal(c.siteUrl, "https://sellyoursoul.dev");
  assert.equal(c.monthlyCapNusd, 200_000_000_000);
  assert.equal(c.priceMicro, 50_000);
  assert.equal(c.payoutsEnabled, false);
  assert.equal(c.mapMode, false);
  assert.equal(c.modelStub, false);
});

test("config: a missing var is named and the message holds no value", () => {
  const { PRICE_MICRO: _drop, ...rest } = good;
  assert.throws(
    () => parseConfig(rest),
    (e: unknown) => e instanceof ConfigError && e.names.join() === "PRICE_MICRO" && /PRICE_MICRO/.test(e.message)
  );
});

test("config: bad shapes are named, never echoed", () => {
  const secretish = "not-a-number-zzzz";
  const cases: Array<[keyof Env, string]> = [
    ["MONTHLY_SPEND_CAP_USD", secretish],
    ["MONTHLY_SPEND_CAP_USD", "0"],
    ["PRICE_MICRO", "19999"],
    ["PRICE_MICRO", "200001"],
    ["PRICE_MICRO", "5e4"],
    ["PAYOUTS_ENABLED", "yes"],
    ["MAP_MODE", "maybe"],
    ["ANSWER_MODEL", "Bad Model!"],
    ["SITE_URL", "sellyoursoul.dev"]
  ];
  for (const [name, value] of cases) {
    assert.throws(
      () => parseConfig({ ...good, [name]: value }),
      (e: unknown) => e instanceof ConfigError && e.names.includes(name) && !e.message.includes(value),
      `${name}=${value}`
    );
  }
});

test("config: secrets are checked by name; the stub needs no Anthropic key", () => {
  assert.deepEqual(coreSecrets({}), ["ANTHROPIC_API_KEY", "KEY_PEPPER", "IP_SALT"]);
  assert.deepEqual(coreSecrets({ MODEL_STUB: "1" }), ["KEY_PEPPER", "IP_SALT"]);
  const value = "pepper-value-that-must-not-print";
  assert.throws(
    () => requireSecrets({ KEY_PEPPER: value, IP_SALT: "" }, ["KEY_PEPPER", "IP_SALT"]),
    (e: unknown) => e instanceof ConfigError && e.names.join() === "IP_SALT" && !e.message.includes(value)
  );
  requireSecrets({ KEY_PEPPER: "a", IP_SALT: "b" }, ["KEY_PEPPER", "IP_SALT"]);
});

test("config: a live Stripe key is detected", () => {
  assert.equal(stripeKeyIsLive({ STRIPE_SECRET_KEY: "sk_live_" + "x".repeat(8) }), true);
  assert.equal(stripeKeyIsLive({ STRIPE_SECRET_KEY: "sk_test_" + "x".repeat(8) }), false);
  assert.equal(stripeKeyIsLive({}), false);
});
