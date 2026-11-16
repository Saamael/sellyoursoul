// The farming watch (src/watch/, src/api/admin-watch.ts) in workerd, on rows seeded straight into D1.
// Each rule: the case that fires and the nearest case that must not. The scan: one open alert per subject and rule,
// payouts held only when paid answers are involved, a cleared alert stays quiet for 7 days. The email: off without
// its three settings, sent once, tried again after a failure, and holds no key id or network value. The founder
// routes: closed without the secret, every switch and its opposite, each one written to payment_events.
// Every test uses its own clock far from the others, so rows of one test never fall inside another's window.
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorker } from "../../src/index.ts";
import type { Env } from "../../src/env.ts";
import { setSink } from "../../src/log/redact.ts";
import { DAY_MS, detect, HOUR_MS, LIMITS, type Finding } from "../../src/watch/detect.ts";
import { purgeWatch, runWatch, SNOOZE_DAYS } from "../../src/watch/scan.ts";
import { loopsAlertsText, LOOPS_VARIABLE_MAX, notifyChannel, notifyConfigured } from "../../src/watch/notify.ts";
import { payable } from "../../src/payments/earnings.ts";

const db = env.DB;
const SECRET = `adm-${crypto.randomUUID()}-${crypto.randomUUID()}`;
const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);
const net = () => crypto.randomUUID().replace(/-/g, "").repeat(2);

/** A clock for one test: years apart from every other test's, so their windows never overlap. */
let era = 0;
const clock = (): number => Date.UTC(2030 + era++, 0, 15, 12, 0, 0);

let restoreSink: () => void = () => {};
beforeEach(() => {
  restoreSink = setSink(() => {});
});
afterEach(() => restoreSink());

// ---------- seeds ----------

async function seedSoul(o: { origin?: string; at: number; balance?: number; demo?: boolean }): Promise<string> {
  const id = `soul_w${uid()}`;
  const bal = `seller:${id}`;
  const stmts = [
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'seller', ?, ?)").bind(bal, o.balance ?? 0, o.at),
    db
      .prepare(
        `INSERT INTO souls (id, slug, name, status, is_demo, public, live_version, seller_balance_id, nonce, created_at, updated_at)
         VALUES (?, ?, ?, 'listed', ?, 1, 1, ?, 'abc123abc123', ?, ?)`,
      )
      .bind(id, `w-${uid()}`, `Watched ${id.slice(-4)}`, o.demo ? 1 : 0, bal, o.at, o.at),
  ];
  if (o.origin) stmts.push(db.prepare("INSERT INTO soul_origins (soul_id, net, created_at) VALUES (?, ?, ?)").bind(id, o.origin, o.at));
  await db.batch(stmts);
  return id;
}

async function seedKey(o: { at: number; origin?: string; door?: "browser" | "agent" }): Promise<string> {
  const id = `key_w${uid()}`;
  const stmts = [
    db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(`buyer:${id}`, o.at),
    db.prepare("INSERT INTO api_keys (id, key_hash, balance_id, kind, created_at) VALUES (?, ?, ?, 'demo', ?)").bind(id, `hash-${id}`, `buyer:${id}`, o.at),
  ];
  if (o.origin) stmts.push(db.prepare("INSERT INTO key_origins (key_id, door, net, created_at) VALUES (?, ?, ?, ?)").bind(id, o.door ?? "browser", o.origin, o.at));
  await db.batch(stmts);
  return id;
}

