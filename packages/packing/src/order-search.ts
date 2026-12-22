// The strategies `anneal`, `genetic` and `tabu` of roadmap item k26 and `walk` of roadmap item k212 (`docs/PACKER.md`, "The searches over orders").
// Each one searches the order of the items, and the turns when the member turns items. A member decodes each order. Nothing default uses them.

import { selectBest, stepRandom, type SelectCandidate } from "@mark1russell7/layout-contract";
import { guillotine, maxrects, push, rows, shelf, skyline } from "./adapters.ts";
import { turnItem, type Item, type PackInput, type PackOutput } from "./contract.ts";
import { byRank } from "./frame.ts";
import { PORTFOLIO_LEVELS, type PortfolioEntry } from "./portfolio.ts";
import type { Registry } from "./registry-access.ts";
import { memberOrder, rankSorted } from "./restarts.ts";
import type { ItemOrder } from "./order.ts";
import { measureKey } from "./select-key.ts";
import { assertSupported, cellOf, type PackContext, type Strategy, type Supports } from "./strategy.ts";
import { checkBudgetWork, packWork, WORK_BUDGET, WORK_SPENT, WORK_STOPPED } from "./work.ts";
import { REACTIVE_SHARES, WALK_ACCEPTS, WALK_MOVES, WALK_RESTARTS, type WalkAccept, type WalkMove, type WalkRestart } from "./walk-rules.ts";

/** The id of the trace stage of `anneal`. */
export const ANNEAL_STAGE = "anneal";

/** The id of the trace stage of `genetic`. */
export const GENETIC_STAGE = "genetic";

/** The id of the trace stage of `tabu`. */
export const TABU_STAGE = "tabu";

/** The options of the strategy `anneal` */
export interface AnnealStrategyOptions {
  /** The member: a strategy id, or a `PortfolioEntry` with options. The default is `maxrects` with the rule `bl`. */
  member?: string | PortfolioEntry;
  /** The count of the packs of the member, the pack of the member order included. A whole number of 1 or more. The default is 64. */
  iterations?: number;
  /** The work limit in work units of `packWork`, a whole number of 0 or more. It has no default. The first pack always starts. */
  budgetWork?: number;
  /** The start temperature, in the units of the key levels: a share from 0 to 1. A number above 0 and to 1. The default is 0.01. */
  temperature?: number;
  /** The temperature of the last step as a share of the start temperature. A number above 0 and to 1. The default is 0.01. */
  cooling?: number;
}

/** The options of the strategy `genetic` */
export interface GeneticStrategyOptions {
  /** The member: a strategy id, or a `PortfolioEntry` with options. The default is `maxrects` with the rule `bl`. */
  member?: string | PortfolioEntry;
  /** The count of the packs of the member, the pack of the member order included. A whole number of 1 or more. The default is 64. */
  iterations?: number;
  /** The work limit in work units of `packWork`, a whole number of 0 or more. It has no default. The first pack always starts. */
  budgetWork?: number;
  /** The count of the orders in one generation. A whole number from 2 to 256. The default is 8. */
  population?: number;
  /** The chance that a child gets one random change, from 0 to 1. The default is 0.5. */
  mutation?: number;
}

/** The options of the strategy `tabu` */
export interface TabuStrategyOptions {
  /** The member: a strategy id, or a `PortfolioEntry` with options. The default is `maxrects` with the rule `bl`. */
  member?: string | PortfolioEntry;
  /** The count of the packs of the member, the pack of the member order included. A whole number of 1 or more. The default is 64. */
  iterations?: number;
  /** The work limit in work units of `packWork`, a whole number of 0 or more. It has no default. The first pack always starts. */
  budgetWork?: number;
  /** The count of the steps in which a swapped pair of items stays tabu. A whole number from 0 to 1024. The default is 7. */
  tenure?: number;
  /** The count of the random moves that one step tries. A whole number from 1 to 1024. The default is 8. */
  neighbors?: number;
}

/** The default member of the searches over orders: `maxrects` with the rule `bl` */
const DEFAULT_MEMBER: PortfolioEntry = Object.freeze({ id: "maxrects-bl", strategy: "maxrects", options: Object.freeze({ rule: "bl" }) });

/** The default count of the packs of each search over orders */
const DEFAULT_ITERATIONS = 64;

/** The chance that a random change turns an item, when the member turns items. Else the change swaps two items. */
const TURN_CHANCE = 0.2;

/** The largest count of the tries of one search, as a factor of `iterations`. A try that the cache answers costs no pack. */
const TRY_FACTOR = 4;

/**
 * This function gives the supports of the searches over orders: the union of the supports of the 6 single strategies.
 * A search changes the reading order, so the order is only `free` or `soft`.
 */
