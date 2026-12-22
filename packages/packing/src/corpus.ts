// The manifest of a corpus: `layout-corpus/1` of `docs/FORMAT.md`.

import { generator, withMarginAndGap } from "./generators.ts";
import type { CorpusCell, GeneratedInput, GeneratorParams } from "./layout-input.ts";

/** The margin and the gap of the inputs of a spec. Each is 0 or more, and the default is 0. `withMarginAndGap` rounds each to 3 decimals. */
export interface CorpusKnobs {
  /** The free space around each item, on each side. */
  margin?: number;
  /** The least distance between two items. */
  gap?: number;
}

/** One spec of a corpus: a generator, its parameters and its seeds. */
export interface CorpusSpec {
  /** The name of the generator. */
  generator: string;
  /** The version of the generator. Without it, the spec uses the first version of the name. A version that the package does not have is an error. */
  version?: number;
  /** The parameters over the defaults of the generator. */
  params?: GeneratorParams;
  /** The margin and the gap over the input of the generator. An id then ends its family with `.m<margin>` and `.g<gap>`. */
  knobs?: CorpusKnobs;
  seeds: readonly number[];
}

/** One input in the index of a manifest. */
export interface CorpusEntry {
  id: string;
  hash: string;
  cell: CorpusCell;
}

/** The manifest `corpus.json` of a corpus. */
export interface CorpusManifest {
  schema: "layout-corpus/1";
  /** The name of the corpus. Each input has it in `set`. */
  corpus: string;
  /** The specs, each with its version and its full parameters. */
  specs: { generator: string; version: number; params: GeneratorParams; knobs?: CorpusKnobs; seeds: number[] }[];
  inputs: CorpusEntry[];
}

/** A corpus: the manifest and the input files, in the order of the specs and the seeds. */
export interface Corpus {
  /** The manifest of the corpus. */
  manifest: CorpusManifest;
  /** The inputs that the specs generate. */
  inputs: GeneratedInput[];
}

/**
 * This function generates a corpus from specs. Each input gets the name of the corpus as its set. The function throws a
 * `RangeError` for an unknown generator, a different version, a bad knob or 2 inputs with the same id.
 */
export function corpus(name: string, specs: readonly CorpusSpec[]): Corpus {
  const manifest: CorpusManifest = { schema: "layout-corpus/1", corpus: name, specs: [], inputs: [] };
  const inputs: GeneratedInput[] = [];
  const ids = new Set<string>();
  for (const spec of specs) {
    const gen = generator(spec.generator, spec.version);
    const params = gen.withDefaults(spec.params);
    const cell = gen.cell(params);
    manifest.specs.push({ generator: gen.name, version: gen.version, params, ...(spec.knobs === undefined ? {} : { knobs: { ...spec.knobs } }), seeds: [...spec.seeds] });
    for (const seed of spec.seeds) {
      const file = withMarginAndGap(gen.generate(seed, params, name), spec.knobs);
      if (ids.has(file.id)) throw new RangeError(`The corpus has 2 inputs with the id "${file.id}".`);
      ids.add(file.id);
      inputs.push(file);
      manifest.inputs.push({ id: file.id, hash: file.hash, cell });
    }
  }
  return { manifest, inputs };
}
