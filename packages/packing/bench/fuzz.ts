/**
 * The property fuzzer of the packer (roadmap item k49). It packs random inputs with an entry and tests the hard rules of `docs/FORMAT.md`.
 *
 * - The inputs come from `fast-check`, so a failure shrinks to a small input. The seed and the path of the report make it again.
 * - An entry gets only the cells that it supports. A refusal of an input is not a failure.
 * - `docs/BENCH.md` ("The fuzzer") tells how to start it and how to read a failure.
 *
 *   node bench/fuzz.ts [--strategies a,b|all] [--runs 200] [--seed 1] [--max-items 12]
 */
import fc from "fast-check";
import { checkHard, DEFAULT_TOLERANCE, isDeterministic, UnsupportedCell, type Item, type Obstacle, type PackInput, type PackOutput, type Supports } from "@mark1russell7/packing";
import { benchEntry, benchPack, benchStrategy } from "./controls.ts";
import { FREE_FORM_ENTRIES } from "./entries.ts";
import { strategyIds } from "./run.ts";

/** The properties of an output. The first 4 are the hard rules of `docs/FORMAT.md`. */
export type FuzzProperty = "no-overlap" | "in-container" | "locked-kept" | "complete" | "one-place" | "obstacles-kept" | "deterministic" | "input-kept" | "no-error";

/** A pack of an input. It can throw `UnsupportedCell` to refuse the input. */
export type FuzzPack = (input: PackInput, seed: number) => PackOutput;

/** This function freezes a value and each value in it, so a write to the input throws an error. */
function frozen<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) frozen(child);
  }
  return value;
}

/**
 * This function gives the properties that an output of a pack breaks, or `undefined` for a refused input.
 *
 * - `one-place`: an item has 2 places, or a place and an entry in the overflow. An id that is not in the input breaks it too.
 * - `obstacles-kept`: the packer moved an obstacle that has no `move`.
 * - `deterministic`: a second pack with the same seed gives other bytes in the output.
 * - `input-kept`: the pack changed its input.
 * - `no-error`: the pack threw another error than `UnsupportedCell`.
 */
export function brokenProperties(input: PackInput, pack: FuzzPack, seed: number): FuzzProperty[] | undefined {
  const before = JSON.stringify(input);
  const given = frozen(JSON.parse(before) as PackInput);
  let output: PackOutput;
  let second: PackOutput;
  try {
    output = pack(given, seed);
    second = pack(JSON.parse(before) as PackInput, seed);
  } catch (error) {
    if (error instanceof UnsupportedCell) return undefined;
    // A write to a frozen object is a TypeError. The same pack on a free copy tells if the write is the only fault.
    if (error instanceof TypeError) {
      const free = JSON.parse(before) as PackInput;
      try {
        pack(free, seed);
        return ["input-kept"];
      } catch {
        return ["no-error"];
      }
    }
    return ["no-error"];
  }
  const broken: FuzzProperty[] = [];
  const hard = checkHard(input, output, DEFAULT_TOLERANCE);
  for (const rule of ["no-overlap", "in-container", "locked-kept", "complete"] as const) if (hard[rule] > 0) broken.push(rule);
  const named = [...output.placements.map((p) => p.id), ...output.overflow];
  const ids = new Set(input.items.map((i) => i.id));
  if (new Set(named).size !== named.length || named.some((id) => !ids.has(id))) broken.push("one-place");
  const free = new Set((input.obstacles ?? []).filter((o) => o.move !== undefined).map((o) => o.id));
  if (output.moved.some((m) => !free.has(m.id))) broken.push("obstacles-kept");
  if (!isDeterministic(output, second)) broken.push("deterministic");
  return broken;
}

/** The options of `inputArbitrary`. */
export interface FuzzInputOptions {
  /** The largest count of the items. The default is 12. */
  readonly maxItems?: number;
}

const has = (supports: Supports, dimension: keyof Supports, value: string): boolean => (supports[dimension] as readonly string[] | undefined)?.includes(value) === true;

/** A rectangle that takes space in the container before the packing: a locked item or an obstacle. */
interface Blocker {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "rect" | "circle" | "locked";
}

/**
 * This function gives the arbitrary inputs of the cells that `supports` names. Each value shrinks to a smaller or a simpler one.
 *
 * - The sizes are whole numbers, or tenths, because a sum of tenths is not exact.
 * - The obstacles and the locked items are in the container and do not touch each other, with the inset and the gap between them.
 *   Two blockers that overlap are a bad input, so the second one drops out.
 * - The items are free to be larger than the container. Such an item goes to the overflow.
 */
