// The names of the corpora and of the measures. The compare page loads this file with no reader of a data file.

/** The names of the corpora of the strategy snapshots, for the site */
export const CORPUS_LABELS: Record<string, { label: string; note: string }> = {
  "pack-screen-v1": { label: "Screen", note: "Fixed containers of 6 shapes, 4 boards of a user interface and the edge cases. Each board has 5 seeds." },
  "pack-free-v1": { label: "Free size", note: "Free-size containers of 6 shapes, with a target aspect or a free area. Each board has 5 seeds." },
  "pack-select-v1": { label: "Test 1", note: "The boards of the two other corpora, with the fresh seeds 21 to 25. No fit used these seeds." },
  "pack-select-v2": { label: "Test 2", note: "The boards of the two other corpora, with the fresh seeds 31 to 35. No fit used these seeds." },
  "pack-known-v1": { label: "Known best", note: "Perfect cuts, guillotine and free, and consecutive squares. Each input has a known best value. Each board has 12 seeds." },
  "pack-classes-free-v1": {
    label: "Free classes",
    note: "The 10 classes of Berkey and Wang and of Martello and Vigo, with a target aspect or a free area, and strips of 8 and 16 items.",
  },
};

/** The names and the notes of the measures of the strategy snapshots */
export const MEASURE_LABELS: Record<string, { label: string; note: string; share: boolean }> = {
  "pack.fill": { label: "Fill", note: "The share of the hull that the boxes cover. More is better.", share: true },
  "pack.order.inversions": { label: "Order", note: "The share of box pairs out of their rank order. Less is better.", share: true },
  "pack.aspectError": { label: "Aspect", note: "The distance of the hull aspect from the target aspect, on a log scale. Less is better.", share: false },
  "pack.overflow.excessArea": { label: "Overflow", note: "The share of box area outside the container that a better packer can place. Less is better.", share: true },
  "pack.raggedness": { label: "Ragged edge", note: "The longest row less the shortest row, as a share of the hull width. Less is better.", share: true },
  "pack.overflow": { label: "Not placed", note: "The count of boxes that the packer did not place. Less is better.", share: false },
  "pack.balance.side.right": { label: "Right strip", note: "The empty share of the strip at the right side of the container. Less is better.", share: true },
  "pack.balance.sideRange": { label: "Side skew", note: "The largest empty share of a side strip less the smallest. Less is better.", share: true },
  "pack.balance.gapCv": { label: "Gap spread", note: "The spread of the gaps between near boxes, over their mean gap. Less is better.", share: false },
};

/** The names and the notes of the measures of the compare page: the measures of the results page, and the side skew (k123) */
export const COMPARE_LABELS: Record<string, { label: string; note: string; share: boolean }> = {
  ...MEASURE_LABELS,
  "pack.balance.sideRange": { label: "Side skew", note: "The emptiest side strip less the fullest side strip. A pack in one corner has a high skew. Less is better.", share: true },
  "pack.balance.gapCv": { label: "Gap spread", note: "The spread of the gap of each box to its nearest box, divided by the mean gap. Less is better: the gaps are even.", share: false },
};
