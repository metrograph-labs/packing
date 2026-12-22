// The types of the table of the per-cell portfolio of roadmap item k20, part 2. The generated table and its reader import them.

import type { PortfolioEntry } from "./portfolio.ts";

/** The sizes of the sets of the table. */
export type PortfolioSize = 1 | 2 | 3;

/** The score of a set on its training records. The regrets are means against the oracle of the pool. */
export interface PortfolioTrainScore {
  inputs: number;
  /** The mean of the hard breaks of the winner of the set less those of the oracle */
  hardRegret: number;
  /** The mean of `pack.overflow.excessArea` of the winner of the set less that of the oracle */
  excessAreaRegret: number;
  /** The mean of `pack.fill` of the oracle less that of the winner of the set */
  fillRegret: number;
  /** The inputs where the winner of the set is in the last kept list of the oracle */
  wins: number;
  winShare: number;
  /** The mean of the summed times of the members on an input, in milliseconds */
  msMean: number;
}

/** The sets of one cell of the table, by size, with their training scores. */
export interface PortfolioCellSets {
  /** The inputs of the cell in the training records */
  inputs: number;
  /** The value `true` when `inputs` is less than `THIN_INPUTS`. A thin cell has no sets. It uses the sets of its shape. */
  thin: boolean;
  /** The ids of the members of each set, in the order of the pick. A thin cell has none. */
  sets?: Readonly<Record<`${PortfolioSize}`, readonly string[]>>;
  /** The training score of each set */
  train?: Readonly<Record<`${PortfolioSize}`, PortfolioTrainScore>>;
  /** The median over the inputs of the summed member times of each prefix of the set of 3, in milliseconds. A missing record counts 0. */
  prefixMedianMs?: Readonly<Record<`${PortfolioSize}`, number>>;
  /** The default member count: the largest prefix of the set of 3 with `prefixMedianMs` of `PORTFOLIO_FRAME_MS` or less, and 1 at least */
  defaultMembers?: PortfolioSize;
}

/** The table of the per-cell portfolio. `bench/choose-sets.ts` generates it from the records of one run. */
export interface PortfolioSets {
  /** The run of the records: the corpus, the commit of the code and the id of the run of `bench.yml`. It also has the frame budget of the default counts. */
  source: Readonly<{ corpus: string; run: string; commit: string; inputs: number; frameMs: number }>;
  /** The member of each id: a strategy of the registry with some options */
  entries: Readonly<Record<string, PortfolioEntry>>;
  /** The sets of all the inputs. They are the fixed default of an input of an unknown shape. */
  all: PortfolioCellSets;
  /** The sets of each container shape. They are the fallback of a thin cell and of an unknown cell. */
  shapes: Readonly<Record<string, PortfolioCellSets>>;
  /** The sets of each cell, by `cellKey` */
  cells: Readonly<Record<string, PortfolioCellSets>>;
}
