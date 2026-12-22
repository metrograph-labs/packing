// The script of the first load of the home page. It fills the header and the first text. The demo loads after the first paint, because
// its code is the packing library: approximately 15 times the weight of the first load. `bench/gates/page-weight.json` holds both weights.

import leadHtml from "../content/lead.md?html";
import { mountChrome } from "./chrome.ts";
import { browserHost, whenNear } from "./deferred.ts";
import "./style.css";
import "./chrome.css";

const $ = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page has no element "${id}".`);
  return el;
};

$("lead").innerHTML = leadHtml;
mountChrome($("links"), "demo");

// The demo is in the first view. It starts after the first frame, so the page shows its text before it reads the library.
whenNear($("app"), () => import("./demo.ts"), { ...browserHost, observe: (_, near) => requestAnimationFrame(() => setTimeout(near)) });
