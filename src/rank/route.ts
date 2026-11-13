// Routing: who gets the next ask for a topic. Pure and seeded. Design: docs/backend/05-routing-and-ratings.md.
// Rule: softmax over the Bayesian score, a reserved exploration share split among new or updated souls,
// and a floor so every eligible soul gets some traffic.

export const ROUTE_PARAMS = {
  k: 2.2, // softmax steepness per rating point
  explorationShare: 0.1, // of all asks, split equally among exploring souls
  floor: 0.01, // every eligible soul gets at least this share (or 1/N when N > 100)
  exploreMaxBuyers: 10, // a live version stays "exploring" until 10 distinct paying buyers
  exploreWindowDays: 30, // ... or 30 days after it went live, whichever comes first
} as const;

export type RouteParams = { [K in keyof typeof ROUTE_PARAMS]: number };

export interface Candidate {
  id: string; // soul id
  score: number; // from soulScore(), 1..5
  exploring: boolean; // from isExploring()
}

/** New or updated soul: few paying buyers on this version and still inside the window. */
export function isExploring(
  liveVersionBuyers: number,
  liveVersionAgeDays: number,
  substantialNewVersion: boolean,
  p: RouteParams = ROUTE_PARAMS,
): boolean {
  return substantialNewVersion && liveVersionBuyers < p.exploreMaxBuyers && liveVersionAgeDays <= p.exploreWindowDays;
}

/** Share of traffic per candidate, in the order of the input. Sums to 1. */
export function shares(cands: Candidate[], p: RouteParams = ROUTE_PARAMS): number[] {
  const n = cands.length;
  if (n === 0) return [];
  let max = -Infinity;
  for (const c of cands) if (c.score > max) max = c.score;
  const w = cands.map((c) => Math.exp(p.k * (c.score - max)));
  const wsum = w.reduce((a, b) => a + b, 0);
  const nExp = cands.filter((c) => c.exploring).length;
  const e = nExp > 0 ? p.explorationShare : 0;
  // Three parts that sum to 1: the floor for everyone, the exploration reserve for exploring souls,
  // and the rest shared by softmax. With more than (1 - e) / floor candidates the floor shrinks to fit.
  const floor = Math.min(p.floor, (1 - e) / n);
  const rest = 1 - n * floor - e;
  return cands.map((c, i) => floor + rest * (w[i] / wsum) + (c.exploring ? e / nExp : 0));
}

// --- seeded generator -------------------------------------------------------

export function hashSeed(seed: string): number {
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32. Same seed, same sequence. */
export function rng(seed: string | number): () => number {
  let a = typeof seed === "string" ? hashSeed(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawIndex(weights: number[], u: number): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  const target = u * total;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i];
    if (target < acc) return i;
  }
  return weights.length - 1;
}

/** Candidates are sorted by id first, so the pick depends on the seed and the set, not the input order. */
function canonical(cands: Candidate[]): Candidate[] {
  return [...cands].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The house picks one soul. Seed it from the request id so a retry gets the same soul. */
export function pick(cands: Candidate[], seed: string, p: RouteParams = ROUTE_PARAMS): Candidate | null {
  if (cands.length === 0) return null;
  const list = canonical(cands);
  return list[drawIndex(shares(list, p), rng(seed)())];
}

/** An order for a list: repeated draws without replacement (Plackett-Luce) using the shares. */
export function order(cands: Candidate[], seed: string, p: RouteParams = ROUTE_PARAMS): Candidate[] {
  const rand = rng(seed);
  const rest = canonical(cands);
  const out: Candidate[] = [];
  while (rest.length > 0) {
    const i = drawIndex(shares(rest, p), rand());
    out.push(rest[i]);
    rest.splice(i, 1);
  }
  return out;
}
