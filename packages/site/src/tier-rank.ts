// The rank by tiers of an objective, for the compare page and the explorer (roadmap item k216). The module imports no packer.

/** The better side of a term: a direction, or the distance to a target. */
export type TermSide = { readonly higher: boolean } | { readonly target: number };

/**
 * This function gives the badness of each value, from 0 (best) to 1 (worst). With a target, the badness is the
 * distance to the target over the largest distance. Without a target, it is the distance to the best value over the
 * range of the values. An absent value has the badness 1.
 */
export function badnessOf(values: readonly (number | undefined)[], side: TermSide): number[] {
  const known = values.filter((v): v is number => v !== undefined);
  if ("target" in side) {
    const t = side.target;
    const far = Math.max(0, ...known.map((v) => Math.abs(v - t)));
    return values.map((v) => (v === undefined ? 1 : far > 0 ? Math.abs(v - t) / far : 0));
  }
  const lo = Math.min(...known);
  const hi = Math.max(...known);
  return values.map((v) => (v === undefined ? 1 : hi > lo ? (side.higher ? hi - v : v - lo) / (hi - lo) : 0));
}

/** One tier with the badness of each thing at each term, the weight of the term, and the tolerance of the tier. */
export interface ScoredTier {
  readonly parts: readonly { readonly badness: readonly number[]; readonly weight: number }[];
  readonly tolerance: number;
}

/** One place of `rankTiers`: the position of the thing and its score at each tier (0 is best, 1 is worst). */
export interface TierPlace {
  readonly i: number;
  readonly scores: number[];
}

/**
 * This function ranks `count` things by tiers, best first. The tiers compare in their order: the band of the score
 * of a tier, `floor((score - best) / tolerance)`, decides first, and a tie goes to the next tier. The function `last`
 * decides a tie of each tier. The default keeps the order of the things.
 */
export function rankTiers(count: number, tiers: readonly ScoredTier[], last: (a: number, b: number) => number = (a, b) => a - b): TierPlace[] {
  const things = Array.from({ length: count }, (_, i) => i);
  const scores = tiers.map((tier) => {
    const total = tier.parts.reduce((a, p) => a + p.weight, 0);
    return things.map((i) => tier.parts.reduce((a, p) => a + (p.badness[i]! * p.weight) / (total > 0 ? total : 1), 0));
  });
  const bands = tiers.map((tier, k) => {
    const best = Math.min(...scores[k]!);
    return scores[k]!.map((s) => (tier.tolerance > 0 ? Math.floor((s - best) / tier.tolerance + 1e-9) : s));
  });
  const order = things.toSorted((a, b) => {
    for (const band of bands) {
      const d = band[a]! - band[b]!;
      if (d !== 0) return d;
    }
    return last(a, b);
  });
  return order.map((i) => ({ i, scores: scores.map((s) => s[i]!) }));
}
