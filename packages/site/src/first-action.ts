// The first action of a person on a page. The home page does not wait for it, so it is not in the file that each page loads.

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
