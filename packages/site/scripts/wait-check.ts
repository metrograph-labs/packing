// The wait check of the pages with packers and records. The render check (`render-check.ts`) starts it in Playwright Chromium.
//
// It holds each script of a page, so the page is as a person sees it on a slow line. A part that waits must have a text.
// On the home page it then starts one strategy of each packer family, and each family must load and pack at its first start.
import type { Browser, Page as PlaywrightPage, Route } from "playwright";
import { EVERY_PACKER, PACKER_FAMILIES, packerLoadOf } from "../src/pack-engine.ts";

/** The parts of each page that a script fills after the first paint. Each one must have a text while the scripts load. */
export const WAIT_PARTS: Readonly<Record<string, readonly string[]>> = {
  "index.html": ["#stages"],
  "compare/index.html": ["#progress"],
  "explorer/index.html": ["#explorer", "#explorer-views", "#atlas-regions"],
};

/** The name of each load of packers. The load with each packer is for the composite strategies. */
const LOADS: readonly string[] = [...Object.keys(PACKER_FAMILIES), EVERY_PACKER];

/** The item presets of the start checks. The packers of circles take only the preset of circles. */
const PRESETS = ["cards", "circles"] as const;

/** The longest time for one step of the check. */
const STEP_LIMIT_MS = 20_000;

/** A gate on the scripts of a tab. While it is closed, each script waits, and no script is lost. */
interface ScriptGate {
  close(): void;
  open(): void;
}

/** This function puts a closed gate on the scripts of a tab. Call it before the tab opens the page. */
async function gateScripts(tab: PlaywrightPage): Promise<ScriptGate> {
  let release: () => void = () => undefined;
  let gate: Promise<void> = Promise.resolve();
  const close = (): void => {
    gate = new Promise((done) => (release = done));
  };
  close();
  await tab.route(/\.js$/, async (route) => {
    await gate;
    // The tab can close while a script waits
    await route.continue().catch(() => undefined);
  });
  return { close, open: () => release() };
}

/** This function gives the visible text of each element of a selector. */
const textsOf = (tab: PlaywrightPage, selector: string): Promise<string[]> =>
  tab.locator(selector).evaluateAll((els) => (els as HTMLElement[]).filter((el) => el.getClientRects().length > 0).map((el) => el.innerText.trim()));

/** This function gives a failure for each part of the page with no visible text while the scripts wait. */
async function emptyParts(tab: PlaywrightPage, parts: readonly string[]): Promise<string[]> {
  const failures: string[] = [];
  for (const part of parts) {
    const texts = await textsOf(tab, part);
    if (texts.length === 0 || texts.includes("")) failures.push(`the part "${part}" has no text while the scripts of the page load`);
  }
  return failures;
}

/** This function waits until the demo has the packers of its settings. */
const demoReady = (tab: PlaywrightPage): Promise<unknown> => tab.waitForSelector('#stages[data-packers="ready"]', { timeout: STEP_LIMIT_MS });

/** This function gives the status of each open panel of the demo. A panel with no status has an empty text. */
const panelStates = (tab: PlaywrightPage): Promise<string[]> =>
  tab.locator("#stages .stage:not([hidden])").evaluateAll((els) => els.map((el) => el.querySelector(".status")?.textContent ?? ""));

/** This function changes the strategy and opens the second panel while a packer waits. Each panel must tell the wait, and it must stop telling it after the load. */
async function packerWait(tab: PlaywrightPage, gate: ScriptGate): Promise<string[]> {
  await demoReady(tab);
  gate.close();
  await tab.locator("#stages select.strategy").first().selectOption("skyline");
  await tab.locator("#compare").check();
  const busy = await tab.locator("#stages").getAttribute("aria-busy");
  const states = await panelStates(tab);
  gate.open();
  await demoReady(tab);
  const after = await panelStates(tab);
  return [
    ...(busy === "true" && states.length === 2 && states.every((text) => text.startsWith("The packer loads.")) ? [] : [`the demo does not tell that a packer loads: ${JSON.stringify(states)}`]),
    ...(after.some((text) => text.includes("The packer loads.")) || (await tab.locator("#stages").getAttribute("aria-busy")) !== null ? ["the demo still tells that a packer loads after its load"] : []),
  ];
}

/** The chunks of the packer families in the build. */
const FAMILY_CHUNK = new RegExp(`/(?:${Object.keys(PACKER_FAMILIES).join("|")})-[^/]+\\.js$`);