function orderSupports(): Supports {
  const out: Record<string, string[]> = {};
  for (const s of [rows, skyline, shelf, push, maxrects, guillotine] as Strategy[]) {
    for (const [dim, values] of Object.entries(s.supports) as [string, string[]][]) {
      const list = (out[dim] ??= []);
      for (const v of values) if (!list.includes(v)) list.push(v);
    }
  }
  out["order"] = ["free", "soft"];
  return out as unknown as Supports;
}

/** The key of the searches: the hard breaks, then `PORTFOLIO_LEVELS`. It is the key of `restarts` with its default option `key`. */
const KEY = measureKey(PORTFOLIO_LEVELS.slice(1));

/** One genome of a search: the order of the movable items, and the ids of the items that turn. */
interface Genome {
  readonly order: readonly string[];
  readonly turned: ReadonlySet<string>;
}

/** One genome with its output and the values of the key */
interface Scored {
  readonly genome: Genome;
  readonly output: PackOutput;
  readonly values: Readonly<Record<string, number>>;
  /** The index of the pack that gave the output. The member output has the index 0. */
  readonly at: number;
}

/** The result of a compare of two scored genomes. `delta` is the loss of a worse candidate on its first worse level. */
interface Verdict {
  readonly verdict: "better" | "tie" | "worse";
  readonly level: string;
  readonly delta: number;
}

/** The checked common options of a search */
interface Common {
  member: PortfolioEntry;
  /** The order of the member. It is `input` for a member of `Registry.inputOrder`. */
  sortOrder: ItemOrder;
  /** The value `true` tells that the member has the option `sortOrder`. */
  sorts: boolean;
  iterations: number;
  budgetWork: number | undefined;
}

/** This function checks the common options of a search, and gives them. It throws a `RangeError` for a bad option. */
function checkedCommon(registry: Registry, owner: string, options: { member?: string | PortfolioEntry; iterations?: number; budgetWork?: number }): Common {
  const given = options.member ?? DEFAULT_MEMBER;
  const member = typeof given === "string" ? { id: given, strategy: given } : given;
  const defaults = registry.strategy(member.strategy).defaults as Record<string, unknown>;
  const sorts = "sortOrder" in defaults;
  if (!sorts && registry.inputOrder?.includes(member.strategy) !== true) throw new RangeError(`The member of ${owner} is a strategy with the option sortOrder, not "${member.strategy}".`);
  const { iterations } = options;
  if (iterations !== undefined && !(Number.isInteger(iterations) && iterations >= 1)) throw new RangeError(`The option iterations of ${owner} is a whole number of 1 or more, not ${String(iterations)}.`);
  checkBudgetWork(owner, options.budgetWork);
  const sortOrder = sorts ? ({ ...defaults, ...(member.options as object | undefined) } as { sortOrder: ItemOrder }).sortOrder : "input";
  return { member, sortOrder, sorts, iterations: iterations ?? DEFAULT_ITERATIONS, budgetWork: options.budgetWork };
}

/** This function throws a `RangeError` when a value is not a number in a range. `low` is not in the range when `open` is true. */
function checkRange(owner: string, name: string, value: number | undefined, low: number, high: number, open: boolean): void {
  if (value === undefined) return;
  const ok = typeof value === "number" && (open ? value > low : value >= low) && value <= high;
  if (!ok) throw new RangeError(`The option ${name} of ${owner} is a number ${open ? "above" : "from"} ${low} ${open ? "and to" : "to"} ${high}, not ${String(value)}.`);
}

/** This function throws a `RangeError` when a value is not a whole number in a range. */
function checkWhole(owner: string, name: string, value: number | undefined, low: number, high: number): void {
  if (value === undefined) return;
  if (!(Number.isInteger(value) && value >= low && value <= high)) throw new RangeError(`The option ${name} of ${owner} is a whole number from ${low} to ${high}, not ${String(value)}.`);
}

/** This function removes the field `rank` of an item. The array order of a decoded input is its rank order. */
const unranked = (item: Item): Item => (item.rank === undefined ? item : (({ rank: _rank, ...rest }) => rest)(item));

/** This function removes the field `turnable` of an item. The genome then decides the turn. */
const fixedTurn = (item: Item): Item => (item.turnable === undefined ? item : (({ turnable: _t, ...rest }) => rest)(item));

/** This function gives a random whole number from 0 to `n - 1`. */
const pick = (r: () => number, n: number): number => Math.floor(r() * n);

/**
 * The state of one search over orders on one input. It decodes each genome with the member, and it keeps a cache of the outputs.
 * The class counts the packs and the work, and it compares two outputs by the key.
 */
