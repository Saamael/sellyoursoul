import { test } from "node:test";
import assert from "node:assert/strict";
import { SCORE_PARAMS, soulScore, type RatingInput, type Signals } from "./score.ts";
import { ROUTE_PARAMS, isExploring, order, pick, rng, shares, type Candidate } from "./route.ts";

const gen = rng("rank-tests-v1");
const between = (lo: number, hi: number) => lo + (hi - lo) * gen();
const TRIALS = 300;

const quiet: Signals = { answered: 0, notCovered: 0, needsContext: 0, needsContextFollowed: 0, buyers: 0, repeatBuyers: 0 };

function ratings(n: number, score: number, ageDays = 0): RatingInput[] {
  return Array.from({ length: n }, (_, i) => ({
    payerId: `buyer-${i}`, score, ageDays, fromLiveVersion: true, buyerWeight: 1,
  }));
}
const scored = (n: number, score: number) =>
  soulScore({ ratings: ratings(n, score), signals: { ...quiet, answered: n, buyers: n } });

function randomCands(): Candidate[] {
  const n = 1 + Math.floor(gen() * 12);
  return Array.from({ length: n }, (_, i) => ({
    id: `soul_${i}`, score: between(1, 5), exploring: gen() < 0.3,
  }));
}

test("shares sum to 1", () => {
  for (let t = 0; t < TRIALS; t++) {
    const s = shares(randomCands());
    assert.ok(Math.abs(s.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  }
});

test("a higher score never gets a lower share (same exploring status)", () => {
  for (let t = 0; t < TRIALS; t++) {
    const c = randomCands();
    const s = shares(c);
    for (let i = 0; i < c.length; i++)
      for (let j = 0; j < c.length; j++)
        if (c[i].exploring === c[j].exploring && c[i].score > c[j].score) assert.ok(s[i] >= s[j]);
  }
});

test("every eligible soul gets at least the floor", () => {
  for (let t = 0; t < TRIALS; t++) {
    const c = randomCands();
    const floor = Math.min(ROUTE_PARAMS.floor, (1 - ROUTE_PARAMS.explorationShare) / c.length);
    for (const x of shares(c)) assert.ok(x >= floor - 1e-12);
  }
  // Even a 1.0 next to a 5.0 keeps the floor.
  const s = shares([{ id: "a", score: 5, exploring: false }, { id: "b", score: 1, exploring: false }]);
  assert.ok(s[1] >= ROUTE_PARAMS.floor);
});

test("new souls get the exploration share", () => {
  for (let t = 0; t < TRIALS; t++) {
    const c = randomCands();
    const s = shares(c);
    const nExp = c.filter((x) => x.exploring).length;
    if (nExp === 0) continue;
    const total = c.reduce((acc, x, i) => acc + (x.exploring ? s[i] : 0), 0);
    assert.ok(total >= ROUTE_PARAMS.explorationShare - 1e-9);
    // Each exploring soul gets at least its equal part of the reserve.
    c.forEach((x, i) => {
      if (x.exploring) assert.ok(s[i] >= ROUTE_PARAMS.explorationShare / nExp - 1e-9);
    });
  }
  // A new soul with a poor start still gets about a tenth.
  const s = shares([
    { id: "old1", score: 4.9, exploring: false },
    { id: "old2", score: 4.7, exploring: false },
    { id: "new", score: 3.8, exploring: true },
  ]);
  assert.ok(s[2] >= 0.1);
});

test("exploration window", () => {
  assert.equal(isExploring(3, 5, true), true);
  assert.equal(isExploring(10, 5, true), false);
  assert.equal(isExploring(3, 31, true), false);
  assert.equal(isExploring(3, 5, false), false); // a small edit does not restart it
});

test("the same seed gives the same pick, whatever the input order", () => {
  for (let t = 0; t < TRIALS; t++) {
    const c = randomCands();
    const seed = `req-${t}`;
    const a = pick(c, seed);
    const b = pick([...c].reverse(), seed);
    assert.equal(a?.id, b?.id);
    assert.equal(pick(c, seed)?.id, a?.id);
    assert.deepEqual(order(c, seed).map((x) => x.id), order([...c].reverse(), seed).map((x) => x.id));
  }
  assert.equal(pick([], "x"), null);
});

test("order returns every candidate once", () => {
  const c = randomCands();
  const o = order(c, "s");
  assert.equal(o.length, c.length);
  assert.equal(new Set(o.map((x) => x.id)).size, c.length);
});

test("simulation: 10,000 asks land within 2 points of the target shares", () => {
  const runs: Candidate[][] = [
    // the founder's example
    [
      { id: "s50", score: 5.0, exploring: false }, { id: "s48", score: 4.8, exploring: false },
      { id: "s45", score: 4.5, exploring: false }, { id: "s30", score: 3.0, exploring: false },
    ],
    // with a new soul
    [
      { id: "a", score: 4.9, exploring: false }, { id: "b", score: 4.4, exploring: false },
      { id: "n", score: 3.9, exploring: true }, { id: "c", score: 3.2, exploring: false },
    ],
  ];
  for (const c of runs) {
    const target = shares(c);
    const hits = new Map<string, number>();
    const N = 10_000;
    for (let i = 0; i < N; i++) {
      const p = pick(c, `ask-${i}`)!;
      hits.set(p.id, (hits.get(p.id) ?? 0) + 1);
    }
    c.forEach((x, i) => {
      const got = (hits.get(x.id) ?? 0) / N;
      assert.ok(Math.abs(got - target[i]) <= 0.02, `${x.id}: got ${got}, target ${target[i]}`);
    });
  }
});

test("the founder's shares, within 2 points (normalised to the four souls)", () => {
  const c: Candidate[] = [5.0, 4.8, 4.5, 3.0].map((score) => ({ id: `s${score}`, score, exploring: false }));
  const s = shares(c);
  const want = [30, 20, 10, 1].map((x) => x / 61);
  s.forEach((x, i) => assert.ok(Math.abs(x - want[i]) <= 0.02, `${c[i].id}: ${x} vs ${want[i]}`));
});

// --- score --------------------------------------------------------------------

test("2 perfect ratings never beat 200 good ones", () => {
  assert.ok(scored(2, 5) < scored(200, 4.7));
  assert.ok(scored(1, 5) < scored(50, 4.5));
});

test("more evidence moves the score toward the ratings, never past them", () => {
  for (let n = 1; n < 100; n++) {
    assert.ok(scored(n + 1, 4.8) >= scored(n, 4.8) - 1e-12);
    assert.ok(scored(n, 4.8) <= 4.8 + 1e-9);
  }
});

test("a rating of 5 from a new buyer never lowers a score below 5", () => {
  for (let t = 0; t < TRIALS; t++) {
    const n = Math.floor(between(0, 40));
    const base = ratings(n, Math.round(between(1, 5)));
    const sig = { ...quiet, answered: n, buyers: n };
    const before = soulScore({ ratings: base, signals: sig });
    const after = soulScore({
      ratings: [...base, { payerId: "extra", score: 5, ageDays: 0, fromLiveVersion: true, buyerWeight: 1 }],
      signals: sig,
    });
    assert.ok(after >= before - 1e-12);
  }
});

test("one buyer rating 50 answers counts as one buyer", () => {
  const one = Array.from({ length: 50 }, () => ({
    payerId: "same", score: 5, ageDays: 0, fromLiveVersion: true, buyerWeight: 1,
  }));
  const a = soulScore({ ratings: one, signals: quiet });
  const b = soulScore({ ratings: one.slice(0, 1), signals: quiet });
  assert.ok(Math.abs(a - b) < 1e-9);
});

test("old ratings fade toward the prior", () => {
  const fresh = soulScore({ ratings: ratings(30, 5, 0), signals: quiet });
  const old = soulScore({ ratings: ratings(30, 5, 365), signals: quiet });
  assert.ok(old < fresh);
  assert.ok(old - SCORE_PARAMS.priorMean < 0.1);
});

test("ratings of an older version count half; weight 0 ratings are dropped", () => {
  const live = soulScore({ ratings: ratings(10, 5), signals: quiet });
  const prev = soulScore({
    ratings: ratings(10, 5).map((r) => ({ ...r, fromLiveVersion: false })), signals: quiet,
  });
  assert.ok(prev < live && prev > SCORE_PARAMS.priorMean);
  const dropped = soulScore({ ratings: ratings(10, 5).map((r) => ({ ...r, buyerWeight: 0 })), signals: quiet });
  assert.equal(dropped, SCORE_PARAMS.priorMean);
});

test("single-soul buyers count half, so sybils buy less", () => {
  const sybils = ratings(20, 5).map((r) => ({ ...r, buyerWeight: SCORE_PARAMS.singleSoulBuyerWeight }));
  assert.ok(soulScore({ ratings: sybils, signals: quiet }) < soulScore({ ratings: ratings(20, 5), signals: quiet }));
});

test("no-rating signals: many not-covered answers lower the score, repeat buyers raise it", () => {
  const good: Signals = { answered: 40, notCovered: 2, needsContext: 5, needsContextFollowed: 5, buyers: 20, repeatBuyers: 10 };
  const bad: Signals = { answered: 40, notCovered: 40, needsContext: 5, needsContextFollowed: 0, buyers: 20, repeatBuyers: 0 };
  assert.ok(soulScore({ ratings: [], signals: good }) > soulScore({ ratings: [], signals: bad }));
});
