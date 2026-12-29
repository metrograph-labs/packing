import { describe, expect, it } from "vitest";
import type { PackInput, PackOutput } from "./contract.ts";
import { maxrects } from "./maxrects-strategy.ts";
import { packStrategy } from "./pack-strategy.ts";
import { holeDegree } from "./hole-degree.ts";
import { standaloneStrategies } from "./standalone-strategies.ts";
import { strategies } from "./registry.ts";
import { packWith } from "./strategy-list.ts";
import { createContext, UnsupportedCell, type Strategy } from "./strategy.ts";

const items = Array.from({ length: 14 }, (_, i) => ({ id: `i${i}`, w: 40 + ((i * 37) % 90), h: 20 + ((i * 53) % 70) }));
const strip: PackInput = { container: { fixed: "width", w: 320 }, items };
const free: PackInput = { container: { fixed: "none", aspect: 1.5 }, items };

/** This function gives an output with no time in its trace: the time differs in each run. */
function timeless(output: PackOutput): unknown {
  const isTime = (key: string): boolean => key === "ms" || key.endsWith(".ms");
  const trace = JSON.stringify(output.trace ?? [], (key, value: unknown) =>
    isTime(key) ? undefined : value,
  );
  return { ...output, trace };
}

/** This function gives the output of a run with no time, or the text of its refusal. */
function resultOf(run: () => PackOutput): unknown {
  try {
    return timeless(run());
  } catch (error) {
    return String(error);
  }
}

describe("packStrategy", () => {
  it("gives the output of packWith for each single strategy, with the same seed", () => {
    let packed = 0;
    for (const s of [...strategies, ...standaloneStrategies]) {
      for (const input of [strip, free]) {
        const own = resultOf(() => packStrategy(s, input, {}, 3));
        expect(own, s.id).toEqual(resultOf(() => packWith(s.id, input, {}, 3)));
        if (typeof own === "string") continue;
        packed += 1;
        // `packWith` calls `packStrategy`, so the strategy itself is the reference
        const direct = (s as Strategy).pack(input, { ...(s.defaults as object) }, createContext(3));
        expect((own as PackOutput).placements, s.id).toEqual(direct.placements);
        expect((own as PackOutput).size, s.id).toEqual(direct.size);
      }
    }
    // The strategies refuse some inputs. A run that refuses each input proves nothing.
    expect(packed).toBeGreaterThan(40);
  });

  it("puts the options over the defaults, and gives the reason of each item of the overflow", () => {
    const small: PackInput = { container: { fixed: "size", w: 120, h: 60 }, items: [...items, { id: "wide", w: 500, h: 10 }] };
    const output = packStrategy(maxrects, small, { rule: "bl" });
    expect(timeless(output)).toEqual(timeless(packWith("maxrects", small, { rule: "bl" })));
    expect(output.placements).toEqual(maxrects.pack(small, { ...maxrects.defaults, rule: "bl" }, createContext(0)).placements);
    expect(output.overflowReasons).toContainEqual({ id: "wide", reason: "too-large" });
    expect(packStrategy(maxrects, strip, { rule: "bl" }).placements).not.toEqual(packStrategy(maxrects, strip).placements);
  });

  it("refuses an input that the strategy does not support", () => {
    expect(() => packStrategy(holeDegree, strip)).toThrow(UnsupportedCell);
  });
});