async function seedAnswers(soulId: string, keyId: string, count: number, o: { at: number; funding?: "paid" | "free"; net?: string; status?: string }): Promise<void> {
  const funding = o.funding ?? "free";
  const status = o.status ?? "answered";
  const stmts: D1PreparedStatement[] = [];
  for (let i = 0; i < count; i++) {
    const id = `ans_w${uid()}`;
    stmts.push(
      db
        .prepare(
          `INSERT INTO answers (id, soul_id, soul_version, payer, api_key_id, idem_key, channel, status, price_micro, seller_micro, house_micro, funding, created_at, settled_at)
           VALUES (?, ?, 1, 'credit', ?, ?, 'web', ?, 50000, ?, ?, ?, ?, ?)`,
        )
        .bind(id, soulId, keyId, `idem-${id}`, status, funding === "paid" ? 35000 : 0, funding === "paid" ? 15000 : 0, funding, o.at, o.at),
    );
    if (o.net) stmts.push(db.prepare("INSERT INTO answer_origins (answer_id, soul_id, key_id, net, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, soulId, keyId, o.net, o.at));
  }
  for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
}

const of = (found: Finding[], soulId: string, rule: string): Finding | undefined => found.find((f) => f.subjectId === soulId && f.rule === rule);
const holdOf = async (soulId: string) => db.prepare("SELECT payout_hold_at AS at, payout_hold_reason AS reason FROM souls WHERE id = ?").bind(soulId).first<{ at: number | null; reason: string | null }>();
const alertsOf = async (subjectId: string) => (await db.prepare("SELECT * FROM watch_alerts WHERE subject_id = ? ORDER BY created_at").bind(subjectId).all<Record<string, any>>()).results;

// ---------- the rules ----------

describe("watch rules", () => {
  it("owner_network: paid answers from the network the soul was uploaded from mean a hold; a few free ones mean nothing", async () => {
    const now = clock();
    const home = net();
    const soul = await seedSoul({ origin: home, at: now - 3 * DAY_MS });
    const key = await seedKey({ at: now - 2 * DAY_MS });
    await seedAnswers(soul, key, LIMITS.ownerPaidHold, { at: now - HOUR_MS, funding: "paid", net: home });
    const f = of(await detect(db, now), soul, "owner_network");
    expect(f?.severity).toBe("hold");
    expect(f?.facts.paid_answers).toBe(LIMITS.ownerPaidHold);

    // An owner trying their own soul with one free key: 5 free answers, under the line.
    const quiet = await seedSoul({ origin: home, at: now - 3 * DAY_MS });
    await seedAnswers(quiet, key, 5, { at: now - HOUR_MS, net: home });
    expect(of(await detect(db, now), quiet, "owner_network")).toBeUndefined();
  });

  it("owner_network: the key's own origin counts too, and many free answers raise a watch, not a hold", async () => {
    const now = clock();
    const home = net();
    const soul = await seedSoul({ origin: home, at: now - 3 * DAY_MS });
    // The key was made on the owner's network; the questions came through another one.
    const key = await seedKey({ at: now - 2 * DAY_MS, origin: home });
    await seedAnswers(soul, key, LIMITS.ownerAnyWatch, { at: now - HOUR_MS, net: net() });
    const f = of(await detect(db, now), soul, "owner_network");
    expect(f?.severity).toBe("watch");
    // Answers from somewhere else are not the owner's.
    const other = await seedSoul({ origin: net(), at: now - 3 * DAY_MS });
    await seedAnswers(other, await seedKey({ at: now - 2 * DAY_MS, origin: net() }), 30, { at: now - HOUR_MS, funding: "paid", net: net() });
    expect(of(await detect(db, now), other, "owner_network")).toBeUndefined();
  });

  it("one_buyer_majority: one key with more than half of at least 20 paid answers", async () => {
    const now = clock();
    const soul = await seedSoul({ at: now - 9 * DAY_MS });
    const big = await seedKey({ at: now - 8 * DAY_MS });
    const small = await seedKey({ at: now - 8 * DAY_MS });
    await seedAnswers(soul, big, 11, { at: now - DAY_MS, funding: "paid" });
    await seedAnswers(soul, small, 9, { at: now - DAY_MS, funding: "paid" });
    const f = of(await detect(db, now), soul, "one_buyer_majority");
    expect(f?.severity).toBe("hold");
    expect(f?.facts).toMatchObject({ paid_answers: 20, top_buyer_answers: 11, buyers: 2 });

    const even = await seedSoul({ at: now - 9 * DAY_MS });
    await seedAnswers(even, big, 10, { at: now - DAY_MS, funding: "paid" });
    await seedAnswers(even, small, 10, { at: now - DAY_MS, funding: "paid" });
    const few = await seedSoul({ at: now - 9 * DAY_MS });
    await seedAnswers(few, big, 19, { at: now - DAY_MS, funding: "paid" });
    const found = await detect(db, now);
    expect(of(found, even, "one_buyer_majority")).toBeUndefined();
    expect(of(found, few, "one_buyer_majority")).toBeUndefined();
  });

  it("fresh_key_swarm: many new keys that ask this soul and no other; old or busy keys are not a swarm", async () => {
    const now = clock();
    const soul = await seedSoul({ at: now - 9 * DAY_MS });
    for (let i = 0; i < LIMITS.swarmMinKeys; i++) await seedAnswers(soul, await seedKey({ at: now - 2 * HOUR_MS }), 2, { at: now - HOUR_MS });
    const f = of(await detect(db, now), soul, "fresh_key_swarm");
    expect(f?.severity).toBe("watch");
    expect(f?.facts).toMatchObject({ keys: 8, new_single_soul_keys: 8 });
    expect((f?.facts.top_keys as unknown[]).length).toBe(8);

    // The same number of keys, but they are old, and they ask other souls too: ordinary buyers.
    const normal = await seedSoul({ at: now - 9 * DAY_MS });
    const elsewhere = await seedSoul({ at: now - 9 * DAY_MS });
    for (let i = 0; i < LIMITS.swarmMinKeys; i++) {
      const k = await seedKey({ at: now - 20 * DAY_MS });
      await seedAnswers(normal, k, 1, { at: now - HOUR_MS });
      await seedAnswers(elsewhere, k, 1, { at: now - 5 * DAY_MS });
    }
    expect(of(await detect(db, now), normal, "fresh_key_swarm")).toBeUndefined();
  });

  it("fresh_key_swarm with paid answers from the new keys is a hold", async () => {
    const now = clock();
    const soul = await seedSoul({ at: now - 9 * DAY_MS });
    for (let i = 0; i < LIMITS.swarmMinKeys; i++) await seedAnswers(soul, await seedKey({ at: now - 2 * HOUR_MS }), 1, { at: now - HOUR_MS, funding: "paid" });
    expect(of(await detect(db, now), soul, "fresh_key_swarm")?.severity).toBe("hold");
  });

  it("few_networks: six keys from two networks fire, six keys from three do not", async () => {
    const now = clock();
    const [a, b, c] = [net(), net(), net()];
    const soul = await seedSoul({ at: now - 9 * DAY_MS });
    const wide = await seedSoul({ at: now - 9 * DAY_MS });
    for (let i = 0; i < LIMITS.fewNetMinKeys; i++) {
      const k = await seedKey({ at: now - 20 * DAY_MS });
      await seedAnswers(soul, k, 1, { at: now - HOUR_MS, net: i % 2 === 0 ? a : b });
      await seedAnswers(wide, k, 1, { at: now - HOUR_MS, net: [a, b, c][i % 3] });
    }
    const found = await detect(db, now);
    expect(of(found, soul, "few_networks")).toMatchObject({ severity: "watch", facts: { keys: 6, networks: 2 } });
    expect(of(found, wide, "few_networks")).toBeUndefined();
  });

  it("burst: forty questions at one soul in an hour", async () => {
    const now = clock();
    const soul = await seedSoul({ at: now - 9 * DAY_MS });
    const calm = await seedSoul({ at: now - 9 * DAY_MS });
    const key = await seedKey({ at: now - 20 * DAY_MS });
    await seedAnswers(soul, key, LIMITS.burstHour, { at: now - 10 * 60_000, status: "not_covered" });
    await seedAnswers(calm, key, LIMITS.burstHour - 1, { at: now - 10 * 60_000 });
    const found = await detect(db, now);
    expect(of(found, soul, "burst")).toMatchObject({ severity: "watch", facts: { questions_last_hour: 40 } });
    expect(of(found, calm, "burst")).toBeUndefined();
  });

  it("many_keys_one_place: a network that took six free keys in 30 days; the alert never carries the stored network value", async () => {
    const now = clock();
    const place = net();
    for (let i = 0; i < LIMITS.placeKeys; i++) await seedKey({ at: now - i * DAY_MS, origin: place, door: i === 0 ? "agent" : "browser" });
    for (let i = 0; i < LIMITS.placeKeys - 1; i++) await seedKey({ at: now - i * DAY_MS, origin: net() });
    const found = (await detect(db, now)).filter((f) => f.rule === "many_keys_one_place");
    expect(found.length).toBe(1);
    expect(found[0]!.subjectKind).toBe("place");
    expect(found[0]!.subjectId).toBe(`net:${place.slice(0, 16)}`);
    expect(found[0]!.facts).toMatchObject({ free_keys: 6, from_browser: 5, from_agent: 1 });
    expect(JSON.stringify(found[0])).not.toContain(place);
  });

  it("candle_ceiling: the day's free keys ran out", async () => {
    const now = clock();
    const day = new Date(now).toISOString().slice(0, 10);
    await db.batch([
      db.prepare("INSERT INTO quotas (bucket, day, count, max) VALUES ('browserday', ?, 50, 50)").bind(day),
      db.prepare("INSERT INTO quotas (bucket, day, count, max) VALUES ('agentday', ?, 3, 25)").bind(day),
    ]);
    const found = (await detect(db, now)).filter((f) => f.rule === "candle_ceiling");
    expect(found).toEqual([{ subjectKind: "site", subjectId: "candles:browser", rule: "candle_ceiling", severity: "watch", facts: { day, door: "browser", given: 50, ceiling: 50 } }]);
  });
});

// ---------- the scan ----------

describe("watch scan", () => {
  it("opens one alert, holds payouts for a hold, and a second scan only updates it", async () => {
    const now = clock();
    const home = net();
    const soul = await seedSoul({ origin: home, at: now - 3 * DAY_MS, balance: 105_000 });
    const key = await seedKey({ at: now - 2 * DAY_MS });
    await seedAnswers(soul, key, 3, { at: now - HOUR_MS, funding: "paid", net: home });

    const first = await runWatch({ db, now });
    expect(first.opened).toBeGreaterThanOrEqual(1);
    expect(first.payouts_held).toBe(1);
    expect(first.notify).toBe("off");
    expect(await holdOf(soul)).toEqual({ at: now, reason: "watch:owner_network" });
    let alerts = await alertsOf(soul);
    expect(alerts.length).toBe(1);
    expect(alerts[0]).toMatchObject({ rule: "owner_network", severity: "hold", status: "open", auto_action: "payouts_held" });
    // The seller's balance is untouched: a hold takes nothing.
    expect((await db.prepare("SELECT amount FROM balances WHERE id = ?").bind(`seller:${soul}`).first<{ amount: number }>())?.amount).toBe(105_000);

    await seedAnswers(soul, key, 2, { at: now - HOUR_MS, funding: "paid", net: home });
    const second = await runWatch({ db, now: now + 600_000 });
    expect(second.payouts_held).toBe(0);
    alerts = await alertsOf(soul);
    expect(alerts.length).toBe(1);
    expect(JSON.parse(alerts[0]!.facts).paid_answers).toBe(5);
    expect(alerts[0]!.updated_at).toBe(now + 600_000);
  });

  it("a watch alert holds nothing; when it grows to a hold, payouts are held then", async () => {
    const now = clock();
    const home = net();
    const soul = await seedSoul({ origin: home, at: now - 3 * DAY_MS });
    const key = await seedKey({ at: now - 2 * DAY_MS });
    await seedAnswers(soul, key, 10, { at: now - HOUR_MS, net: home });
    await runWatch({ db, now });
    expect((await holdOf(soul))?.at).toBeNull();
    expect((await alertsOf(soul))[0]).toMatchObject({ severity: "watch", auto_action: null });

    await seedAnswers(soul, key, 3, { at: now - HOUR_MS, funding: "paid", net: home });
    const again = await runWatch({ db, now: now + 600_000 });
    expect(again.payouts_held).toBe(1);
    expect((await alertsOf(soul))[0]).toMatchObject({ severity: "hold", auto_action: "payouts_held", notified_at: null });
    expect((await holdOf(soul))?.at).toBe(now + 600_000);
  });

  it("a cleared alert stays quiet for 7 days and a released hold is not set again, then the rule may fire anew", async () => {
    const now = clock();
    const home = net();
    const soul = await seedSoul({ origin: home, at: now - 3 * DAY_MS });
    const key = await seedKey({ at: now - 2 * DAY_MS });
    await seedAnswers(soul, key, 3, { at: now - HOUR_MS, funding: "paid", net: home });
    await runWatch({ db, now });
    const id = (await alertsOf(soul))[0]!.id as string;
    await db.batch([
      db.prepare("UPDATE watch_alerts SET status = 'cleared', resolved_at = ?2 WHERE id = ?1").bind(id, now + 1000),
      db.prepare("UPDATE souls SET payout_hold_at = NULL, payout_hold_reason = NULL WHERE id = ?").bind(soul),
    ]);
    await seedAnswers(soul, key, 3, { at: now + DAY_MS, funding: "paid", net: home });
    const quiet = await runWatch({ db, now: now + 2 * DAY_MS });
    expect(quiet.payouts_held).toBe(0);
    expect((await alertsOf(soul)).length).toBe(1);
    expect((await holdOf(soul))?.at).toBeNull();

    const later = now + (SNOOZE_DAYS + 1) * DAY_MS;
    await seedAnswers(soul, key, 3, { at: later - HOUR_MS, funding: "paid", net: home });
    await runWatch({ db, now: later });
    const all = await alertsOf(soul);
    expect(all.map((a) => a.status)).toEqual(["cleared", "open"]);
    expect((await holdOf(soul))?.at).toBe(later);
  });

  it("purgeWatch deletes origin rows after 90 days and keeps newer ones", async () => {
    const now = clock();
    const soul = await seedSoul({ origin: net(), at: now - 100 * DAY_MS });
    const fresh = await seedSoul({ origin: net(), at: now - 10 * DAY_MS });
    const oldKey = await seedKey({ at: now - 100 * DAY_MS, origin: net() });
    const newKey = await seedKey({ at: now - 10 * DAY_MS, origin: net() });
    await seedAnswers(soul, oldKey, 1, { at: now - 100 * DAY_MS, net: net() });
    await seedAnswers(fresh, newKey, 1, { at: now - 10 * DAY_MS, net: net() });
    // A device mark's counter: one from a 30-day window that began more than 90 days ago, one from this window,
    // and a counter of another kind with an old day, which is not this purge's to delete.
    const W = 30 * DAY_MS, oldMark = `mark:${net()}`, newMark = `mark:${net()}`, other = `mint:${net()}`;
    const put = (bucket: string, day: string) => db.prepare('INSERT INTO quotas (bucket, day, count, max) VALUES (?, ?, 1, 2)').bind(bucket, day).run();
    await put(oldMark, `w${Math.floor((now - 100 * DAY_MS) / W) - 1}`);
    await put(newMark, `w${Math.floor(now / W)}`);
    await put(other, '2001-01-01');
    expect(await purgeWatch(db, now)).toBeGreaterThanOrEqual(4);
    const q = async (bucket: string) => (await db.prepare('SELECT COUNT(*) AS n FROM quotas WHERE bucket = ?').bind(bucket).first<{ n: number }>())?.n;
    expect(await q(oldMark)).toBe(0);
    expect(await q(newMark)).toBe(1);
    expect(await q(other)).toBe(1);
    const n = async (sql: string, id: string) => (await db.prepare(sql).bind(id).first<{ n: number }>())?.n;
    expect(await n("SELECT COUNT(*) AS n FROM soul_origins WHERE soul_id = ?", soul)).toBe(0);
    expect(await n("SELECT COUNT(*) AS n FROM soul_origins WHERE soul_id = ?", fresh)).toBe(1);
    expect(await n("SELECT COUNT(*) AS n FROM key_origins WHERE key_id = ?", oldKey)).toBe(0);
    expect(await n("SELECT COUNT(*) AS n FROM key_origins WHERE key_id = ?", newKey)).toBe(1);
    expect(await n("SELECT COUNT(*) AS n FROM answer_origins WHERE key_id = ?", oldKey)).toBe(0);
    expect(await n("SELECT COUNT(*) AS n FROM answer_origins WHERE key_id = ?", newKey)).toBe(1);
    // The keys themselves, the souls and the answers are not touched.
    expect(await n("SELECT COUNT(*) AS n FROM api_keys WHERE id = ?", oldKey)).toBe(1);
    expect(await n("SELECT COUNT(*) AS n FROM answers WHERE api_key_id = ?", oldKey)).toBe(1);
  });
});

// ---------- the email ----------

describe("watch email", () => {
  const MAIL = { RESEND_API_KEY: "re-test-" + "x".repeat(12), ALERT_EMAIL_TO: "founder@example.test", ALERT_EMAIL_FROM: "Watch <watch@example.test>", SITE_URL: "https://example.test" };

  it("is off until all three settings are there and well formed", () => {
    expect(notifyConfigured({})).toBe(false);
    expect(notifyConfigured({ ...MAIL, ALERT_EMAIL_TO: undefined })).toBe(false);
    expect(notifyConfigured({ ...MAIL, ALERT_EMAIL_TO: "not an address" })).toBe(false);
    expect(notifyConfigured({ ...MAIL, ALERT_EMAIL_FROM: "a@b.test\r\nBcc: x@y.test" })).toBe(false);
    expect(notifyConfigured(MAIL)).toBe(true);
    expect(notifyConfigured({ ...MAIL, ALERT_EMAIL_FROM: "watch@example.test" })).toBe(true);
  });

  it("sends one email for new alerts, once; a failed send is tried again; no key id or network value is in it", async () => {
    const now = clock();
    const home = net();
    const soul = await seedSoul({ origin: home, at: now - 3 * DAY_MS });
    const key = await seedKey({ at: now - 2 * DAY_MS });
    await seedAnswers(soul, key, 3, { at: now - HOUR_MS, funding: "paid", net: home });
    const name = (await db.prepare("SELECT name FROM souls WHERE id = ?").bind(soul).first<{ name: string }>())!.name;

    const sent: { url: string; auth: string | null; body: any }[] = [];
    let status = 500;
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: String(url), auth: new Headers(init?.headers).get("Authorization"), body: JSON.parse(String(init?.body)) });
      return new Response("{}", { status });
    }) as typeof fetch;

    expect((await runWatch({ db, now, env: MAIL, fetchImpl })).notify).toBe("failed");
    expect((await alertsOf(soul))[0]!.notified_at).toBeNull();

    status = 200;
    expect((await runWatch({ db, now: now + 600_000, env: MAIL, fetchImpl })).notify).toBe("sent");
    expect((await alertsOf(soul))[0]!.notified_at).toBe(now + 600_000);
    const mail = sent[sent.length - 1]!;
    expect(mail.url).toBe("https://api.resend.com/emails");
    expect(mail.auth).toBe(`Bearer ${MAIL.RESEND_API_KEY}`);
    expect(mail.body.to).toEqual(["founder@example.test"]);
    expect(mail.body.from).toBe("Watch <watch@example.test>");
    expect(mail.body.subject).toContain("payouts on hold");
    expect(mail.body.text).toContain(name);
    expect(mail.body.text).toContain("https://example.test/admin");
    expect(mail.body.text).not.toContain(key);
    expect(mail.body.text).not.toContain(home);
    expect(mail.body.text).not.toContain(home.slice(0, 16));

    const before = sent.length;
    expect((await runWatch({ db, now: now + 1_200_000, env: MAIL, fetchImpl })).notify).toBe("none");
    expect(sent.length).toBe(before);
  });
});