export function inputArbitrary(supports: Supports, options: FuzzInputOptions = {}): fc.Arbitrary<PackInput> {
  const { maxItems = 12 } = options;
  const sizes = (["fixed", "freeHeight", "freeWidth", "freeAspect", "freeArea"] as const).filter((s) => has(supports, "containerSize", s));
  const shapes = (["rect", "circle", "polygon"] as const).filter((s) => has(supports, "containerShape", s));
  const kinds: Blocker["kind"][] = has(supports, "obstacleMove", "fixed") ? ["locked", "rect", ...(has(supports, "containerShape", "holes") ? (["circle"] as const) : [])] : [];
  const side = fc.integer({ min: 1, max: 60 });
  const item = fc.record({ w: side, h: side, margin: fc.constantFrom(0, 0, 0, 1, 3), turnable: fc.boolean(), rank: fc.option(fc.integer({ min: 0, max: 5 }), { nil: undefined, freq: 3 }) });
  const blocker = fc.record({ x: fc.integer({ min: 0, max: 180 }), y: fc.integer({ min: 0, max: 180 }), w: side, h: side, kind: kinds.length === 0 ? fc.constant("rect" as const) : fc.constantFrom(...kinds) });
  return fc
    .record({
      size: fc.constantFrom(...sizes),
      shape: shapes.length === 0 ? fc.constant("rect" as const) : fc.constantFrom(...shapes),
      w: fc.integer({ min: 20, max: 200 }),
      h: fc.integer({ min: 20, max: 200 }),
      inset: fc.constantFrom(0, 0, 0, 4),
      gap: fc.constantFrom(0, 0, 3),
      tenths: fc.boolean(),
      items: fc.array(item, { minLength: 0, maxLength: maxItems }),
      blockers: fc.array(blocker, { minLength: 0, maxLength: kinds.length === 0 ? 0 : 3 }),
    })
    .map((raw): PackInput => {
      const k = raw.tenths ? 10 : 1;
      const at = (value: number): number => value / k;
      const fixed = ({ fixed: "size", freeHeight: "width", freeWidth: "height", freeAspect: "none", freeArea: "none" } as const)[raw.size];
      const box = { w: at(raw.w), h: at(raw.h) };
      const container: PackInput["container"] = {
        fixed,
        ...(fixed === "size" || fixed === "width" ? { w: box.w } : {}),
        ...(fixed === "size" || fixed === "height" ? { h: box.h } : {}),
        ...(raw.size === "freeArea" ? { aspectWeight: 0 } : {}),
        ...(raw.inset > 0 ? { inset: at(raw.inset) } : {}),
        // A shape goes only with a fixed size. The polygon is an L: the rectangle without its lower right quarter.
        ...(fixed === "size" && raw.shape === "circle" ? { h: box.w, shape: { kind: "circle" as const, cx: box.w / 2, cy: box.w / 2, r: box.w / 2 } } : {}),
        ...(fixed === "size" && raw.shape === "polygon"
          ? {
              shape: {
                kind: "polygon" as const,
                points: [
                  [0, 0],
                  [box.w, 0],
                  [box.w, box.h / 2],
                  [box.w / 2, box.h / 2],
                  [box.w / 2, box.h],
                  [0, box.h],
                ],
              },
            }
          : {}),
      };
      const items: Item[] = raw.items.map((i, index) => ({
        id: `i${index}`,
        w: at(i.w),
        h: at(i.h),
        ...(i.margin > 0 ? { margin: at(i.margin) } : {}),
        ...(i.turnable && has(supports, "rotation", "quarter") ? { turnable: true } : {}),
        ...(i.rank !== undefined && has(supports, "order", "soft") ? { rank: i.rank } : {}),
      }));

      // The space that a blocker can use: a square in the shape, so a locked item is in the outline too
      const shaped = container.shape !== undefined;
      const space = shaped ? { x: raw.w * 0.2, y: raw.w * 0.2, r: raw.w * 0.5, b: Math.min(raw.w, raw.h) * 0.5 } : { x: raw.inset, y: raw.inset, r: raw.w - raw.inset, b: raw.h - raw.inset };
      const kept: Blocker[] = [];
      const obstacles: Obstacle[] = [];
      for (const [index, b] of raw.blockers.entries()) {
        const x = space.x + b.x;
        const y = space.y + b.y;
        if (x + b.w > space.r || y + b.h > space.b) continue;
        const apart = raw.gap;
        if (kept.some((o) => x < o.x + o.w + apart && o.x < x + b.w + apart && y < o.y + o.h + apart && o.y < y + b.h + apart)) continue;
        kept.push({ ...b, x, y });
        if (b.kind === "locked") items.push({ id: `l${index}`, w: at(b.w), h: at(b.h), x: at(x), y: at(y), locked: true });
        else if (b.kind === "circle") {
          const r = Math.min(b.w, b.h) / 2;
          obstacles.push({ id: `o${index}`, region: { kind: "circle", cx: at(x + r), cy: at(y + r), r: at(r) } });
        } else obstacles.push({ id: `o${index}`, region: { kind: "rect", x: at(x), y: at(y), w: at(b.w), h: at(b.h) } });
      }
      return { container, items, ...(raw.gap > 0 ? { gap: at(raw.gap) } : {}), ...(obstacles.length > 0 ? { obstacles } : {}) };
    });
}

