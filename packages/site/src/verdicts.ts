// The order by a fill, and the links to the verdicts of the results page. The compare page loads this file, so it reads no snapshot.

/** The parts of a strategy snapshot that the link to a verdict reads */
export interface VerdictCorpus {
  readonly corpus: string;
  /** The entry that each verdict compares with */
  readonly baseline: string;
  readonly strategies: readonly { readonly strategy: string }[];
}

/** This function gives the parts of a snapshot that the link to a verdict reads. */
export const verdictCorpus = (snap: VerdictCorpus): VerdictCorpus => ({ corpus: snap.corpus, baseline: snap.baseline, strategies: snap.strategies.map(({ strategy }) => ({ strategy })) });

/**
 * This function orders items by a fill, best first. The results page and the compare page rank with it, so they rank in one way.
 *
 * - An item that keeps the partner of the fill comes before each item that gives up the partner. Thus a fill that a packer buys with its partner does not lead a list.
 * - An item with no fill comes last.
 * - A tie keeps the order of `tie`.
 */
export function partnerOrder<T>(items: readonly T[], fill: (item: T) => number | undefined, keeps: (item: T) => boolean, tie: (a: T, b: T) => number): T[] {
  const tier = (item: T): number => (fill(item) === undefined ? 2 : keeps(item) ? 0 : 1);
  return items.toSorted((a, b) => tier(a) - tier(b) || (fill(b) ?? 0) - (fill(a) ?? 0) || tie(a, b));
}

/** This function gives the hash of the results page that opens the verdict of a strategy on a corpus. */
export const verdictHash = (corpus: string, strategy: string): string => `#verdict/${encodeURIComponent(corpus)}/${encodeURIComponent(strategy)}`;

/** This function reads a hash of `verdictHash`. Another hash gives `undefined`. */
export function parseVerdictHash(hash: string): { corpus: string; strategy: string } | undefined {
  const m = /^#verdict\/([^/]+)\/([^/]+)$/.exec(hash);
  if (m === null) return undefined;
  try {
    return { corpus: decodeURIComponent(m[1]!), strategy: decodeURIComponent(m[2]!) };
  } catch {
    return undefined;
  }
}

/**
 * This function gives a snapshot with a verdict for a strategy. The snapshot has the strategy, and its baseline is
 * another strategy. The corpora of `prefer` come first, in their order. No such snapshot gives `undefined`.
 */
export function verdictSnapshot<T extends VerdictCorpus>(snapshots: readonly T[], strategy: string, prefer: readonly string[] = []): T | undefined {
  const rank = (s: T): number => {
    const i = prefer.indexOf(s.corpus);
    return i < 0 ? prefer.length : i;
  };
  return snapshots
    .filter((s) => s.baseline !== strategy && s.strategies.some((x) => x.strategy === strategy))
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i)[0]?.s;
}