/** This function opens the page with its second panel while the packers wait. The first panel has the saved picture of its settings, so it tells no wait. The second one must tell it. */
async function secondPanelStart(tab: PlaywrightPage, url: string): Promise<string[]> {
  let open = (): void => undefined;
  const gate = new Promise<void>((done) => (open = done));
  const hold = async (route: Route): Promise<void> => {
    await gate;
    await route.continue().catch(() => undefined);
  };
  await tab.goto("about:blank");
  await tab.route(FAMILY_CHUNK, hold);
  try {
    await tab.goto(`${url}#c=1`, { waitUntil: "commit" });
    await tab.waitForSelector('#stages[data-packers="loading"]', { timeout: STEP_LIMIT_MS });
    const states = await panelStates(tab);
    const busy = await tab.locator("#stages").getAttribute("aria-busy");
    return [
      ...(states.length === 2 && states[1]!.startsWith("The packer loads.") ? [] : [`the second panel does not tell at the start that its packer loads: ${JSON.stringify(states)}`]),
      ...(busy === null && !states[0]!.includes("The packer loads.") ? [] : [`the first panel tells a wait at the start, but its picture is of its settings: ${JSON.stringify(states)}`]),
    ];
  } finally {
    open();
    await demoReady(tab);
    await tab.unroute(FAMILY_CHUNK, hold);
  }
}

/**
 * This function starts the strategies of each packer family until one draws a picture. A strategy can refuse the input of a preset, and then
 * the next one starts. It gives a failure for a family that draws no picture, and for a family that did not load by itself.
 */
async function firstStarts(tab: PlaywrightPage, url: string): Promise<string[]> {
  const drawn = new Set<string>();
  const loaded = new Set<string>();
  const refused: string[] = [];
  for (const preset of PRESETS) {
    // The page reads its hash one time, so a new start is a new load
    await tab.goto("about:blank");
    await tab.goto(`${url}#p=${preset}`);
    await demoReady(tab);
    const select = tab.locator("#stages select.strategy").first();
    const offered = await select.evaluate((el) => [...(el as HTMLSelectElement).options].filter((o) => !o.disabled).map((o) => o.value));
    for (const id of offered) {
      const load = packerLoadOf(id);
      if (drawn.has(load)) continue;
      await select.selectOption(id);
      await demoReady(tab);
      if ((await tab.locator("#stages .stage svg .item").count()) > 0) drawn.add(load);
      else refused.push(`${id}: ${(await textsOf(tab, "#stages .status")).join(" ")}`);
    }
    for (const name of await tab.evaluate(() => performance.getEntriesByType("measure").map((m) => m.name))) loaded.add(name);
  }
  const noPicture = LOADS.filter((load) => !drawn.has(load));
  const noLoad = LOADS.filter((load) => !loaded.has(`packer:${load}`));
  return [
    ...(noPicture.length === 0 ? [] : [`these packer families draw no picture at a first start: ${noPicture.join(", ")}. The refusals: ${refused.join(" | ")}`]),
    ...(noLoad.length === 0 ? [] : [`these packer families did not load at a first start: ${noLoad.join(", ")}`]),
  ];
}

/** This function checks the waits of a page at a width. A page with no entry in `WAIT_PARTS` has no check. */
export async function checkWaits(browser: Browser, file: string, url: string, viewport: { width: number; height: number }): Promise<string[]> {
  const parts = WAIT_PARTS[file];
  if (parts === undefined) return [];
  const context = await browser.newContext({ viewport });
  try {
    const tab = await context.newPage();
    tab.setDefaultTimeout(STEP_LIMIT_MS);
    // The fonts are on another site, and this check has no use for them
    await tab.route((address) => address.origin !== new URL(url).origin, (route) => route.abort());
    const gate = await gateScripts(tab);
    await tab.goto(url, { waitUntil: "commit" });
    await tab.waitForSelector("footer");
    const failures = await emptyParts(tab, parts);
    gate.open();
    if (file === "index.html") failures.push(...(await packerWait(tab, gate)), ...(await secondPanelStart(tab, url)), ...(await firstStarts(tab, url)));
    return failures;
  } catch (error) {
    return [`the wait check failed: ${error instanceof Error ? error.message : String(error)}`];
  } finally {
    await context.close();
  }
}