class OrderSearch {
  private readonly registry: Registry;
  readonly input: PackInput;
  readonly member: PortfolioEntry;
  readonly seed: number;
  readonly iterations: number;
  readonly budgetWork: number | undefined;
  /** The value `true` tells that the genome decides the turns: the member turns items, and the input has turnable items. */
  readonly turns: boolean;
  /** The ids of the movable items that can turn */
  readonly turnable: readonly string[];
  /** The start genome: the order of the member and the turns of the member output */
  readonly start: Scored;
  /** The count of the packs of the member, the member output included */
  packs = 1;
  /** The count of the tries, the tries that the cache answers included */
  tries = 0;
  /** The work of the packs in work units */
  spent: number;
  /** The value `true` tells that the work limit stopped the search */
  stopped = false;
  /** The option `sortOrder` of each decode. A member without the option gets none. */
  private readonly decodeOrder: { readonly sortOrder?: "input" };
  private readonly items: Map<string, Item>;
  private readonly fixed: readonly Item[];
  private readonly index: ReadonlyMap<string, number>;
  private readonly cache = new Map<string, Scored>();

  constructor(registry: Registry, input: PackInput, common: Common, seed: number) {
    this.registry = registry;
    this.input = input;
    this.member = common.member;
    this.seed = seed;
    this.iterations = common.iterations;
    this.budgetWork = common.budgetWork;
    this.decodeOrder = common.sorts ? { sortOrder: "input" } : {};
    this.items = new Map(input.items.map((i) => [i.id, i]));
    this.index = new Map(byRank(input.items).map((item, i) => [item.id, i]));
    const order = memberOrder(input, common.sortOrder).map((k) => k.item);
    const isFixed = (i: Item): boolean => i.locked === true && i.x !== undefined && i.y !== undefined;
    this.fixed = order.filter(isFixed).map(unranked);
    const movable = order.filter((i) => !isFixed(i));
    const options = { ...(registry.strategy(this.member.strategy).defaults as object), ...(this.member.options as object | undefined) } as { rotate?: boolean };
    const turnable = movable.filter((i) => i.turnable === true && i.locked !== true).map((i) => i.id);
    this.turns = options.rotate === true && turnable.length > 0 && cellOf(input).rotation === "quarter";
    this.turnable = this.turns ? turnable : [];
    const output = registry.packWith(this.member.strategy, input, this.member.options, seed);
    this.spent = packWork(input, output);
    const turned = new Set(this.turns ? output.placements.filter((p) => p.turn === 90).map((p) => p.id) : []);
    const genome: Genome = { order: movable.map((i) => i.id), turned };
    this.start = { genome, output, values: this.valuesOf(output), at: 0 };
    this.cache.set(this.keyOf(genome), this.start);
  }

  /** This function gives the values of the key of an output. */
  private valuesOf(output: PackOutput): Record<string, number> {
    const values: Record<string, number> = { hard: KEY.hard(this.input, output) };
    for (const level of KEY.levels) values[level.id] = level.value(this.input, output);
    return values;
  }

  /** This function gives the cache key of a genome. */
  private keyOf(genome: Genome): string {
    return JSON.stringify(genome.order.map((id) => (genome.turned.has(id) ? [id, 1] : id)));
  }

  /** This function tells if one more try can start: the count of the tries is below its limit. */
  canTry(): boolean {
    return this.tries < TRY_FACTOR * this.iterations && !this.stopped && this.packs < this.iterations;
  }

  /** This function gives the input of a genome: the fixed items, then the movable items in the order of the genome. */
  private decodedInput(genome: Genome): PackInput {
    const item = (id: string): Item => {
      const base = unranked(this.items.get(id)!);
      if (!this.turns) return base;
      return fixedTurn(genome.turned.has(id) ? turnItem(base) : base);
    };
    return { ...this.input, items: [...this.fixed, ...genome.order.map(item)] };
  }

  /**
   * This function gives a genome with its output and its values. The cache answers a known genome with no pack.
   * It gives `undefined` when the count of the packs or the work limit stops the search.
   */
  score(genome: Genome): Scored | undefined {
    this.tries++;
    const key = this.keyOf(genome);
    const known = this.cache.get(key);
    if (known !== undefined) return known;
    if (this.packs >= this.iterations) return undefined;
    if (this.budgetWork !== undefined && this.spent >= this.budgetWork) {
      this.stopped = true;
      return undefined;
    }
    const x = this.decodedInput(genome);
    const out = this.registry.packWith(this.member.strategy, x, { ...(this.member.options as object | undefined), ...this.decodeOrder }, this.seed);
    this.spent += packWork(x, out);
    const placements = this.turns ? out.placements.map((p) => (genome.turned.has(p.id) ? { ...p, turn: 90 as const } : p)) : out.placements;
    const output = rankSorted({ ...out, placements }, this.index);
    const scored: Scored = { genome, output, values: this.valuesOf(output), at: this.packs };
    this.packs++;
    this.cache.set(key, scored);
    return scored;
  }

  /** This function compares a candidate with a baseline by the key, with `selectBest`. A tie keeps the baseline. */
  compare(candidate: Scored, baseline: Scored): Verdict {
    const cands: SelectCandidate[] = [
      { id: "baseline", values: baseline.values },
      { id: "candidate", values: candidate.values },
    ];
    const sel = selectBest(cands, PORTFOLIO_LEVELS);
    if (sel.winner === "candidate") return { verdict: "better", level: "", delta: 0 };
    const out = sel.kept.findIndex((ids) => !ids.includes("candidate"));
    if (out === -1) return { verdict: "tie", level: "", delta: 0 };
    const level = PORTFOLIO_LEVELS[out]!.id;
    return { verdict: "worse", level, delta: Math.abs(candidate.values[level]! - baseline.values[level]!) };
  }