describe("watch email through Loops", () => {
  const LOOPS = { LOOPS_API_KEY: "loops-test-" + "y".repeat(12), LOOPS_ALERT_TEMPLATE_ID: "cmtesttemplate0000000001", ALERT_EMAIL_TO: "founder@example.test", SITE_URL: "https://example.test" };

  it("is chosen when its three settings are there, before Resend; a bad template id or no address switches it off", () => {
    expect(notifyChannel(LOOPS)).toBe("loops");
    expect(notifyChannel({ ...LOOPS, RESEND_API_KEY: "re-test-" + "x".repeat(12), ALERT_EMAIL_FROM: "watch@example.test" })).toBe("loops");
    expect(notifyChannel({ ...LOOPS, LOOPS_ALERT_TEMPLATE_ID: "has spaces" })).toBeNull();
    expect(notifyChannel({ ...LOOPS, LOOPS_ALERT_TEMPLATE_ID: undefined })).toBeNull();
    expect(notifyChannel({ ...LOOPS, ALERT_EMAIL_TO: undefined })).toBeNull();
    expect(notifyChannel({ ...LOOPS, LOOPS_API_KEY: undefined, RESEND_API_KEY: "re-test-" + "x".repeat(12), ALERT_EMAIL_FROM: "watch@example.test" })).toBe("resend");
  });

  it("the alerts text never passes 500 characters: whole lines, then a count of the rest", () => {
    const line = (i: number) => `- Soul "Name ${i}" (slug-${i}): ${"x".repeat(150)}.`;
    expect(loopsAlertsText([line(1)])).toBe(line(1).slice(2));
    const many = loopsAlertsText(Array.from({ length: 12 }, (_, i) => line(i)));
    expect(many.length).toBeLessThanOrEqual(LOOPS_VARIABLE_MAX);
    expect(many).toContain("Name 0");
    expect(many).toContain("Name 1");
    expect(many.endsWith("And 10 more on the founder page.")).toBe(true);
    const huge = loopsAlertsText([`- ${"y".repeat(900)}`, `- ${"z".repeat(900)}`]);
    expect(huge).toBe("2 new alerts. Open the founder page to read them.");
  });

  it("sends one transactional email with the three variables, once; a 409 on a retry counts as sent; a 500 is tried again", async () => {
    const now = clock();
    const home = net();
    const soul = await seedSoul({ origin: home, at: now - 3 * DAY_MS });
    const key = await seedKey({ at: now - 2 * DAY_MS });
    await seedAnswers(soul, key, 3, { at: now - HOUR_MS, funding: "paid", net: home });
    const name = (await db.prepare("SELECT name FROM souls WHERE id = ?").bind(soul).first<{ name: string }>())!.name;

    const sent: { url: string; headers: Headers; body: any }[] = [];
    let status = 500;
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      return new Response("{}", { status });
    }) as typeof fetch;

    expect((await runWatch({ db, now, env: LOOPS, fetchImpl })).notify).toBe("failed");
    expect((await alertsOf(soul))[0]!.notified_at).toBeNull();

    status = 409;
    expect((await runWatch({ db, now: now + 600_000, env: LOOPS, fetchImpl })).notify).toBe("sent");
    expect((await alertsOf(soul))[0]!.notified_at).toBe(now + 600_000);

    const mail = sent[sent.length - 1]!;
    expect(mail.url).toBe("https://app.loops.so/api/v1/transactional");
    expect(mail.headers.get("Authorization")).toBe(`Bearer ${LOOPS.LOOPS_API_KEY}`);
    expect(mail.headers.get("Idempotency-Key")).toMatch(/^watch-wal_[0-9a-f]{20}-1$/);
    // The retry carried the same key as the first try, so Loops can refuse a second copy.
    expect(sent[0]!.headers.get("Idempotency-Key")).toBe(mail.headers.get("Idempotency-Key"));
    expect(mail.body).toMatchObject({ email: "founder@example.test", transactionalId: LOOPS.LOOPS_ALERT_TEMPLATE_ID, addToAudience: false });
    const vars = mail.body.dataVariables;
    expect(Object.keys(vars).sort()).toEqual(["alerts", "link", "title"]);
    for (const v of Object.values(vars) as string[]) {
      expect(v.length).toBeGreaterThan(0);
      expect(v.length).toBeLessThanOrEqual(LOOPS_VARIABLE_MAX);
    }
    expect(vars.title).toContain("payouts on hold");
    expect(vars.alerts).toContain(name);
    expect(vars.link).toBe("https://example.test/admin");
    const all = JSON.stringify(mail.body);
    expect(all).not.toContain(key);
    expect(all).not.toContain(home.slice(0, 16));

    const before = sent.length;
    expect((await runWatch({ db, now: now + 1_200_000, env: LOOPS, fetchImpl })).notify).toBe("none");
    expect(sent.length).toBe(before);
  });
});

