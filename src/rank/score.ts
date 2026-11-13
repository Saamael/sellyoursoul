// Soul score for routing. Pure functions, no I/O, no clock: the caller passes ages in days.
// Design: docs/backend/05-routing-and-ratings.md. Only ratings of paid answers may be passed in.

export const SCORE_PARAMS = {
  priorMean: 4.0, // what a soul with no evidence is worth
  priorWeight: 5, // the prior counts as 5 full buyers
  halfLifeDays: 60, // a rating loses half its weight every 60 days
  previousVersionWeight: 0.5, // ratings of an older soul version count half
  singleSoulBuyerWeight: 0.5, // a buyer who has only ever paid this one soul counts half
  implicitMaxWeight: 3, // the no-rating quality signal counts as at most 3 buyers
  implicitFullAtAsks: 20, // ... and reaches that weight after 20 asks
} as const;

export type ScoreParams = { [K in keyof typeof SCORE_PARAMS]: number };

export interface RatingInput {
  payerId: string; // buyer handle (key id or hashed x402 address). Never a key.
  score: number; // 1..5, integer
  ageDays: number; // >= 0
  fromLiveVersion: boolean;
  /** 1 when the buyer has paid at least 2 different souls, else singleSoulBuyerWeight. Set by the caller. */
  buyerWeight: number; // 0..1. 0 drops the rating (self-rating guard, free funding)
}

export interface Signals {
  answered: number; // paid answers delivered
  notCovered: number;
  needsContext: number;
  needsContextFollowed: number; // needs_context answered within 10 min by the same buyer with a paid ask on the same soul
  buyers: number; // distinct paying buyers
  repeatBuyers: number; // paying buyers with 2 or more paid answers
}

export interface SoulEvidence {
  ratings: RatingInput[];
  signals: Signals;
}

export function decay(ageDays: number, halfLifeDays: number): number {
  return Math.pow(0.5, Math.max(0, ageDays) / halfLifeDays);
}

/** One weight per distinct paying buyer: at most 1, however many answers they rated. */
export function buyerContributions(
  ratings: RatingInput[],
  p: ScoreParams,
): Array<{ value: number; weight: number }> {
  const byPayer = new Map<string, RatingInput[]>();
  for (const r of ratings) {
    if (!(r.score >= 1 && r.score <= 5) || !(r.buyerWeight > 0)) continue;
    const list = byPayer.get(r.payerId);
    if (list) list.push(r);
    else byPayer.set(r.payerId, [r]);
  }
  const out: Array<{ value: number; weight: number }> = [];
  for (const list of byPayer.values()) {
    let sum = 0;
    let wsum = 0;
    let best = 0;
    let buyerWeight = 0;
    for (const r of list) {
      const w = decay(r.ageDays, p.halfLifeDays) * (r.fromLiveVersion ? 1 : p.previousVersionWeight);
      sum += w * r.score;
      wsum += w;
      if (w > best) best = w;
      if (r.buyerWeight > buyerWeight) buyerWeight = r.buyerWeight;
    }
    if (wsum > 0) out.push({ value: sum / wsum, weight: Math.min(1, buyerWeight) * best });
  }
  return out;
}

/** 0..1 quality from facts that need no rating. Smoothed so a few asks cannot swing it. */
export function implicitQuality(s: Signals): number {
  const asks = s.answered + s.notCovered + s.needsContext;
  const ncRate = (s.notCovered + 10 * 0.1) / (asks + 10);
  const follow = (s.needsContextFollowed + 5 * 0.6) / (s.needsContext + 5);
  const repeat = (s.repeatBuyers + 5 * 0.4) / (s.buyers + 5);
  const coverage = 1 - Math.min(1, ncRate / 0.5);
  return 0.4 * coverage + 0.2 * Math.min(1, follow) + 0.4 * Math.min(1, repeat / 0.4);
}

/** Bayesian score on the 1..5 scale. */
export function soulScore(e: SoulEvidence, p: ScoreParams = SCORE_PARAMS): number {
  let num = p.priorWeight * p.priorMean;
  let den = p.priorWeight;
  for (const c of buyerContributions(e.ratings, p)) {
    num += c.weight * c.value;
    den += c.weight;
  }
  const asks = e.signals.answered + e.signals.notCovered + e.signals.needsContext;
  const wi = p.implicitMaxWeight * Math.min(1, asks / p.implicitFullAtAsks);
  if (wi > 0) {
    num += wi * (1 + 4 * implicitQuality(e.signals));
    den += wi;
  }
  return num / den;
}
