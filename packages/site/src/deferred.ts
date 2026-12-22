// The parts of a page that load after its first paint: their code and their data are not in the first load of the page.

/** The state of a deferred part, in the attribute `data-deferred` of its element. The render check fails on a part that stays `waiting` or is `failed`. */
export type DeferredState = "waiting" | "ready" | "failed";

/** The parts of the browser that `whenNear` uses. A test gives its own. */
export interface DeferredHost {
  /** This function calls `near` one time, when the element is less than one screen away from the view. */
  observe(el: HTMLElement, near: () => void): void;
  /** The hash of the address, with its sign. */
  hash(): string;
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
  hash: () => location.hash,
  measure(name, start) {
    performance.measure(name, { start, end: performance.now() });
  },
  now: () => performance.now(),
};

/** The text of a part that did not load. */
export const DEFERRED_ERROR = "This part of the page did not load. Load the page again to try one more time.";

/**
 * This function starts the load of a part of the page when its element comes near the view. A hash that names an element of the part
 * starts it at once. The load starts one time. A failure shows a text in the part, and the rest of the page works.
 *
 * The performance timeline gets the measure `deferred:<id>`, with the time from the start of the load to its end.
 */
export function whenNear(el: HTMLElement, load: () => Promise<unknown>, host: DeferredHost = browserHost): void {
  let started = false;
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
        targetOf(el, host.hash())?.scrollIntoView({ block: "start" });
      },
      (error: unknown) => {
        set("failed");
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
  if (targetOf(el, host.hash()) !== undefined) start();
  else host.observe(el, start);
}

/** This function gives the element that the hash names, when it is the part or is in the part. */
function targetOf(el: HTMLElement, hash: string): Element | undefined {
  if (hash.length < 2) return undefined;
  const target = document.getElementById(hash.slice(1));
  return target !== null && el.contains(target) ? target : undefined;
}
