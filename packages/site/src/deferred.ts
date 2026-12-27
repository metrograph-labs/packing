// The parts of a page that load after its first paint: their code and their data are not in the first load of the page.

import { followHash } from "@mark1russell7/site-pages/chrome";

/** The state of a deferred part, in the attribute `data-deferred` of its element. The render check fails on a part that stays `waiting` or is `failed`. */
export type DeferredState = "waiting" | "ready" | "failed";

/** The parts of the browser that `whenNear` uses. A test gives its own. */
export interface DeferredHost {
  /** This function calls `near` one time, when the element is less than one screen away from the view. */
  observe(el: HTMLElement, near: () => void): void;
  /** This function gives the hash of the address, decoded and with no sign, at its start and at each change. It gives the function that stops the calls. */
  followHash(listener: (hash: string) => void): () => void;
  /** This function writes the time of a load into the performance timeline. */
  measure(name: string, start: number): void;
  now(): number;
}

/** The browser as the host. A browser without `IntersectionObserver` loads each part at once. */
export const browserHost: DeferredHost = {
  observe(el, near) {
    if (typeof IntersectionObserver === "undefined") {
      near();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        near();
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(el);
  },
  followHash,
  measure(name, start) {
    performance.measure(name, { start, end: performance.now() });
  },
  now: () => performance.now(),
};

/** The events of a first action of a person on a page: a pointer, a key, a wheel, a touch or a scroll. */
export const ACTION_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

/** This function calls `run` one time, at the first action of a person on the page. It gives the function that stops the wait. */
export function onFirstAction(run: () => void, target: Pick<EventTarget, "addEventListener" | "removeEventListener"> = window): () => void {
  const stop = (): void => {
    for (const name of ACTION_EVENTS) target.removeEventListener(name, start, true);
  };
  const start = (): void => {
    stop();
    run();
  };
  for (const name of ACTION_EVENTS) target.addEventListener(name, start, { capture: true, passive: true });
  return stop;
}

/** The text of a part that did not load. */
export const DEFERRED_ERROR = "This part of the page did not load. Load the page again to try one more time.";

/**
 * This function starts the load of a part of the page when its element comes near the view. A hash that names an element of the part
 * starts it at once, also when a link in the same tab changes the hash later. The load starts one time. A failure shows a text in the part, and the rest of the page works.
 *
 * The performance timeline gets the measure `deferred:<id>`, with the time from the start of the load to its end.
 */
export function whenNear(el: HTMLElement, load: () => Promise<unknown>, host: DeferredHost = browserHost): void {
  let started = false;
  let hash = "";
  const set = (state: DeferredState): void => {
    el.dataset["deferred"] = state;
  };
  const start = (): void => {
    if (started) return;
    started = true;
    const from = host.now();
    load().then(
      () => {
        set("ready");
        host.measure(`deferred:${el.id}`, from);
        // The part had no height at the first scroll of the browser to the hash
        targetOf(el, hash)?.scrollIntoView({ block: "start" });
        stop();
      },
      (error: unknown) => {
        set("failed");
        stop();
        const line = document.createElement("p");
        line.className = "hint";
        line.setAttribute("role", "status");
        line.textContent = DEFERRED_ERROR;
        el.append(line);
        // The browser reports the error with its stack, as for each other fault of the page
        reportError(error);
      },
    );
  };
  set("waiting");
  const stop = host.followHash((text) => {
    hash = text;
    if (targetOf(el, text) !== undefined) start();
  });
  if (!started) host.observe(el, start);
}

/** This function gives the element that the hash names, when it is the part or is in the part. */
function targetOf(el: HTMLElement, hash: string): Element | undefined {
  if (hash === "") return undefined;
  const target = document.getElementById(hash);
  return target !== null && el.contains(target) ? target : undefined;
}
