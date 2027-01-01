// The stages and the filter of the strategy cards. The page of the cards loads this file, so it imports no packer.

/** The 5 stages of the pipeline of a packing, in order */
export const STAGES = ["order", "size-search", "placement", "local-search", "combine"] as const;

/** A stage of the pipeline */
export type Stage = (typeof STAGES)[number];

/** The parts of a card that the filters read */
export interface FilteredCard {
  family: string;
  stage: Stage | undefined;
}

/** This function tells if a card passes the filters. The value `all` passes each card. */
export function passes(card: FilteredCard, family: string, stage: Stage | "all"): boolean {
  return (family === "all" || card.family === family) && (stage === "all" || card.stage === stage);
}