  /** This function gives the index of the best of some scored genomes by the key, with `selectBest`. A tie keeps the earlier one. */
  bestOf(list: readonly Scored[]): number {
    const sel = selectBest(list.map((s, i) => ({ id: String(i), values: s.values })), PORTFOLIO_LEVELS);
    return Number(sel.winner);
  }

  /** This function gives a genome with two items swapped. `i` and `j` are positions of the order. */
  swapped(genome: Genome, i: number, j: number): Genome {
    const order = [...genome.order];
    [order[i], order[j]] = [order[j]!, order[i]!];
    return { order, turned: genome.turned };
  }

  /** This function gives a genome with the item at position `i` moved to position `j`. */
  inserted(genome: Genome, i: number, j: number): Genome {
    const order = [...genome.order];
    const [id] = order.splice(i, 1);
    order.splice(j, 0, id!);
    return { order, turned: genome.turned };
  }

  /** This function gives a genome with the turn of one item changed. */
  flipped(genome: Genome, id: string): Genome {
    const turned = new Set(genome.turned);
    if (turned.has(id)) turned.delete(id);
    else turned.add(id);
    return { order: genome.order, turned };
  }

  /** This function gives a genome after one random change: a turn of a turnable item, else a swap of two random items. */
  mutated(genome: Genome, r: () => number): Genome {
    const n = genome.order.length;
    if (this.turns && (n < 2 || r() < TURN_CHANCE)) return this.flipped(genome, this.turnable[pick(r, this.turnable.length)]!);
    if (n < 2) return genome;
    const i = pick(r, n);
    const j = (i + 1 + pick(r, n - 1)) % n;
    return this.swapped(genome, i, j);
  }

  /** This function tells if a random change can change a genome: two movable items or one item that turns. */
  canMove(): boolean {
    return this.start.genome.order.length >= 2 || this.turns;
  }

  /** This function gives the trace measures of the work limit, or no measure without `budgetWork`. */
  workMeasures(): Record<string, number> {
    if (this.budgetWork === undefined) return {};
    return { [WORK_SPENT]: this.spent, [WORK_BUDGET]: this.budgetWork, [WORK_STOPPED]: this.stopped ? 1 : 0 };
  }

  /**
   * This function gives the output of a search. It is the best genome when the key finds it better than the member output. Else it is the member output.
   * The output gets the trace stage of the search with its measures.
   */
  finish(stage: string, move: string, best: Scored, measures: Record<string, number>): PackOutput {
    const won = best !== this.start && this.compare(best, this.start).verdict === "better" ? best : this.start;
    const all = { [move]: won === this.start ? 0 : 1, [`${stage}.packs`]: this.packs, [`${stage}.bestAt`]: won.at, ...measures, ...this.workMeasures() };
    return { ...won.output, trace: [...(won.output.trace ?? []), { id: stage, measures: all }] };
  }
}

/** The supports of the strategies of this module */
const SUPPORTS: Supports = /* @__PURE__ */ orderSupports();

/** This function makes the strategy `anneal` for the members of a registry. `annealStrategy` of the registry tells the strategy. */
export const createAnneal = (registry: Registry): Strategy<AnnealStrategyOptions> => ({
  id: "anneal",
  family: "order-search",
  catalog: ["search-sa-order"],
  supports: SUPPORTS,
  defaults: { iterations: DEFAULT_ITERATIONS, temperature: 0.01, cooling: 0.01 },
  deterministic: true,
  pack(input: PackInput, options: AnnealStrategyOptions, context: PackContext): PackOutput {
    assertSupported(SUPPORTS, input);
    const common = checkedCommon(registry, "anneal", options);
    checkRange("anneal", "temperature", options.temperature, 0, 1, true);
    checkRange("anneal", "cooling", options.cooling, 0, 1, true);
    const t0 = options.temperature ?? 0.01;
    const cooling = options.cooling ?? 0.01;
    const search = new OrderSearch(registry, input, common, context.seed);
    let current = search.start;
    let best = current;
    let accepted = 0;
    let uphill = 0;
    const span = Math.max(1, search.iterations - 2);
    for (let t = 1; search.canMove() && search.canTry(); t++) {
      const r = stepRandom(context.seed, `anneal:${t}`);
      const n = current.genome.order.length;
      let genome: Genome;
      if (search.turns && (n < 2 || r() < TURN_CHANCE)) genome = search.flipped(current.genome, search.turnable[pick(r, search.turnable.length)]!);
      else {
        const i = pick(r, n);
        const j = (i + 1 + pick(r, n - 1)) % n;
        genome = r() < 0.5 ? search.swapped(current.genome, i, j) : search.inserted(current.genome, i, j);
      }
      const temperature = t0 * cooling ** Math.min(1, (search.packs - 1) / span);
      const cand = search.score(genome);
      if (cand === undefined) break;
      const v = search.compare(cand, current);
      if (v.verdict === "worse" && (v.level === "hard" || !(r() < Math.exp(-v.delta / temperature)))) continue;
      if (v.verdict === "worse") uphill++;
      if (cand !== current) accepted++;
      current = cand;
      if (search.compare(current, best).verdict === "better") best = current;
    }
    return search.finish(ANNEAL_STAGE, "move.anneal", best, { "anneal.accepted": accepted, "anneal.uphill": uphill });
  },
});

