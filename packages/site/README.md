# @packing/site

The GitHub Pages site of packing: <https://metrograph-labs.github.io/packing/>.

The site has five pages: the live demo (`index.html`), the compare page (`compare/`) and the measured results (`results/`). It also has a card for each strategy (`strategies/`) and the news (`whats-new/`). The deploy adds the pages `status/` and `releases/`.

The build also writes `dist/kpi.json`: the numbers of the site in the format `kpi/1`. Each number comes from the registry, from `packSpace` or from a file of the site. The section "The measures of the space" of `docs/BENCH.md` lists the measures of the space and their targets.

## Build

Start these commands at the root of the repository:

```sh
pnpm --filter @packing/site dev
SITE_BASE=/packing pnpm --filter @packing/site build
```

`SITE_BASE` sets the base path. The Pages workflow sets it to `/packing`. A build without it uses the root.

## The weight of a page

The first load of a page has only the parts that the first view shows. The function `whenNear` of `src/deferred.ts` loads a later part when it comes near the view:

- The home page shows its name and its first text, and then loads the demo. The demo loads a packer family when its first run starts.
- The results page loads the corpus coverage with its data files near its section.
- The strategy page loads the verdicts and the measured responses after the cards, as two records: the first family, and the rest near its cards. It loads the survey near its section.
- The compare page loads the packers at the first action of a person.
- The explorer loads its record, its live chart and its other views at the first action.

The packers have one chunk for each family (`src/packers/`). The function `needOf` of `src/model.ts` names the packer that a setting needs, and `src/pack-engine.ts` loads only its family. A composite strategy can start each packer, so it loads all of them.

A page paints its first picture from a saved run, and the live run replaces it with the same picture:

| Page | The saved picture | The live run starts |
| --- | --- | --- |
| Home | The first layout, as data of the build (`src/saved-run.ts`) | When its packer family is loaded |
| Compare | The result of each entry, as data of the build (`src/saved-results.ts`) | At the first action |
| Explorer | The first chart, as HTML of the build (`scripts/explorer-picture.ts`) | At the first action |

A saved run has no packing time, because its time is the time of another computer. The render check compares the saved picture with the live run (`scripts/start-picture.ts`).

The build also writes parts, so a page does not load the code and the data that make them:

- The strategy page gets its cards, its legend and its filter buttons as HTML. It loads no packer, no catalog and no snapshot (`scripts/strategy-cards.ts`).
- The two records of the cards have the verdicts of each entry and the measured response of each strategy (`scripts/card-record.ts`).
- The explorer gets the facts of its record as HTML, and the rank of the strategies as a list of ids (`scripts/explorer-record.ts`).
- The compare page gets only the baseline and the entries of each snapshot, for its links to the verdicts.

An import of `<file>.md?html` gives the HTML of a text at the build (`scripts/markdown-html.ts`). So no page loads a Markdown parser.

The attribute `data-deferred` of a part tells its state: `waiting`, `ready` or `failed`. The performance timeline has the time of each load, with the name `deferred:<id>`. The load of a packer family has the name `packer:<family>`, and the live explorer has the name `explorer:live`.

The page weight gate holds a limit and a target for each page. [docs/BENCH.md](../../docs/BENCH.md) tells how it works.

## The render check

The script `scripts/render-check.ts` opens each built page in Playwright Chromium. The workflow `site-check.yml` starts it for each change to the site.

The script serves `dist/` at the base of the build. It finds the pages from the HTML files in `dist/`. Thus, a new page gets the check with no edit.

The script opens each page in four views:

| View | Width x height | Color scheme |
| --- | --- | --- |
| `phone-light` | 390 x 844 | light |
| `phone-dark` | 390 x 844 | dark |
| `desktop-light` | 1280 x 800 | light |
| `desktop-dark` | 1280 x 800 | dark |

A page view fails on each of these conditions:

- A console error or a page error.
- A failed request, or a 4xx or 5xx response, from the origin of the site.
- No `main` element, or a `main` element with no text after its first part. The first part has the name, the lead and the links.
- A first part of `main` that is absent, is not above the next part, or has a different left edge.
- A horizontal scroll at the phone width: `scrollWidth` is more than `innerWidth + 1`.
- A later part of the page that does not load in 15 seconds after a scroll to it.
- A first picture that is different from the picture of the live run, or a live run that does not come.
- A part of the home page, the compare page or the explorer with no text while the scripts of the page load.
- A demo that does not tell that a packer loads, or a packer family that draws no picture at its first start.

A failed request to a different origin is a warning, not a failure. The fonts come from a different origin. The script does not follow the links to `status/` and `releases/`.

The last two conditions are in `scripts/wait-check.ts`. It holds each script of the page, so the page is as a person sees it on a slow line.

The script writes a full-page screenshot of each page view, `report.json` and `summary.md` to `render-out/`. In CI, the artifact `site-render` holds this folder. The job summary shows the table of `summary.md`.

To start the check on your computer:

1. Install Chromium with `pnpm --filter @packing/site exec playwright install chromium`.
2. Build the site with `SITE_BASE=/packing`.
3. Start `SITE_BASE=/packing pnpm --filter @packing/site render-check`.

Use the same `SITE_BASE` for the build and the check. The option `--list` shows the pages and opens no browser. The option `--out <folder>` sets the output folder.
