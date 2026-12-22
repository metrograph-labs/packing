import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFERRED_ERROR, whenNear, type DeferredHost } from "./deferred.ts";

/** An element with only the parts that `whenNear` uses. */
interface FakeElement {
  id: string;
  dataset: Record<string, string>;
  children: FakeElement[];
  textContent: string;
  scrolls: number;
  append(child: FakeElement): void;
  contains(other: FakeElement): boolean;
  setAttribute(): void;
  scrollIntoView(): void;
}

const element = (id: string, children: FakeElement[] = []): FakeElement => ({
  id,
  dataset: {},
  children,
  textContent: "",
  scrolls: 0,
  append(child) {
    this.children.push(child);
  },
  contains(other) {
    return other === this || this.children.some((c) => c.contains(other));
  },
  setAttribute: () => undefined,
  scrollIntoView() {
    this.scrolls += 1;
  },
});

/** A host whose view the test moves. */
const hostOf = (hash = ""): DeferredHost & { near: () => void; link: (hash: string) => void; follows: () => boolean; measures: [string, number][] } => {
  let time = 100;
  let listener: ((hash: string) => void) | undefined;
  const host = {
    near: (): void => undefined,
    measures: [] as [string, number][],
    observe(_: HTMLElement, near: () => void) {
      host.near = near;
    },
    followHash(own: (hash: string) => void) {
      listener = own;
      own(hash);
      return () => {
        listener = undefined;
      };
    },
    /** A link in the same tab. */
    link: (next: string) => listener?.(next),
    follows: () => listener !== undefined,
    measure(name: string, start: number) {
      host.measures.push([name, start]);
    },
    now: () => (time += 1),
  };
  return host;
};

const page = (...elements: FakeElement[]): void => {
  const all = (e: FakeElement): FakeElement[] => [e, ...e.children.flatMap(all)];
  vi.stubGlobal("document", { getElementById: (id: string) => elements.flatMap(all).find((e) => e.id === id) ?? null, createElement: () => element("") });
};
const asHtml = (e: FakeElement): HTMLElement => e as unknown as HTMLElement;
const settle = (): Promise<void> => new Promise((done) => setTimeout(done));

afterEach(() => vi.unstubAllGlobals());

describe("whenNear", () => {
  it("loads one time, and only when the part comes near the view", async () => {
    const part = element("part");
    page(part);
    const host = hostOf();
    const load = vi.fn(() => Promise.resolve());
    whenNear(asHtml(part), load, host);
    expect(part.dataset["deferred"]).toBe("waiting");
    expect(load).not.toHaveBeenCalled();
    host.near();
    host.near();
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(part.dataset["deferred"]).toBe("ready");
    expect(host.measures).toEqual([["deferred:part", 101]]);
    expect(part.scrolls).toBe(0);
  });

  it("loads at once for a hash in the part, and scrolls to its target", async () => {
    const target = element("row");
    const part = element("part", [target]);
    page(part, element("other"));
    const load = vi.fn(() => Promise.resolve());
    whenNear(asHtml(part), load, hostOf("row"));
    expect(load).toHaveBeenCalledTimes(1);
    await settle();
    expect(target.scrolls).toBe(1);
  });

  it("loads when a link in the same tab changes the hash to the part, and stops the calls after the load", async () => {
    const target = element("row");
    const part = element("part", [target]);
    page(part, element("other"));
    const load = vi.fn(() => Promise.resolve());
    const host = hostOf();
    whenNear(asHtml(part), load, host);
    host.link("other");
    expect(load).not.toHaveBeenCalled();
    host.link("row");
    expect(load).toHaveBeenCalledTimes(1);
    await settle();
    expect(target.scrolls).toBe(1);
    expect(host.follows()).toBe(false);
  });

  it("waits for a hash of another part and for a hash with no element", () => {
    const part = element("part");
    page(part, element("other"));
    const load = vi.fn(() => Promise.resolve());
    for (const hash of ["other", "gone", ""]) whenNear(asHtml(part), load, hostOf(hash));
    expect(load).not.toHaveBeenCalled();
  });

  it("shows a text and reports the error when the load fails", async () => {
    const part = element("part");
    page(part);
    const report = vi.fn();
    vi.stubGlobal("reportError", report);
    const host = hostOf();
    const fault = new Error("no network");
    whenNear(asHtml(part), () => Promise.reject(fault), host);
    host.near();
    await settle();
    expect(part.dataset["deferred"]).toBe("failed");
    expect(part.children.map((c) => c.textContent)).toEqual([DEFERRED_ERROR]);
    expect(report).toHaveBeenCalledWith(fault);
    expect(host.measures).toEqual([]);
  });
});