/** This function gives the child of two parents by the order crossover (OX). The child has a slice of `a`, then the other items in the order of `b`. */
function orderCrossover(a: Genome, b: Genome, r: () => number): Genome {
  const n = a.order.length;
  const i = pick(r, n);
  const j = pick(r, n);
  const [lo, hi] = i <= j ? [i, j] : [j, i];
  const slice = a.order.slice(lo, hi + 1);
  const inSlice = new Set(slice);
  const rest: string[] = [];
  // The rest starts after the slice in `b`, and goes round to the start, as in Davis 1985
  for (let k = 1; k <= n; k++) {
    const id = b.order[(hi + k) % n]!;
    if (!inSlice.has(id)) rest.push(id);
  }
  const order: string[] = new Array<string>(n);
  for (let k = 0; k < slice.length; k++) order[lo + k] = slice[k]!;
  for (let k = 0; k < rest.length; k++) order[(hi + 1 + k) % n] = rest[k]!;
  // Each item keeps the turn of the parent that gave its place
  const turned = new Set<string>();
  for (const id of order) if (inSlice.has(id) ? a.turned.has(id) : b.turned.has(id)) turned.add(id);
  return { order, turned };
}

/** This function makes the strategy `genetic` for the members of a registry. `geneticStrategy` of the registry tells the strategy. */
export const createGenetic = (registry: Registry): Strategy<GeneticStrategyOptions> => ({
  id: "genetic",
  family: "order-search",
  catalog: ["search-ga-order"],
  supports: SUPPORTS,
  defaults: { iterations: DEFAULT_ITERATIONS, population: 8, mutation: 0.5 },
  deterministic: true,
  pack(input: PackInput, options: GeneticStrategyOptions, context: PackContext): PackOutput {
    assertSupported(SUPPORTS, input);
    const common = checkedCommon(registry, "genetic", options);
    checkWhole("genetic", "population", options.population, 2, 256);
    checkRange("genetic", "mutation", options.mutation, 0, 1, false);
    const size = options.population ?? 8;
    const mutation = options.mutation ?? 0.5;
    const search = new OrderSearch(registry, input, common, context.seed);
    let best = search.start;
    let generations = 0;
    let t = 0;
    const track = (s: Scored): void => {
      if (search.compare(s, best).verdict === "better") best = s;
    };
    // The first generation: the member output, then the member order with 1, 2, ... random changes
    let population: Scored[] = [search.start];
    while (search.canMove() && population.length < size && search.canTry()) {
      t++;
      const r = stepRandom(context.seed, `genetic:${t}`);
      let genome = search.start.genome;
      for (let c = 0; c < population.length; c++) genome = search.mutated(genome, r);
      const s = search.score(genome);
      if (s === undefined) break;
      population.push(s);
      track(s);
    }
    generations = 1;
    const tournament = (r: () => number): Scored => {
      const a = population[pick(r, population.length)]!;
      const b = population[pick(r, population.length)]!;
      return search.compare(b, a).verdict === "better" ? b : a;
    };
    while (search.canMove() && population.length >= 2 && search.canTry()) {
      const next: Scored[] = [population[search.bestOf(population)]!];
      while (next.length < size && search.canTry()) {
        t++;
        const r = stepRandom(context.seed, `genetic:${t}`);
        const pa = tournament(r);
        const pb = tournament(r);
        let genome = orderCrossover(pa.genome, pb.genome, r);
        if (r() < mutation) genome = search.mutated(genome, r);
        const s = search.score(genome);
        if (s === undefined) break;
        next.push(s);
        track(s);
      }
      if (next.length < 2) break;
      population = next;
      generations++;
    }
    return search.finish(GENETIC_STAGE, "move.genetic", best, { "genetic.generations": generations });
  },
});