// ---------- the founder's routes ----------

function limiter(pass = true): RateLimit {
  return { limit: async () => ({ success: pass }) };
}

function makeEnv(over: Record<string, unknown> = {}): Env {
  return {
    DB: db,
    SOULS: env.SOULS,
    KEY_PEPPER: env.KEY_PEPPER,
    IP_SALT: env.IP_SALT,
    MODEL_STUB: "1",
    ADMIN_SECRET: SECRET,
    ASSETS: { fetch: async () => new Response("asset") },
    RL_IP: limiter(),
    RL_KEY: limiter(),
    RL_MINT: limiter(),
    RL_UP: limiter(),
    SITE_URL: "https://example.test",
    ANSWER_MODEL: "claude-opus-5-5",
    PICK_MODEL: "claude-haiku-5-5",
    CHECK_MODEL: "claude-opus-5-5",
    FALLBACK_MODEL: "claude-haiku-5-5",
    MONTHLY_SPEND_CAP_USD: "200",
    PRICE_MICRO: "50000",
    PAYOUTS_ENABLED: "false",
    MAP_MODE: "off",
    HOUSE_WALLET: "test-house",
    ...over,
  } as unknown as Env;
}

async function api(now: number, method: string, path: string, body?: unknown, o: { auth?: string | null; env?: Env } = {}): Promise<{ status: number; json: any; text: string }> {
  const worker = createWorker({ now: () => now });
  const headers = new Headers({ "CF-Connecting-IP": "203.0.113.90" });
  const auth = o.auth === undefined ? `Bearer ${SECRET}` : o.auth;
  if (auth !== null) headers.set("Authorization", auth);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
  const res = await worker.fetch(new Request(`https://example.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), o.env ?? makeEnv(), ctx);
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, json, text };
}

describe("founder watch routes", () => {
  it("are closed without the secret, and rate-limited before the secret is read", async () => {
    const now = clock();
    for (const [method, path, body] of [
      ["GET", "/api/admin/watch", undefined],
      ["POST", "/api/admin/watch/scan", undefined],
      ["POST", "/api/admin/watch/act", { action: "clear_alert", alert_id: "wal_x" }],
    ] as const) {
      expect((await api(now, method, path, body, { auth: null })).json?.error?.code).toBe("admin_only");
      expect((await api(now, method, path, body, { auth: "Bearer wrong-secret-wrong-secret-wrong-secret" })).json?.error?.code).toBe("admin_only");
      expect((await api(now, method, path, body, { env: makeEnv({ ADMIN_SECRET: undefined }) })).json?.error?.code).toBe("admin_only");
      expect((await api(now, method, path, body, { env: makeEnv({ RL_IP: limiter(false) }) })).json?.error?.code).toBe("rate_limited");
    }
  });

  it("scan, read, then every switch and its opposite; each one is written down; nothing secret is in the reply", async () => {
    const now = clock();
    const home = net();
    const soul = await seedSoul({ origin: home, at: now - 3 * DAY_MS, balance: 105_000 });
    const key = await seedKey({ at: now - 2 * DAY_MS, origin: home });
    await seedAnswers(soul, key, 3, { at: now - HOUR_MS, funding: "paid", net: home });
    const day = new Date(now).toISOString().slice(0, 10);
    await db.batch([
      db.prepare("INSERT INTO quotas (bucket, day, count, max) VALUES ('browserday', ?, 7, 50)").bind(day),
      db.prepare("INSERT INTO quotas (bucket, day, count, max) VALUES ('refused:hosting', ?, 4, 1000000000)").bind(day),
      db.prepare("INSERT INTO quotas (bucket, day, count, max) VALUES ('refused:mark', ?, 2, 1000000000)").bind(day),
    ]);

    const scan = await api(now, "POST", "/api/admin/watch/scan");
    expect(scan.status).toBe(200);
    expect(scan.json).toMatchObject({ payouts_held: 1, notify: "off" });

    const page = await api(now, "GET", "/api/admin/watch");
    expect(page.status).toBe(200);
    expect(page.json.last_scan_at).toBe(now);
    expect(page.json.email).toEqual({ configured: false, via: null });
    const alert = page.json.alerts.find((a: any) => a.subject_id === soul);
    expect(alert).toMatchObject({ rule: "owner_network", severity: "hold", status: "open", auto_action: "payouts_held" });
    expect(alert.rule_text).toContain("same network");
    expect(alert.soul).toMatchObject({ soul_id: soul, payouts_on_hold: true, blocked: false, balance_micro: 105_000 });
    expect(alert.facts.top_keys[0]).toMatchObject({ key_id: key, asks: 3, paid: 3, frozen: false });
    expect(page.json.souls_on_hold.find((s: any) => s.soul_id === soul)).toMatchObject({ payouts_on_hold: true, payout_hold_reason: "watch:owner_network", blocked: false });
    expect(page.json.free_keys_today).toMatchObject({ day, browser: { given: 7, ceiling: 50 }, agent: { given: 0, ceiling: 25 }, refused: { vpn_or_server_network: 4, same_device: 2, same_network: 0, daily_ceiling: 0 } });
    // No network value, no key hash.
    expect(page.text).not.toContain(home);
    expect(page.text).not.toContain(`hash-${key}`);

    const act = (b: Record<string, unknown>) => api(now + 1000, "POST", "/api/admin/watch/act", b);
    const flag = async (col: string) => (await db.prepare(`SELECT ${col} AS v FROM souls WHERE id = ?`).bind(soul).first<{ v: number | null }>())?.v;

    expect((await act({ action: "release_payouts", soul_id: soul })).json).toEqual({ action: "release_payouts", ref_id: soul, changed: true });
    expect(await flag("payout_hold_at")).toBeNull();
    expect((await act({ action: "release_payouts", soul_id: soul })).json.changed).toBe(false);
    expect((await act({ action: "hold_payouts", soul_id: soul })).json.changed).toBe(true);
    expect(await holdOf(soul)).toEqual({ at: now + 1000, reason: "founder" });

    expect((await act({ action: "block_soul", soul_id: soul })).json.changed).toBe(true);
    expect(await flag("blocked_at")).toBe(now + 1000);
    expect((await act({ action: "unblock_soul", soul_id: soul })).json.changed).toBe(true);
    expect(await flag("blocked_at")).toBeNull();

    const frozen = async () => db.prepare("SELECT frozen_at, frozen_reason FROM api_keys WHERE id = ?").bind(key).first<{ frozen_at: number | null; frozen_reason: string | null }>();
    expect((await act({ action: "freeze_key", key_id: key, alert_id: alert.id })).json.changed).toBe(true);
    expect(await frozen()).toEqual({ frozen_at: now + 1000, frozen_reason: "fraud" });
    // Acting from an alert closes it as acted on.
    expect((await alertsOf(soul))[0]).toMatchObject({ status: "actioned", resolved_at: now + 1000 });
    expect((await api(now + 2000, "GET", "/api/admin/watch")).json.frozen_keys.find((k: any) => k.key_id === key)).toMatchObject({ reason: "fraud", asks: 3 });
    expect((await act({ action: "unfreeze_key", key_id: key })).json.changed).toBe(true);
    expect(await frozen()).toEqual({ frozen_at: null, frozen_reason: null });

    // A freeze from a payment dispute is not this page's to lift.
    await db.prepare("UPDATE api_keys SET frozen_at = 5, frozen_reason = 'dispute' WHERE id = ?").bind(key).run();
    const no = await act({ action: "unfreeze_key", key_id: key });
    expect(no.json?.error?.code).toBe("invalid_input");
    expect(await frozen()).toEqual({ frozen_at: 5, frozen_reason: "dispute" });

    // Wrong or missing ids change nothing.
    expect((await act({ action: "block_soul" })).json?.error?.code).toBe("invalid_input");
    expect((await act({ action: "block_soul", soul_id: "soul_nope" })).json?.error?.code).toBe("invalid_input");
    expect((await act({ action: "freeze_key", key_id: "key_nope" })).json?.error?.code).toBe("invalid_input");
    expect((await act({ action: "clear_alert", alert_id: "wal_nope" })).json?.error?.code).toBe("invalid_input");
    expect((await act({ action: "delete_everything", soul_id: soul })).json?.error?.code).toBe("invalid_input");

    const log = (await db.prepare("SELECT type FROM payment_events WHERE provider = 'admin' AND ref_id IN (?, ?) ORDER BY rowid").bind(soul, key).all<{ type: string }>()).results.map((r) => r.type);
    expect(log).toEqual(["watch.release_payouts", "watch.release_payouts", "watch.hold_payouts", "watch.block_soul", "watch.unblock_soul", "watch.freeze_key", "watch.unfreeze_key"]);
  });

  it("shows where soul pictures stand and what souls could not answer, 30 days back, without a question", async () => {
    const now = clock();
    const soul = await seedSoul({ at: now - 9 * DAY_MS });
    const day = new Date(now).toISOString().slice(0, 10);
    await db.batch([
      db.prepare("DELETE FROM soul_look_jobs"),
      db.prepare("INSERT INTO soul_look_jobs (soul_id, state, topic, attempts, created_at, updated_at, next_at) VALUES ('soul_pic_a', 'queued', 't', 0, ?1, ?1, ?1)").bind(now),
      db.prepare("INSERT INTO soul_look_jobs (soul_id, state, topic, attempts, created_at, updated_at, next_at) VALUES ('soul_pic_b', 'generating', 't', 0, ?1, ?1, ?1)").bind(now),
      db.prepare("INSERT INTO soul_look_jobs (soul_id, state, topic, attempts, created_at, updated_at, next_at) VALUES ('soul_pic_c', 'cutting', 't', 0, ?1, ?1, ?1)").bind(now),
      db.prepare("INSERT INTO soul_look_jobs (soul_id, state, topic, attempts, created_at, updated_at, next_at) VALUES ('soul_pic_d', 'done', 't', 0, ?1, ?1, ?1)").bind(now),
      db.prepare("INSERT INTO soul_look_jobs (soul_id, state, topic, attempts, error, created_at, updated_at, next_at) VALUES ('soul_pic_e', 'failed', 't', 3, 'leonardo_500', ?1, ?1, ?1)").bind(now),
      db.prepare("INSERT INTO quotas (bucket, day, count, max) VALUES ('lookday', ?, 4, 20)").bind(day),
      db.prepare("INSERT INTO soul_gaps (soul_id, kind, topic, created_at) VALUES (?, 'not_covered', 'Flat colour renders', ?)").bind(soul, now - DAY_MS),
      db.prepare("INSERT INTO soul_gaps (soul_id, kind, topic, created_at) VALUES (?, 'not_covered', 'flat colour renders', ?)").bind(soul, now - HOUR_MS),
      db.prepare("INSERT INTO soul_gaps (soul_id, kind, topic, created_at) VALUES (?, 'partial', 'pricing a rush job', ?)").bind(soul, now - 2 * DAY_MS),
      db.prepare("INSERT INTO soul_gaps (soul_id, kind, topic, created_at) VALUES (?, 'not_covered', 'too old to show', ?)").bind(soul, now - 40 * DAY_MS),
    ]);
    const off = await api(now, "GET", "/api/admin/watch");
    expect(off.json.pictures).toEqual({ on: false, started_today: 4, ceiling: 20, waiting: 1, in_progress: 2, made: 1, failed: 1 });
    const on = await api(now, "GET", "/api/admin/watch", undefined, { env: makeEnv({ LEONARDO_API_KEY: "leo-test-" + "k".repeat(20), LOOKS_PER_DAY: "7" }) });
    expect(on.json.pictures).toMatchObject({ on: true, ceiling: 7 });
    expect(on.text.includes("leo-test-")).toBe(false);
    const mine = off.json.gap_topics.filter((g: any) => g.soul_id === soul);
    expect(mine.map((g: any) => [g.kind, g.topic.toLowerCase(), g.count])).toEqual([
      ["not_covered", "flat colour renders", 2],
      ["partial", "pricing a rush job", 1],
    ]);
    expect(mine[0]).toMatchObject({ last_at: now - HOUR_MS });
    expect(typeof mine[0].name).toBe("string");
  });

  it("clear_alert closes an open alert as cleared", async () => {
    const now = clock();
    const soul = await seedSoul({ at: now - 9 * DAY_MS });
    await seedAnswers(soul, await seedKey({ at: now - 20 * DAY_MS }), LIMITS.burstHour, { at: now - 60_000 });
    await api(now, "POST", "/api/admin/watch/scan");
    const id = (await alertsOf(soul))[0]!.id;
    expect((await api(now + 5, "POST", "/api/admin/watch/act", { action: "clear_alert", alert_id: id })).json.changed).toBe(true);
    expect((await alertsOf(soul))[0]).toMatchObject({ status: "cleared", resolved_at: now + 5 });
    const page = await api(now + 10, "GET", "/api/admin/watch");
    expect(page.json.alerts.find((a: any) => a.id === id)).toBeUndefined();
    expect(page.json.resolved.find((a: any) => a.id === id)).toMatchObject({ status: "cleared" });
  });
});

describe("a payout hold blocks a payout", () => {
  it("payable(): under_review is a blocker and nothing is payable while it is set", () => {
    const facts = { balanceMicro: 50_000_000, heldMicro: 0, minMicro: 10_000_000, payoutsEnabled: true, hasAddress: true, addressActive: true, taxFormOk: true, demoOrTest: false };
    expect(payable(facts)).toEqual({ availableMicro: 50_000_000, payableMicro: 50_000_000, blockers: [] });
    expect(payable({ ...facts, onHold: true })).toEqual({ availableMicro: 50_000_000, payableMicro: 0, blockers: ["under_review"] });
  });
});
