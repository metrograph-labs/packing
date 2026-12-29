import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { allStrategies, packWith, sideAnchorsStrategy, strategies, shapeStrategies, standaloneStrategies } from "@mark1russell7/packing";
import { describe, expect, it, vi } from "vitest";
import { BUILD_VALUES, valuesCode } from "../scripts/build-values.ts";
import { boardInput, COMPARE_ENTRIES, COMPARE_START, drawingSvg, entriesFor, fromSaved, runEntry } from "./compare-model.ts";
import { ACTION_EVENTS, onFirstAction } from "./first-action.ts";
import { DEMO_START, makeItems, needOf, runPacking, startSettings, type Run } from "./model.ts";
import { DEMO_IDS } from "./options.ts";
import { createPackerLoads, EVERY_PACKER, PACKER_FAMILIES, packerLoadOf, type Pack } from "./pack-engine.ts";
import { SAVED_RESULTS } from "./saved-results.ts";
import { SAVED_RUN } from "./saved-run.ts";

const none: Pack = () => {
  throw new Error("not called");
};

/** The time limit in milliseconds of a test that packs many entries. A runner of CI is approximately four times slower than a workstation. */
const SLOW = 60_000;

describe("the families of the packers", () => {
  it("has each single strategy in one family, and the modules hold these strategies", async () => {
    const listed = Object.values(PACKER_FAMILIES).flatMap((f) => f.ids);
    expect(new Set(listed).size).toBe(listed.length);
    const composite = allStrategies.filter((s) => s.kind === "composite").map((s) => s.id);
    // `phi-nlp` starts from a member of the registry, so it needs each packer
    expect(DEMO_IDS.filter((id) => packerLoadOf(id) === EVERY_PACKER).sort()).toEqual([...composite, "phi-nlp"].sort());
    expect([...listed].sort()).toEqual([...strategies, ...shapeStrategies, ...standaloneStrategies].map((s) => s.id).filter((id) => id !== "phi-nlp" && id !== sideAnchorsStrategy.id).sort());
    for (const [name, family] of Object.entries(PACKER_FAMILIES)) expect((await family.load()).packers.map((s) => s.id).sort(), name).toEqual([...family.ids].sort());
  });

  /** The families with an entry on the compare page. `pack-strategy.test.ts` of the library runs each strategy of the other families. */
  const compared = [...new Set(COMPARE_ENTRIES.map((e) => packerLoadOf(e.strategy)))].filter((name) => name !== EVERY_PACKER);

  it("has most families on the compare page", () => {
    expect(compared.length).toBeGreaterThanOrEqual(10);
  });

  it.each(compared)("gives the output of packWith for each entry of %s", async (family) => {
    const { input: fixed } = boardInput(COMPARE_START.family, COMPARE_START.params, COMPARE_START.seed);
    // The start of the page has a fixed container, and many families support only an open height. So each entry packs the same items in a strip too.
    const strip = { ...fixed, container: { fixed: "width" as const, w: 1000 } };
    const loads = createPackerLoads();
    const timeless = (value: unknown): string => JSON.stringify(value, (key, v: unknown) => (key === "ms" || key.endsWith(".ms") ? undefined : v));
    const entries = COMPARE_ENTRIES.filter((e) => packerLoadOf(e.strategy) === family);
    let packed = 0;
    for (const e of entries) {
      const { pack } = await loads.load({ strategy: e.strategy });
      for (const input of [fixed, strip]) {
        const own = runEntry(pack, e, input);
        expect(timeless(own), e.id).toBe(timeless(runEntry(packWith, e, input)));
        if (own.output !== undefined) packed += 1;
      }
    }
    expect(packed).toBeGreaterThan(0);
  }, SLOW);
});

describe("createPackerLoads", () => {
  it("starts no load before a run, and one load for each family", async () => {
    const importOf = vi.fn((_name: string) => Promise.resolve(none));
    const loads = createPackerLoads(importOf);
    expect(loads.ready({ strategy: "rows" })).toBeUndefined();
    expect(importOf).not.toHaveBeenCalled();
    await Promise.all([loads.load({ strategy: "best-fit" }), loads.load({ strategy: "bottom-left" })]);
    expect(importOf.mock.calls).toEqual([["bottom-left"]]);
    expect(loads.ready({ strategy: "best-fit" })?.pack).toBe(none);
    expect(loads.ready({ strategy: "rows" })).toBeUndefined();
  });

  it("loads the search of a free width only for a run that draws its chart", async () => {
    const free = vi.fn(async () => (await import("@mark1russell7/packing")).packFree);
    const loads = createPackerLoads(() => Promise.resolve(none), free);
    await loads.load(needOf({ strategy: "rows", mode: "fixed" }));
    await loads.load(needOf({ strategy: "push", mode: "free" }));
    expect(free).not.toHaveBeenCalled();
    const need = needOf({ strategy: "rows", mode: "free" });
    expect(loads.ready(need)).toBeUndefined();
    expect((await loads.load(need)).packFree).toBeDefined();
    expect(loads.ready(need)?.packFree).toBeDefined();
  });

  it("starts a failed load again at the next run, and measures each load that ends", async () => {
    let calls = 0;
    const loads = createPackerLoads(() => (++calls === 1 ? Promise.reject(new Error("offline")) : Promise.resolve(none)));
    performance.clearMeasures();
    await expect(loads.load({ strategy: "rows" })).rejects.toThrow("offline");
    expect(loads.ready({ strategy: "rows" })).toBeUndefined();
    expect((await loads.load({ strategy: "rows" })).pack).toBe(none);
    expect(performance.getEntriesByType("measure").map((m) => m.name)).toEqual(["packer:rows"]);
  });
});