/** The options of a fuzz run. */
export interface FuzzOptions extends FuzzInputOptions {
  /** The count of the inputs that each entry packs. A refused input does not count. The default is 100. */
  readonly runs?: number;
  /** The seed of the inputs. The default is 1. */
  readonly seed?: number;
  /** The path of a failure in the report. It starts at that input, and no other input runs first. */
  readonly path?: string;
}

/** The smallest input that the fuzzer found for a failure, with the values that make it again. */
export interface FuzzFailure {
  readonly properties: readonly FuzzProperty[];
  readonly input: PackInput;
  readonly packSeed: number;
  readonly seed: number;
  readonly path: string;
  /** The count of the steps from the first failure to this input. */
  readonly shrinks: number;
}

/** The result of the fuzzer for one entry. */
export interface FuzzResult {
  readonly entry: string;
  /** The inputs that the entry packed. */
  readonly packed: number;
  /** The inputs that the entry refused. */
  readonly refused: number;
  readonly failure?: FuzzFailure;
}

/** This function fuzzes one pack with the inputs of `supports`, and gives the smallest failure that it found. */
export function fuzzPack(entry: string, supports: Supports, pack: FuzzPack, options: FuzzOptions = {}): FuzzResult {
  const { runs = 100, seed = 1, path } = options;
  let packed = 0;
  let refused = 0;
  const property = fc.property(inputArbitrary(supports, options), fc.nat({ max: 7 }), (input, packSeed) => {
    const broken = brokenProperties(input, pack, packSeed);
    if (broken === undefined) refused++;
    else packed++;
    // A refused input does not count as a run, so an entry with many refusals gets the same count of tests.
    fc.pre(broken !== undefined);
    return broken!.length === 0;
  });
  const result = fc.check(property, { numRuns: runs, seed, ...(path === undefined ? {} : { path }) });
  // A run with too many refused inputs stops with no counterexample. The count of the packed inputs tells it.
  if (!result.failed || result.counterexample === null) return { entry, packed, refused };
  const [input, packSeed] = result.counterexample;
  return { entry, packed, refused, failure: { properties: brokenProperties(input, pack, packSeed) ?? [], input, packSeed, seed: result.seed, path: result.counterexamplePath!, shrinks: result.numShrinks } };
}

/**
 * This function gives the cells of the inputs that the fuzzer draws for an entry.
 *
 * - An entry of `FREE_FORM_ENTRIES` gets the cells of its base, but only the free sizes that the base refuses. On each other size, its output is the output of the base.
 * - Each other entry gets the cells of its strategy.
 */
export function fuzzSupports(id: string): Supports {
  const free = FREE_FORM_ENTRIES.find((e) => e.id === id);
  if (free?.base === undefined) return benchStrategy(benchEntry(id).strategy).supports;
  const base = benchStrategy(benchEntry(free.base).strategy).supports;
  return { ...base, containerSize: (["freeAspect", "freeArea"] as const).filter((size) => !base.containerSize.includes(size)) };
}

/** This function fuzzes one entry of the bench. A control of the bench goes too. */
export function fuzzEntry(id: string, options: FuzzOptions = {}): FuzzResult {
  const e = benchEntry(id);
  return fuzzPack(id, fuzzSupports(id), (input, seed) => benchPack(e.strategy, input, e.options, seed), options);
}

/** This function gives the text of a result: one line, and the smallest input of a failure as JSON. */
export function fuzzText(r: FuzzResult): string {
  const head = `${r.failure === undefined ? "ok  " : "FAIL"} ${r.entry}: ${r.packed} inputs packed, ${r.refused} refused`;
  if (r.failure === undefined) return head;
  const { properties, input, packSeed, seed, path, shrinks } = r.failure;
  return `${head}\n  breaks ${properties.join(", ")} after ${shrinks} shrinks, with the pack seed ${packSeed}. Make it again with --seed ${seed} --path ${path}\n  ${JSON.stringify(input)}`;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const whole = (name: string, fallback: number): number => {
    const text = opt(name) ?? String(fallback);
    if (!/^\d+$/.test(text)) throw new Error(`The option ${name} is a whole number, not "${text}".`);
    return Number(text);
  };
  const path = opt("--path");
  const options: FuzzOptions = { runs: whole("--runs", 200), seed: whole("--seed", 1), maxItems: whole("--max-items", 12), ...(path === undefined ? {} : { path }) };
  for (const id of strategyIds(opt("--strategies"))) {
    const result = fuzzEntry(id, options);
    process.stdout.write(`${fuzzText(result)}\n`);
    if (result.failure !== undefined) process.exitCode = 1;
  }
}