/** This function makes the strategy `tabu` for the members of a registry. `tabuStrategy` of the registry tells the strategy. */
export const createTabu = (registry: Registry): Strategy<TabuStrategyOptions> => ({
  id: "tabu",
  family: "order-search",
  catalog: ["search-tabu"],
  supports: SUPPORTS,
  defaults: { iterations: DEFAULT_ITERATIONS, tenure: 7, neighbors: 8 },
  deterministic: true,
  pack(input: PackInput, options: TabuStrategyOptions, context: PackContext): PackOutput {
    assertSupported(SUPPORTS, input);
    const common = checkedCommon(registry, "tabu", options);
    checkWhole("tabu", "tenure", options.tenure, 0, 1024);
    checkWhole("tabu", "neighbors", options.neighbors, 1, 1024);
    const tenure = options.tenure ?? 7;
    const neighbors = options.neighbors ?? 8;
    const search = new OrderSearch(registry, input, common, context.seed);
    let current = search.start;
    let best = current;
    let steps = 0;
    let aspirations = 0;
    /** The step up to which each move attribute stays tabu */
    const tabu = new Map<string, number>();
    for (let t = 1; search.canMove() && search.canTry(); t++) {
      const r = stepRandom(context.seed, `tabu:${t}`);
      const n = current.genome.order.length;
      const tried: { scored: Scored; attribute: string }[] = [];
      const seen = new Set<string>();
      for (let k = 0; k < neighbors && search.canTry(); k++) {
        let genome: Genome;
        let attribute: string;
        if (search.turns && (n < 2 || r() < TURN_CHANCE)) {
          const id = search.turnable[pick(r, search.turnable.length)]!;
          genome = search.flipped(current.genome, id);
          attribute = JSON.stringify(["turn", id]);
        } else {
          const i = pick(r, n);
          const j = (i + 1 + pick(r, n - 1)) % n;
          genome = search.swapped(current.genome, i, j);
          attribute = JSON.stringify([current.genome.order[i]!, current.genome.order[j]!].sort());
        }
        if (seen.has(attribute)) continue;
        seen.add(attribute);
        const scored = search.score(genome);
        if (scored === undefined) break;
        tried.push({ scored, attribute });
      }
      if (tried.length === 0) break;
      const admissible = tried.filter((m) => (tabu.get(m.attribute) ?? 0) < t || search.compare(m.scored, best).verdict === "better");
      if (admissible.length === 0) continue;
      const chosen = admissible[search.bestOf(admissible.map((m) => m.scored))]!;
      if ((tabu.get(chosen.attribute) ?? 0) >= t) aspirations++;
      tabu.set(chosen.attribute, t + tenure);
      current = chosen.scored;
      steps++;
      if (search.compare(current, best).verdict === "better") best = current;
    }
    return search.finish(TABU_STAGE, "move.tabu", best, { "tabu.steps": steps, "tabu.aspirations": aspirations });
  },
});

/** The id of the trace stage of `walk`. */
export const WALK_STAGE = "walk";

export { REACTIVE_SHARES, WALK_ACCEPTS, WALK_MOVES, WALK_RESTARTS, type WalkAccept, type WalkMove, type WalkRestart } from "./walk-rules.ts";

/** The options of the strategy `walk` */
export interface WalkStrategyOptions {
  /** The member: a strategy id, or a `PortfolioEntry` with options. The default is `maxrects` with the rule `bl`. */
  member?: string | PortfolioEntry;
  /** The count of the packs of the member, the pack of the member order included. A whole number of 1 or more. The default is 64. */
  iterations?: number;
  /** The work limit in work units of `packWork`, a whole number of 0 or more. It has no default. The first pack always starts. */
  budgetWork?: number;
  /** The acceptance rule. The default is `climb`. */
  accept?: WalkAccept;
  /** The move. The default is `mixed`. */
  move?: WalkMove;
  /** The band of `threshold` and `record`, in the units of the key levels: a number above 0 and to 1. The default is 0.01. */
  band?: number;
  /** The length of the history of `late`: a whole number from 1 to 1024. The default is 8. */
  history?: number;
  /** The restart rule: the order that starts the next round. The default is `none`, so the walk has one round. `reactive-grasp` does not read `alpha`. */
  restart?: WalkRestart;
  /** The count of the steps with no better order that end a round: a whole number from 1 to 1024. The default is 8. */
  patience?: number;
  /** The share of the items that remain from which `grasp` picks the next item: a number above 0 and to 1. The default is 0.3. */
  alpha?: number;
  /** The count of the random swaps of `ils`: a whole number from 1 to 1024. The default is 3. */
  kicks?: number;
}

/** This function gives a genome with the items from position `i` to position `j` in the reverse order. */
function reversed(genome: Genome, i: number, j: number): Genome {
  const [low, high] = i < j ? [i, j] : [j, i];
  const order = [...genome.order.slice(0, low), ...genome.order.slice(low, high + 1).reverse(), ...genome.order.slice(high + 1)];
  return { order, turned: genome.turned };
}

/** This function gives the genome after one move of `walk`: a turn of a turnable item, else a change of the order by the move. */
function walkStep(search: OrderSearch, genome: Genome, move: WalkMove, r: () => number): Genome {
  const n = genome.order.length;
  if (move === "turn" || (search.turns && (n < 2 || r() < TURN_CHANCE))) return search.flipped(genome, search.turnable[pick(r, search.turnable.length)]!);
  return orderStep(search, genome, move, r);
}