describe("the saved runs", () => {
  /** The value that the built page gets: the module goes through JSON. */
  const built = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));

  it("has the picture and the measures of the run of the demo at its start", async () => {
    const setting = startSettings()[0];
    const engine = await createPackerLoads().load(needOf(setting));
    const { ms, ...live }: Run = runPacking(engine, makeItems(DEMO_START.preset, DEMO_START.count, DEMO_START.seed), DEMO_START.width, setting);
    expect(ms).toBeGreaterThanOrEqual(0);
    expect(built(SAVED_RUN)).toEqual(live);
    expect(SAVED_RUN.placed.length).toBe(DEMO_START.count);
    // A run of another start is another picture, so the test above can fail
    expect(built(SAVED_RUN)).not.toEqual({ ...live, ...runPacking(engine, makeItems(DEMO_START.preset, DEMO_START.count, DEMO_START.seed + 1), DEMO_START.width, setting), ms: undefined });
  });

  it("has the picture and the measures of each run of the compare page at its start", async () => {
    const { input } = boardInput(COMPARE_START.family, COMPARE_START.params, COMPARE_START.seed);
    const loads = createPackerLoads();
    const entries = entriesFor(input);
    const results = fromSaved(built(SAVED_RESULTS), entries);
    for (const [i, entry] of entries.entries()) {
      const { pack } = await loads.load({ strategy: entry.strategy });
      const live = runEntry(pack, entry, input, COMPARE_START.packSeed);
      const saved = results[i]!;
      expect(saved.entry.id).toBe(entry.id);
      expect(saved.index, entry.id).toBe(live.index);
      expect(saved.ms, entry.id).toBeUndefined();
      expect([saved.error, saved.unsupported], entry.id).toEqual([live.error, live.unsupported]);
      expect(saved.measures, entry.id).toEqual(built(live.measures));
      expect(saved.output === undefined ? "" : drawingSvg(input, saved.output, entry.id), entry.id).toBe(live.output === undefined ? "" : drawingSvg(input, live.output, entry.id));
    }
  }, 60_000);

  it("refuses a saved list with another count of entries", () => {
    expect(() => fromSaved(SAVED_RESULTS.slice(1), COMPARE_ENTRIES)).toThrow("The saved run has");
  });
});

describe("the modules that the build reads as values", () => {
  it("keep their values as data", async () => {
    for (const [path, values] of Object.entries(BUILD_VALUES)) {
      const code = valuesCode(values);
      const module = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(code)}`)) as Record<string, unknown>;
      expect(Object.keys(module).sort(), path).toEqual(Object.keys(values).sort());
      for (const [name, value] of Object.entries(values)) expect(module[name], `${path} ${name}`).toEqual(value);
    }
  });
});

describe("the first load of the home page and the compare page", () => {
  const SITE = fileURLToPath(new URL("..", import.meta.url));

  /** This function gives the modules of the site that a page reads before an import starts: its static imports, through the values of the build. */
  function staticModules(start: string): { path: string; text: string }[] {
    const seen = new Map<string, string>();
    const next = [start];
    for (let path = next.pop(); path !== undefined; path = next.pop()) {
      if (seen.has(path)) continue;
      const text = path in BUILD_VALUES ? "" : readFileSync(join(SITE, path), "utf8");
      seen.set(path, text);
      for (const [, clause, from] of text.matchAll(/^(?:import|export)\s+([^;]*?)\s*from\s+"([^"]+)"/gms)) {
        if (clause!.startsWith("type ") || !from!.startsWith(".") || !from!.endsWith(".ts")) continue;
        const to = join(dirname(path), from!);
        if (existsSync(join(SITE, to))) next.push(to);
      }
    }
    return [...seen].map(([path, text]) => ({ path, text }));
  }

  it.each(["src/demo.ts", "src/compare.ts"])("%s reaches no packer", (start) => {
    const modules = staticModules(start);
    const paths = modules.map((m) => m.path);
    expect(paths).toContain("src/pack-engine.ts");
    expect(paths.filter((p) => p.startsWith("src/packers/"))).toEqual([]);
    const names = modules.flatMap(({ text }) =>
      [...text.matchAll(/^import\s+(?!type\b)\{([^}]*)\}\s*from\s+"@mark1russell7\/packing(?:\/[^"]*)?"/gms)].flatMap((m) => m[1]!.split(",").map((n) => n.trim())).filter((n) => n !== "" && !n.startsWith("type ")),
    );
    expect([...new Set(names)].filter((n) => n !== "packStrategy" && n !== "packingMetrics" && /^pack|strateg(y|ies)$|^composites$/i.test(n))).toEqual([]);
  });
});

describe("onFirstAction", () => {
  it("runs one time, at the first of the actions", () => {
    for (const name of ACTION_EVENTS) {
      const target = new EventTarget();
      const run = vi.fn();
      onFirstAction(run, target);
      expect(run).not.toHaveBeenCalled();
      target.dispatchEvent(new Event(name));
      for (const other of ACTION_EVENTS) target.dispatchEvent(new Event(other));
      expect(run, name).toHaveBeenCalledTimes(1);
    }
  });

  it("does not run after its stop", () => {
    const target = new EventTarget();
    const run = vi.fn();
    onFirstAction(run, target)();
    target.dispatchEvent(new Event("scroll"));
    expect(run).not.toHaveBeenCalled();
  });
});