/** This function gives the genome after one change of the order by a move. The genome has two items or more. */
function orderStep(search: OrderSearch, genome: Genome, move: Exclude<WalkMove, "turn">, r: () => number): Genome {
  const n = genome.order.length;
  const i = pick(r, n);
  const j = (i + 1 + pick(r, n - 1)) % n;
  if (move === "swap") return search.swapped(genome, i, j);
  if (move === "insert") return search.inserted(genome, i, j);
  if (move === "reverse") return reversed(genome, i, j);
  return r() < 0.5 ? search.swapped(genome, i, j) : search.inserted(genome, i, j);
}

/** This function gives a random greedy order: each next item comes from the first `alpha` share of the items that remain in the member order. */
function greedyOrder(start: Genome, alpha: number, r: () => number): Genome {
  const rest = [...start.order];
  const order: string[] = [];
  while (rest.length > 0) order.push(rest.splice(pick(r, Math.max(1, Math.ceil(alpha * rest.length))), 1)[0]!);
  return { order, turned: start.turned };
}

/**
 * The learning of the restart rule `reactive-grasp` (Alvarez-Valdes 2008). It picks the share of each random greedy order.
 *
 * - The published rule weighs a share by the mean value of its solutions. The key of a walk has many levels, so it has no mean.
 * - Thus this class weighs a share by the mean count of the other rounds that its rounds beat. A tie counts as one half.
 * - A share without a round gets the weight of a round that beats each other round. So the walk tries each share.
 */
class ShareLearner {
  private readonly rounds: { readonly share: number; readonly best: Scored; score: number }[] = [];
  private readonly search: OrderSearch;

  constructor(search: OrderSearch) {
    this.search = search;
  }

  /** This function gives the index of the share for the next round, with a chance in proportion to the weight of the share. */
  pick(r: () => number): number {
    const weights = this.weights();
    let x = r() * weights.reduce((sum, w) => sum + w, 0);
    for (const [i, w] of weights.entries()) {
      if (x < w) return i;
      x -= w;
    }
    return weights.length - 1;
  }

  /** This function records the best genome of a round with its share. */
  learn(share: number, best: Scored): void {
    const round = { share, best, score: 0 };
    for (const other of this.rounds) {
      const verdict = this.search.compare(best, other.best).verdict;
      round.score += verdict === "better" ? 1 : verdict === "tie" ? 0.5 : 0;
      other.score += verdict === "better" ? 0 : verdict === "tie" ? 0.5 : 1;
    }
    this.rounds.push(round);
  }

  /** This function gives the weight of each share. The least weight is 1, so no share goes out. */
  private weights(): number[] {
    return REACTIVE_SHARES.map((_, i) => {
      const own = this.rounds.filter((round) => round.share === i);
      return 1 + (own.length === 0 ? this.rounds.length : own.reduce((sum, round) => sum + round.score, 0) / own.length);
    });
  }
}

/** The neighborhoods of `vns` in their order. The neighborhood `turn` comes last, and only when the member turns items. */
const SHAKES: readonly Exclude<WalkMove, "mixed">[] = ["swap", "insert", "reverse", "turn"];

/** This function gives the count of the neighborhoods of `vns` on one input. */
const shakesOf = (search: OrderSearch): number => (search.turns ? SHAKES.length : SHAKES.length - 1);

/**
 * This function gives the genome that starts a new round of `walk`. `shake` is the index of the neighborhood of `vns`.
 * An input with one movable item has no other order, so its round starts with a turn.
 */
function restartGenome(search: OrderSearch, best: Genome, rule: { restart: WalkRestart; alpha: number; kicks: number; shake: number }, r: () => number): Genome {
  if (best.order.length < 2) return search.mutated(best, r);
  if (rule.restart === "grasp" || rule.restart === "reactive-grasp") return greedyOrder(search.start.genome, rule.alpha, r);
  if (rule.restart === "vns") {
    const move = SHAKES[rule.shake]!;
    return move === "turn" ? walkStep(search, best, move, r) : orderStep(search, best, move, r);
  }
  let genome = best;
  for (let k = 0; k < rule.kicks; k++) genome = orderStep(search, genome, "swap", r);
  return genome;
}

/** This function tells if a verdict keeps a candidate within a band. The candidate is not worse, or worse by at most `band` on a level other than `hard`. */
const within = (v: Verdict, band: number): boolean => v.verdict !== "worse" || (v.level !== "hard" && v.delta <= band);

/** This function makes the strategy `walk` for the members of a registry. `walkStrategy` of the registry tells the strategy. */
export const createWalk = (registry: Registry): Strategy<WalkStrategyOptions> => ({
  id: "walk",
  family: "order-search",
  catalog: ["search-naive-evolution", "search-threshold-order", "search-record-order", "search-late-order", "search-grasp-order", "search-grasp", "search-ils-order", "search-vns-order"],
  supports: SUPPORTS,
  defaults: { iterations: DEFAULT_ITERATIONS, accept: "climb", move: "mixed", band: 0.01, history: 8, restart: "none", patience: 8, alpha: 0.3, kicks: 3 },
  deterministic: true,
  pack(input: PackInput, options: WalkStrategyOptions, context: PackContext): PackOutput {
    assertSupported(SUPPORTS, input);
    const common = checkedCommon(registry, "walk", options);
    const accept = options.accept ?? "climb";
    const move = options.move ?? "mixed";
    if (!WALK_ACCEPTS.includes(accept)) throw new RangeError(`The option accept of walk is one of ${WALK_ACCEPTS.join(", ")}, not ${String(accept)}.`);
    if (!WALK_MOVES.includes(move)) throw new RangeError(`The option move of walk is one of ${WALK_MOVES.join(", ")}, not ${String(move)}.`);
    checkRange("walk", "band", options.band, 0, 1, true);
    checkWhole("walk", "history", options.history, 1, 1024);
    const restart = options.restart ?? "none";
    if (!WALK_RESTARTS.includes(restart)) throw new RangeError(`The option restart of walk is one of ${WALK_RESTARTS.join(", ")}, not ${String(restart)}.`);
    checkWhole("walk", "patience", options.patience, 1, 1024);
    checkRange("walk", "alpha", options.alpha, 0, 1, true);
    checkWhole("walk", "kicks", options.kicks, 1, 1024);
    const band = options.band ?? 0.01;
    const patience = options.patience ?? 8;
    const search = new OrderSearch(registry, input, common, context.seed);
    let current = search.start;
    let best = current;
    const history: Scored[] = Array.from({ length: options.history ?? 8 }, () => current);
    let accepted = 0;
    let uphill = 0;
    let restarts = 0;
    let shake = 0;
    /** The best genome of the round */
    let roundBest = current;
    /** The best genome of the walk at the start of the round */
    let bestBefore = best;
    /** The count of the steps since the round got better */
    let stale = 0;
    /** The shares of `reactive-grasp`, and the share of the round. The first round starts from the member order, so it has no share. */
    const learner = restart === "reactive-grasp" ? new ShareLearner(search) : undefined;
    let share: number | undefined;
    /** The count of the rounds of each share, for the trace */
    const shareRounds: Record<string, number> = {};
    const span = Math.max(1, search.iterations - 2);
    const canMove = move === "turn" ? search.turns : search.canMove();
    for (let t = 1; canMove && search.canTry(); t++) {
      if (restart !== "none" && stale >= patience) {
        shake = best === bestBefore ? (restarts === 0 ? 0 : (shake + 1) % shakesOf(search)) : 0;
        restarts++;
        const r = stepRandom(context.seed, `walk:restart:${restarts}`);
        if (learner !== undefined) {
          if (share !== undefined) learner.learn(share, roundBest);
          share = learner.pick(r);
          shareRounds[`walk.share.${share}`] = (shareRounds[`walk.share.${share}`] ?? 0) + 1;
        }
        const alpha = share === undefined ? (options.alpha ?? 0.3) : REACTIVE_SHARES[share]!;
        const fresh = search.score(restartGenome(search, best.genome, { restart, alpha, kicks: options.kicks ?? 3, shake }, r));
        if (fresh === undefined) break;
        bestBefore = best;
        current = fresh;
        roundBest = fresh;
        stale = 0;
        history.fill(fresh);
        if (search.compare(fresh, best).verdict === "better") best = fresh;
        if (!search.canTry()) break;
      }
      const r = stepRandom(context.seed, `walk:${t}`);
      const cand = search.score(walkStep(search, current.genome, move, r));
      if (cand === undefined) break;
      const v = search.compare(cand, current);
      let take = v.verdict !== "worse";
      if (accept === "threshold") take = within(v, band * (1 - Math.min(1, (search.packs - 1) / span)));
      else if (accept === "record") take = take || within(search.compare(cand, best), band);
      else if (accept === "late") take = take || (v.level !== "hard" && search.compare(cand, history[t % history.length]!).verdict !== "worse");
      if (take) {
        if (v.verdict === "worse") uphill++;
        if (cand !== current) accepted++;
        current = cand;
        if (search.compare(current, best).verdict === "better") best = current;
      }
      if (accept === "late") history[t % history.length] = current;
      stale++;
      if (restart !== "none" && search.compare(current, roundBest).verdict === "better") {
        roundBest = current;
        stale = 0;
      }
    }
    // The measure of the restarts is only in the trace of a walk with a restart rule, so each other output stays the same.
    return search.finish(WALK_STAGE, "move.walk", best, { "walk.accepted": accepted, "walk.uphill": uphill, ...(restart === "none" ? {} : { "walk.restarts": restarts, ...shareRounds }) });
  },
});
