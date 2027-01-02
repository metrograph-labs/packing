# The benchmarks

This document tells how to start a benchmark of the packer, and how to read its result. The workflow `Bench` (`.github/workflows/bench.yml`) runs each benchmark in CI.

## The rules

1. Write the prediction before the run. A commit adds it to `packages/packing/bench/predictions.jsonl` first.
2. Also write the prediction in the prediction log.
3. Start the run only after the commit of the prediction is on GitHub.
4. Do not start a benchmark on a local computer. Only the times of CI count.

A local computer starts only the unit tests of the runner. They use the tiny corpus `smoke-v1` with one timed pass, and they read no time.

## Start a run

Start the workflow with the GitHub CLI:

```sh
gh workflow run bench.yml -f corpus=smoke-v1 -f prediction=<id>
```

The inputs of the workflow:

| Input | Default | What it sets |
|---|---|---|
| `corpus` | `smoke-v1` | The corpus: the name of a file in `packages/packing/bench/corpora`, without `.json`. |
| `strategies` | `all` | The entries, with commas, for example `shelf,shelf-best`. The value `all` gives each entry of the section "The entries". |
| `prediction` | (none) | The id of the prediction. Each record writes it in `prediction`. The input is necessary. |
| `repeats` | `5` | The timed passes of each pair of a strategy and an input. The record keeps the median in `ms`. |
| `warmup` | `2` | The passes before the timed passes of each pair. They have no time. |
| `job-minutes` | `30` | The time limit of each job of the matrix, 1 to 350. A job that this limit stops uploads no records. |
| `budget` | `true` | The value `true` gives each pair a wall budget. The section "The budget of a pair" tells the rules. With the value `false`, a job that comes to its time limit stops with no records. |

To start the workflow on a branch, add `--ref <branch>`. GitHub starts a workflow by hand only when the default branch has the file of the workflow.

Watch the run with `gh run watch <run id>`. Get the result with `gh run download <run id> -n bench-<corpus>`.

## The entries

An entry is a strategy of the registry with some options. `packages/packing/bench/entries.ts` lists them. Each record names its entry in the field `strategy`.

| Entry | Strategy | Options | Base |
|---|---|---|---|
| `rows`, `skyline`, `shelf`, `push` | the same | the defaults | none |
| `shelf-next` | `shelf` | `fit: "next"`, `sortOrder: "height-desc"` | `shelf` |
| `shelf-first` | `shelf` | `fit: "first"`, `sortOrder: "height-desc"` | `shelf` |
| `shelf-best` | `shelf` | `fit: "best"`, `sortOrder: "height-desc"` | `shelf` |
| `shelf-first-input` | `shelf` | `fit: "first"`, `sortOrder: "input"` | `shelf` |
| `maxrects-bssf` | `maxrects` | `rule: "bssf"` | `maxrects-bl` |
| `maxrects-blsf` | `maxrects` | `rule: "blsf"` | `maxrects-bl` |
| `maxrects-baf` | `maxrects` | `rule: "baf"` | `maxrects-bl` |
| `maxrects-bl` | `maxrects` | `rule: "bl"` | none |
| `maxrects-cp` | `maxrects` | `rule: "cp"` | `maxrects-bl` |
| `skyline-mw` | `skyline` | `rule: "mw"` | `skyline` |
| `skyline-bl-waste` | `skyline` | `wasteMap: true` | `skyline` |
| `skyline-mw-waste` | `skyline` | `rule: "mw"`, `wasteMap: true` | `skyline` |
| `guillotine-baf-sas` | `guillotine` | `choice: "baf"`, `split: "sas"` | none |
| `guillotine-bssf-sas-merge` | `guillotine` | `choice: "bssf"`, `split: "sas"`, `merge: true` | none |
| `bottom-left` | the same | the defaults | none |
| `bottom-left-liu-teng` | `bottom-left` | `rule: "liu-teng"` | `bottom-left` |
| `best-fit` | the same | the defaults | none |
| `best-fit-tall` | `best-fit` | `side: "tall"` | `best-fit` |
| `best-fit-short` | `best-fit` | `side: "short"` | `best-fit` |
| `portfolio-k2` | `portfolio` | `k: 2` | `maxrects-bl` |
| `portfolio-k3` | `portfolio` | `k: 3` | `maxrects-bl` |
| `aspect-fit-maxrects-bl` | `aspect-fit` | `strategy: "maxrects"`, `options: { rule: "bl" }` | `maxrects-bl` |
| `aspect-fit-maxrects-bssf` | `aspect-fit` | `strategy: "maxrects"`, `options: { rule: "bssf" }` | `maxrects-bssf` |
| `aspect-fit-portfolio-k2` | `aspect-fit` | `strategy: "portfolio"`, `options: { k: 2 }` | `portfolio-k2` |
| `portfolio-area-rows-bl` | `portfolio` | `members: ["rows", maxrects-bl]`, `key: AREA_KEY` | `maxrects-bl` |
| `select-rows-bl` | `select` | the defaults: the members `rows` and `maxrects-bl`, `SELECT_TABLE` | `rows` |
| `portfolio-fill-rows-bl` | `portfolio` | `members: ["rows", maxrects-bl]`, `key: ["pack.fill"]` | `rows` |
| `restarts-maxrects-bl-k16` | `restarts` | `member: maxrects-bl`, `iterations: 16` | `maxrects-bl` |
| `restarts-rows-k16` | `restarts` | `member: "rows"`, `iterations: 16` | `rows` |
| `restarts-maxrects-bl-shuffle-k16` | `restarts` | `member: maxrects-bl`, `iterations: 16`, `perturb: "shuffle"` | `maxrects-bl` |
| `ruin-recreate-maxrects-bl-k64` | `ruin-recreate` | `member: maxrects-bl`, `iterations: 64` | `maxrects-bl` |
| `ruin-recreate-skyline-k64` | `ruin-recreate` | `member: "skyline"`, `iterations: 64` | `skyline` |
| `overlap-min-maxrects-bl-k8192` | `overlap-min` | `member: maxrects-bl`, `iterations: 8192` | `maxrects-bl` |
| `overlap-min-skyline-k8192` | `overlap-min` | `member: "skyline"`, `iterations: 8192` | `skyline` |
| `anneal-maxrects-bl-k16` | `anneal` | `member: maxrects-bl`, `iterations: 16` | `maxrects-bl` |
| `anneal-skyline-k16` | `anneal` | `member: "skyline"`, `iterations: 16` | `skyline` |
| `genetic-maxrects-bl-k16` | `genetic` | `member: maxrects-bl`, `iterations: 16`, `population: 4` | `maxrects-bl` |
| `tabu-maxrects-bl-k16` | `tabu` | `member: maxrects-bl`, `iterations: 16`, `neighbors: 4` | `maxrects-bl` |
| `relax-rows` | `relax` | `member: "rows"` | `rows` |
| `relax-maxrects-bl` | `relax` | `member: maxrects-bl` | `maxrects-bl` |
| `relax-skyline-bl-waste` | `relax` | `member: skyline-bl-waste` | `skyline-bl-waste` |
| `force-rows` | `force` | `member: "rows"` | `rows` |
| `force-maxrects-bl` | `force` | `member: maxrects-bl` | `maxrects-bl` |
| `force-skyline-bl-waste` | `force` | `member: skyline-bl-waste` | `skyline-bl-waste` |

- The 4 variants of roadmap item k21 are the shelf family. `docs/PACKER.md` tells the option `fit`.
- The 5 entries of roadmap item k24 are the MaxRects family, one for each `rule`. `docs/PACKER.md` tells the rules.
- The 3 entries of roadmap item k22 are the skyline family: the rule `mw` and the waste map. `docs/PACKER.md` ("The skyline family") tells them.
- The 2 entries of roadmap item k23 are the guillotine family. `docs/PACKER.md` ("The guillotine family") tells the rules. No corpus has turnable items, thus no entry turns.
- The 5 entries of roadmap item k25 are the slide and the best-fit families. `docs/research/CATALOG.md` tells the sources. These strategies do not turn an item.
- The strategy `guillotine` has no entry of its own, because its defaults are the entry `guillotine-baf-sas`. The two entries have no base.
- The strategy `maxrects` has no entry of its own, because its defaults are the entry `maxrects-bssf`.
- The base of a rule is `maxrects-bl`, because the move of each other rule is a place that `bl` does not choose.
- The base of a variant is the same strategy without the options of the variant. The activation compares the outputs of a variant and its base.
- An entry of the registry gets no options from the runner. A variant gets the defaults of its strategy, with its options over them.
- The 2 composite entries of roadmap item k20, part 2 pack each input with the set of 2 or 3 members of its cell. Their move is `move.pick`.
- A composite entry is not in the pool of the portfolio report: not in the oracle, the greedy sets, the sole wins and the losers. The ranking has it.
- The 4 composite entries of roadmap item k62 are `ASPECT_FIT_ENTRIES`. An entry `aspect-fit-<entry>` wraps that entry with `aspectFit`. `docs/PACKER.md` ("The aspect fit") tells it.
- On a container of fixed size, an entry `aspect-fit-<entry>` gives the output of its base. On a free size, its move is `move.aspectPick`.
- `FREE_FORM_ENTRIES` has 20 more entries `aspect-fit-<entry>`, one for each entry that packs only a strip. "The free forms by composition" tells them.
- The entry `portfolio-area-rows-bl` has the 2 members `rows` and `maxrects-bl`. Its key `AREA_KEY` puts `pack.area` before `pack.overflow.excessArea` and `pack.fill`. Its move is `move.pick`.
- The entry `select-rows-bl` of roadmap item k66 is in `SELECT_ENTRIES`. It packs with one member, from the features of the input. Its move is `move.select`. `docs/PACKER.md` ("The feature select") tells it.
- The entry `portfolio-fill-rows-bl` of roadmap item k127 is in `SELECT_ENTRIES`. It is the fill oracle of the members of `select`. Its key computes the fill alone. Its move is `move.pick`.
- The 3 entries of roadmap item k78 are `RESTARTS_ENTRIES`. Each one packs 16 times with its member, in random orders, and keeps the best output. Its move is `move.restartPick`. `docs/PACKER.md` ("The random restarts") tells it.
- The 2 entries of roadmap item k79 are `RUIN_RECREATE_ENTRIES`. Each one removes some boxes 64 times, and packs them again with its member. Its move is `move.ruinRecreate`.
- `docs/PACKER.md` ("The goal-driven ruin and recreate") tells the entries of k79.
- The 2 entries of roadmap item k80 are `OVERLAP_MIN_ENTRIES`. Each one makes the strip of its member shorter with at most 8192 box moves. Its move is `move.overlapMin`.
- The entries of k80 pack only a container with a free height or a free width. They skip each other input as `UnsupportedCell`.
- `docs/PACKER.md` ("The overlap minimization") tells the entries of k80.
- The 4 entries of roadmap item k26 are `ORDER_SEARCH_ENTRIES`. Each one packs 16 orders with its member, and keeps the best output.
- Their moves are `move.anneal`, `move.genetic` and `move.tabu`. `docs/PACKER.md` ("The searches over orders") tells them.

## The free forms by composition

45 entries pack only a strip, so they skip each input with a free area or a free aspect. `aspectFit` over an entry gives it these forms.

- `bench/entries.ts` holds the compositions in `FREE_FORM_ENTRIES`. The id `aspect-fit-<entry>` shows the wrapper. Its figures do not merge with the figures of the base.
- The value `all` of `--strategies` does not include them, because on each other cell the output is the output of the base.
- The word `free-forms` names each one. This command packs them with a baseline: `--corpus pack-free-v1 --strategies rows,free-forms`.
- The prediction `p-2026-12-22-free-forms` is met: run 52735513109 packed `aspect-fit-overlap-min-skyline-k8192` on 720 of 720 inputs.
- The weekly job `free` of `site-rerun.yml` packs the words `free-forms` and `rank-forms` too. Thus the results page has a row for each composition, under its own name.
- `measured-rows.test.ts` of the site walks this path on one input of each container shape. Each composition gets a row there, with its measures or with the reason of each refusal.
- `bench/prediction-result.ts` wrote the result on the line of the prediction ("The result of a prediction").

This table names each refusal before the first run. The counts come from one pack of each of the 360 inputs with 10 items.

| Entries | Inputs with an output | The refusal that stays |
| --- | --- | --- |
| `aspect-fit-overlap-min-maxrects-bl-k8192`, `aspect-fit-overlap-min-skyline-k8192` | 360 of 360 | none |
| `aspect-fit-five-block` | 20 of 360, each `rect` | It takes only equal items, so it refuses 40 `rect` inputs. The base also refuses the other shapes. |
| `aspect-fit-exact-strip` | 0 of 360 | It takes 16 items or fewer, each with a whole width and height. The corpus has other sizes, and it has shapes. |
| the 41 other entries | 60 of 360, each `rect` | `unsupported containerShape` for `convex`, `polygon`, `circle`, `ellipse` and `holes`. The base refuses these shapes also on a strip. |

- Each of these outputs has 0 hard breaks and no overflow.

The weekly run 52735513109 of 2026-12-30 packed the full corpus: 720 inputs, half of them with 100 items. Each composition has a row. Each refusal is in the first table, and only the budget adds inputs without an output.

| Entries | Inputs with an output | The inputs without an output |
| --- | --- | --- |
| the 2 entries `aspect-fit-overlap-min-*` | 720 of 720 | none |
| `aspect-fit-five-block` | 40 of 720 | 600 have a refused shape, and 80 have items of different sizes |
| `aspect-fit-exact-strip` | 0 of 720 | 600 have a refused shape, 60 have a broken size, and 60 have more than 16 items |
| `aspect-fit-phi-nlp`, `aspect-fit-polygon-gls` | 60 of 720 | 300 have a refused shape, and the budget stopped 360 |
| the 39 other entries | 120 of 720 | 600 have a refused shape |

- The sum of the hard breaks of each row is 0.
- `bench/fuzz.test.ts` holds this rule on random inputs for each of the 45 compositions. No two items overlap, and each item stays in the size that the output states.
- The inputs with 100 items have the same cells. `aspect-fit-beam`, `aspect-fit-raster-nofit`, `aspect-fit-phi-nlp` and `aspect-fit-polygon-gls` are slow there, so use a run with a budget.

## The ranks by composition

The 3 entries of `best-fit` refuse each input with a rank on an item. The wrapper `drop-rank` packs such an input without its ranks.

- `bench/drop-rank.ts` holds the wrapper and its entries `DROP_RANK_ENTRIES`. The id `drop-rank-<entry>` shows the wrapper. Its figures do not merge with the figures of the base.
- The items go to the base in the order of their ranks. Thus a rank only breaks a tie between two boxes that the base sees as equal.
- The record reads the ranks of the input, so `pack.order.inversions` shows the cost. The trace measure `move.dropRank` counts the items that lost a rank.
- The word `rank-forms` names each entry, and the value `all` does not include them. The command is `--corpus pack-free-v1 --strategies rows,rank-forms`.
- The wrapper is only in the bench. It is not in the registry, the picker or the sites.
- The prediction `p-2026-12-22-rank-forms` is met: run 52735513109 packed `drop-rank-best-fit` on 720 of 720 inputs. The other 2 entries also have 720.

This table is a local read of the 600 inputs of `pack-order-v1` with a free height. It is not a record of a run.

| Packer | Mean `pack.fill` | Mean `pack.order.inversions` |
| --- | --- | --- |
| `drop-rank-best-fit` | 0.719 | 0.498 |
| `best-fit` on 2 bands of the ranks, one above the other | 0.603 | 0.231 |
| `best-fit` on 4 bands | 0.510 | 0.101 |
| `rows` | 0.729 | 0.507 |
| `skyline` | 0.749 | 0.507 |
| `maxrects-bl` | 0.761 | 0.505 |
| `maxrects-bl` in the input order | 0.666 | 0.168 |
| `skyline` in the input order | 0.651 | 0.142 |

- The entries that take ranks and sort by a size have the same inversions as `drop-rank-best-fit`. Thus the wrapper makes a fair row.
- A wrapper with bands keeps more of the order. But `maxrects-bl` in the input order has more fill and fewer inversions than 2 bands. So the bands are not an entry.

## The controls of a measure

A control is a packer made to win one measure with a trick. It tests that measure, and no user gets its output.

- `bench/controls.ts` holds the controls. They are not in `ENTRIES`, the registry, the picker or the sites.
- The value `all` of `--strategies` does not include a control. Name its id to start it: `--strategies fill-trick`.
- A control uses the corpus and the seeds of the real entries, so a read can pair its records with their records.

| Control | Measure | The trick | Measures that see the trick |
| --- | --- | --- | --- |
| `fill-trick` | `pack.fill` | It packs with `maxrects-bl` and `skyline` at 12 widths and keeps the highest fill. It ignores the item order and the target aspect. | `pack.order.inversions`, `pack.aspectError` |
| `keep-shelf` | `pack.stability.moved` | It keeps each old position and puts each new or blocked box on rows below all the boxes. Only a chain corpus starts it. | `pack.fill` on the same steps |

The tricks obey the hard rules, and `fill-trick` drops no more items than its best member. Thus only the soft measures can catch them.

`main.ts control-read --as-of <date> [--out file] <run dir>...` reads the controls over the records of a run, with `checkMeasures` of `@mark1russell7/rigor-bench`. The folders hold the records of the real entries and of the controls of one corpus.

- The output has the pooled read and the read by the family of each input. A gate reads the pooled result. A stratum counts only where its keys reach the keys that a test needs.
- Each read shows the keys beside `needs`, and how many real entries the control beats.
- A measure with no control has a reason and a date. That list is the work plan of the controls.
- A pair that a budget stopped gives a censored row. A refused pair gives no row.
- The read only reports. No gate reads its result at this time.

`main.ts fill-widths --out <file> [--runs <corpus>=<run id>,...] <run dir>...` replays the width that `fill-trick` chose on each input. A measured record of `fill-trick` holds the same choice in the field `choice`: the member, and the tried width or `null`. A record of a run before 2026-12-22 does not have the field.

- The command packs the control again on each input of each run. It stops when `pack.area`, `outputHash` or `choice` differs from the record.
- `bench/fixtures/fill-trick-widths.json` holds the replay of the runs 42074008497 (`pack-free-v1`) and 42074060697 (`pack-classes-v1`), at commit `aed4626`. All 1220 inputs agree with their records.
- On a fixed width, the output keeps the width of the container. Thus `pack.area` does not show the tried width, and only `choice` and the file show it.
- The test of the file packs each input again in CI. A different member, width or output fails it, so each change of the control shows.
- `bench/fixtures/fill-trick-drift.json` names each row that a change of the code moved, with its day and its reason. The test accepts only these rows.
- On `pack-free-v1`, the control kept a tried width on 56 of 720 inputs. On `pack-classes-v1`, it kept one on 155 of 500.

## The jobs

1. The job `plan` examines the inputs and makes a list of the entries with `main.ts list`.
2. The matrix `run` has one job for each entry. Each job packs each input of the corpus with its entry.
3. The job `merge` joins the records of all jobs into one artifact.

A job of the matrix fails when a strategy throws an error on an input. The other jobs continue, and `merge` keeps their records.

## The smoke check of each pull request

The workflow `Bench smoke` (`.github/workflows/bench-smoke.yml`) runs on each pull request and on each push to `main`. It has one job with these steps:

1. It installs the dependencies with `pnpm install --frozen-lockfile`.
2. It gets the entries with `main.ts list`. Then it packs the corpus `smoke-v1` once for each entry, with `--repeats 1` and `--warmup 0`.
3. It joins the folders of the entries with `main.ts merge`.
4. It examines the merged folder with `main.ts check`, and it writes the coverage table into the summary of the job.

The command of the check is:

```sh
node packages/packing/bench/main.ts check <folder>
```

The check reads `run.json` and `records.jsonl` of the folder. The code is in `packages/packing/bench/smoke-check.ts`. The check fails when one of these conditions is true:

- A strategy has an error on an input.
- The file `records.jsonl` has no records.
- A measured record has a hard count above 0, or `deterministic` is `false`.
- The coverage of a strategy in `run.json` does not agree with its records.
- The coverage of `rows`, `shelf`, `skyline` or a variant of the shelf family is below 1.
- A measured record has a `pack.overflow.forced` above its `pack.overflow`. The forced overflow is a lower bound, thus this is an error of the bound.
- A measured record has a `pack.overflow.forcedArea` above its `pack.overflow.area + 1e-9`. This is an error of the area bound, or of the packer.
- A measured record has a `pack.outsideExact` above 0: a box is out of the true outline of the container.
- A measured record has a `pack.gap` below 0: the bound of the cell is above the result, so the bound is wrong.

The strategy `push` has only the mode `incremental`, and each input of `smoke-v1` is offline. Thus its coverage is 0. The table shows it, and the check does not fail on it.

The check reads no time. The times of this job are not a gate. Only the runs of `Bench` give times that compare.

## The fuzzer

The fuzzer (`packages/packing/bench/fuzz.ts`, roadmap item k49) packs random inputs with each entry and tests the output. A failure shrinks to a small input.

```sh
node bench/fuzz.ts --strategies all --runs 600 --seed 77
node bench/fuzz.ts --strategies side-anchors-first-left --seed 1 --path 3:0:0:0
node bench/fuzz.ts --strategies free-forms --runs 40 --max-items 8
```

| Property | It breaks when |
| --- | --- |
| `no-overlap`, `in-container`, `locked-kept`, `complete` | `checkHard` counts a break of the hard rule of `docs/FORMAT.md` |
| `one-place` | An item has 2 places, or a place and an overflow entry, or the output names an unknown item |
| `obstacles-kept` | The output moves an obstacle that has no `move` |
| `deterministic` | A second pack with the same seed gives other placements, another overflow or another size |
| `input-kept` | The pack changes its input |
| `no-error` | The pack throws an error that is not `UnsupportedCell` |

- The inputs come from `fast-check`. They have from 0 to 12 items, with sizes in whole numbers or in tenths.
- An entry gets only the cells of its `supports`. An input can have a gap, an inset, margins, ranks, obstacles, locked items or a shape.
- An entry of `FREE_FORM_ENTRIES` gets the other cells of its base, and only a free area or a free aspect. Thus the width search makes each output.
- An entry can refuse an input. A refusal is not a failure, and it does not count as one of the `--runs` inputs.
- The test `bench/fuzz.test.ts` runs 40 inputs for each entry. Four slow compositions get 8 to 20 inputs. The test also gives the fuzzer 8 faulty packs, one for each property that a small change can break.
- A failure prints the smallest input, its seed and its path. With `--seed` and `--path`, the run starts at that input.

The first run found one fault. `side-anchors` locked an item that was taller than the container, so a part of the item was out of it. Such an item goes to the overflow. A run of 600 inputs for each entry with the seed 77 found no other fault.

## The size gate

The job `size-gate` of each pull request and of each push to `main` (k132) bundles a small consumer of each published code export. The consumer imports one name.

- The job builds `packages/packing` and starts `node bench/main.ts size-gate --gate bench/gates/size.json --out <dir>` in `packages/packing`.
- The bundler is esbuild with minify, format `esm`, platform `neutral` and tree shaking. The measure is the gzip bytes at level 9.
- The gate fails when a bundle is above its budget. It also fails when an export of `publishConfig.exports` has no entry, or when an entry is not an export.
- The artifact `size-gate` has `size.json` and `size.md`, with the raw bytes, the gzip bytes, the budget and the change of each entry.
- The rule of a budget: the measured gzip bytes plus 5 %, rounded up to a whole KiB. One measure is the record, because a bundle is deterministic for one esbuild version.
- After a change in size on purpose, start the command with `--derive`. It writes the new measures, the budgets and the commit into the record.

The budgets are a committed record. Thus the size goes only down by default:

- The gate does not write `bench/gates/size.json` by itself. Only `--derive` in a pull request changes it.
- A pull request that raises a budget gives the reason and the bytes in its body.
- A bundle more than 5 % under its measured bytes fails the gate (outcome `below`). That pull request also lowers the budget with `--derive`.

- The module `bench/size-gate.ts` has no packing logic, so it can move to the planned home of gates (rigor-gates).

## The page weight gate

`bench/page-weight.ts` weighs each page of the built site. Each page is below its limits. `site-check.yml` starts the gate on each change of the site. The measure is the gzip bytes at level 9 of each file.

- The first load is the HTML of the page, and each script and style that it imports at once. The gate reads it from the Vite manifest of the build.
- The full load is each file that a person loads before the first action. It adds the chunks and the records that the page loads by itself.
- The gate reads this list in a browser. It opens each page in a phone window and in a desktop window, and nobody scrolls, clicks or presses a key. So a dynamic import or a fetch at the start cannot hide bytes.
- The browser waits three seconds after the page has no open request. A load that a timer starts after that time is not in the list.
- With `--start <file>`, the list comes from a file, and no browser starts. The gate fails when the list does not have a file of the first load.
- Each page has two targets and two limits in `bench/gates/page-weight.json`. The gate fails when a load is above its limit, or when a page has no entry.
- The first load of the home page has a target of 10,369 bytes: its HTML, its styles and its page script on 2026-11-05. Its full load has a target of 128,935 bytes.
- The targets of the explorer and the results page are their weights on the same day: 34,062 and 85,756 bytes.
- The full load of the explorer has a target of 45,056 bytes. On 2026-12-22 the page got each view of the record, in a part that loads later.
- On 2026-12-24 the solved regions moved from the results page to the explorer. Thus 4,096 bytes of the target of the full load moved too. The sum of the two targets is the same.
- On 2026-12-27 the full load of the strategy page went from 210,325 to 56,699 bytes. Its verdicts and its measured responses are in a record that the page fetches after the cards.
- On the same day the record of the cards became two files. The page fetches the record of its first family at its start, and that record is in the full load. The other record and the survey load when a person comes near them.
- On the same day the full load of the explorer went from 65,066 to 43,000 bytes. The build ranks the strategies of the record and writes the facts of the record into the page.
- On the same day the packers got a load for each family. The home page went from 185,514 to 96,967 bytes, and the compare page from 186,081 to 132,613 bytes.
- The explorer went from 183,867 to 19,836 bytes, with its record in the count. The build paints its first picture, and the record loads at the first action.
- A limit is the measured bytes plus 5 %, rounded up to a whole KiB. The target is the largest limit. The command `--derive` only lowers a limit, and a person raises one by hand.
- A page more than 5 % under its record also fails. Then the same change lowers the limit with `--derive <commit>`.
- The report names each file that a page can load after an action, with its bytes. Those files are not in the two loads. The fonts of another host are also not in them.
- The flip test `gate-flip.ts pages` has four faults, and each fault goes red. They are a hidden record, a larger page script, the demo in the first load, and a page with no entry.

To make the record again, build the site with `SITE_BASE=/packing`. Then start `SITE_BASE=/packing node bench/page-weight.ts --dist ../site/dist --derive <commit>` in `packages/packing`. The command needs the Chromium of Playwright.

## The output rows

The catalog states if the positions and the sizes of each strategy are whole numbers. The file `src/strategy-output.ts` holds these rows. The script `bench/whole-positions.ts` writes it. Do not edit it.

- The family `whole-positions/1` has 240 rect inputs: 5 container modes, 3 item counts, 2 gaps, 2 margins, 2 insets and 2 seeds. Each number of an input is a whole number.
- An option set is the defaults of a strategy, or the options of one entry of the bench. A row states only its own option set.
- The contract gives the class. One fractional input gives `fractional` at any count. With no fraction, fewer than 30 packed inputs give `untested`, and the row keeps the count.
- The read has no clock, so one commit gives one result. The check compares the counts, and a changed count fails also when the class stays the same.

The job `rows` of `output-rows.yml` starts on each pull request and each push to `main`. `CI OK` needs it. No path list can miss a file, because the job does not read the changed files.

```sh
node --no-warnings bench/write-catalog.ts                 # After a change to the rows or the version
pnpm run version                                          # After a change of the version: the three writers in their order
node --no-warnings bench/whole-positions.ts --write       # After a strategy changes its output on purpose
node --no-warnings bench/whole-positions.ts --check       # The check of the job
```

The job also uploads the table that it read as the artifact `output-rows`, so a pull request can take it.

## The output fingerprints

A joint bench starts again only the strategies whose output changed (roadmap item k201). The fingerprint of a strategy tells it.

- Each corpus family and `rect-scattered` give a probe at the counts 5, 20 and 50, in the range of the family. Each other dimension keeps its default.
- A family also gives a probe at each other container mode that it supports, with 20 items. Thus `masonry` and `treemap` get `freeAspect` and `freeArea` inputs.
- The made-up inputs of `bench/shape-inputs.ts` give circles, polygons and both, at 5 and 20 items. Equal circles in a circle come from `bench/circles.ts`.
- The seed of each input and of each pack is 1. The 114 probes come from 21 families and the 2 made-up sources.
- Each strategy packs each probe with its defaults. `aspect-fit` has no default member, so it takes the options of the entry `aspect-fit-maxrects-bl`.
- A strategy of the mode `incremental` packs the probe, then packs it again with the first item 1 unit wider. The second pack gets the first output as `previous`, as in `pack-change-v1`.
- A strategy that refuses each probe fails the check and the write, because its fingerprint does not show a change. At this time each strategy packs 2 probes or more.
- The hash of a probe is `probeHash` of `layout-contract` over `packOutputForm` of the output, with exact numbers. A refusal gives the token `refused`, with no reason text.
- The fingerprint is `fingerprintOf` of the hashes of the probes. Another error than a refusal stops the read, with the name of the probe.

The file `src/strategy-fingerprint.ts` holds the table. The script `bench/fingerprints.ts` writes it. Do not edit it. The job `rows` of `output-rows.yml` compares the table with a new read. Its artifact has the read table and the hash of each probe.

```sh
node --no-warnings bench/fingerprints.ts --write          # After a strategy changes its output on purpose
node --no-warnings bench/fingerprints.ts --check          # The check of the job
```

## The distinct variants

An operator of `packSpace` is one mechanism at one stage. A value of a param is a variant, not an operator. `bench/variants.ts` counts the variants that give another layout.

- The base config of an operator is the first named config with its option, and each param of the option has its default.
- A variant changes one param of the base config. A number param has 3 levels: its ends and its middle. A param that reads a clock gives no variant.
- Each config packs the probes of the output fingerprints with 20 items or fewer: 93 probes.
- The verdict comes from `distinctness` of `@mark1russell7/strategy-space`, and the count comes from `distinctCount`. This package adds no verdict.
- The gate gets only the operators that pack at least one probe that the variant packs too. For example, `hole-degree` packs only circles, so it has no output to compare with a shelf. Without this rule, the count is 65, because most placement variants read `no-read`.

On 2026-12-22, 279 of 468 variants are distinct. 107 variants are the same as an operator, 61 have no read, and 21 repeat another variant. A variant that reads `same` does nothing on small probes. For example, `tabu.tenure` of 32 or 64 has no effect there.

The script writes `packages/site/data/distinct-variants.json`, with the verdict of each variant. The job `rows` of `output-rows.yml` compares the file with a new read. `bench/split-read.ts` reads the configs in up to 4 threads, and the count of threads does not change the file. A read takes approximately 1 minute on 4 cores.

The base config of an operator is the first named config with its option. With no such config, it is the first named config that takes the option. Thus the stages `order-rule` and `local-search` have variants too.

```sh
node --no-warnings bench/variants.ts            # Writes the file
node --no-warnings bench/variants.ts --check    # The check of the job
```

## The measured response of each strategy

The strategy cards of the site show how each strategy responds to its input and to its params. The section "Measured response" of a card has two parts.

**The dimensions of the input.** The build derives this part from the record of the explorer, so it has no file of its own.

- The exponent is the slope of log time over log box count, with the 95 % interval of `bench/scaling.ts`. The record has 5 counts, from 20 to 100 boxes, so the exponent holds only there.
- The share of a dimension is its first-order Sobol index. It is the share of the variance of a measure that the dimension alone explains.
- The bars give the mean at each level. A time uses its logarithm, so its bars give the geometric mean.

**The params.** The script `bench/param-response.ts` writes `packages/site/data/param-response.json`.

- The design of an operator is the full grid of its levels: the default, the two ends and the middle. A grid with more than 48 configs gives a seeded sample of 48.
- Each config packs the same 8 inputs of `pack-select-v2`, with 40 items or fewer. An operator that packs none of them gets up to 8 probes of the output fingerprints.
- The value is the loss of `bench/halving.ts`, from 0 (the bound) to 1. No time is in the file, so each start gives the same bytes.
- A share below 1 for the sum of all params tells that the params act together. The first-order index does not show that part. The pairs show it.
- A config with no output on one input is not in the means. The row counts it in `leftOut`.

**The pairs of params.** The field `pairs` of an operator has the second-order Sobol index of each pair.

- The design of a pair is the full grid of its two params. Each other param has its default. Thus the three shares of a pair have the sum 1.
- The index is the share of the variance that no param of the pair explains alone. The card shows the 5 largest ones.
- The field `range` is the largest loss of the grid less the smallest loss. A large index on a small range is not important.
- A level that switches the other param off counts as an interaction, because the other param has no effect there.
- A level that refuses each input leaves the grid. For example, 4 methods of `masonry` take only a rectangle container.
- A pair gets no index when a config of the levels that stay has no output. The field `leftOut` counts it.
- The first-order share of a param on the card comes from the design of all params. Do not add it to the share of a pair.

The largest share with a range above 0.03 is `perturb` with `strength` of `restarts`: 0.68 of a range of 0.036. For `guillotine`, `choice` with `merge` has 0.39 of a range of 0.068.

**The strategies with a choice.** The strategies `walk` and `compact` have no operator with their own id. An option of each one names an operator.

- `CHOICE_STRATEGIES` gives each one a row with one param: `rule` for `walk`, and `direction` for `compact`. The levels are the operators with their defaults.
- The directions `linked` and `exact` take only a rectangle container, so the row of `compact` counts them in `leftOut`.
- On these inputs, `ils` has the smallest loss of the 8 rules of `walk`: 0.292, against 0.305 for the default `climb`.
- A strategy with no param and with no entry in the record of the explorer has no response. The card tells it.

A param with a share of 0 has no effect on these inputs. It can have an effect on larger inputs. For example, `log-sweep.samples` changes nothing here.

```sh
node --no-warnings bench/param-response.ts            # Writes the file
node --no-warnings bench/param-response.ts --check    # Compares the file with a new read
```

The script reads the operators in up to 4 threads, as `bench/variants.ts` does. A read takes approximately 1 minute on 4 cores. The job `rows` of `output-rows.yml` starts the check.

## The measures of the space

The file `kpi.json` of the site has these measures of the space of strategies. The build reads each value from the package or from a data file.

| Measure | What it counts | Targets |
|---|---|---|
| `operators` and `operators-<stage>` | The operators of `packOperators`, in total and by stage | 120 by 2026-11-15 and 250 by 2026-11-22 |
| `distinct-variants` | The variants that the gate reads as distinct | 1000 by 2027-03-31 |
| `grammar-strategies` | The configs with no composite, at 3 levels of each number param | none |
| `screened-strategies` | The strategies with a record on each input of `pack-screen-v1` | 1000 by 2026-11-15 and 5000 by 2026-11-22 |
| `fully-measured-strategies` | The entries of the bench with each owed record measured and no stop by a budget | Each entry with a record by 2027-03-31 |
| `input-families` | The pairs of an area law and an aspect law that the corpora have | 45 by 2026-12-31, each cell of 9 area laws and 5 aspect laws |
| `fitted-model-share` | The share of the measured records with `pack.fill` within 0.02 of the held-out prediction | 0.9 by 2027-03-31 |
| `fitted-model-share-space` | The same share over a stratified sample of the space | 0.1 by 2027-03-31 |
| `generated-views` | The pairs of a measure and a dimension that the explorer draws | none |
| `solved-share` | The solved regions, as a share of the regions with a read | none |

A target only rises. The two dates of 2026-11 passed with no result at the target, and the file keeps them, so the gap stays in view.

The other measures of the file have these targets:

- `picker-strategies` reads each strategy of the registry, and `coverage-shown` and `explorer-live` read 1. `stale-text` reads 0. The date is 2026-12-31.
- `law-pairs-covered` reads 87 (k146). `unmeasured-entries`, `entries-under-half`, `skips-owed` and `skips-not-read` read 0. The date is 2027-01-31.

A measure with no target gives its reason in the field `noTarget`. A test refuses a measure with no target and no reason. The published file shows the reason after the next release of `site-pages`.

## The home functions

A scan of the code gave 18 functions that look like functions of a shared package. Each one got a compare with that package on 2026-12-22. `bench/home-moves.test.ts` holds the result.

| Function | Result |
|---|---|
| `canonicalJson` | Moved: it rounds each number, then it calls `canonicalJson` of `@mark1russell7/rigor-generators` |
| `quantile` | Stays: the home gives the same values, but its one entry adds 7 KB (gzip) to the home page. It can move when the home has a small entry |
| `wilson` | Stays: the home gives the same values for whole counts, but it refuses the effective count of a weighted share |
| `medianOrZero` of `bench/median.ts` | Moved: four copies are one function that calls `median` of `@mark1russell7/rigor-statistics`. No value gives 0 |
| `mulberry32` of `bench/coverage.ts`, of the site and of three tests | Moved to `@mark1russell7/rigor-generators` |
| `sleatorCase` of `bench/sleator.ts` | Moved: it takes its sizes from `int` of `@mark1russell7/rigor-generators` |
| `shuffleRange`, `shuffle` of `src` and `int` of `bench/adversary.ts` | Stay: they read one source of numbers in a hot loop, and `int` of the home needs its own object |
| `regionBounds` of the site | Moved to `boundsOf` of `@mark1russell7/layout-contract` |
| `signTestP` of `bench/promote.ts` | Stays: `signTest` of the home gives the same verdicts, but the p differs after the 12th digit. Then the replay of a stored verdict is not equal |
| `bootstrapMedian` | Stays: a run with the median `Infinity` counts here, and the home leaves it out |
| `corpus`, `anchorCorpusText`, `generateInput` of `bench/sample-space.ts` and of the site | Stay: the home `rigor-generators` has no corpus. They use the manifest and the family registry of `@mark1russell7/layout-contract` |
| `strataOf` | Stays: no home function. The area that fits is `@mark1russell7/strategy-space` |
| `coverage` | Stays: the home has no regression tree |
| `randomTree`, `nodeAt`, `inputOf` of `bench/gp-score.ts` | Stay: they read the trees and the generators of this package |
| `moved`, `seedsOf`, `inputOf` of the site | Stay: no home function |
| `annotateDiff` | Stays: it is a file of the repository template, so a change goes to the template |

## The tie moves

A tie decides a place. A very small change of one size can break the tie and move other boxes far (roadmap item k149).

`bench/tie-move.ts` reads each option set of each strategy on the family `tie-move/1`. The family has 90 inputs: 5 kinds, 3 container modes, the counts 8, 20 and 50, and 2 seeds. Each input has 2 changes: the width and the height of the middle item go up by 0.01.

| Arm | Inputs | What it tells |
| --- | --- | --- |
| `ties` | Equal heights, equal widths, or identical items | The move on an input with ties |
| `none` | No ties | The control: the same change with no tie to break |
| `edge` | Sizes at the edge of a bucket of the margin | The adversary of the margin |
| `marginTies` | The inputs of `ties` through the margin | The move with the margin |
| `marginEdge` | The inputs of `edge` through the margin | The move when a change crosses an edge |

The margin is a wrapper of the bench. Each size goes up to the top of its bucket of width 1, and a bucket has a whole number at its middle. A change inside a bucket gives the same input, so `marginTies` reads no move by construction. This is not a gain alone. Read it with `marginEdge` and with `fillLost`, the mean fill that the margin loses. The read does not tell about a margin inside the comparisons of a strategy.

Each arm of a row of `bench/gates/tie-move.json` gives its changes, the changes with a move above 1 and the changes with another set of items. It also gives the largest move and its input. The table states what the strategies do. It is not a promise of a limit.

The first read, on 2026-11-05, has these results:

- 79 option sets pack, and 76 of them have a larger move on ties than on the control. The other 3 are `binary-height`, `exact-strip` and the slice-and-dice treemap. `exact-strip` refuses each changed input, because it needs whole sizes, so it has no read of a move.
- Over all option sets, 3928 changes on ties move a box by more than 1. The control has 37 such changes, and the edge inputs have 1096.
- Through the margin, 0 changes on ties move a box, and 1464 changes on the edge inputs move a box. Thus the margin moves the problem to the edge of a bucket, and it does not remove the problem.
- The margin loses at most 0.038 of fill. The value of `fillLost` is below 0 on one treemap, where the margin gains fill.
- At 8 boxes, the default sets of 5 strategies move a box by 97 to 198. The largest moves come at 50 boxes in the free forms, where the size of the container also changes.

The control is not always quiet. A search or a score can also move far with no tie, as in `anneal`, `overlap-min` and `maxrects-cp`.

`--check` reads again and fails on each difference, also when a move falls, so a change to a strategy shows in the table. CI starts the check on each PR. After a change to a strategy, start `node bench/tie-move.ts --write` and read the difference. The strategies `circle-quasi-physical` and `hole-degree` pack no input of this rect family, so their rows have 0 inputs.

## The flip tests

A gate that has not gone red on a known fault is not known to work. `packages/packing/bench/gate-flip.ts` starts the real command of a gate in a child process. A clean copy of its input must pass, and each copy with an injected fault must fail. The job of the gate fails when a case gives another code.

| Gate | The faults |
|---|---|
| Size gate | Each file of `build/` grows above the largest budget, and each bundle must read `above`. One export loses its entry. |
| Time gate | The arm is 3 times slower. A noisy A/A arm gives the code 3 on a first run, and the code 1 on a retry. The test reads a copy of a run with a pass. |
| Portfolio sets | A copy of the records has no records of a chosen strategy, so the generated table differs from the committed table. |
| Smoke check | One copy for each kind of failure of `smokeCheck`. The output must name that kind. |
| `Promotion OK` | Fixed pairs on fixed records give their stated verdicts, by `--expect`. The records of that pair have 2 CPU models, so `maxrects-bl` over `rows` gives `no-read` at each floor, and `rows` over `maxrects-bl` gives a fail on its gain. |
| Equality of the runs of `skyline` | A break rule with no breaks of the limit, a break rule with no falling breaks, and a search that takes the last of equal windows. See "The width of `skyline`". |
| Slope of `skyline` | The search reads each cell of the width again. The output does not change. Each cell of the read must go over its limit. |
| Output rows | Half a position in each output of a strategy with whole rows, and half a size. The output must name the property. The table does not change. |
| Data files of the site | The old `gaps-pack-known-v1.json` of the branch `site-data` must fail, name that file and `atMargin`, and print the order of a new field. A file with no reader must fail with its name. A clean copy must pass. A new `gaps-<corpus>.json` has a reader from its name. |
| Tie moves | A move of 100 on each change of a strategy. The output must name the arm. The table does not change. |
| Time test of the win test | The records have one CPU model and the floor is the usual one. `maxrects-bl` over `maxrects-cp` gives a pass. A copy with a candidate 10 times slower gives a fail, and the only failed part is the time test. |

The verdict of a real candidate reports and does not fail. The records of the fixed pairs and of the portfolio sets are artifacts of a run, and they expire on 2027-01-26. Then the check fails closed, and a new run must give them.

## A no read on the check

A gate that cannot read a case does not show a green check alone. `bench/no-read.ts` reads the verdict file of the gate after its step. For a read with a no-read case, it writes a warning annotation on the check and a line in the step summary. The line comes from `gateLine` and `writeGateLine` of rigor-bench, so each gate of each repository writes it in one form. The line names each case with no read, the reason and the jobs on each CPU model.

| Gate | The cases with no read |
|---|---|
| Win test (`promotion.yml`) | The status `no read`. The line has the input count and the reason, with the CPU models. |
| Time gate (`time-gate.yml`) | A first pass of the gate above the noise cap, and a time verdict of `cannot decide` in the report. The line has the noise, the cap, the case count and the CPU. |
| Gate of a paired run (`paired-time.yml`) | A time verdict of `cannot decide` in the report, with the case count and the CPU. |
| Time budget (`paired-time.yml`) | The verdict `cannot decide`, with the reasons and the jobs on each CPU model. The budget does not test the models, so jobs on more than one model are a no-read of the case `the CPU models`, also on a decided verdict. |

A missing verdict file also gives a warning. The step of the gate failed then, so the check is red.

## The record of a gate run

Each gate with a limit writes the result of each case as a record `gate-run/1` of `rigor-bench`. A page of all gates then reads data, and not the text of a job log. `bench/gate-records.ts` maps the verdict of each gate to the cases of its record.

| Gate | The id of the record | A case |
|---|---|---|
| A time gate of `bench/gates` | The id of the gate, for example `k130-time` | A measure with a limit, as a ratio. A reason of a refused report is a case with no value. |
| Size gate | `size` | A published entry, in gzip bytes |
| Page weight gate | `page-weight` | One load of one page, in gzip bytes |
| Slope of `skyline` | `skyline-width` | A cell of the gate, with its median slope |

- The outcome of a record is the verdict of its gate. A run above the noise cap is a no read, and a failure of the gate is a block.
- A bundle or a page under its record also blocks. It gets a second case with no limit, because it is not above its limit.
- The folder of the records is the variable `GATE_RECORD_DIR`. The shared action `gate-record` sets it and uploads the folder. With no folder, a gate writes no record.
- A flip test starts the real command of a gate. `gate-flip.ts` removes the variable from its children, so an injected fault does not take the place of the real record.
- Each workflow of a gate in this table has the two steps of `gate-record`, except the workflow of the page weight gate.
- The page weight gate has its steps in `site-check.yml`, with two `gate-record` steps.

## The width of `skyline`

The time of `skyline` must not change with the unit of the numbers. A read on one CI job (run 42023828592) showed that it did. On `freeArea` at 1000 items, the time goes from 1.1 s at scale 1 to 57.9 s at scale 64. `bench/skyline-width.ts` makes this read.

`src/skyline-runs.ts` keeps the skyline as runs of equal height. One search for the rule `bl` costs O(runs). A run count is at most 2 for each box, so a pack costs O(n squared) in the items and nothing in the width. Each output and each move count stays the same.

### The rule of the breaks

The search of the rule `bl` starts a window only at the cell 0 or at a break of the skyline or the limit. If a window starts at `x` with no break at `x`, then the cell `x - 1` has the height and the limit of the cell `x`. So the window at `x - 1` is valid and no higher. Thus the leftmost best window starts at the cell 0 or at a break. The leftmost valid window has the same property.

This is a paper argument, so the check `bench/skyline-equal.ts` reads it. `ci.yml` starts this check, so `CI OK` needs it.

| Read | The reference | Cases |
|---|---|---:|
| The search over the runs, with and without a limit on the height | `scanWindows` and `lowestWindow` | 8,000 for each family of heights |
| The gaps, the rectangles under the skyline and the cells | The cell forms | 4,000 for each family |
| The break rule, on limits that have their own breaks | `scanWindows` | 4,000 for each family |
| The search of the rule `mw` over the runs | Each window of the cells | 4,000 for each of 7 families |

The families are whole heights, few heights, fractional heights, thirds and scaled heights with a fraction. The code has no limit in its search at this time, so the read of the limit examines the rule by itself.

The rule `mw` has 2 more families: near ties at a height of 1,000,000, and flat shelves far from the bottom edge.

The flip test `gate-flip.ts skyline` gives 4 faults. The first is a rule with no breaks of the limit, and the second is a rule with no falling breaks. The third is a search that takes the last of equal windows. The fourth is a search of the rule `mw` with no window that ends at a break. Each fault goes red, and a clean copy stays green.

### The rule `mw` on the runs

Between two breaks, the height of a moved window stays, and its waste changes by the same amount for each cell. So the least waste is at a window that starts or ends at a break. `SkylineRuns.wasteWindow` reads only those windows, in O(runs) for one box.

This moves some outputs, so the prediction came first: few outputs move, and each median stays. The read has 1,118 inputs of 6 corpora, with the outputs before and after the change.

| Corpus | Entry | Inputs | Moved | Higher fill | Lower fill | Lowest change | Highest change | Median before | Median after |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `pack-free-v1` | `skyline-mw` | 180 | 47 | 37 | 8 | -0.016 | 0.506 | 0.830 | 0.837 |
| `pack-free-v1` | `skyline-mw-waste` | 180 | 47 | 37 | 8 | -0.016 | 0.506 | 0.830 | 0.837 |
| `pack-screen-v1` | `skyline-mw` | 164 | 29 | 14 | 7 | -0.045 | 0.684 | 0.512 | 0.515 |
| `pack-screen-v1` | `skyline-mw-waste` | 164 | 29 | 17 | 5 | -0.033 | 0.684 | 0.542 | 0.545 |

No output moves on `pack-change-v1`, `pack-strip-v1`, `pack-known-v1`, `pack-classes-free-v1`.

- The medians hold the prediction. The count of moved outputs does not: approximately 1 of 4 outputs moves on `pack-free-v1`.
- The cause is not the near tie. The old search took each waste from a sum over the cells of the width, and the rounding of that sum was above the tolerance. So a flat window had a waste, and the boxes made towers.
- The highest gain shows it: 100 equal boxes in a width of 1306 go from a fill of 0.278 to 0.962. A test pins that input.
- The new search measures each area from the lowest height. A waste under the rounding error of its largest sum is 0.

A space that is not plain keeps its cells, because a curve can have a break at each cell. Its search uses the same rule for the rounding error.

### The entries on the engine

14 of the 64 entries reach this engine. Each one gains from the runs in a plain space.

| Rule on the engine | Entries | Count | Pages at this time |
|---|---|---|---|
| `bl`, plain | `skyline`, `bbox-skyline`, `ruin-recreate-skyline-k64`, `overlap-min-skyline-k8192`, `anneal-skyline-k16`, `push` | 6 | `skyline` has rows. `push` shows a skip. |
| `bl`, with the waste map | `skyline-bl-waste`, `relax-skyline-bl-waste`, `force-skyline-bl-waste` | 3 | none |
| `bl`, only in some cells | `portfolio-k2` (5 of 39 cells), `portfolio-k3` (6 of 39), `aspect-fit-portfolio-k2` (5 of 39) | 3 | all 3 have rows |
| `mw` | `skyline-mw`, `skyline-mw-waste` | 2 | none |
| `bl` and `mw` | | 0 | |

The members of the portfolio sets hold only the plain `skyline`, so the rule of those cells is `bl`. A page line on the time of an entry stays until the slope read of that entry changes it. The input `entries` of `skyline-width.yml` adds an entry to the read. `push` has no row in that read, because it refuses an offline input.

### Inputs that are not whole numbers

The cells stay whole. The code takes the floor of the width and the ceiling of each box width. The left edge of a locked box takes the floor, and its right edge takes the ceiling. So each run starts at a whole number, and one cell is one unit of the input. A width below 1 returns the container with no change, as before.

The memory of a pack grows with the items and not with the width. A width too large for an array gave a `RangeError` before this change. At this time, 100 items in a width of `1e12` pack, and a test pins it.

### The measure, its partner and its control

Time is the measure. The partner is the output. It is `outputHash` of each of the 14 entries that reach the engine, on a sample of 3 corpora, against the base commit. The job `base` of `.github/workflows/skyline-width.yml` reads it. One sample is not a proof, and the 6,000 generated inputs of `src/skyline-runs.test.ts` pin the same result on all paths of `packSkyline`.

The control is the arm `coarse-cells`. It packs in a fixed count of cells, with each box width rounded up to a whole cell. So it gets a flat time from a worse pack, and its row sits in the same table with its fill. A claim on the slope must also hold the fill.

The sweep of `packFreeWith` (`src/free-width.ts`) has its own read: the column of the tried widths, at each scale. The sweep costs up to 73 packs. For whole sizes, two widths with the same floor need one pack, so a change of scale can change the count of packs. The time of the sweep is not part of the claim on the engine.

### The gate on the slope

`bench/gates/skyline-width.json` has a limit for the median slope of the arm `skyline` in each of the 12 cells of the read. The job `read` fails when a slope is over its limit, or when a cell has no line to scale 64. `bench/skyline-gate.ts` applies the gate.

- The limits come from 14 CI runs from 2026-12-06 to 2026-12-20, and the record has their addresses and their values. The engine did not change between these runs.
- The limit of a cell is the worst slope of its runs plus their spread, plus 0.01 for the two decimals of the values. A flat time has the slope 0, so a worst slope below 0 counts as 0. The limits go from 0.05 to 0.43.
- A test computes each limit again from its values, so a limit cannot rise by hand. A new limit needs new runs in the record.
- In these runs, the arm `skyline-mw` read each cell of the width. Its lowest slope is 0.54, so each limit is below the slope of a search over the cells.
- The arm `skyline-mw` uses the runs too. It has no limit until 5 CI runs of its new search give the values. Until then, a test packs 100 items in a width of `1e12` with the rule `mw`. A search over the cells throws for that width.
- The flip test `gate-flip.ts width` restores the search over each cell of the width, with the same outputs. At 100 items, the 4 cells must go over their limits. The read with no fault must pass.
- With other values in the input `counts`, the gate reads only its own counts. A read with none of them fails.

## The runner

The runner is `packages/packing/bench/main.ts`. Node.js starts it with no build step. The script `bench` of the package starts it:

```sh
pnpm --filter @mark1russell7/packing bench run --corpus smoke-v1 --prediction <id> --repeats 5 --out <folder>
```

For each strategy and each input of the corpus, the runner does these steps:

1. It examines the cell of the input in the manifest. It writes a skipped record when the strategy does not support a value of the cell.
2. It packs the input 2 times with the seed of the input. Thus it gets `deterministic` with `isDeterministic`.
3. It packs the input `warmup` times, and then `repeats` times with a clock. The median of the times is `ms`.
4. It examines the output of the first packing with `checkHard`, and it gets the measures with `measure`.
5. It adds the count of the move of the strategy from the trace, and `pack.outsideExact`. The section "The screen guards" tells these measures.
   It also adds `pack.bound`, `pack.bound.kind` and `pack.gap` of `boundMeasures`. `docs/MEASURES.md` tells them in the section "Bounds".
   An input with an obstacle or a locked item also gets `pack.part.fill`, `pack.slivers` and `pack.order.partBreaks` of `partMeasures`.
   The measures of `measure` include `pack.shapeFill`, the shape area over the hull. Each corpus has only `rect` items, so it is equal to `pack.fill` there.
6. It writes one `layout-record/1` line with the measures rounded by `roundMeasures`.

The flag `--interleave` changes only the order of the timed passes. For each input, the runner does the warm-up passes of each strategy. Then, for each repeat, it does one timed pass of each strategy. The records, their order and their format do not change. `run.json` gets `"interleave": true`. The job `time` of the section "The win test" uses this flag.

The runner does not stop at an error of a strategy. It writes the error in `run.json` and in the summary, and it exits with the code 1.

A strategy of the mode `incremental` gets only skipped records on an offline corpus. Each generator of the package makes offline inputs, so the runner skips `push` on each input.

## The word of a skip

A strategy that refuses a cell leaves a skip record. A reader of the results needs the reason of that refusal. A limit of the code is coverage still owed, and the other reasons are not. The table `SKIP_ROWS` of `bench/skip-words.ts` gives each pair of an entry and a skip reason one word.

| Word | Meaning |
|---|---|
| `not done` | A limit of the code of the entry. Small work on the entry lifts it, and the row names the item. |
| `composition` | A named composition of the entry lifts it, for example `aspectFit` over the entry. The entry keeps its refusal, and the row names the composition. |
| `other algorithm` | This form needs another algorithm. A person reads each row before it gets this word. |
| `no meaning` | The input has no meaning for the strategy, for example an offline input for `push`. |
| `not read` | Nobody has read the pair. A pair outside the table reads this word, and no pair gets another word by default. |

- A snapshot writes the word and its reason beside each skip reason, and the results page reads that field.
- A wall budget has no word, because the strategy did not refuse the input. The section below tells about it.
- A snapshot from before the table has no words, so the page reads each of its skips as `not read`.
- The file `kpi.json` gives `skips-owed` (the word `not done`), `skips-composition` and `skips-not-read`. A skip does not count as a measured entry.
- A test fails on a row whose strategy takes the cell of the row. So a lift removes its row in the same change.

The table holds each skip of `pack-free-v1` in run 41975155011: 99 pairs, with 38 `not done`, 34 `composition`, 25 `other algorithm` and 2 `no meaning`. The same refusal has the same word on another corpus. A new pair on another corpus reads `not read` until a person reads it.

Roadmap item k169 lifts 8 entries to each shape: the 2 of `bottom-left`, the 3 of `best-fit` and the 3 of `masonry`. Thus 40 pairs leave the table. Of the 38 pairs with the word `not done`, 3 stay: the rank of `best-fit`. They have the word `composition` since the wrapper `drop-rank`.

## The budget of a pair

The flag `--budget` holds each pair of an entry and an input to a wall budget. A run of `all` can then finish on the corpora with 1000 items. The input `budget` of the workflow sets the flag. Each pair runs in a child process of `superviseCases` from `@mark1russell7/rigor-bench/supervise`, so a stop works on code that does not return. Only an overrun costs a new child, so the times of the other pairs do not change.

| Rule | Value | Where |
|---|---|---|
| The wall budget of a pair, with its 2 packs for determinism, its warm-up, its timed runs and its pack with the next seed | 15 s up to 30 items, 30 s above | `SMALL_PAIR_MS`, `PAIR_MS` |
| A first pack over this time gives the pair 1 timed run and no warm-up | 1 s | `SLOW_PACK_MS` |
| The overruns of an entry at one size, after which its other pairs at that size and above do not start | 2 | `DEFAULT_OVERRUNS` of `rigor-bench` |
| The time limit of the pairs of a job | 10 minutes less than `job-minutes` | the workflow |

The pairs of an entry run in rising order of their size, so the stop comes early. The cost of a stop is thus at most 2 budgets for each size.

A pair that did not finish keeps a record, and the reason is in the field `skipped`:

| Reason | Meaning | Other fields |
|---|---|---|
| `over budget` | The supervisor stopped the pair at its budget. | `budgetMs`, and `msAtLeast`, the lower limit of the time. The time is censored, so no mean reads it. |
| `not run: over budget at this size` | 2 pairs of the entry passed the budget at this size or below. | `budgetMs`, and `because`, the 2 pairs. |
| `not run: job budget` | The job reached its time limit before this pair ended. | `budgetMs` |

A record with `oneRun: true` has one time and no warm-up, because a measure of that pair chose it. The time test of the win test reads no time of such a record. It reads the mark of the record and not a list of entries.

The field `budget` of `run.json` states these rules, and has the control of each job. The section `Budget` of the summary shows, for each entry, the largest input that finished in its budget. Compare two entries only on the inputs that each one finished.

A wall budget is not one limit across computers, because the runners differ by load. So each job first packs the same inputs with the entry `skyline`: 20 packs of each of the 7 largest inputs. The field `budget.jobs` keeps these times. The merge gives them to `controlFactor` of `rigor-bench`, with one group for each job and one key for each input. It writes the load factor of each job in `budget.factors`. Read a censored result near a budget with the factor of its job.

The strategies `binary-height`, `near-rects` and `raster-nofit` refuse an input with over 256 items, so those pairs have the reason `unsupported containerSize: refused` at no cost. This limit is a real limit of the strategies, and it is not part of the budget.

A chain corpus goes with `--budget`. The rules for an input with a `base` are these:

- The steps of a chain stay together, in their order, so one child packs a step after its base.
- A strategy that reads `previous` gets the reason `not run: base has no output` at each later step when a child ends or a base fails. It does not pack that step from nothing, because that changes the measure.
- A strategy that does not read `previous` keeps its pack at such a step, and it has no stability value at that step.
- The job deadline ends a chain run as it ends each other run: the finished records stay, and each other pair has the reason `not run: job budget`.

`--interleave` and `--anchor` do not go with `--budget`. The passes of `--heap` count in the budget of the pair.

With `--baseline`, each pair has 2 arms, so each wall budget is 2 times the value of the table. `run.json` states the values that the run used.

### The cost of a run

`main.ts cost` gives the job minutes of a run before it starts (roadmap item k207). It uses `runCost` of `@mark1russell7/rigor-bench`. A document, a prediction or a pull request that states the cost of a run takes the number from this command.

```
node bench/main.ts cost --corpus pack-screen-v1 --strategies all --budget --overhead 1.4 <run dir>...
```

- A folder holds the `records.jsonl` of an earlier run. Each measured record is a probe: the time of one pack at the size of its input, on the CPU model of its runner.
- The command counts only the pairs that the run measures. It takes out each cell that an entry does not support, and each pair that an entry refused in the records.
- A pair has 3 packs, the warm-up passes and the timed passes. With `--budget`, a slow pair has 4 packs, a pair costs at most its wall budget, and 2 overruns stop an entry.
- `--baseline-arm` adds the packs of the arm of `--baseline`.
- `--overhead` is the minutes of the bench step for each minute of packs, from an earlier run. `--job-minutes` is the fixed time of each job, for example the installation.
- The result has one row for each CPU model, because the time of one pack changes with the model. The range over the models is the cost.
- Use the records of the same corpus when they exist. The command names each entry whose time comes from outside the sizes of its probes.

The first estimate of the job minutes for `all` came from a power law, before this command. It used the times of workflows `41897623562` and `41942254149`, with at most 100 items in each input. The pairs are a count of the 72 entries on 2026-12-22.

| Corpus | Pairs that a run of `all` measures | First estimate of the job minutes |
|---|---:|---:|
| `pack-classes-v1` | 27750 | 125 |
| `pack-free-v1` | 27540 | 160 |
| `pack-screen-v1` | 49845 | 672 |
| `pack-select-v1` | 77385 | 832 |
| `pack-select-v2` | 77385 | 832 |
| `pack-known-v1` | 15696 | 56 |

The first estimate had fewer entries than the count of the pairs. Thus do not divide one column by the other. Before the next run of `all`, get a new cost with the command from the records of the last run.

### The screen by halving

`bench/halving.ts` screens 1,008 configs of `packSpace` with 1 of 5 of the packs of a full screen. Successive halving gives few inputs to each config first, and more inputs only to the better configs.

```
node bench/halving.ts plan --out <dir> [--corpus pack-classes-free-v1] [--configs 1008] [--seed 1] [--max-shards 24] [--target-minutes 20]
node bench/halving.ts run --plan <plan.json> --shard 0/24 --out <dir>
node bench/halving.ts join --plan <plan.json> --out <dir> <shard dir>...
```

- Each placement option and each search of the stage `local-search` is a family. The families take turns, so each option is in the screen.
- A family has a seeded sample of 64 configs. The grid of the grammar is too large, because the order rules, the passes and the compactions multiply.
- In a sample, the options of each stage have equal shares. No config has a `combine` option or a clock limit.
- The screen has 24 groups of 42 configs. Each group halves alone on 4, 8, 16, 32 and 64 inputs, and it keeps 21, 11, 6 and 3 configs.
- One matrix thus holds the whole screen, because no group waits for another group. The plan sets the groups, so the count of the jobs does not change the result.
- The cost of this rule is one error: a group with many good configs can drop a config that another group keeps.
- The loss of a pair is `pack.gapToBound` plus `pack.overflow.excessArea`, at most 1. A refusal, a pack of more than 5 seconds, an error and a broken hard rule have the loss 1.
- Thus the screen finds general configs. An option that takes only a few inputs, for example `exact-strip`, drops at the first rung.
- A config with the same outputs as a better config goes after the configs with their own outputs. The field `sameAs` names the better config.
- The specs of the corpus take turns in a seeded order, so the first inputs come from different specs.
- `plan` packs a pilot of 5 configs of each placement option. `runCost` of `@mark1russell7/rigor-bench` gives the minutes of each group from it, and the minutes give the count of the jobs.
- `run` writes `cells.jsonl` and `shard.json`. `join` writes `screen.json` and `screen.md`. It stops on a missing group, and its exit code is 1 when a config has an error or breaks a hard rule.
- The mean loss of a finalist is too low, because the same inputs selected the finalist. [The finalists on a second corpus](#the-finalists-on-a-second-corpus) has a loss for a claim.

A rung with few inputs can drop the best config. The chance of this depends on the gap of the best config to the others:

- The gap is in standard deviations of the difference of two losses on one input.
- The figures below are for differences with a normal distribution. `halving.test.ts` draws such losses.
- With a gap of 1 or more, the best config is a finalist of its group with a chance of 94 % or more. The test holds this on 600 seeded groups.
- Real losses are not normal, because a refusal has the loss 1. Thus the figures do not give the chance of a real screen.
- The bound adds the limits of the four drops: the expected count of better configs over the count that the next rung keeps.
- With a gap of 0.5, the bound is only 21 %. Thus two configs that are near each other need a paired run and not this screen.
- The gaps of the real configs are not known before the first run.

The rule of the halving is `halve` of `@mark1russell7/strategy-search`, and `bench/halving.ts` has no copy of it. With the released version, a repeat of the run 52603373269 gives the same first 20 finalists with their losses. The ends of the pairs and the count of finalists of each family are also the same. The log of the run does not name the places 21 to 72, so nothing here compares them.

The workflow `halving.yml` has the jobs `plan`, `screen` and `join`. A person starts it.

The joined screen has the cost of each round: its inputs, its configs, its cells and the seconds of one pack of each cell. A cell belongs to the first round that needs its input, so the rounds add up to the screen.

A small screen of 240 configs has two reads, one for each corpus of the 24 classes. It ran on a shared computer, so its seconds are not a result.

| Corpus | Cells | Refused | Slow | Errors and broken rules |
|---|---:|---:|---:|---:|
| `pack-classes-free-v1` | 5,472 of 15,360 | 4,545 | 0 | 0 |
| `pack-classes-v1` | 5,472 of 15,360 | 1,088 | 4 | 0 |

- On `pack-classes-free-v1`, the default corpus, 83 % of the packs are refusals. That screen thus ranks a config mostly by the inputs that it accepts.
- On `pack-classes-v1`, 20 % of the packs are refusals. Use this corpus to compare the outputs of the configs.

### The finalists on a second corpus

`bench/finalists.ts` measures each finalist of a screen on inputs that did not select it, and ranks the finalists by that loss.

```
node bench/finalists.ts --screen <screen.json> --out <dir> [--corpus pack-known-v1] [--inputs 288] [--run <id>] [--cells <dir>]
node bench/finalists.ts --screen <screen.json> --out <dir> --shard 0/4
```

- The loss and the rule of the rank are those of the screen. The limit of one pack is 60 seconds and not 5, because a pack of `beam` takes 4.3 seconds. Thus the speed of the computer does not change a loss.
- A guard packs each pair in a worker first, and it stops a pack with no end after 60 seconds.
- With `--shard`, the script measures its part of the inputs. With `--cells`, it ranks the cells of the shards.
- The join refuses a shard of another plan, commit, corpus or count of inputs, and a lost shard. Use an empty folder for each measurement.
- The script refuses an input with the items of an input of the screen, also in another container. Of 100 inputs of `pack-classes-v1`, 92 have such items.
- The default is `pack-known-v1`. It has the rectangle containers of the screen, its items come from other generators, and each input has a known bound.
- A count of the refusals chose this corpus, before a look at a rank. On one input of each spec of `pack-known-v1`, 41 % of the pairs are refusals. On a part of `pack-free-v1`, 85 % are refusals, because most of its containers are not rectangles.
- The column "Behind the first place" has the mean difference of the losses on the same inputs, with a bootstrap interval. The interval draws item sets and not inputs, because `pack-known-v1` has the same items in more than one input. An interval that holds 0 does not separate the two configs.

This is the prediction from before the measurement. The rank correlation of the two losses is 0.5 or more. At least 5 of the first 10 places stay in the first 10.

The result of 2027-01-01 is from a local run, and no CI run has measured these finalists. The finalists are those of the local repeat of the run 52603373269. The losses read no time, so the kind of computer does not change them.

- The prediction of the correlation is not met: it is 0.48. The prediction of the first 10 places is met: 8 of them stay.
- The loss of the first place is 0.155 here. The best loss in the screen was 0.094, on other inputs.
- The first two places change their order, and their interval holds 0. Thus this corpus does not separate `maxrects` and `best-fit`.
- Each other finalist is behind the first place, and its interval does not hold 0. An interval is for one pair, with no correction for the 71 pairs.
- `rows` loses the most of the first 10: a config goes from place 9 to place 14.

The file `bench/fixtures/screen-finalists.json` keeps the 72 places. A test packs 16 small inputs again with each finalist, and compares the outputs. This command writes the table from the file:

```
node bench/finalists.ts --kept bench/fixtures/screen-finalists.json --write ../../docs/BENCH.md
```

<!-- finalists: start -->

The 72 finalists of the screen of `pack-classes-free-v1` on 288 inputs of `pack-known-v1`, from a local run.

- The ends of the pairs: 12204 measured, 8532 refused, 0 slow, 0 with a broken rule and 0 errors.
- The inputs have 75 different item sets, and each interval draws item sets.
- The rank correlation of the two losses is 0.48.
- Of the first 10 places of the screen, 8 stay in the first 10 places.

| Rank | Config | Placement | Loss | Behind the first place (95 %) | Rank in the screen | Loss in the screen |
|---:|---|---|---:|---:|---:|---:|
| 1 | `80fbff3f87a3332f` | maxrects | 0.1552 |  | 2 | 0.0978 |
| 2 | `ce43090e1989692e` | best-fit | 0.1603 | 0.0051 (-0.0043 to 0.0164) | 1 | 0.0936 |
| 3 | `984aaebe2b65d0fa` | best-fit | 0.1726 | 0.0175 (0.0087 to 0.0269) | 5 | 0.1220 |
| 4 | `2bd1921466a5fe91` | skyline | 0.1746 | 0.0194 (0.0136 to 0.0268) | 8 | 0.1377 |
| 5 | `a41b81ceda0159b7` | shelf | 0.1782 | 0.0230 (0.0138 to 0.0316) | 7 | 0.1318 |
| 6 | `1d1f404324cadad4` | best-fit | 0.1813 | 0.0261 (0.0163 to 0.0385) | 3 | 0.1113 |
| 7 | `59e7df303d5195af` | shelf | 0.2048 | 0.0497 (0.0355 to 0.0668) | 4 | 0.1214 |
| 8 | `a0fc913a3ce107e7` | bottom-left | 0.2067 | 0.0515 (0.0303 to 0.0710) | 12 | 0.1771 |
| 9 | `195288b397831360` | rows | 0.2250 | 0.0698 (0.0492 to 0.0964) | 6 | 0.1266 |
| 10 | `883d109aef894d97` | rows | 0.2289 | 0.0737 (0.0547 to 0.0990) | 11 | 0.1572 |
| 11 | `6b9b6e221ad830be` | guillotine | 0.2310 | 0.0759 (0.0586 to 0.0966) | 10 | 0.1548 |
| 12 | `4f35e854ab56c949` | maxrects | 0.2640 | 0.1088 (0.0741 to 0.1445) | 17 | 0.2141 |
| 13 | `0c590042dd071682` | bottom-left | 0.2644 | 0.1093 (0.0887 to 0.1366) | 19 | 0.2306 |
| 14 | `5f3a99909d7777a2` | rows | 0.2795 | 0.1244 (0.0945 to 0.1648) | 9 | 0.1544 |
| 15 | `6e4f511f6d9dee68` | skyline | 0.2846 | 0.1295 (0.1029 to 0.1596) | 20 | 0.2389 |
| 16 | `f60a71830970ba12` | bottom-left | 0.2921 | 0.1369 (0.1202 to 0.1567) | 14 | 0.1991 |
| 17 | `d40415b8d377f7d9` | rows | 0.2959 | 0.1407 (0.1277 to 0.1569) | 13 | 0.1812 |
| 18 | `7b7e960b48aa2c6e` | maxrects | 0.3007 | 0.1455 (0.1217 to 0.1714) | 18 | 0.2278 |
| 19 | `d18f9e514fa04a38` | guillotine | 0.4615 | 0.3063 (0.2485 to 0.3728) | 23 | 0.4696 |
| 20 | `738484aba79f83a6` | learned-order | 0.4615 | 0.3063 (0.2564 to 0.3470) | 42 | 0.8813 |

<!-- finalists: end -->

The patch `notes/halving-finalists-job.patch` adds the job `finalists` to `halving.yml`. After it, each screen in CI also measures its finalists. Then replace the kept file by the `finalists.json` of that run.

## The baseline arm

The times of two runs compare only on the same kind of computer, and a shared runner drifts in one job too. The flag `--baseline <dir>` of `run` names a checkout of another commit, with its dependencies. The runner loads the packer of that folder in the same process.

```
node bench/main.ts run --corpus pack-screen-v1 --prediction <id> --strategies skyline --baseline ../base
```

- For each pair, the runner does the warm-up passes of the two arms. Then the timed passes alternate in ABBA order, so a drift of the computer cancels in the ratio.
- The record gets `baseline`: `commit`, `ms`, `msRuns`, `ratio` and `sameOutput`. The ratio is the median over the repeats of the time of this commit over the time of the baseline.
- `sameOutput` tells if the two arms give the same placements. Read the ratio of the pairs with the same output, because another output is other work.
- The other fields of the record do not change. The section `Baseline` of the summary gives the median ratio of each strategy.
- A pair has no `baseline` when the baseline refuses the input, and when the entry is a control. A step of a chain that reads the output of its base has none too.
- `--baseline` goes with `--budget` and with `--heap`. It does not go with `--interleave`.

The flag needs no change of the promotion rules. The workflow `paired.yml` stays the test for one strategy on two refs, and it has the classes of the inputs.

## The corpora

Each corpus is a `layout-corpus/1` manifest with its `specs` and no `inputs`. The runner makes the inputs from the specs with `corpus`.

| Corpus | Inputs | Use |
|---|---|---|
| `smoke-v1` | 13 | The unit tests of the runner, and a quick check of the workflow. It has at most 100 boxes in each input. |
| `pack-screen-v1` | 1305 | The first screen of the packer. Write its prediction before its first benchmark. |
| `pack-holdout-v1` | 522 | The test corpus of the per-cell portfolio: the specs of `pack-screen-v1` with the new seeds 6 and 7. Write its prediction first. |
| `pack-free-v1` | 720 | The corpus of free sizes of roadmap item k62: `freeAspect` and `freeArea` with each shape. Write its prediction first. |
| `pack-select-v1` | 2025 | The test corpus of the feature select of roadmap item k66: the specs of `pack-screen-v1` and `pack-free-v1` with fresh seeds. Write its prediction first. |
| `pack-select-v2` | 2025 | The second test corpus of the feature select: the specs of `pack-select-v1` with the fresh seeds 31 to 35. Write its prediction first. |
| `pack-known-v1` | 288 | The inputs with a known best value of roadmap item k45. Each record has `pack.gapToOpt`. Write its prediction first. |
| `pack-classes-v1` | 500 | The classes `I` to `X` of the literature of roadmap item k106, by their rules. Write its prediction first. |
| `pack-classes-free-v1` | 600 | The same classes with free sizes of roadmap item k158, and small strips of k160. Write its prediction first. |
| `pack-worst-v1` | 342 | The adversarial families and the scaling ladder of roadmap item k107. Write its prediction first. |
| `pack-adversary-v1` | 6 | The worst input of each pair of the adversarial search of roadmap item k47. The file holds the inputs, not specs. Free forms not searched by version 1. |
| `pack-adversary-v2` | 102 | The worst input of each cell of each pair of version 2 of the search, roadmap item k164. The file holds the inputs, not specs. |
| `pack-adversary-v3` | 17 | The worst input of each cell of `select-rows-bl` to `best`, with 40 entries in the pool of `best`. The file holds the inputs, not specs. |
| `pack-strip-v1` | 528 | The published sets of strip packing of roadmap item k46, by their rules. Write its prediction first. |
| `pack-laws-v1` | 396 | The inputs of one area law, one aspect law and one assortment of roadmap item k190. Write its prediction first. |
| `pack-anchor-v1` | 51 | The inputs with locked items on the walls of roadmap item k111. Use it with the option `--anchor`. |
| `pack-change-v1` | 480 | The chains of one edit of roadmap item k48. They give the stability measures. |
| `pack-obstacle-v1` | 240 | The chains of a moved obstacle of roadmap item k48. [The moved obstacle](#the-moved-obstacle) tells the rules. Write its prediction first. |
| `pack-order-v1` | 1200 | The inputs with a rank on each item of roadmap item k181. [The power of the order read](#the-power-of-the-order-read) tells the count. Write its prediction first. |
| `pack-knobs-v1` | 396 | The margins 0, 8 and 24 with the gaps 0, 8 and 24 on 11 kinds of inputs, of roadmap item k65. The points of the two axes have the same boxes, so they are pairs. Write its prediction first. |
| `pack-scale-v1` | 120 | The counts 1, 10, 100, 1000 and 10,000 with each kind of sizes, of roadmap item k228. The container is fixed or has a free height. Write its prediction first. |
| `pack-online-v1` | 72 | The strips whose items arrive one at a time, of roadmap item k228. `bench/online.ts` reads them. Write its prediction first. |

A corpus file can have the field `heldOut`: a seed, or `all`. It sets the held-out split of the portfolio report. The default is the seed 3.

- `pack-holdout-v1` has `heldOut: "all"`. Each of its inputs is held out, and the report chooses no set.
- With `all`, the report scores the sets of `PORTFOLIO_SETS`, which come from the records of `pack-screen-v1`.
- `run.json` keeps the split in the field `heldOut`. A merge refuses runs with two different splits.

The corpus `pack-screen-v1` has these specs, each with the seeds 1 to 5:

- `rect-grid` with each `containerShape` and each layout of `obstacles`, the sizes `uniform` and `heavyTail`, and the counts 10, 100 and 1000.
- `gallery`, `dashboard`, `cards` and `word-cloud`, each with the count 100.
- `edge-cases` with each case: `empty`, `one`, `oversize`, `exactTiling` and `touchObstacles`.

The corpus `pack-free-v1` has the specs of `rect-grid` version 2, each with the seeds 11 to 15:

- the `containerSize` `freeAspect` and `freeArea`, with each `containerShape`: `rect`, `convex`, `polygon`, `circle`, `ellipse` and `holes`
- the sizes `identical`, `uniform` and `heavyTail`
- the `order` `free` and `soft`, and the counts 10 and 100.

The corpus `pack-select-v1` has the 261 specs of `pack-screen-v1` and the 144 specs of `pack-free-v1`, each with the fresh seeds 21 to 25.

- It has `heldOut: "all"`. The fit of `SELECT_TABLE` did not see these seeds.
- Its `claims.declared` counts are `order` 360, `aspect` 360, `free-size` 740 and `shaped` 1650, with no thin property.
- The corpus `pack-select-v2` has the same specs and claims with the fresh seeds 31 to 35. It is the second confirmation of `select` before a change of the default. The win test and its limits do not change between the two corpora.

The corpus `pack-known-v1` has 24 specs, each with the seeds 1 to 12:

- `perfect-cut` with the cuts `guillotine` and `free`, the sizes `fixed`, `freeHeight` and `freeArea`, and the counts 10, 30 and 100. Each input has a known optimum.
- `consecutive-squares` with the sizes `freeHeight` and `freeArea`, and the counts 10, 30 and 100. Each input has a known lower bound.
- It has `heldOut: "all"`. Its `claims.declared` counts are `order` 0, `aspect` 0, `free-size` 216 and `shaped` 0. The thin properties are `order`, `aspect` and `shaped`.
- The builder `bench/known.ts` writes the file. `node bench/known.ts --check` and a test compare the file with the builder.

The corpus `pack-classes-v1` has 100 specs, each with the seeds 1 to 5. It has no published instance file. The generators make each input by the rules of its class.

- `berkey-wang` makes the classes `I` to `VI` of Berkey 1987. `martello-vigo` makes the classes VII to X of Martello 1998. Lodi, Martello and Vigo (1999 and 2002) give the 10 classes.
- Each class has the containers `fixed` (one bin of the class) and `freeHeight` (a strip of the width of the bin), and the counts 20, 40, 60, 80 and 100.
- It has `heldOut: "all"`. Its `claims.declared` counts are `order` 0, `aspect` 0, `free-size` 250 and `shaped` 0.
- The builder `bench/classes.ts` writes the file. `node bench/classes.ts --check` and a test compare the file with the builder.

The corpus `pack-classes-free-v1` has 120 specs of the same classes, each with the seeds 1 to 5. It holds the 9 entries that refuse each input of `pack-classes-v1`.

- 500 inputs have `freeAspect` or `freeArea` at the counts 20, 40, 60, 80 and 100. The entries of masonry, treemap and columns accept these forms.
- 100 inputs have `freeHeight` at the counts 8 and 16. The entry `exact-strip` takes at most 16 items.
- The container takes no random numbers, so each form of a class, a count and a seed has the same items. A test pins the bytes of each input of `pack-classes-v1`.

A record of a refusal tells the reason in its field `skipped`, for example `refused: the input has more than 16 items`. Records before k160 have only `unsupported containerSize: refused`.

The rules of the classes. Each side is a whole number, uniform in its range, with both ends included.

| Class | Bin `W` x `H` | Item width | Item height |
|---|---|---|---|
| `I` | 10 x 10 | 1 to 10 | 1 to 10 |
| II | 30 x 30 | 1 to 10 | 1 to 10 |
| III | 40 x 40 | 1 to 35 | 1 to 35 |
| IV | 100 x 100 | 1 to 35 | 1 to 35 |
| V | 100 x 100 | 1 to 100 | 1 to 100 |
| VI | 300 x 300 | 1 to 100 | 1 to 100 |
| VII to X | 100 x 100 | the item type | the item type |

The 4 item types of the classes VII to X. Each class has one main type with the probability 0.7. Each other type has the probability 0.1.

| Type | Width | Height | Main type of |
|---|---|---|---|
| 1, wide | 67 to 100 | 1 to 50 | VII |
| 2, high | 1 to 50 | 67 to 100 | VIII |
| 3, large | 50 to 100 | 50 to 100 | IX |
| 4, small | 1 to 50 | 1 to 50 | X |

The bounds of the classes come from `pack.bound` of k51, with no new kind:

- A strip gets `strip.area`, the item area divided by `W`, and the stronger `strip.mmv` and `strip.tallest`.
- One fixed bin gets `placed.free`. The placed share is at most `W * H` over the item area: the bin count bound L1 in a form for one bin.
- `binCountBound` gives L1 as a count of bins: the item area divided by `W * H`, rounded up.

The corpus `pack-worst-v1` has 102 specs and 342 inputs. Each family of it makes inputs that break one rule of a strategy. All data is made up, and `stepRandom(seed, step)` gives each random number.

- The adversarial families have the containers `fixed` and `freeHeight`, and the seeds 1 to 3.
- `tall-row` and `skyline-gap` have the `ratio` 1, 2, 4, 8, 16 and 32, and the counts 100 and 400. Each has 72 inputs.
- `bl-trap` has the `stages` 2 and 3, and the counts 60, 120 and 240. It has 36 inputs.
- `half-wide` has the `excess` 1 to 4, and the counts 60, 120 and 240. It has 72 inputs.
- `ladder` has each rung 0 to 8 of the axes `count` and `ratio`, with the seeds 1 to 5. It has 90 inputs. The largest input has 2560 items.
- It has `heldOut: "all"`. Its `claims.declared` counts are `order` 0, `aspect` 0, `free-size` 216 and `shaped` 0.
- The builder `bench/worst.ts` writes the file. `node bench/worst.ts --check` and a test compare the file with the builder.

The rules of the adversarial families. The `fixed` container has the height of a witness: a packing that the generator knows.

| Family | Width | The items | The strategy that it breaks |
|---|---|---|---|
| `tall-row` | 100 | Bands of one tall item, 51 to 75 wide, and `ratio` levels of short items. The tall height is `ratio` times the short height. | `rows` and `shelf` |
| `skyline-gap` | 100 | Pairs of a pillar and a plate. The plate is 1 unit too wide to go next to the pillar, and 1 unit lower. | `skyline` |
| `bl-trap` | 126 | Items of one height. The widths are 19, 43 and 64, or 43 and 83, with the narrow items first. | the bottom-left place of `maxrects-bl` |
| `half-wide` | 200 | Items of one height. The widths are `100 + e`, `50 + 2e`, `50 + e` and `50 - 2e`, in the order of the area. | the greedy sort by area |

Why each family is hard:

- `tall-row`: the height sort puts each tall item in a row of its own. The short items have one height, so they keep the order of the input, from the narrowest. A short item does not fit above a narrower short item, so the space above the short items stays empty.
- `skyline-gap`: the plate has no place next to the pillar, so it goes on the top of the pillar. The space next to the pillar is under the skyline. A skyline packer does not fill a space under its skyline unless its waste map is on.
- `bl-trap`: the bottom-left rule puts each item in the lowest level with a place, as the first fit of bin packing. The narrow items fill levels of their own, and no wider item fits in the space that they leave. Each level of the witness has one item of each width.
- `half-wide`: this family is the bad case of first fit decreasing of Johnson 1973, as levels. Each item a bit over half the width takes a level, and the greedy fit puts the wrong quarter item next to it. The witness has 9 levels for each group of 30 items, and the greedy fit has 11.

The ladder is on the strip of the width 1024. Each side is a whole number, uniform in its range.

- The axis `count` has `10 * 2^rung` items, 10 to 2560, with the sides 64 to 256.
- The axis `ratio` has 100 items, with the sides `256 / 2^rung` to 256. The ratio of the largest side to the smallest side goes from 1 to 256.
- The ladder shows how the gap and the time of a strategy grow along one axis.

### The adversarial search

Roadmap item k47 adds a search for the inputs where one entry loses most to another. The file `bench/adversary.ts` has it.

- For an ordered pair of entries (A, B), the search finds the input with the largest loss of A to B.
- `docs/MEASURES.md` ("The loss of one entry to another") tells the loss: the fill for a fixed size, else the gap to the bound of k51.
- The value `best` of B is the best single entry on each input, with no break of a hard rule.

The search is a seeded hill climb with restarts:

- A start takes a random origin: a generator of `ORIGINS`, random parameters in the ranges of its family, and a random seed.
- `ORIGINS` has the 4 adversarial families, `ladder`, `berkey-wang` and `martello-vigo`.
- A move changes one parameter or the seed of the origin, or one item. The item moves are `resize`, `split`, `merge`, `swap`, `add` and `delete`.
- Each width stays in the container. With `fixed`, each height also stays in the container. The count stays from 1 to the cap.
- The search keeps a move when the loss does not become smaller. After 120 evaluations with no gain, it starts again from a new origin.
- One evaluation packs one candidate with A and B. The budget is a count of evaluations, not a time. Thus one seed gives one result on each computer.
- The search compares a loss of `fill` with a loss of `gap` as numbers. A move of `containerSize` changes the measure.

Each candidate is a `layout-input/1` file with its hash and `source: "made-up"`. Its generator stamp has the name `adversary` and the version 1. Its `params` have the pair, the seed, the budget, the cap and the origin generator.

The result has the worst input, its loss, and the path. The path is the list of the moves from the origin to the worst input. Each move of the path makes the loss larger.

The corpus `pack-adversary-v1` has the worst input of 6 pairs. Each search has the seed 1, the budget 2000 and the cap of 60 items. Version 1 of the search reads only the forms `fixed` and `freeHeight`. Thus the free forms of the class generators do not change its draws, and the search does not explore them.

Roadmap item k164 is the next version ("The adversarial search, version 2"). The pool of `best` also stays at the 16 single entries of 2026-10-28, because a new entry can change a stored row. From PR #360, the weekly held-out sample of `drawInput` moves, because a new form of a class generator changes its draws.

- The field `found` has one line for each pair: the loss, the values of A and B, the winner, the origin and the path.
- The field `inputs` has the input files, in the order of `found`.
- The file has no specs, so the runner does not read it. A test reads its inputs.
- `node bench/adversary.ts` writes the file. `node bench/adversary.ts --check` compares the file with a new search of each pair.
- `node bench/adversary.ts --check --pair 2` examines the pair with the index 2 only. A test examines the hash of each input.

Two checks hold the corpus:

| Check | Command | Starts on | A failure means |
|---|---|---|---|
| The stored rows are the same | `--rows`, in a test of `CI OK` | each change | The file changed. A change of the rows needs a new version of the corpus. |
| The search gives the stored rows | `--check`, in `adversary.yml`, a job of `CI OK` | a change of the search, of a file that it reads for draws, hashes or values, of `rigor-generators`, of the corpus or of the workflow | The search changed its draws. The merge is blocked, because version 1 is frozen. |

A change of the other package source, the entries or the lock file starts `--report` in `adversary.yml` in place of `--check`. The report names each row that a new search does not find, and it exits with the code 0. A moved row is not a fault of the corpus, because the stored inputs stay valid. A better strategy thus does not block a pull request.

The report exits with the code 0, so a moved row is not seen on the PR that moves it. Thus `adversary.yml` also runs `--check` on main each Tuesday at 03:50 UTC. A red scheduled run asks for a dated answer: a new version of the rows, or a stated reason that the row stays.

The test of `--check` has a limit. After a strategy moves a row, `--check` also fails on a later change of the search, and the failure names that row. Compare the report of `main` before you read that failure as a change of the draws. Version 1 of the search stays frozen, so this case is not normal.

One test of `CI OK` still reads a strategy on a stored input: the winner of each row must not break a hard rule. Its failure text names the row and the rule, and says that the strategy is at fault, not the corpus.

The losses of the corpus:

| A | B | Measure | Loss | Items | Origin | Winner |
|---|---|---|---|---|---|---|
| `skyline` | `maxrects-bl` | gap | 0.563 | 52 | `martello-vigo` VIII, `freeHeight` | `maxrects-bl` |
| `shelf-best` | `maxrects-bl` | gap | 0.403 | 9 | `ladder`, axis `count`, rung 0 | `maxrects-bl` |
| `rows` | `maxrects-bl` | gap | 0.480 | 37 | `tall-row`, ratio 25, `freeHeight` | `maxrects-bl` |
| `maxrects-bl` | `skyline` | fill | 0.054 | 52 | `berkey-wang` VI, `fixed` | `skyline` |
| `maxrects-bl` | `restarts-maxrects-bl-k16` | gap | 0.307 | 49 | `ladder`, axis `ratio`, rung 8 | `restarts-maxrects-bl-k16` |
| `select-rows-bl` | `best` | gap | 0.533 | 60 | `ladder`, axis `ratio`, rung 4 | `skyline` |

The corpus `pack-strip-v1` has 160 specs and 528 inputs. It has the published sets of strip packing of the literature. It has no published instance file. The generators make each input by the published rule of its set, with the random numbers of `stepRandom(seed, step)`.

- `hopper-turton` has each category C1 to C7, each problem 1 to 3, the cuts `guillotine` and `free`, and the seeds 1 to 3. It has 252 inputs.
- `burke-kendall-whitwell` has each problem N1 to N13, the cuts `guillotine` and `free`, and the seeds 1 to 3. It has 156 inputs. The problem N13 has 3152 items.
- `beasley-gcut` has the sides 250, 500 and 1000, the counts 10, 20, 30 and 50, and the seeds 1 to 5. It has 120 inputs.
- Each spec has the containers `fixed` (the object or the stock) and `freeHeight` (a strip of its width).
- It has `heldOut: "all"`. Its `claims.declared` counts are `order` 0, `aspect` 0, `free-size` 264 and `shaped` 0.
- The builder `bench/strip.ts` writes the file. `node bench/strip.ts --check` and a test compare the file with the builder.

### The adversarial search, version 2

Roadmap item k164 adds version 2 of the search. The file `bench/adversary-v2.ts` has it. Version 1 stays frozen, and its corpus does not change.

Version 1 takes each draw of a pair from one stream, and a draw reads the length of a list. Thus a new form or a new class moves the later draws of each origin. Version 2 splits each pair into cells:

- A cell is one generator of `ORIGINS` with one value of `containerSize`. The generator `ladder` has no such parameter, so it has one cell.
- The 4 adversarial families have the cells `fixed` and `freeHeight`. `berkey-wang` and `martello-vigo` also have `freeAspect` and `freeArea`. Thus a pair has 17 cells.
- Each cell has its own stream, from the pair, the seed and the name of the cell. Each cell has its own budget of 400 evaluations.
- A value of a list comes from `stablePick` of `@mark1russell7/rigor-generators`. Each pick reads one number of the stream, for any length of the list.
- In a cell, the search is the hill climb of version 1. It starts again after 100 evaluations with no gain.

A test adds, removes and moves cells, and the rows of the other cells stay byte-equal. With one stream for all the cells, that test fails.

The pool of `best` is the list `POOL_V2`: 32 single entries. The list `POOL_OUT` names each entry that no version has in its pool, with its reason:

- `push` packs only a change of an earlier layout.
- `beam`, `near-rects` and `raster-nofit` took more than 50 ms for one pack of 60 items of `berkey-wang` class `III`.
- `exact-strip` is an exact search that refuses 60 items.
- The composite entries are not in the pool, because each one packs with other entries.

A test fails when an entry of the benchmark is neither in the pool of the last version nor in `POOL_OUT`. Thus a new entry needs a choice, and a change of the pool needs a new version of the search.

The file has one row for each cell of each pair, in the field `found`: 102 rows. A loss of `fill` and a loss of `gap` are not on one scale, so the console gives the worst row of each measure. A row with a loss of 0 or less tells that A does not lose in that cell. Each search has the seed 1, the budget 400 for each cell and the cap of 60 items.

| A | B | Measure | Loss | Items | Cell | Winner |
|---|---|---|---|---|---|---|
| `skyline` | `maxrects-bl` | fill | 0.451 | 38 | `skyline-gap.fixed` | `maxrects-bl` |
| `skyline` | `maxrects-bl` | gap | 1.104 | 12 | `berkey-wang.freeHeight` | `maxrects-bl` |
| `shelf-best` | `maxrects-bl` | fill | 0.415 | 60 | `tall-row.fixed` | `maxrects-bl` |
| `shelf-best` | `maxrects-bl` | gap | 0.646 | 36 | `martello-vigo.freeAspect` | `maxrects-bl` |
| `rows` | `maxrects-bl` | fill | 0.456 | 51 | `tall-row.fixed` | `maxrects-bl` |
| `rows` | `maxrects-bl` | gap | 0.611 | 9 | `martello-vigo.freeHeight` | `maxrects-bl` |
| `maxrects-bl` | `skyline` | fill | 0.059 | 46 | `martello-vigo.fixed` | `skyline` |
| `maxrects-bl` | `skyline` | gap | 0.524 | 25 | `martello-vigo.freeAspect` | `skyline` |
| `maxrects-bl` | `restarts-maxrects-bl-k16` | fill | 0.799 | 7 | `martello-vigo.fixed` | `restarts-maxrects-bl-k16` |
| `maxrects-bl` | `restarts-maxrects-bl-k16` | gap | 0.374 | 21 | `martello-vigo.freeHeight` | `restarts-maxrects-bl-k16` |
| `select-rows-bl` | `best` | fill | 0.949 | 8 | `skyline-gap.fixed` | `guillotine-baf-sas` |
| `select-rows-bl` | `best` | gap | 0.706 | 45 | `bl-trap.freeHeight` | `best-fit` |

Version 1 does not search the forms `freeAspect` and `freeArea`. In each of their 4 cells, `skyline` loses to `maxrects-bl`, with a gap loss from 0.072 to 0.176. The worst row of each pair has a larger loss than the row of version 1. Version 2 has more evaluations for each pair: 17 cells of 400, not 2000.

The same two checks of version 1 hold the corpus. The test of `--rows` reads the hash `sha256` of `SEARCH_V2`. The job `search-v2` of `adversary.yml` starts `--check` or `--report` with the same rules as the job of version 1. On 2026-11-06, one search of the 6 pairs took 5 minutes and 6 seconds on a development computer, with approximately one core.

A change of a strategy can move a row for a good reason. The list `kept` of a version records each such row, with the date, the reason and the hash of the new line. `--check` accepts only that line, so a change of the draws still fails.

On 2026-12-22, three rows of `select-rows-bl` to `best` have a record: `tall-row.fixed`, `berkey-wang.fixed` and `martello-vigo.fixed`. A box with no place in a fixed size does not close the open row any more. With the old code of `rows.ts` and `shelf.ts`, the search finds the stored rows again. The loss of `berkey-wang.fixed` goes from 0.477 to 0.607, on another input. The other two losses stay.

On the same day, 22 rows of the cells `freeAspect` and `freeArea` got a record too. The size search does not round a width to a whole number any more, so the packs of the free forms change. The rows of the other forms do not move. Some losses go up and some go down. The largest change is `martello-vigo.freeArea` of `shelf-best` to `maxrects-bl`: from 0.294 to 0.628.

### The adversarial search, version 3

Version 3 is the search of version 2 with a larger pool of `best`. The pool `POOL_V3` has 40 single entries: the 32 of version 2 and 8 entries that came after its rows. These entries are `shelf-breaks`, `shelf-online`, `shelf-split-fit`, `shelf-floor-ceiling`, `shelf-knapsack`, `treemap-pivot-middle`, `treemap-pivot-size` and `treemap-spiral`. Each one packs 60 items of `berkey-wang` class `III` in less than 1 ms.

- Only a pair against `best` reads the pool, so the corpus `pack-adversary-v3` has one pair: `select-rows-bl` to `best`. It has 17 rows.
- The cells take the streams of version 2, so a row differs only when the pool or a strategy changed.
- `node bench/adversary-v2.ts --version 3` writes the file. The options `--rows`, `--check`, `--report` and `--pair` take the version too.
- The job `search-v2` of `adversary.yml` runs the two versions.

The result: the 8 entries win no row. Each of the 17 losses is the loss that version 2 finds with the same code. So the larger pool does not make the worst inputs of `select-rows-bl` worse. The worst rows stay `skyline-gap.fixed` with a fill loss of 0.949, and `bl-trap.freeHeight` with a gap loss of 0.706.

The draw of an input of the sample space has a version 2 too: the option `drawVersion` of `drawInput`. The default is 1, so each stored sample stays the same.

- Version 1 reads a list by its length, and a family with more dimensions reads more numbers. A new family or value thus moves each later draw. This is the stored fault of version 1.
- Version 2 reads one number of the given stream for each draw, and draws in a stream of its own from that number. It picks a family or a value of a list with `stablePick`.
- A test adds a family and a value, and only the draws that they win move. The share of a new family is approximately 1 in n + 1.
- No sample uses version 2 yet. A new version of a sample can take it.

### The categories of Hopper and Turton

Source: E. Hopper and B. C. H. Turton, 2001, "An empirical investigation of meta-heuristic and heuristic algorithms for a 2D packing problem".

The rule: each category has an object of the width `W` and the height `H`. A cut of the object gives the pieces of a problem, with no free space. The strip has the width `W`, so the best height is `H`.

| Category | Object `W` x `H` | Pieces of the problems 1, 2 and 3 |
|---|---|---|
| C1 | 20 x 20 | 16, 17 and 16 |
| C2 | 40 x 15 | 25 |
| C3 | 60 x 30 | 28, 29 and 28 |
| C4 | 60 x 60 | 49 |
| C5 | 60 x 90 | 73 |
| C6 | 80 x 120 | 97 |
| C7 | 160 x 240 | 196, 197 and 196 |

- The paper gives the objects, the counts and the guillotine cut. We chose the positions of the cuts: the cut of `perfect-cut`.
- The cut `free` starts with a pinwheel cut. Then the best height is not a guillotine layout. This cut is not in the paper.
- Why it matters: these categories are the most frequent test of strip packing. A known optimum gives `pack.gapToOpt` for each input.

### The problems of Burke, Kendall and Whitwell

Source: E. K. Burke, G. Kendall and G. Whitwell, 2004, "A new placement heuristic for the orthogonal stock-cutting problem".

The rule: each problem has an object and a count of pieces. A cut of the object gives the pieces, with no free space. The best height is the height of the object.

| Problem | Object `W` x `H` | Pieces |
|---|---|---|
| N1 | 40 x 40 | 10 |
| N2 | 30 x 50 | 20 |
| N3 | 30 x 50 | 30 |
| N4 | 80 x 80 | 40 |
| N5 | 100 x 100 | 50 |
| N6 | 50 x 100 | 60 |
| N7 | 80 x 100 | 70 |
| N8 | 100 x 80 | 80 |
| N9 | 50 x 150 | 100 |
| N10 | 70 x 150 | 200 |
| N11 | 70 x 150 | 300 |
| N12 | 100 x 300 | 500 |
| N13 | 640 x 960 | 3152 |

- The paper gives the objects and the counts. We chose the cut: the cut of `perfect-cut`, `guillotine` or `free`.
- Why it matters: the counts go from 10 to 3152 at a known optimum. Thus the gap and the time of a strategy show along the count.

### The problems gcut of Beasley

Source: J. E. Beasley, 1985, "Algorithms for unconstrained two-dimensional guillotine cutting" (Beasley 1985b).

The rule: the stock is a square of the side `S`. Each width and each height is a whole number, uniform from `ceil(S / 4)` to `floor(3S / 4)`.

- The problems gcut 1 to 12 have the sides 250, 500 and 1000, each with 10, 20, 30 and 50 pieces.
- With `fixed`, the container is the stock. Not all pieces fit, so the measure is the placed share. With `freeHeight`, the strip has the width `S`, as in the strip tests of Martello 2003.
- The problems have no known optimum. `pack.bound` gives the bound of the strip.
- Why it matters: the pieces are large against the width. Thus each row holds 1 to 3 pieces, and the order of the pieces changes the height much.
- The paper gives a value for each piece. The packer has no values, so the generator ignores them.

Nesting has no family in this corpus. The published nesting sets are fixed drawings, not rules. Thus a generator cannot make them without a copy of the published data.

Version 2 of `rect-grid` adds the parameter `order`. With `soft`, each item gets a `rank` from a permutation of the seed. Version 1 does not change.

The name `screen-v1` is the screen set of the router `highways`. Thus the packer uses the name `pack-screen-v1`, and a joint reader of the records sees no conflict.

The flag `--anchor` adds the measures `pack.anchor.*` of roadmap item k111. The section "Stability when an anchor moves" tells them. Without the flag, the records do not change.

The generator `change-walk` makes inputs with a `base` and a `change`. The runner adds the measures of `measureChange` against the run on the base input. The section "The change chains" tells the corpus.

## The change chains

The corpus `pack-change-v1` of roadmap item k48 gives the stability measures to a run for the first time. The prediction is `packing-k48-change-walk`.

```bash
node bench/change.ts                                 # writes the two corpus files
node bench/change.ts --check                         # compares the files with the builder
node bench/change.ts --report [--strategies a,b]     # writes the tables below
```

- The corpus has the 4 kinds `add`, `remove`, `resize` and `reorder`. It has the counts 20 and 60, the steps 0 to 5 and the seeds 1 to 10.
- All data is made up.
- It has 480 inputs, and 400 of them have a base. Each step is one edit of the step before it.
- The container is a strip with a free height. The width is 300 to 600. The items are 20 to 60 wide and 15 to 50 high.
- A `reorder` swaps two boxes of the input order. A `resize` keeps the id, so the box stays in the measure.
- The generator has no corpus family, so the sampler does not draw it. The prior gives it no weight, and the other weights do not change.
- The fifth kind of the roadmap row is a moved obstacle. It has its own corpus, [`pack-obstacle-v1`](#the-moved-obstacle).

The report reads no time, so any computer can start it. The columns of the kinds are the mean of `pack.stability.moved` over the 100 records of the kind. The last column is the mean of `pack.stability.mean` in widths of the container.

| Strategy | Records | `add` | `remove` | `resize` | `reorder` | All | Mean distance |
|---|---|---|---|---|---|---|---|
| `rows` | 400 | 0.404 | 0.451 | 0.561 | 0.031 | 0.362 | 0.054 |
| `shelf` | 400 | 0.391 | 0.443 | 0.536 | 0.037 | 0.352 | 0.049 |
| `skyline` | 400 | 0.394 | 0.450 | 0.599 | 0.065 | 0.377 | 0.074 |
| `maxrects-bl` | 400 | 0.383 | 0.442 | 0.579 | 0.058 | 0.366 | 0.070 |

- One `add`, `remove` or `resize` moves approximately half of the staying boxes of `maxrects-bl`.
- A `reorder` moves under 7 % of the boxes of each strategy, because each default sorts the items first.
- The share `moved` does not separate these 4 strategies: their means have a spread of 0.025. The prediction asked for 0.10. The mean distance has a larger spread, from 0.049 to 0.074.

The script `bench/pin.ts` makes its own pairs, so its values are not in these records.

### The moved obstacle

The corpus `pack-obstacle-v1` has 240 inputs, and 200 of them have a base. Each step moves one obstacle, and the items do not change.

- The generator is `obstacle-walk`, version 1. It has 1 or 3 obstacles, the counts 20 and 60, the steps 0 to 5 and the seeds 1 to 10.
- An obstacle is a rectangle of 30 to 70 by 20 to 50. Each obstacle has its own band of the width, so two obstacles do not overlap.
- A step file has a `base` and no `change`, because the contract has no name for this kind. The name of the generator tells the kind.

| Strategy | Records | Moved | Mean distance | Mean fill |
|---|---|---|---|---|
| `rows` | 200 | 0.398 | 0.101 | 0.722 |
| `shelf` | 200 | 0.398 | 0.101 | |
| `skyline` | 200 | 0.799 | 0.181 | |
| `maxrects-bl` | 200 | 0.384 | 0.098 | 0.826 |
| `push` | 200 | 0.042 | 0.014 | 0.626 |
| `keep-shelf` | 200 | 0 | 0 | 0.578 |

- `push` gets its output at the base, and it moves 0.11 of the share of `maxrects-bl`. It pays 0.200 of fill.
- `skyline` moves 0.799 of the items. It starts at the bottom edge of an obstacle, so an obstacle moves each item below it.
- `keep-shelf` is the control. It moves no item and has the smallest fill.
- These values are from a local run and have no interval.

### The read by step

`node bench/change.ts --steps <run dir>...` prints the read by step of a run of this corpus. Roadmap item k159 added it for `push`, the one strategy of the mode `incremental`.

- **Method:** a strategy of the mode `incremental` gets its own output at the base as `previous`. Each other strategy packs each step with no `previous`, so its row compares two packs from nothing. Step 0 has no base, so it is in the count of step 0 and in no other figure.
- **Counts:** the corpus has 80 inputs at step 0 and 400 steps with a base. Time and stability read only the 400.
- **Comparison:** each row names its comparison, `previous` or `no previous`. An offline row does not get `previous`, so its row is not a test of the same task as the row of `push`.
- **Lost base:** a step whose base failed or is censored has a skipped record with the reason, for a strategy that reads `previous`.

A strategy can buy stability, so a partner measure reads beside it:

- The control `keep-shelf` moves almost no box, so `pack.stability.moved` alone does not call a strategy stable.
- `main.ts control-read` reads `pack.stability.moved` with `pack.fill` as its partner, on the same steps. A run with no step has no such rule.
- No page calls `push` stable on the stability measure alone. The page names the partner and shows both figures.
- If `push` does not beat the control on `pack.fill` after correction, the page says so.

## Stability when an anchor moves

The measures `pack.anchor.*` of `docs/MEASURES.md` need `k + 1` packs for each locked item. Thus the runner computes them only when a run asks for them.

```sh
node bench/main.ts run --corpus pack-anchor-v1 --prediction <id> --anchor
node bench/anchor.ts --report --strategies rows,skyline,maxrects-bl
```

- The flag `--anchor` of `run`, or the option `anchor` of `runBench`, adds the measures to each input with a locked item that has a position.
- The other inputs get no new measure. Without the flag, each record is the same, byte for byte. A test pins this.
- The runner moves each locked item, one at a time, with the step of `anchorStep`. Each pack has the seed of the input.
- The record keeps the mean of `mean` and `moved` over the locked items, the largest `max` and `gain`, and the smallest `settled`.
- `bench/anchor.ts --report` packs `pack-anchor-v1` with the option and writes the medians for each strategy. It reads no time.
- The workflow `bench.yml` has no input for the option yet. Start the report on a local computer with a small corpus.

The step of the bench, `anchorStep(input, output, id)`:

- An anchor on the top or the bottom wall, or on no wall, moves in `x`. An anchor on only a side wall moves in `y`.
- The length is 1% of the container width, rounded, and 1 or more. The default loop has 4 steps.
- The step goes to the right or down. It goes to the left or up when 4 steps go out of a fixed side.

The corpus `pack-anchor-v1` has 17 specs and 51 inputs. All data is made up.

- `wall-locks` version 1 has the `locks` 1 to 4, the containers `fixed` and `freeHeight`, the counts 20 and 40, and the seeds 1 to 3. It has 48 inputs.
- The case `touchObstacles` of `edge-cases`, with the count 12 and the seeds 1 to 3, adds 3 inputs. Each one has one locked item on an obstacle.
- The corpus has 123 locked items. Its `claims.declared` counts are `order` 0, `aspect` 0, `free-size` 24 and `shaped` 0.
- The builder `bench/anchor.ts` writes the file. `node bench/anchor.ts --check` and a test compare the file with the builder.

The rules of `wall-locks`:

| Part | Rule |
|---|---|
| The container | The width is 300 to 600. The reference height is the item area over 55% of the width, and 240 or more. A `fixed` box has this height. |
| The free items | `count` items, 20 to 60 wide and 15 to 50 high, with the ids `b0` and on. |
| The locks | 24 to 40 wide and 16 to 32 high, with the ids `l0` to `l3`. Each one has a free length of 8 units or more along its wall. |
| The walls | `fixed`: top, right, left, bottom. `freeHeight` has no bottom wall, so its fourth lock is on the top wall. |

A local small run of 2026-10-28 on `pack-anchor-v1`, all 51 inputs. The numbers read no time, but a local run is not the record of CI.

| Strategy | Median `mean` | Median `max` | Median `moved` | Median `gain` | Share settled |
|---|---|---|---|---|---|
| `rows` | 0.002 | 0.01 | 0.2 | 80.599 | 0.176 |
| `skyline` | 0.054 | 0.657 | 0.365 | 75.56 | 0.039 |
| `maxrects-bl` | 0.049 | 0.537 | 0.341 | 82.2 | 0.039 |
| `shelf-best` | 0.015 | 0.711 | 0.214 | 88.56 | 0.118 |
| `restarts-maxrects-bl-k16` | 0.049 | 0.573 | 0.429 | 80.909 | 0.039 |
| `select-rows-bl` | 0.021 | 0.536 | 0.238 | 82.2 | 0.118 |

- Each strategy has a median gain near 80. A step of 1% of the width sends an item to another row or another free rectangle.
- `rows` has the smallest medians of `mean` and `max` on the first step. Its loop also jumps, in a later step.
- An input settles only when each of its locked items settles. At the gain limit 1, few inputs settle.

The CI run [40799160871](https://github.com/metrograph-labs/packing/actions/runs/40799160871) of 2026-10-29 packed all 28 entries with `--anchor`. It is the record.

- The 6 entries of the local run give the same medians in CI.
- The 1377 measured records have 0 hard breaks, and each one is deterministic.
- `rows`, `shelf`, `shelf-next` and `restarts-rows-k16` have the smallest median `mean`, 0.002.
- The median gain of each entry is 55 to 100. `aspect-fit-maxrects-bl` and `aspect-fit-portfolio-k2` have the smallest gain, 55.9.
- A composite entry does not make the jumps smaller. Each portfolio has a median gain of 79 to 83.
- The largest share settled is 0.196, for `shelf-next`. `maxrects-baf` has no input that settles.

## The predictions

The file `packages/packing/bench/predictions.jsonl` keeps the predictions of this repository. It starts with no lines. Each line is one JSON object:

```json
{ "schema": "layout-prediction/1", "id": "p-2026-10-28-shelf-fill", "strategy": "shelf", "set": "pack-screen-v1", "measure": "pack.fill", "expected": 0.7, "op": ">=", "reason": "The shelf fills the rows of the uniform sizes well." }
```

| Field | Use |
|---|---|
| `id` | The id of the prediction. The input `prediction` of the workflow names it. Necessary. |
| `strategy`, `set`, `input` | The records of the prediction. Without a field, the prediction is about each value of that field. |
| `measure` | The id of a measure, `ms` for the time, or `pack.coverage` for the coverage of the run. |
| `cell` | Only for `pack.coverage`: `{ "containerShape": "circle" }` uses the coverage of one container shape. |
| `expected`, `op` | The expected value and the comparison. Without `op`, a measure where lower is better gets `<=`, and the others get `>=`. |
| `reason` | The reason for the prediction. |
| `result` | The result of the run that tested the prediction: `run`, `date`, `commit`, `measured`, `records`, `missed` and `met`. A script writes it after the run. |

The script that writes the field `result` is in [The result of a prediction](#the-result-of-a-prediction).

Without `input`, the summary compares the median of the measure over the records with the expected value.

The measure `pack.coverage` does not come from the records. It comes from the field `coverage` of `run.json`. Its default `op` is `>=`. Without `strategy`, the prediction adds the counts of all the strategies.

```json
{ "schema": "layout-prediction/1", "id": "p-2026-10-28-circle", "strategy": "skyline", "measure": "pack.coverage", "cell": { "containerShape": "circle" }, "expected": 1, "reason": "The container layer packs each circle container." }
```

### The result of a prediction

`bench/prediction-result.ts` reads the folder of a finished run, and writes the field `result` on each line of the prediction. It does not change another line.

```sh
node bench/prediction-result.ts <run folder> --run <id> --date YYYY-MM-DD [--id <prediction>] [--predictions <file>] [--replace]
node bench/prediction-result.ts --served <strategy file> --id <prediction> [--predictions <file>] [--replace]
```

- The folder is the artifact `bench-<corpus>` of the run, with `run.json` and `records.jsonl`.
- With `--served`, the source is the file `strategies-<corpus>.json` of the branch `site-data`. It names its run, its date and its commit, and it stays after the artifact expires.
- A strategy file holds counts and no records. Thus it tests only `pack.coverage` of one strategy over all the inputs, and the command needs `--id`.
- The count of the inputs comes from `bench/corpora/`, because the count in the file leaves out an input on which the baseline had an error.
- For the folder of a run, the default of `--id` is the prediction that the run names. A weekly run can also test another prediction of the same corpus. Then give its id.
- `met` comes from the comparison of the summary (`checkPrediction`).
- `records` is the count of the pairs that gave the value, and `missed` is the count of the pairs without one. The value does not hold a missed pair.
- A prediction with no `set` gets a result only from a run that names it.
- An id can be on many lines, one for each measure or strategy. Each line gets its own result, or no line gets one.
- The script stops when the run packed another corpus, or when the run has no value of the measure. Then it writes nothing.
- A line that has the result of another run stays as it is. With `--replace`, the script writes the new result.

## The artifacts

Each job of the matrix keeps the artifact `bench-<corpus>-<strategy>`. The job `merge` keeps the artifact `bench-<corpus>`. Each artifact has these files:

| File | Content |
|---|---|
| `records.jsonl` | One `layout-record/1` line for each pair of the job: a measured record or a skipped record. The lines keep the order of the strategies, and then the order of the inputs. |
| `run.json` | The facts of the run: the corpus, the prediction, the commit, the counts of runs, the computer, the skipped pairs, the errors, the coverage and the screen guards. |
| `corpus.json` | The manifest of the corpus, with the id, the hash and the cell of each input. |
| `summary.md` | The summary. The page of the run on GitHub also shows it. |

### The fields of a record

A record has each field of `layout-record/1` in `docs/FORMAT.md`. These values are specific to the packer:

- `stage` and `step` are `pack`.
- `options` holds the defaults of the strategy, with the options of the entry over them. An entry of the registry has only the defaults.
- `nodes` counts the boxes and the obstacles of the input, as the twin document of `highways` does.
- `commit` holds the first 7 characters of the commit.
- `measures` holds the measures of `measure`. The value `pack.search.ms` is the median of the timed runs.
- `measures` also holds the move count of the strategy, for example `move.stack`, and `pack.outsideExact`.
- `measures` also holds the bound measures `pack.bound`, `pack.bound.kind` and `pack.gap`, when the cell has a bound.

A record also has these optional fields of `docs/FORMAT.md`:

| Field | Content |
|---|---|
| `msRuns` | The time of each timed run, in milliseconds. Their median is `ms`. |
| `outputHash` | The first 16 hex characters of the SHA-256 of the placements, sorted by id and rounded to 3 decimals. The value -0 becomes 0. Thus the same hash tells the same placements to 3 decimals, not exactly the same placements. |
| `env` | The computer: the version of Node.js, the operating system, the processor and the name of the runner. |
| `skipped` | The reason when the runner did not pack the pair, for example `unsupported mode: offline`. Only a skipped record has it. |

### The declared properties

A corpus file can have the claim `claims.declared`: the count of its inputs for each declared property. `bench/claims.ts` gives the ids. `checkDeclared` of `layout-contract` checks the claim.

| Id | The input declares it when |
|---|---|
| `order` | the cell `order` is `soft` or `hard`. An item has a `rank`. |
| `aspect` | the container has `aspect` |
| `free-size` | the cell `containerSize` is not `fixed` |
| `shaped` | the container has a shape that is not a rectangle |
| `margin` | an item has a margin above 0. Only a claim of a corpus with margins has this id. |
| `gap` | the input has a gap above 0. Only a claim of a corpus with gaps has this id. |

- The claim has `minCount`, the list `thin` and `counts`. Each id is in `counts`, with the count of the generated inputs.
- An id with a count below `minCount` is in `thin`. Thus a thin property is a known fact of the corpus, not a surprise.
- A run makes the inputs and then examines the claim. A false claim stops the run before the first packing, with an error that names each problem.
- `run.json` keeps the counts in the field `declared`, and `summary.md` gives them in the table "Declared properties".
- The counts are facts of the corpus, not measures. `pack-screen-v1` has the thin properties `order` and `aspect`.

### The coverage

The field `coverage` of `run.json` tells which part of the corpus each strategy packed. A record has no field for it.

- For each strategy, `measured` counts the inputs with a measured record, and `inputs` counts all the inputs.
- The value `coverage` is `measured / inputs`, with 3 decimals.
- The field `shapes` has the same 3 values for each `containerShape` of the cells of `corpus.json`.
- The job `merge` adds the counts of the jobs. A `run.json` from before 0.2.1 has no coverage.

A skipped record is the record of a pair that the strategy does not support. It has `skipped`, and `measures` and `hard` are empty objects. Its `ms` is 0, and it has no `msRuns` and no `outputHash`. The medians, the tables and the predictions of the summary ignore the skipped records.

### The response record

The file `response.json` of the merged artifact is a record `response-records/1` of `@mark1russell7/rigor-statistics` (k143). The summary `packing-coverage/1` keeps only pooled errors. This record keeps each measured point, so the response explorer of a site can show the points, a fitted surface and its held-out error.

```bash
node bench/response.ts --records <file> --corpus <file> --out <file> [--run <id>] [--seeds <n>] [--folds 5] [--seed 1]
```

- Each record of a run is one point. `--seeds` keeps the first seeds of each spec. `bench.yml` keeps 2.
- The dimensions are the strategy and each param of the corpus with two levels or more. A number param is ordinal, and another param is categorical.
- The family is a dimension when a param is only in some families, or when two families have the same params. A param of some families has a condition on the family.
- A skipped record is a point with the reason `skipped`.
- The points of one spec are one group. Thus a fold holds out a whole spec, as the coverage does with `--by spec`.
- The fit is a ridge fit of degree 2 with the products of two dimensions. The time has a log scale, as in the coverage. Above the limit of terms, the fit has no products.
- Each fold keeps the prediction of each held-out point, so `heldOutErrorAt` gives the error of one strategy or one cell.

The page `explorer/` of the site reads `packages/site/data/response-coverage.json`. This command writes that file from `response.json`:

```bash
node bench/response.ts --site <response.json> --out packages/site/data/response-coverage.json
```

The file keeps each point, each model and the error of each fold. It leaves out the predictions of the folds, because they are 60 % of the gzip size and the page does not read them.
- A measure has the range of `MEASURE_SPECS` only when each value is in it. A record from before k118 can have a `pack.gap` above 1.
- A corpus with fewer than 3 specs gives no file.

### Each view of the record

The page `explorer/` draws each measure against each dimension for all strategies, with no choice. The code is in `packages/site/src/views-model.ts`. The lists come from the record, so a new measure or dimension gets its views with no change of the page.

`recordViews` gives the HTML of all the views from the text of the record, and `src/views.ts` puts it into the page. `src/record-views.test.ts` adds a measure and a dimension to a small record and finds each new chart.

- A dimension with an order gives one line for each strategy. A dimension with no order gives one mark for each strategy at each level.
- A measure with a log scale in its model gets the geometric mean.
- A win map names the strategy with the best mean at each pair of levels. A strategy without a value on each spec of the cell cannot win it.
- A win is clear when no other strategy beats the winner on a spec of the cell. The winner also beats each other strategy on one spec or more.
- The record has 2 specs for each pair of a class and a count. Thus a win there is a description of the record, not a test.
- A front shows each pair of measures over the means of the strategies.
- The rank uses tiers: the excess area, then the fill, then the time. The text of the page comes from the objective (`ruleText`), so a new tier changes the text too. The compare page ranks with the same function, `rankByObjective` of `@mark1russell7/layout-contract`.
- Each objective is a document of the format `layout-objective/1`. `src/objective-model.ts` has the presets, and `RECORD_OBJECTIVE` in `src/record-rank.ts` has the rank of the record.
- A tier compares losses from 0 to 1. A measure with a range has the same loss in each set. A measure with no range, for example a time, has a loss relative to the set.
- The fill of the compare page is `pack.shapeFill`. On circles, `pack.fill` reads the boxes and can pass 1, and the contract refuses a value out of its range.

The views stay in this repository (decision of 2026-12-24, k216). They do not move to `@mark1russell7/site-pages` yet, for these reasons:

- The front chart (`src/front.ts`) also draws the compare page. A move of the views alone makes a second copy of it.
- No page of another repository draws these views today. The shared part, the explorer of one or two dimensions, is in `site-pages` already.

The decision ends when a second site draws these views. Then `everyView`, `everyWinMap` and `everyFront` move to the entry `/explorer` of `site-pages`. They read their lists from the record and name no measure of this package. Only `RECORD_OBJECTIVE` names two, and it is the default of a parameter.

The regression tree of `bench/coverage.ts` stays the coverage model. The surface of this record is for a view, and the coverage share does not read it.

## The screen guards

Roadmap item k59 adds these guards to each run. Roadmap item k60 adds the ranking. The code is in `packages/packing/bench/screen.ts`. The guards come from the records, so the job `merge` makes them again from the records of all the jobs. A merge without records has no guards.

### The fields of the screen in `run.json`

| Field | Content |
|---|---|
| `fill` | For each strategy: `all` and `clean`, each with `records` and the `median` of `pack.fill`. The field `shapes` has the same values for each container shape. |
| `overflow` | For each strategy: `records`, `overflowing`, `share`, the `means` and the `medians` of the overflow measures and the sum `outsideExact`. The field `shapes` has the same values for each container shape. |
| `ranking` | For each container shape: `inputs`, `commonClean` with `inputs` and `share`, the flag `thin`, and the `entries` in the order of the ranking. |
| `outputGroups` | The output groups. Each group has its `strategies` and the count of its common `inputs`. |
| `cellGroups` | For each container shape: its `groups`, and its `pairs`, each with `a`, `b`, `inputs`, `equal` and `share`. |
| `activation` | For each strategy: `move`, `records`, `fired`, `count`, `label` and `reason`. The field `shapes` has the same values for each container shape. |
| `portfolio` | For `all` and each container shape: the split `heldOut`, the input counts, the `pool`, the `oracle`, `sets_from`, the `best` single entry, the `sets`, the composite `entries`, the `soleWins` and the `losers`. |

The container shape of an input comes from its cell in `corpus.json`. An input that is not in the manifest gets the shape `unknown`.

### Ranking

The ranking compares the strategies in each container shape in two steps. A strategy with no measured record in the shape is not ranked there.

1. Step 1 orders the entries by the median `pack.overflow.excessArea` of their measured records. Lower is better.
2. The entries within the minimum effect of the best entry make tie group 1. The minimum effect is 0.005, from `MEASURE_SPECS` and `compareMeasure` of the contract.
3. The other entries make tie groups 2, 3 and more, by the same rule. Each group starts at its best remaining entry.
4. Step 2 orders each tie group by the median `pack.fill` on the common clean inputs. Higher is better.
5. Neighbour entries of one tie group share a fill tie group when their fills are within the minimum effect of `pack.fill`.

The minimum effect of `pack.fill` is 0.005, from `MEASURE_SPECS` and `compareMeasure` of the contract. A fill tie group is a chain:

- Each entry of the chain is within 0.005 of the next entry. Thus the first and the last entry can be more than 0.005 apart.
- The order in a fill tie group is a tie. The fill does not separate these entries.
- An entry with no fill tie has no field `fillTie`. The summary shows `-` for it, and `tie <n>` for an entry of group `n`.

A common clean input of a shape has a measured record with `pack.overflow` 0 for each measured strategy of the shape. Thus the fill of step 2 is a paired comparison.

- `commonClean` gives the count of these inputs and their share of the inputs of the shape.
- A shape with a share below 0.3 is `thin`. Its fill rank uses few inputs, so it is weak.
- The members of a cell group have equal outputs. They are one entry, with the name of the group, for example `rows = shelf`. The first member gives the values.

Each entry has these fields:

| Field | Content |
|---|---|
| `name` | The strategy, or the members of the cell group with ` = ` between them. |
| `strategies` | The strategies of the entry. |
| `rank` | The rank in the shape, from 1. |
| `records` | The measured records of the entry in the shape. |
| `excessArea` | Step 1: the median `pack.overflow.excessArea`. |
| `tieGroup` | The tie group of step 1, from 1. |
| `fill` | Step 2: the median `pack.fill` on the common clean inputs. |
| `fillTie` | The fill tie group of step 2, from 1. Only an entry with a fill tie has it. |
| `diagnosticCleanFill` | A diagnostic: the median `pack.fill` of the records of the entry with no overflow. It is not paired. |

### Fill without overflow

A layout that leaves items out gets a high fill. Thus the field `clean` uses only the records with `pack.overflow` 0. The field `all` keeps the median of all the measured records, and the summary shows the two values with their counts. The summary ranks the strategies by `clean`.

Since k60, this rank is a diagnostic. Each strategy has its own clean records, thus two strategies do not compare on the same inputs. The section `Ranking` gives the paired rank.

### Overflow and the true outline

The table `Overflow` gives the mean of `pack.overflow`, `pack.overflow.rate`, `pack.overflow.area`, `pack.overflow.forced`, `pack.overflow.excess`, `pack.overflow.forcedArea` and `pack.overflow.excessArea`. It also gives the median of the last two. `docs/MEASURES.md` tells each one.

The count bound `pack.overflow.forced` is weak on mixed sizes. Thus judge a strategy by `pack.overflow.excessArea`, the overflow area above its bound.

The measure `pack.outsideExact` counts the boxes out of the true outline of the container. It is `in-container` of `checkHard` with `exactContainer` set to `true`. For a circle, an ellipse or a polygon, this test uses the shape, not only its bounding box. Lower is better, and the floor is 0. The smoke check fails when it is above 0.

Some code checks its own output with the bounding box only (k163). The test `src/true-outline.test.ts` holds the read of each one:

| Code | Read on shaped containers |
|---|---|
| `force`, `relax` | They support a rectangle container only. |
| `packSideAnchors` | It refuses a shaped container. |
| `overlap-min` | It supports only a free side and no circle item. The true outline adds no test there. 240 packs gave 0 boxes out of the outline. |
| The locked items of the generators | No generator locks an item in a shaped container. |

### Distinct outputs

The runner compares the strategies by `outputHash`. The hash uses the placements rounded to 3 decimals, thus two equal hashes tell the same placements to 3 decimals.

- Two strategies are equal on a set of inputs when they have 1 common measured input or more, and the same hash on each one.
- An output group is a set of 2 strategies or more that are equal on each common input of the run.
- A cell group is the same, but only on the inputs of one container shape.
- A pair gives `inputs`, the common inputs of the 2 strategies, and `equal`, the inputs with the same hash. The value `share` is `equal / inputs`.

Each strategy goes into the first group where it is equal to each member. A strategy that is equal to no other strategy is in no group.

### Activation

Each strategy counts its characteristic move, and its trace holds the count. The count does not change a placement.

| Strategy | Move | The move |
|---|---|---|
| `rows` | `move.gapFill` | The gap fill of a row places a box: under a shorter neighbor, or at the break of the row. |
| `shelf` | `move.stack` | A box goes on an open shelf that a taller box made. |
| `shelf-next` | `move.stack` | A box goes into the strip above a shorter box of a shelf. |
| `shelf-first`, `shelf-first-input` | `move.firstFit` | A box goes on a shelf that is not the open shelf: the last shelf that the packing opened. |
| `shelf-best` | `move.bestFit` | A box goes on a shelf that is not the first shelf where it fits, because that shelf has less height left over. |
| `skyline` | `move.lowerWindow` | The skyline puts a box in a lower window, not in the leftmost window where it fits. |
| `push` | `move.cascade` | A push cascade moves a box. |
| `maxrects-bssf` | `move.bssf` | The rule `bssf` puts a box in a place that the rule `bl` does not choose. |
| `maxrects-blsf` | `move.blsf` | The rule `blsf` puts a box in a place that the rule `bl` does not choose. |
| `maxrects-baf` | `move.baf` | The rule `baf` puts a box in a place that the rule `bl` does not choose. |
| `maxrects-bl` | `move.split` | A box cuts 2 free rectangles or more. |
| `maxrects-cp` | `move.cp` | The rule `cp` puts a box in a place that the rule `bl` does not choose. |
| `skyline-mw` | `move.minWaste` | The rule `mw` puts a box in a place that the rule `bl` does not choose. |
| `skyline-bl-waste` | `move.wasteFill` | The waste map puts a box in a free rectangle below the skyline. |
| `skyline-mw-waste` | `move.wasteFill` | The waste map puts a box in a free rectangle below the skyline. |
| `guillotine-baf-sas` | `move.freeChoice` | The choice rule puts a box in a free rectangle that is not the first free rectangle where it fits. |
| `guillotine-bssf-sas-merge` | `move.merge` | The merge joins two free rectangles with a common full edge into one. |

The trace of each `maxrects` entry also has `move.split`. The activation reads only the move of the entry.

A strategy is `exercised` when its count is above 0 on 1 input or more. Else it is `not-exercised`, and `reason` tells why. The activation also has one cell for each container shape.

A variant also gets `base` and `differs` when the run has the records of its base. `differs` counts the common inputs where the `outputHash` of the variant is not the hash of the base. A variant is `exercised` when its count is above 0, or when `differs` is above 0. This is the rule of PROMOTION. A job of the matrix has only its own entry, thus only the merged run gives `differs`.

A variant that is equal to another entry on each common input is in one output group with it. Such a group is valid. It tells that the option has no effect on those inputs.

The strategies `rows` and `shelf` pack a container that is not a rectangle with the same packer. That packer does not make their moves. Thus they are `not-exercised` on such a shape, and their outputs on it are often in one cell group.

### Portfolio

Roadmap item k20 adds the portfolio report. The code is in `packages/packing/bench/portfolio.ts`. The report reads the records. It does not start a packer again.

The pick rule is `selectBest` of the contract, with the levels `PORTFOLIO_LEVELS` of the package. `packPortfolio` uses the same levels.

| Level | Value | Better | Minimum effect |
|---|---|---|---|
| `hard` | The hard breaks with `exactContainer`: the sum of `hard`, with `pack.outsideExact` in place of `in-container` | lower | 0 |
| `pack.overflow.excessArea` | The overflow area above its bound | lower | 0.005 |
| `pack.fill` | The fill of the hull | higher | 0.005 |

At each level, `selectBest` keeps each candidate that ties the best value. Then the first candidate that is left wins. A tie is not a chain: with the values 0, 0.004 and 0.008 and the minimum effect 0.005, the filter keeps 0 and 0.004 only.

The report has one cell for all the shapes (`all`) and one cell for each container shape. Each cell has these parts:

- The oracle: the best single entry of each input by `selectBest` over all the single entries. Each tie goes to the first entry of the run.
- A set wins an input when its own winner is in the last kept list of the oracle.
- The main measure is the mean regret against the oracle. The excess area regret is the `pack.overflow.excessArea` of the winner less that of the oracle.
- The fill regret is the fill of the oracle less the fill of the winner. A set with no record on an input counts the fill 0 and the excess area 1.
- The time of a set is the sum of the `ms` of its members. The keep rate is the win share divided by the mean time of an input.
- The report chooses each set on the seeds other than the held-out seed (3 by default). It scores each set on the held-out seed.
- The choice adds one entry at a time. At each step, `selectBest` on `CHOICE_LEVELS` picks the set, with a tie to the first entry of the run.
- `CHOICE_LEVELS` are the mean hard regret, the mean excess area regret and the mean fill regret, each with the minimum effect of its measure. Then the win share, then the mean time.
- A sole win is an input of any seed where exactly one entry is in the last kept list of the oracle.
- A loser is an entry with no sole win. The report gives the losers, and they stay in the pool.

Each set also has a score at each limit: `default`, 50 ms, 200 ms and 1000 ms. A limit score is the win share, the excess area regret and the fill regret.

- The limit `default` runs the first `defaultMembers` members. The default count is the largest prefix with a median summed time of `PORTFOLIO_FRAME_MS` (50 ms) or less.
- A time limit uses the prefix rule of the contract: the first member always runs. A later member runs only while the summed time is under the limit.
- The limit scores read the `ms` of the member records. They do not start a packer again.

The composite entries `portfolio-k2` and `portfolio-k3` get rows of their own. Each row reads the records of the entry.

- A composite entry wins an input when it stays in the last kept list of `selectBest` over the single entries and itself.
- Its regrets are against the oracle of the single entries. Thus a regret below 0 is possible.
- Its limit scores use the members of each input, from `portfolioMembers`, and the member records.

The corpus `smoke-v1` has the seeds 1 and 2 only. Thus its sets have no held-out score, and the summary shows `-`.

### The per-cell portfolio

`packages/packing/bench/choose-sets.ts` writes the table `src/portfolio-sets.ts` from the records of one run. It does not start a packer.

```sh
node bench/choose-sets.ts <folder> --run <id>
```

- The folder holds `records.jsonl`, `corpus.json` and `run.json` of the run. `gh run download <id> -n bench-<corpus>` gives them.
- The table of 0.2.7 comes from the run 40652567756 of `pack-screen-v1`, commit `f6a489b`. The choice uses all its 1305 inputs.
- The cell of an input is `portfolioCell`: the container shape, the band of the count and the band of the size spread. `docs/PACKER.md` tells the bands.
- Each cell, each container shape and the group `all` get greedy sets of 1, 2 and 3 members, with the rule of the report.
- A cell with fewer than 12 inputs (`THIN_INPUTS`) is thin. It has no sets, and it uses the sets of its shape.
- Each group also gets the median summed time of each prefix of its set of 3, and its `defaultMembers`.
- The corpus `pack-holdout-v1` tests the table on new seeds. Its split is `all`.

## The win test

`packages/packing/bench/promote.ts` applies the win test of the promotion rule (`docs/PROMOTION.md`) to the records of one run. It compares a candidate with the current default on the same inputs. It does not start a packer.

```sh
node bench/promote.ts <folder> --candidate maxrects-bl --default rows --win pack.fill --times <folder> --out <folder>
```

- The first folder holds `records.jsonl` and `corpus.json` of a run. `gh run download <id> -n bench-<corpus>` gives them.
- `--win` names the win measures, with commas. The default is `pack.fill`.
- `--times <folder>` gives the time source: a folder of records with the same strategy ids. The time test then reads only the `ms` of these records.
- `--time-floor-ms <n>` sets the time floor. The default is `TIME_FLOOR_MS`, 5 ms: `timeFloorMs` of the shared rule. `--time-floor-ms 0` gives the rule without a floor.
- `--guards v1|v2` sets the guard set. The default is `v2`. [The guard sets](#the-guard-sets) tells the two sets.
- `--compare-guards` adds the verdict of each guard set on the same records. `promotion.md` then shows the `v1` and `v2` verdicts side by side.
- The tool writes `promotion.json` and `promotion.md` in the `--out` folder. A verdict `fail` is not an error of the process.

The shared rule says: CI times the candidate and the default on the same machine, in alternation. The jobs of `bench.yml` cannot do this, because each strategy has its own runner.

The workflow `Promotion` (`.github/workflows/promotion.yml`) has two jobs:

1. The job `time` packs the corpus with the candidate and the default on one runner, with `--interleave`, `--repeats 5` and `--warmup 1`. It keeps the artifact `promotion-time-<candidate>`.
2. The job `promotion` downloads the records of a bench run and the time records. It starts the tool with `--times`, `--guards` and `--compare-guards`.

```sh
gh workflow run promotion.yml -f run=<id> -f corpus=pack-holdout-v1 -f candidate=maxrects-bl -f repeats=5
```

- The input `guards` sets the guard set of the verdict. The default is `v2`.
- The input `times_run` is the run id of an earlier run of `promotion.yml`. Then the job `time` does not pack. The job `promotion` downloads the artifact `promotion-time-<candidate>` of that run, and it uses these time records.
- To score the records again with new guards and the same times, give `times_run`. The candidate must be the candidate of that run.

```sh
gh workflow run promotion.yml -f run=<id> -f corpus=pack-holdout-v1 -f candidate=maxrects-bl -f times_run=<promotion run id>
```

The workflow keeps the artifact `promotion-<candidate>`, and the page of its run shows `promotion.md`. A pull request starts the job `time` on the small corpus `smoke-v1`, and the guards on the records of run 40662373078.

### The guard sets

A guard of a property applies only to the inputs that declare the property. `GUARD_DECLARATIONS` of `bench/promote.ts` names, for each guard, the input field that declares its property. `docs/PROMOTION.md` ("The parts of packing") gives the table.

| Guard | `v1` | `v2` |
|---|---|---|
| `pack.fill` | each input | each input |
| `pack.area` | each input | each input with a free size. In a fixed cell, only the inputs where both records have the same `pack.overflow`. |
| `pack.aspectError` | each input | the inputs with the cell `containerSize` `freeAspect`, the only cell where the container has `aspect` |
| `pack.order.inversions` | each input | the inputs with the cell `order` `soft` or `hard` |
| `pack.overflow` | the fixed cells | the fixed cells |
| `pack.stability.*` | the change pairs | the change pairs |

- The records and `corpus.json` do not hold the container of an input. Thus the tool reads the cell of each input in `corpus.json`.
- A guard without a declaration fails when no input has its measure. A guard with a declaration is left out when no input declares its property.
- The hard rules, the gain test and the time test apply to each input in both sets.
- `v1` gives the verdict of the tool before the declared guards. A test keeps this verdict on the fixture `bench/fixtures/promote-guards-v1.json`.
- `promotion.json` and `promotion.md` name the guard set (`guardSet`). For each guard, they give the covered inputs and the left-out inputs with the reason (`coverage`).
- With `--compare-guards`, `promotion.json` has the verdict of each set in `compare`. A rescore reports the `v1` and `v2` verdicts together.
- With `--compare-guards`, `promotion.json` also has the view `views.orderNotRequired`: the verdict of `v2` without `pack.order.inversions` on each input.
- The view is exploratory, and it decides nothing. Its field `decides` is `false`, and `promotion.md` labels it. It is a report, not a caller profile of `docs/PROMOTION.md`.

### Read the verdict

The first table of `promotion.md` has one row for each test, with its value, its limit and its result. A ratio above 1 is worse.

| Test | Rule |
|---|---|
| hard rules | No input has a hard count of the candidate above that of the default. Each record of the candidate is deterministic. |
| median | For each guard, the median of the paired ratios is at most 1.02. |
| tail share | For each guard, at most 10% of the inputs have a ratio above 1.1. |
| gain median | The median ratio of a win measure is at most 0.95. |
| gain sign test p | The one-sided sign test of the better and the worse inputs gives a p-value below 0.05. The ties do not count. |
| gain bootstrap high | The upper end of the 95% interval of the bootstrap of the median ratio is below 1. |
| time median | The median time ratio is at most 1.5. |
| time quantile 0.95 | The quantile 0.95 of the time ratios is at most 2. |

- The guards are `pack.area`, `pack.fill`, `pack.aspectError` and `pack.order.inversions`. `pack.overflow` is a guard on the inputs with a fixed container. [The guard sets](#the-guard-sets) tells the inputs of each guard.
- The table "The guard coverage" gives the covered inputs of each guard, and the left-out inputs with the reason.
- The stability measures are guards only when the records have change pairs.
- The floor rule applies when the default is at the floor of a measure. The table "The floor rule" counts these inputs. `promotion.json` names them.
- The classification uses `compareMeasure` of the contract. A change of the minimum effect or less is a tie.
- The time of an input is the field `ms` of the record: the median time of the timed passes of the whole pack. `pack.search.ms` counts only the width search, and it is 0 for most entries.
- With `--times`, the time test uses the inputs of the time records with a measured record of each strategy. The other tests use the first folder.
- The time ratio of an input is `t / max(b, timeFloorMs / timeRatio)`, with the candidate time `t` and the default time `b`. The floor is 5 ms, so the least denominator is 3.33 ms.
- The tool leaves out each input without a measured record of each strategy, and it counts these inputs.
- The confirmation count compares the inputs with `confirmInputs`, 200. It does not change the verdict.

The table of the container shapes gives the same tests for each shape. It is information for a rule of the selector, and it does not change the verdict.

`promotion.md` and `promotion.json` (`timeSource`) name the time source and the CPU models of its records, from the field `env` of each record. When the candidate and the default have different CPU models, `promotion.md` shows a warning. The records of `bench.yml` alone give this warning, because each strategy has its own runner.

## A CPU profile

The workflow `Profile` (`.github/workflows/profile.yml`) finds the functions that use the time of a strategy on its slowest inputs. Start it with the GitHub CLI:

```sh
gh workflow run profile.yml -f corpus=pack-screen-v1 -f strategy=maxrects-bl -f times_run=40683546461 -f slowest=20
```

| Input | Default | What it sets |
|---|---|---|
| `corpus` | `pack-screen-v1` | The corpus of the time records. The job packs its inputs again. |
| `strategy` | `maxrects-bl` | The entry to profile. |
| `times_run` | `40683546461` | The id of a `promotion.yml` run. Its artifact `promotion-time-<strategy>` gives the time records. |
| `slowest` | `20` | The count of the inputs with the highest time ratio against `rows`. |
| `rank` | `ratio` | The order of the slowest inputs: `ratio` against `rows`, or `ms`, the time of the strategy. Use `ms` when `rows` is as slow as the strategy. |

The job starts `bench/profile.ts`:

1. It picks the inputs with the highest time ratio `t / max(b, 5 / 1.5)` from the time records.
2. It times the strategy and `rows` on each input without the profiler, in alternation.
3. It packs each input 3 times with the strategy under the V8 CPU profiler.
4. It does steps 2 and 3 again with the flags `--no-turbo-inlining` and `--no-maglev-inlining` of V8.

V8 gives the samples of an inlined function to its caller. The second profile keeps the samples of each function apart, but its times are longer.

The artifact `profile-<strategy>` has `profile.cpuprofile`, `profile.md` and `profile.json`, and the folder `no-inlining` has the files of the second profile. Open `profile.cpuprofile` in the Performance panel of Chrome DevTools. `profile.md` is also in the job summary. It has these tables:

- The times of the strategy and `rows` on each input, with their medians. A small time of `rows` gives a high ratio.
- The top 25 functions by self time. The rows `(garbage collector)`, `(program)` and `(idle)` stay in this table. The head gives the share of the garbage collector.
- The top 25 functions by total time, the self time of each file, and the top 25 source lines by samples.

A run on a local computer gives no valid times. Use it only to examine the script on a small corpus:

```sh
node bench/profile.ts --corpus smoke-v1 --strategy maxrects-bl --inputs <id>,<id> --out bench-out/profile
```

## A predicate dump

The command `predicates` writes the near-degenerate inputs of the float predicates of the packer as JSON lines. Item A13 of the role `algebra` uses them to rank exact predicates.

```sh
node bench/main.ts predicates --corpus smoke-v1 --strategies all --out bench-out/predicates
```

The workflow `Predicates` (`.github/workflows/predicates.yml`) dumps a full corpus in CI, with one job for each entry. Its default corpus is `pack-select-v2`. The artifact `predicates-<corpus>` has `predicates.jsonl` and `summary.json`.

A slow entry needs shards. `ruin-recreate-skyline-k64` on `pack-select-v2` needs more than the 240 minutes of one job. So it has 8 shards by default (`SLOW_DUMP_SHARDS` of `bench/predicates.ts`).

- The option `--shard <index>/<count>` packs each `count`-th input, from the index of the shard. The file `run.json` records the shard.
- The corpus goes from small to large inputs, so each shard gets inputs of all sizes. Before, a shard was one block, and the last block had most of the work.
- The input `shards` of the workflow (1 to 32) gives each entry that count of jobs. An empty input gives each entry its own default.
- One dump can have 256 jobs at most, the matrix limit of GitHub Actions. The command `predicates-cells` refuses more jobs.
- The job `merge` joins the parts with `predicates-join`, in the order of a dump without shards. Thus the joined file is byte-equal to one dump.
- A missing part fails the job and names the part. The joined file keeps the other entries.
- The job `merge` fails when a part is missing, and it keeps the artifact.

The command packs each input one time with each entry, and then examines the output with `checkHard`. The probe of `src/probe.ts` sees these predicates in the pack and in the check:

| `fn` | Where | The inputs of a line |
|---|---|---|
| `overlap` | `checkHard`, each pair of boxes | `a`, `b` as `{l,t,r,b}`, `tolerance`, and `gap` for a pair of `pairGaps` |
| `container` | `checkHard`, each box | `box`, `x`, `y`, `w`, `h`, `inset`, `tolerance`, `fixedW`, `fixedH` |
| `edgeRange` | `src/space.ts`, each edge of a polygon and each strip | `ax`, `ay`, `bx`, `by`, `y0`, `y1` |
| `xAt` | `src/space.ts`, in `edgeRange` | `ax`, `ay`, `bx`, `by`, `y` |
| `samePlacements` | `src/layout-input.ts`, the portfolio of k130 | `a`, `b`: the first pair of placements that are different but near |

A box has its edges as the predicate reads them. A width `w = r - l` is a rounded value, so the line does not give it.

A value is near when its size is at most `1e-9` times the largest size of the inputs of the predicate. These values count:

- `overlap`: the margin `min(right) - max(left)` of each axis (`x:zero`, `y:zero`), and the margin minus the tolerance (`x:tolerance`, `y:tolerance`).
- `container`: the box edge minus the inner side (`<side>:zero`), and the box edge minus the side moved out by the tolerance (`<side>:tolerance`). Only a fixed side counts.
- `edgeRange`: the ends of the segment against the sides of the strip (`low`, `high`), and two near but different ends (`flat`).
- `xAt`: a `y` near an end but not at it (`end`).

A value of exactly 0 gets the suffix `:touch`. Its float sign is exact, so an input with only touch values gets no line. The case line counts it in `touch`.

Each near line is `{"case","fn",...the inputs,"near","floatAnswer","times"}`. The case is `<entry>/<input id>`. `times` counts the same line in the case. After the near lines of a case, one case line gives `{"case","totalPairs","totals","near","touch","lines"}`. `totalPairs` is the count of the pairs of `overlap`.

`JSON.stringify` writes each number exactly, but it writes `-0` as `0` and an infinite size as `null`. The probe does not change an answer, and the other commands do not set it. Thus their outputs stay byte-equal.

## The raster no-fit

The workflow `Raster no-fit` (`.github/workflows/raster-nofit.yml`) measures `packRasterNofit` (roadmap item k92). It has `workflow_dispatch` only. Its artifact `raster-nofit` has `raster-nofit.json` and `summary.jsonl`.

```sh
node bench/raster-nofit.ts --out out.json --instances <dir> --seeds 30 --trials 64 --instance-trials 1024
```

- The family `raster-k92` is made up: 30 items of stars, boxes and circles for each seed. Its cells are 1/8, 1/16 and 1/32 of the mean box side.
- `medianGainOfFinest` is the median over the seeds of `density(finest) / density(cell) - 1`. It is the density cost of that cell, with the same trials.
- The job fetches 12 instance files at a pinned commit of `JeroenGar/sparrow` (MIT). Their origin is `ESICUP/datasets` (CC0). This repository does not hold them.
- `--instances` reads each `.json` file of the folder, so keep `--out` in a different folder.
- Each instance has cells of 1/40, 1/80 and 1/160 of the strip width.
- Each row has its `published` values and the label `turns`. Only a row with `same` compares the same problem. `docs/PACKER.md` tells the limits.
- `crossings` is a float audit that does not read a grid. Each row must have 0. It looks for an edge crossing or a probe point inside the other shape.
- The density does not depend on the machine. `ms` does, so read it only from a CI run.

The family gives these densities with 30 seeds, 30 items and 64 trials. No row has a crossing or an overflow.

| Cell, as a part of the mean box side | Median density | Mean density | Area of the shapes over the area of their cells | Median gain of the finest cell |
| --- | --- | --- | --- | --- |
| 1/8 | 67.11 % | 67.29 % | 0.798 | 11.92 % |
| 1/16 | 71.97 % | 71.91 % | 0.888 | 4.42 % |
| 1/32 | 75.15 % | 75.11 % | 0.940 | 0 |

- A coarse cell costs density, because each shape blocks each cell that it touches.
- The rows of the 12 instances come only from the workflow, because it fetches the files.

## The gap to an exact nest

`bench/exact-nest.ts` compares the shape packs with the proved optimum of `exactNest` (roadmap item k104, `docs/PACKER.md`, "The exact nest").

```sh
node bench/exact-nest.ts --sizes 4,6,8 --seeds 20 --columns 16
```

- Each input is a made-up strip of triangles, trapezoids, L shapes and darts. Each item is turnable with a chance of one half.
- The gap is `height / optimum - 1`, as the mean over the inputs with a proved optimum. The range is the bootstrap interval of 95 %.
- `raster-nofit` uses the same dots as the exact search, so its gap is the cost of its cells and of its order search.
- The other packs can use places between the dots. Thus `phi-nlp` goes under the optimum on the dots for 13 of 20 inputs.
- The report has no time, so it is the same on each computer. `bench/exact-nest.test.ts` fails when `raster-nofit` goes under the optimum on its dots.

| Polygons | Pack | Mean gap to the optimum on the dots | At or under the optimum |
| --- | --- | --- | --- |
| 4 | `bbox` | 38.4 % (28.0 % to 49.8 %) | 1 of 20 |
| 4 | `near-rects` | 27.6 % (20.9 % to 34.6 %) | 1 of 20 |
| 4 | `raster-nofit` | 14.6 % (9.9 % to 20.4 %) | 1 of 20 |
| 4 | `phi-nlp` | -2.9 % (-5.8 % to 0.2 %) | 13 of 20 |
| 6 | `bbox` | 45.7 % (38.0 % to 54.1 %) | 0 of 20 |
| 6 | `near-rects` | 31.3 % (25.5 % to 37.0 %) | 0 of 20 |
| 6 | `raster-nofit` | 18.7 % (16.6 % to 21.2 %) | 0 of 20 |
| 6 | `phi-nlp` | -2.8 % (-6.4 % to 0.7 %) | 13 of 20 |
| 8 | `bbox` | 45.5 % (40.4 % to 51.3 %) | 0 of 19 |
| 8 | `near-rects` | 36.1 % (30.2 % to 41.4 %) | 0 of 19 |
| 8 | `raster-nofit` | 25.9 % (23.3 % to 28.4 %) | 0 of 19 |
| 8 | `phi-nlp` | 3.3 % (0.2 % to 6.4 %) | 7 of 19 |

| Polygons | Proved inputs | Median nodes | Most nodes |
| --- | --- | --- | --- |
| 4 | 20 of 20 | 328 | 2494 |
| 6 | 20 of 20 | 5922 | 18187 |
| 8 | 19 of 20 | 25436 | 200000 |

## The nesting sets

`bench/nesting-sets.ts` imports the published nesting sets of ESICUP (CC0): polygon pieces in a strip of a fixed width. The reference is the table of Sparrow in `docs/research/SURVEY.md`.

```sh
node bench/nesting-sets.ts --in <dir with the set files> --out <dir>
```

- The workflow `Raster no-fit` fetches 12 of the 13 sets at a pinned commit and starts the program. This repository does not hold the files.
- `inputs/` has one `layout-input/1` file for each set. `manifest.json` has the SHA-256 of each source file and the names of the missing sets.
- `report.md` has the density of `bbox`, `near-rects` and `raster-nofit`, next to the mean and the best density of Sparrow.
- The packer has only the turn of 90 degrees. A set with other turns has the label `fewer`. Its row has no value in the column `Below the mean`.
- The program refuses a file with an open ring, a ring with no area or a shape with holes. It exits with 1 when two pieces of a layout overlap.
- No input file has the table in `known`. A best density of a search is not an optimum and not a bound.

## A paired time test

Two bench runs often go on two runners with different CPUs, and their times do not compare. The workflow `Paired` (`.github/workflows/paired.yml`) times two refs of the repository in one job. Start it with the GitHub CLI:

```sh
gh workflow run paired.yml -f arm_a=v0.2.16 -f arm_b=<branch> -f corpus=pack-select-v2 -f strategy=rows -f prediction=<id>
```

| Input | Default | What it sets |
|---|---|---|
| `arm_a` | | The ref of the arm A, the base: a tag, a branch or a commit. |
| `arm_b` | | The ref of the arm B, the change. |
| `corpus` | `pack-select-v2` | The corpus. The tool of the default branch makes its inputs. |
| `strategy` | `rows` | The strategy that both arms pack with. |
| `prediction` | | The id of the prediction of the run. |
| `repeats` | `5` | The timed passes of each arm on each input. |

The job starts `bench/paired.ts`. The script loads `packWith` of both arms in one process. For each input, it packs once with each arm and does 2 warm-up passes of each arm. Then it does the timed passes in the order ABBA. The ratio is the median time of B divided by the median time of A.

The artifact `paired-<corpus>-<strategy>` has `records.jsonl`, `summary.json` and `summary.md`. Each record has the two times, the ratio and the placement hash of each arm. The summary gives the median ratio of the free-size rect inputs with 100 items and of the other inputs. It also gives the median ratio of each class of the other inputs.

## A paired time test of strategies

The workflow `Bench` packs each strategy in its own job, often on a different CPU. Thus a time ratio of two strategies from `Bench` compares runners. A claim from such a ratio is void (k127).

The workflow `Paired time` (`.github/workflows/paired-time.yml`) times two or more strategies in one job. Start it with the GitHub CLI:

```sh
gh workflow run paired-time.yml -f arms=select-rows-bl,portfolio-fill-rows-bl -f corpus=pack-classes-v1 -f prediction=<id>
```

| Input | Default | What it sets |
|---|---|---|
| `arms` | | The ids of the strategies, with commas. The first one is the base. |
| `corpus` | `pack-classes-v1` | The corpus. |
| `prediction` | | The id of the prediction of the run. |
| `mode` | `fresh` | `fresh`: a new process for each arm, each input and each round. `process`: one process. |
| `repeats` | `5` | The timed rounds of each arm on each input. |
| `warmup` | `2` | Mode `fresh`: the untimed passes of each child before its timed passes. Mode `process`: the untimed batches of each arm before its timed batch. |
| `passes` | `1` | Mode `fresh` only: the timed passes of each child. The time of the child is their median. |
| `events` | `false` | Mode `fresh` with 2 passes or more: each child counts its GC events and its deopts (k130). |
| `aa` | `true` | The A/A arm: a second copy of the base, for the noise floor. |
| `only` | empty | The test uses only the inputs with this text in their id, for example `.fixed.`. |
| `gate` | empty | The name of a time gate in `bench/gates/`, for example `k66-time`. The job fails when the gate fails. |
| `budget` | empty | The id of a candidate arm for the time budget of a promotion (k128). It needs `runs` 5 and mode `fresh`. |
| `runs` | `1` | The count of the same test, from 1 to 9. |
| `shards` | empty | The jobs of each run, from 1 to 32. At most 3 jobs work at one time. An empty value gives each job at most 8,000 children. |

The job starts `node bench/main.ts paired`. The helper `bench/paired-time.ts` writes the report of the shared interface `paired-time/4`. The harness is `@mark1russell7/rigor-bench` (R13). The two modes are:

- Mode `fresh` uses `freshRun` with the order `arms`. It starts a child `paired-child` for each arm, each input and each round.
- The child uses `timeArm`: it does the warm-up calls untimed, and times `passes` samples of one call. It writes their median time and its memory peak (`peakRss`).
- Mode `process` uses `timeArmRounds` for each input in one process. The base sets the count of calls of a batch, so that a batch takes 10 ms or more.

In both modes, the arms of the input at the index `i` turn by `i`. Then `armOrder` of rigor-bench gives the order of each round. Each odd round is the reverse of the round before it, and each even round turns the arms by one more place. After any count of rounds, the two orders of a pair differ by 1 or less. The turn by the input moves the first place of a round from arm to arm over the inputs.

The test uses only the inputs that each arm supports. The ratio of an input is the median time of the arm over the median time of the base. A group is a seed of the corpus.

The artifact `paired-time-<corpus>-<mode>-run<n>` of each run has `run.json`, `paired-time.json` and `paired-time.md`. For each arm, the report gives the median, p10 and p90 of the ratios. It also gives the median of each group, and the mean and SD of the groups. The noise floor is the median, p10 and p90 of the A/A ratios. The value `moved` of an arm is the share of its inputs with a ratio outside [p10, p90] of the A/A arm.

A claim gives the median, p10, p90 and `moved` of each arm, and the noise floor. A difference inside the noise floor is not a result.

### The shards of a paired time test

A job that stops at its time limit gives no report. The run 41547217059 has 30,375 children, and 2 of its 5 jobs stopped at 120 minutes. So a large test has shards (`bench/paired-shards.ts`).

- `paired-cells` gives the jobs. A run gets the smallest count of shards with at most 8,000 children in a job. A child is one arm on one input in one round.
- `paired --shard <index>/<count>` packs each `count`-th input. All arms and all rounds of an input run in one job, so each ratio has one computer.
- `paired-join` puts the inputs back in their order, and calculates the ratios, the noise floor and the warm check again from all the inputs.
- The report names each CPU model in `env.cpu`. The field `shards` has the computer, the count of inputs and the time of each shard.
- When a shard gives no report, the job `join` fails. The field `missing` of `run.json` names each input with no result, and `paired-time.partial.json` has the results of the other shards.

The time gates of `time-gate.yml` run in one job, as their limits do. No shard changes them.

Schema `paired-time/4` is `paired-time/3` with the turn by the input (R13). Each input keeps the order of the arms of each round in `orders`. A pair reader reads the first arm of a pair from `orders`. A stored report of schema 3 has no turn, so a reader uses `armOrder` of its arms for it.

Schema `paired-time/3` is `paired-time/2` in the order of `armOrder` (k165). A pair reader refuses a report of schema 1 or 2, because it cannot read which arm of a pair started first. Only `bench/order-read.ts` reads schema 2, with the rotation of the old code. Schema `paired-time/2` is `paired-time/1` with three more fields (k130).

- `wallMs` is the time of all the rounds of the job.
- `passes` is the count of timed passes of each child of mode `fresh`.
- With 2 passes or more, each child also gives `warm`. It is the median of the last half of its passes over the median of the first half.
- The report gives `warm` for each arm and input. For each arm, it also gives the median, p10, p90 and `outside`. The value `outside` is the share of inputs with a warm value outside [p10, p90] of the A/A arm.
- A warm value outside the A/A band tells that the child did not reach a warm state. That input is not a result.
- `warmRule` gives the verdict of a report. An arm is warm when two conditions are true. Its `outside` is at most the `outside` of the A/A arm plus 0.1. Its warm median is in [0.97, 1.03].

The event count (`events`, k130) finds the cause of a warm value outside the A/A band.

- `eventProbe` of rigor-bench records the start of each GC event of the child. The V8 flag `--trace-deopt` writes each deopt to a file of the child.
- The child counts the events of the first half and of the last half of its timed passes. The reads of the file are outside the timed passes.
- The report gives `events` for each input and arm: `{"gc": [first, last], "deopt": [first, last]}`, the sums over the rounds.
- The observer and the trace add some work to the child. Thus a run with `events` is a diagnosis, not a time gate.

The warm rule is relative, because a fixed limit failed. The prediction of the first fresh run of k130 had the limit `outside` 0.2 or less. By construction, 20 % of the A/A ratios are outside their own p10 to p90. The warm value of a child has its own noise. Thus the A/A arm itself had 0.18 to 0.32, and the limit was below the noise floor.

An arm `wrap-<entry>` is the portfolio wrapper of `packPortfolio` around one entry, with a key that has no hard breaks, no levels and no hash. The ratio of `wrap-rows` over `rows` is the cost of the wrapper alone (k130).

### Absolute times

An absolute time of this repository is an in-order time, if no paired test is named with it. The records of `bench.yml`, the roadmap and the site have such times.

- One CI process packs the inputs in order, after a small warm-up. The time is the median of the timed runs of each input.
- An in-order time depends on the CPU and on the state of the process. Thus it is not a result for a comparison.
- A warm child of mode `fresh` (5000 untimed passes) gave 0.94 to 0.97 of the in-order time for `rows` and `maxrects-bl`, and 0.91 for the portfolio (EPYC 7763, run 41470082104).
- At 1000 untimed passes (run 41455264185), the same ratio was 1.11 to 1.24. Thus the warm-up changes the level, and only a paired ratio compares two strategies.

### A time gate

A time gate (`bench/time-gate.ts`, schema `packing-time-gate/3`) is a record in `bench/gates/`. It gives a limit on the paired ratio of one arm against its base, on one corpus and in one mode.

- Schema 3 (2026-11-03) takes its measures from `@mark1russell7/rigor-bench`. Each round of an input is one record of the pair (base, arm), with the arm that ran first.
- The ratio of an input is the `caseRatios` ratio: the median of the log ratios of its rounds. Each round cancels the drift of the runner. Schema 2 divided the median times.
- `sum-median` is the median over the inputs of the ratio of the arm to the sum of the times of the `members` in each round.
- A limit comes from 5 CI jobs of the same paired test or more. The record keeps the values, the jobs, the CPUs and the A/A facts of each job.
- The rule of the gate limits (2026-11-02): the limit is the worst value plus the spread (max - min). It is rounded up to 4 decimals, away from the data. A limit rounded down can fail a value of its own record. `runLimit` of rigor-bench gives the limit.
- No limit uses a fixed factor. Schema 1 had the old rule, the worst value times 1.1, and a fixed A/A tolerance.
- A measure that the item does not gate is a report, with the reason in the record.
- `node bench/main.ts paired-gate --gate <file> --dir <out>` applies the gate to a run. It writes `gate.json` and `gate.md`.
- `node bench/main.ts paired-gate-derive --gate <file> --dirs <out dirs> --runs <run ids>` writes the values of a record from its runs.
- The gate prints the line `Run facts:` in the job log and in the job summary. It has the CPU, the A/A facts and each value of the run, with 6 decimals.
- `--facts <file>` replaces `--dirs`. The file has the lines `Run facts:` of the runs, in the order of `--runs`. Thus a derivation needs no artifact.
- `time-gate.yml` makes one job of the paired test of each gate in its list, with the settings of the gate record. `ci.yml` uses it, so CI OK needs it.
- A pull request starts these jobs only when a file of the gates changed. The workflow names the files. A push or a release does not start them again.
- The gate refuses a report of another corpus, mode or base, and a report without the A/A arm. It also refuses records that break a rule of rigor-bench.
- The result has the time verdict of rigor-bench for the first check: `faster`, `slower`, `same` or `cannot decide`. It is a report.

The noise cap (2026-11-03) stops a pass on a noisy run.

- The A/A noise of a run is the half width on a log scale of its A/A band of kind `case` at the level 0.8. The level 0.8 holds 80 % of the A/A inputs, as the band p10 to p90 of schema 2.
- The field `noise` of the gate has the median A/A noise of the derivation runs, the quiet noise. The cap is 3 times the quiet noise, rounded up.
- The A/A noise grows with the spread and with a shift of the A/A ratios. Thus the cap also replaces the rule of schema 2 that the A/A band contains 1.
- The line `aa.noise` gives the noise of the run and the cap. A run above the cap gets the verdict `cannot-decide`, with the exit code 3.
- On `cannot-decide`, the job `retry` of `time-gate.yml` runs the gate one more time on a fresh runner. A second noisy run fails.
- The limit comes from the runs of the derivation, not from the run that the gate examines. A noisy run cannot make the limit wider.
- The derivation leaves out a run above the cap, because such a run cannot decide. The noise alone selects the run, not its value. The field `noisy` of the record names it.

The other rules of a gate:

- The gate refuses a run with another filter `only` than the gate. A gate without `only` takes only a run of all the inputs.
- With `warmup` or `passes`, the gate refuses a run of mode `fresh` with another count of passes.
- The field `steady` of the gate gives the arms of the warm rule. A check or a report with `steady: true` uses only the inputs with each of these arms warm. The line `steady.inputs` gives their count.
- The measure `sum-median` is the median of the time of the arm over the sum of the times of the `members` of the gate.

The gate `k66-time` replaces the time test of k66 for `select-rows-bl` on `pack-select-v2`. That time test divided by `max(b, 3.33 ms)`. The in-order time `b` of `rows` is 0.12 to 0.21 ms, so the ratio was an absolute time, and it passed or failed by the CPU. The new gate is the paired median of `select-rows-bl` / `rows` in mode `fresh`.

- Jobs 1, 3 and 5 of run 41547217059 and jobs 1 and 2 of run 41646832894 give 1.7905, 1.8192, 1.8277, 1.7531 and 1.7536. The limit is 1.827744 + 0.074615, rounded up to 1.9024.
- Jobs 2 and 4 of run 41547217059 stopped at the old job limit of 120 minutes, with no report. The second run replaced them.
- The A/A noise of the 5 jobs is 0.080 to 0.105. The quiet noise is 0.0898, so the cap is 0.2694.
- The q95 (11.3 to 13.0) is a report.
- One job of `k66-time` takes 91 to 105 minutes. That is more than the 60 minutes of `time-gate.yml`, so `k66-time` is not in its list. A dispatch of `paired-time.yml` with the input `gate` applies it.

The gate `k130-time` is the cost of the portfolio `portfolio-fill-rows-bl` against the sum of its members `rows` and `maxrects-bl`. It uses mode `fresh` on the `.fixed.` inputs of `pack-classes-v1`, with 5000 untimed passes and 200 timed passes.

- The gate measures all 250 inputs. The slow tail of the portfolio is what a user pays, so a change that makes the tail worse fails the gate.
- The limit comes from 6 runs of December 2026 in the mirrored order of the arms (51693516598 to 51722397285). They give 1.3370, 1.3105, 1.3483, 1.3616, 1.3147 and 1.3110.
- The limit is 1.361562 + 0.051106, rounded up to 1.4127. The limit in the old order of the arms was 1.4546, and the limit of schema 2 was 1.4624.
- The A/A noise of the 6 runs is 0.014 to 0.038. The quiet noise is 0.0210, so the cap is 0.0630. It was 0.0924.
- Run 51646832837 has the noise 0.0709, above that cap, so the derivation leaves it out. Its value is 1.3313, so the limit is the same with it.
- The 5 jobs of the old limit (run 41470082104) give 1.3132, 1.3765, 1.3709, 1.3813 and 1.3080.
- The portfolio arm fails the warm rule at 5000 untimed passes (`outside` 0.30 to 0.46). The steady inputs (101 to 151 of 250 per job of run 41470082104) give a second number, a report.
- On the steady inputs, the 5 old jobs give 1.2914 to 1.3777, and the 6 new runs give 1.2720 to 1.3514. The band that picks these inputs comes from the data of each run, so this number does not gate.
- On all the inputs, the portfolio costs 1.35 times the sum of its members (the mean of the 5 old jobs). The mean of the 6 new runs is 1.33.
- The 5 old jobs used the old order of the arms. Ten later runs (50290275764 to 50806516991) used the mirrored order of `armOrder` with the turn by the input.
- Those 10 runs give 1.3227 to 1.3904, and each one passes the limit 1.4127. Their A/A noise is 0.017 to 0.041. Their exact values are gone with their logs, so they are not in the derivation.
- The order effect of those 10 runs gave no lean. The 85 kept runs of the next section have one, and it is small.
- A job log expires. The file `bench/gates/k130-time.facts.txt` keeps the facts line of each run, with its run id. Add the line of each new run. With 5 lines, `paired-gate-derive --facts` makes the new record from this file.

### The order effect of the kept runs

The order effect is the log ratio of the arm to the base with the arm first, less the same ratio with the base first. `bench/order-read.ts` reads it from the reports of finished CI runs.

```sh
node bench/order-read.ts --gate bench/gates/k130-time.json --runs <folder> --keep bench/gates/k130-time.order.json
node bench/order-read.ts --write ../../docs/BENCH.md
```

The folder has one folder for each run, with the `paired-time.json` and the `run.json` of its artifact. A kept file `bench/gates/<gate>.order.json` has one row for each run. A test compares this table with the kept files. The reader refuses a run that the gate refuses.

<!-- order effect: start -->

| Gate | Order of the arms | Runs | Records with the base first and with the arm first | Order effect, 95 % interval | Runs above and below 0 | p | Largest shift | Verdicts that change |
|---|---|---|---|---|---|---|---|---|
| `k130-time` | mirrored | 85 | 42500 and 21250 | -0.0030 (-0.0048 to -0.0020) | 28 and 57 | 0.002 | 0.0159 | 0 |
| `k66-time` | rotated | 5 | 30375 and 20250 | 0.0036 (0.0006 to 0.0092) | 5 and 0 | 0.063 | 0.0092 | 0 |

<!-- order effect: end -->

- The column `Largest shift` is the largest change of a value on a log scale when the two orders of each input get the same weight.
- The runs of `k130-time` are all kept artifacts from 2026-12-22 to 2026-12-29. They use `armOrder` of rigor-bench.
- With the arm first, the portfolio is 0.3 % faster. The effect is below 0 in 57 of 85 runs, so the lean is real, and it is small.
- The base side of `k130-time` is two members. One of them starts before the arm in 2 of 3 rounds, in each fair order. Each single pair of arms is balanced within one round.
- The margin rule reads the order effect, 0.0030. The highest quiet run is 1.3743, so the margin to the limit 1.4127 is 0.0276 on a log scale. That is 9 times the effect, and the rule asks for 3 times.
- `Largest shift` is not the order effect. It is the one run with the largest change, and other weights of the noisy rounds also move a value.
- The runs of `k66-time` are the 5 runs of its limit. They are older than `armOrder`, so `rows` goes first in 3 of 5 rounds on each input.
- No verdict changes in the two gates. The limit of `k66-time` still needs 5 runs in the mirrored order.

This command starts those 5 runs. One run takes 91 to 105 minutes, so only a person starts it.

```sh
gh workflow run paired-time.yml -f arms=rows,select-rows-bl -f corpus=pack-select-v2 -f prediction=p-2026-12-29-select-rows-mirrored -f mode=fresh -f repeats=5 -f runs=5 -f shards=1 -f gate=k66-time
```

After the runs, `paired-gate-derive` gives the new record, and `order-read.ts` gives the new rows.

### The time budget of a promotion

The time budget (`bench/time-budget.ts`, schema `packing-time-budget/3`, roadmap items k128 and k133) is the time test of a new strategy. It applies the time test of the linked win test in `docs/PROMOTION.md`.

- The verdict comes from `@mark1russell7/rigor-bench`: `pooledVerdict` with the options `margin` and `noiseCap`, `balanceOrders` and `limitVerdict`. packing keeps no verdict logic.
- The settings are in `BUDGET_POLICY`, and the settings table of `docs/PROMOTION.md` gives them.
- Each CI job of mode `fresh` with the A/A arm gives one job of the pooled verdict. The candidate pair is (default, candidate), and the A/A pair is (default, `<default>~aa`).
- Each input and each round of a report give one record of each pair. The two pairs share the time of the default of the round.
- The first arm of a record comes from the order of `armOrder`. Each odd round of that order is the reverse of the round before it, and each even round turns the arms by one more place.
- Each time gate prints the counts per order of its pair, and the order size from `orderSize` of `@mark1russell7/rigor-bench`. The size is a guide: it holds for a mean, and the verdict reads a median. If a future margin of a limit falls under approximately 3 times the size, even counts come back.
- The job `j` uses the rounds from `j` times the rounds of a job. Thus the merged records have one record of each case and round.
- With 3 arms, the rotation does not turn each pair in each round. In 5 rounds, the candidate pair starts with the default 3 times, and the A/A pair 2 times.
- The balance of the orders then removes 4 records of each case in each pair from 5 jobs. The record keeps this count.
- The balance removes the records with the highest rounds first. Thus most removed records are records of the last job.
- The verdict is `promoted` for a pooled outcome `same` or `faster` and a time tail `within`. An empty tail set does not stop a promotion.
- The verdict is `not promoted` for a pooled outcome `slower` or a time tail `beyond`. Each other outcome gives `cannot decide`.
- The option `share` of `limitVerdict` is `timeTailQ` (0.95). With 24 tail cases, 1 case can be `beyond` or `cannot decide`. The record keeps `share` and `allowed`.
- The record keeps the pooled interval, the A/A median ratio, the A/A spread, the noise cap, the margin and the count of removed records.
- The record also keeps the verdict and the CPU of each job, the outcome of each tail case and the URL of the CI run.

The proposal of `noiseCap` comes from the A/A arms of 3 k66 jobs of `pack-select-v2` (2025 cases, 5 rounds). The spread is the 0.9 quantile of `abs(log(ratio))` from `aaSpread`:

| Job | CPU | A/A spread | A/A median ratio |
| --- | --- | --- | --- |
| k66 job 1 | AMD EPYC 9V74 | 0.1347 | 0.998 |
| k66 job 3 | AMD EPYC 9V74 | 0.1379 | 1.0012 |
| k66 job 5 | Intel Xeon 6973P-C | 0.1196 | 1.0005 |
| The merged records of the 3 jobs | | 0.0752 | 0.9997 |

The proposal 0.156 is the worst job plus the spread of the jobs (0.1379 + 0.0183). With it, a quiet job votes in the guard of the jobs. The merged records are under it.

- After a promotion, the strategy gets a time gate in `bench/gates/` (the worst value plus the spread of 5 runs).

The input `budget` of `paired-time.yml` names the candidate arm. With `runs` 5, the job `budget` writes `budget.json` and `budget.md`. The record prints each CPU model with its job count. With 2 models, it states "models not tested at 5 jobs" and the floor of the model test as the reason. At a split of 3 and 2 jobs, the smallest p is 0.2. The verdict reads the ratios inside each job, and it does not say that the models agree. A page that quotes a budget result carries the same line. Locally, `node bench/main.ts paired-budget --dir <folder of runs> --arm <id>` gives the same record.

### The speed claims

The workflow `claims-time.yml` measures the speed claims of k124 (`relax`), k125 (`force`) and k80 (`overlap-min`) again as paired time tests.

- One dispatch starts a matrix of 30 jobs: 3 claims, 2 corpora and 5 jobs for each pair. Each job uses mode `fresh` with the A/A arm.
- The first corpus is the corpus of the old bench record: `pack-screen-v1` for k124 and k125, `pack-classes-v1` for k80.
- The second corpus is `pack-select-v2`. For k80 it is `pack-strip-v1`, because `overlap-min` packs only free-height strips and `pack-select-v2` has none.
- The ratio of a claim is the median over the inputs of the time of the arm over the time of its member. The value of a claim is the median of the 5 jobs.
- A job counts only when its A/A band p10 to p90 contains 1.

## The scaling of each strategy

The scaling report (`packages/packing/bench/scaling.ts`, roadmap item k13) fits the growth of the time with the box count. It reads the records of a finished CI run. It has no timing loop, so it is safe on a local computer.

```sh
node bench/scaling.ts --records <records.jsonl> --run <id> --out <dir>
node bench/scaling.ts --paired <paired-time.json> --run <id> --out <dir>
```

The first form reads the artifact `bench-pack-worst-v1` of `bench.yml`. The second form reads a report of `paired-time.yml` in mode `fresh`, and also fits the memory. The script writes `scaling.json` and `scaling.md`.

### The inputs and the fit

The inputs are the rungs of `ladder.count` in `pack-worst-v1`. Only the count moves there: 10 to 2560 boxes in 9 rungs, with 5 seeds on each rung. Other corpora move other axes at the same time.

- The strip has the width 1024, and the sides go from 64 to 256. Thus each result is about this strip. It is not a bound for other containers.
- The exponent is the least-squares slope of log time on log n, from `leastSquares` of `rigor-statistics`.
- The interval is a 95 % bootstrap of whole rungs (`bootstrapClusters`). The rows of one rung share a place in the process, so a bootstrap of single rows is too narrow.
- A growth is a name from `1`, `log n`, `n`, `n log n`, `n^1.5`, `n^2`, `n^2 log n` and `n^3`. The exponent of a growth is its own slope over the same counts. Thus a narrow range cannot separate two growths. On the ladder, `n log n` has the exponent 1.22.

### Read a result

| Reading | Meaning |
|---|---|
| one growth | The interval holds only this growth. |
| `cannot tell` | The interval holds two or more growths. The data do not separate them. |
| `between the growths` | The interval holds no growth of the list. It is not a claim. |
| `curved` | The slope changes over the range, and the names come from the upper half of the rungs. |
| `too few rungs` | The fit has fewer than 5 rungs, so it gives no exponent. |

A fit is `curved` when two conditions are true. The interval of the coefficient of the square of log n does not hold 0. The two halves also differ by more than 0.25, because a smaller difference changes no growth. A curve that goes up gives a local growth, and the true growth at larger n is that growth or more.

The interval is a little narrow. On 300 made-up sets at each of 4 noise levels, it holds the true exponent in 91 % to 93 % of the sets. A power law gets the reading `curved` in at most 1 % of the sets.

### The tables of the last run

The tables below come from `bench/fixtures/ladder-count.json`. That file keeps the values of one CI run on the ladder, because the artifact of a run expires. A test compares this document with the file, so no person edits a number here.

The first command keeps the values of a run. The second command writes the tables between the two marks of this section.

```sh
node bench/scaling.ts --records <records.jsonl> --run <id> --out <dir> --keep bench/fixtures/ladder-count.json
node bench/scaling.ts --kept bench/fixtures/ladder-count.json --write ../../docs/BENCH.md
```

- The time table has a row for each measured entry. It also names each entry with a pair that has no measured value, with the reason or the error.
- The table of the memory comes from the same run. A run without the memory gives a line that tells it.
- A run without the memory does not replace a kept run that has it. A run without an entry of the kept run does not replace it.
- The errors come from the `run.json` beside the records. Without that file, the report tells that it does not know them.

Keep only a run of all the entries. A run of some entries gives tables of only these entries.

The step for `bench.yml` is in `notes/bench-scaling-step.patch`, because a change of a workflow has its own review. Until then, start the script on the artifact of the run.

<!-- scaling tables: start -->

- The commit of the records: `dce931a`.
- The timed passes of each input: 1.
- The CPU models of the 27 entries: 6. Compare the exponents, and not the times of two entries.
- The run has no `allocBytes`, so it gives no table of the memory.

#### Time in ms, in order, run 40789873220

| Arm | Rows | Rungs | n | Exponent | 95 % interval | Lower half | Upper half | Largest rung | Reading |
|---|---|---|---|---|---|---|---|---|---|
| `aspect-fit-maxrects-bl` | 45 | 9 | 10 to 2560 | 0.66 | 0.07 to 1.23 | -0.28 | 1.25 to 1.84 | 48.23 | curved, upper half: `n^1.5` |
| `aspect-fit-maxrects-bssf` | 45 | 9 | 10 to 2560 | 0.75 | 0.22 to 1.51 | -0.27 | 1.34 to 1.83 | 29.99 | curved, upper half: `n^1.5` |
| `aspect-fit-portfolio-k2` | 45 | 9 | 10 to 2560 | 0.99 | 0.41 to 1.53 | -0.01 | 1.71 to 2.15 | 719.52 | curved, upper half: `n^2` |
| `bbox-maxrects-bl` | 45 | 9 | 10 to 2560 | 0.91 | 0.82 to 0.99 | 0.91 | 0.84 to 1.08 | 2.65 | between the growths |
| `bbox-skyline` | 45 | 9 | 10 to 2560 | 0.90 | 0.80 to 0.98 | 0.85 | 0.81 to 0.96 | 21.49 | between the growths |
| `maxrects-baf` | 45 | 9 | 10 to 2560 | 0.98 | 0.93 to 1.07 | 0.89 | 0.77 to 1.07 | 2.99 | `n` |
| `maxrects-bl` | 45 | 9 | 10 to 2560 | 0.92 | 0.80 to 1.01 | 1.15 | 0.33 to 1.01 | 2.56 | `n` |
| `maxrects-blsf` | 45 | 9 | 10 to 2560 | 1.06 | 1.00 to 1.13 | 0.97 | 1.01 to 1.12 | 4.55 | between the growths |
| `maxrects-bssf` | 45 | 9 | 10 to 2560 | 1.01 | 0.94 to 1.09 | 0.85 | 0.98 to 1.22 | 3.23 | `n` |
| `maxrects-cp` | 45 | 9 | 10 to 2560 | 1.84 | 1.72 to 1.98 | 1.68 | 1.95 to 2.12 | 439.27 | curved, upper half: `n^2` |
| `portfolio-area-rows-bl` | 45 | 9 | 10 to 2560 | 1.41 | 1.22 to 1.60 | 1.13 | 1.50 to 1.89 | 126.50 | curved, upper half: `n^1.5` |
| `portfolio-k2` | 45 | 9 | 10 to 2560 | 1.42 | 1.11 to 1.72 | 0.89 | 1.78 to 2.16 | 658.67 | curved, upper half: `n^2` |
| `portfolio-k3` | 45 | 9 | 10 to 2560 | 1.36 | 1.04 to 1.67 | 0.87 | 1.55 to 2.16 | 666.32 | curved, upper half: `n^2`, `n^2 log n` |
| `restarts-maxrects-bl-k16` | 45 | 9 | 10 to 2560 | 1.38 | 1.20 to 1.55 | 1.11 | 1.47 to 1.83 | 1324.39 | curved, upper half: `n^1.5` |
| `restarts-maxrects-bl-shuffle-k16` | 45 | 9 | 10 to 2560 | 1.38 | 1.18 to 1.57 | 1.07 | 1.52 to 1.82 | 1276.55 | curved, upper half: between the growths |
| `restarts-rows-k16` | 45 | 9 | 10 to 2560 | 1.38 | 1.19 to 1.58 | 1.05 | 1.54 to 1.84 | 1102.94 | curved, upper half: between the growths |
| `rows` | 45 | 9 | 10 to 2560 | 0.94 | 0.75 to 1.13 | 0.56 | 1.05 to 1.52 | 4.17 | curved, upper half: `n log n`, `n^1.5` |
| `select-rows-bl` | 45 | 9 | 10 to 2560 | 1.07 | 0.84 to 1.29 | 0.72 | 1.18 to 1.56 | 4.12 | curved, upper half: `n^1.5` |
| `shelf` | 45 | 9 | 10 to 2560 | 0.94 | 0.80 to 1.07 | 0.73 | 1.02 to 1.25 | 1.06 | curved, upper half: `n log n` |
| `shelf-best` | 45 | 9 | 10 to 2560 | 1.77 | 1.59 to 1.93 | 1.50 | 1.87 to 2.07 | 158.16 | curved, upper half: `n^2` |
| `shelf-first` | 45 | 9 | 10 to 2560 | 1.68 | 1.46 to 1.92 | 1.28 | 1.88 to 1.98 | 86.61 | curved, upper half: between the growths |
| `shelf-first-input` | 45 | 9 | 10 to 2560 | 1.62 | 1.40 to 1.85 | 1.25 | 1.77 to 1.94 | 44.90 | curved, upper half: between the growths |
| `shelf-next` | 45 | 9 | 10 to 2560 | 0.98 | 0.92 to 1.10 | 0.91 | 0.63 to 1.34 | 1.43 | `n` |
| `skyline` | 45 | 9 | 10 to 2560 | 0.83 | 0.74 to 0.94 | 0.69 | 0.78 to 1.07 | 12.25 | between the growths |
| `skyline-bl-waste` | 45 | 9 | 10 to 2560 | 0.96 | 0.87 to 1.00 | 1.06 | 0.81 to 1.08 | 49.32 | between the growths |
| `skyline-mw` | 45 | 9 | 10 to 2560 | 0.99 | 0.91 to 1.04 | 1.05 | 0.93 to 1.14 | 54.55 | `n` |
| `skyline-mw-waste` | 45 | 9 | 10 to 2560 | 0.96 | 0.87 to 1.00 | 1.02 | 0.99 to 1.06 | 28.44 | between the growths |

These entries of the run have no measured pair on the ladder:

- `push`: `unsupported mode: offline`

<!-- scaling tables: end -->

### The first result

The table comes from run 40789873220, the only run of the ladder. The times are in milliseconds.

Read the table with these limits:

- The run has 1 timed pass, in order, so it has no check of the noise of a rung. A later dispatch with 5 repeats replaces this table, and it also gives the memory.
- The run is older than the current code. It has 27 entries, and `push` is skipped. It has none of the later entries.
- Each entry has its own job, and the jobs had 6 CPU models. So compare the exponents and not the times (k127). Each of the 243 cells of an entry and a rung has 5 rows. The records have 0 overflow and 0 hard breaks.
- The exponent of the top 5 rungs differs from the exponent of all rungs by more than 0.3 for 9 of the 27 entries. The cost of the order in the process is thus not small on some entries. `aspect-fit-maxrects-bl` takes 0.92 ms on rung 0 and 0.39 ms on rung 3. A paired run of mode `fresh` measures this cost.

The main results:

- The entries `maxrects-bl`, `maxrects-baf`, `maxrects-bssf`, `maxrects-blsf`, `skyline-mw` and `shelf-next` have an exponent near 1 on this strip.
- A likely cause for `maxrects` is the fixed width, which keeps the list of free rectangles short. This is not measured yet.
- `maxrects-cp`, `shelf-best`, `shelf-first` and `shelf-first-input` have an upper half near 2.
- The wrappers cost much more than their members at large n. `restarts-maxrects-bl-k16` takes 1324 ms at n = 2560, and 16 times its member is 41 ms. The cause of this gap is not measured yet.
- `rows` has the upper half 1.05 to 1.52, so the data do not separate `n log n` from `n^1.5`.

### The memory

The flag `--heap` of `run` gives `allocBytes` to each measured record: the bytes that one pass allocates on the heap. It goes with `--budget`. Without the flag, the records do not change.

- `bench/heap.ts` reads the counter `total_allocated_bytes` of `node:v8` around a window of passes, after the timed passes. So a time does not change.
- A window starts with 1 pass. The count doubles until the window has 8 MiB, 64 passes or 500 ms of passes. A pass over 500 ms gets 1 pass.
- The value counts each allocated byte, also a byte that the garbage collector takes back. It is not the peak of the live heap.
- `bench/scaling.ts --records` fits the growth of `allocBytes` with the count of the items when the records have it. No CI run on the ladder has the flag yet, so this document has no table of it.
- The prediction `p-2026-12-24-ladder-heap` is for that run. Only a person starts it, with this command:

```sh
gh workflow run bench.yml -f corpus=pack-worst-v1 -f strategies=all -f prediction=p-2026-12-24-ladder-heap -f repeats=5 -f sample=0 -f budget=true -f heap=true -f job-minutes=120
```

- The pairs go from the smallest input to the largest. At the limit of its job, an entry loses its largest rungs first, so the command gives 120 minutes to each job.
- After the run, the two commands of "The tables of the last run" keep its values and write the two tables.
- `bench/dispatch-commands.test.ts` compares each dispatch command of this document with the inputs of its workflow.

A report of mode `fresh` has `peakRss`, the highest memory peak of a child.

- A peak holds the memory of Node.js. In run 41716853739 (`pack-select-v2`, arm `rows`), the median peak is 110.4 MB at n = 10 and 118.5 MB at n = 1000.
- Thus the fit takes the excess over the median peak of the smallest rung. A rung stays only when its median excess is above the spread of the smallest rung.
- No paired run has the ladder yet, so this document has no memory table. Give `paired-time.yml` the inputs `corpus=pack-worst-v1` and `only=ladder.count.` to make one.

A peak of a process is a coarse measure of a small heap. So read `allocBytes` for a small input.

## The gap to a proved optimum

The workflow `Exact` (`.github/workflows/exact.yml`) compares each named entry with a proved optimum (roadmap item k10, `docs/PACKER.md`, "The exact strip"). Two searches solve each input: `exactStripTwoStep` and `exactStrip`. It uses small made-up strips from 9 families. The script is `packages/packing/bench/exact.ts`, and it is not a command of `bench/main.ts`.

Start it with the GitHub CLI:

```
gh workflow run exact.yml -f sizes=6,8,10,12 -f seeds=5 -f nodes=5000000 -f entries=all
```

These values are the defaults. The artifact `exact-<sha>` has `records.jsonl`, `summary.json` and `summary.md`. The job summary shows `summary.md`:

- For each count of items: the proved inputs, the inputs that each search proved, the best entry and its mean gap.
- The costs: the nodes, the nodes in each second and the peak memory.
- For each family and count of items: the proved inputs.
- For each entry: the mean gap, the worst gap, the inputs at the optimum and the Wilson interval of that share.

A gap is `height / optimum - 1`, with the height of the hull. Only an input with a proved optimum has a gap. An input that the node limit stopped keeps its `height` and `lowerBound` in the records, and it is not in the table of the entries. An entry layout with a hard break is not in that table too.

The job fails only on a break of a proof:

- One search gives different bytes on a second start.
- The two searches disagree: the lower bound of one is above the height of the other.
- An exact layout breaks a hard rule.
- The lower bound is under the k51 bound, or the k51 bound is above a proved optimum.
- A layout with no overlap is below a proved optimum.

The times in the records are only for the cost line. No gate reads them.

## The cells of a candidate

`packages/packing/bench/cells.ts` finds the cells where a candidate fills more than the default (roadmap item k66). It reads the records of one run. It does not start a packer.

```sh
node bench/cells.ts <folder> --candidate maxrects-bl --default rows --times <folder> --out <folder>
```

- Each fill ratio is `fill(candidate) / fill(default)`, in the field `candidateOverDefault`. Above 1, the candidate fills more. `bench/promote.ts` uses the opposite direction.
- A win: the ratio is 1.05 (`WIN_RATIO`) or more, and the candidate has no hard count above that of the default. `hardTest` of `bench/promote.ts` gives the hard counts.
- A cell is the input id without its seed. The held-out seed is `heldOut` of `corpus.json`, or 3. The option `--held-out <seed>` changes it.
- The cell selector picks the candidate in a cell when the median ratio of the training seeds is 1.05 or more. The tool scores it on the held-out seed only.
- The oracle picks the strategy with fewer hard breaks on each input, then the strategy with more fill.
- `--times <folder>` gives the time records. The time ratio is the time of the pick divided by `max(b, 5 / 1.5)` ms, from `timeTest` of `bench/promote.ts`.
- The tool also adds a cost bound of the features: `nodes` of the record times `--ns-per-item`, 50 ns by default. The size spread needs one pass over the items.
- The cheap features are the count, the shape, the size spread, the container size and the order.
- The tables give the inputs by each cheap feature with two values or more.
- The decision tables use 1, 2 and 3 of these features. Each leaf picks with the rule of the selector. The best table of each size has the highest training accuracy.

The tool writes `cells.json` and `cells.md` in the `--out` folder. The corpus `pack-free-v1` has the seeds 11 to 15 and no `heldOut`. Thus it has no held-out input, and `--held-out 13` gives a split.

- `--split <name>` reads the split of that name from the split file of the corpus. It replaces `--held-out`, and the tool refuses the two together.
- Each fold fits its own picks on its training seeds. The held-out rows pool the held-out inputs of all the folds.
- Thus `--split loso` scores each input once, with the picks of the 4 other seeds. The tables of cells and leaves show the first fold.
- `--splits <folder>` reads the split files from another folder. The default is `packages/packing/bench/splits`.

### The split files

A split file gives the training and held-out seeds of a corpus. It is beside the corpus, not in it. Thus a split does not change the corpus or its hash.

```json
{ "schema": "corpus-split/1", "corpus": "pack-free-v1", "corpusHash": "af6c6985300e1fd1",
  "splits": { "default": { "folds": [{ "train": [11, 12, 14, 15], "heldOut": [13] }] } } }
```

- The file is `bench/splits/<corpus id>.<corpus hash>.json`. `corpusHashOf` of `@mark1russell7/layout-contract` gives the hash.
- The hash is the first 16 hex characters of the SHA-256 of `canonicalJson` of the corpus id and the `[id, hash]` of each input.
- A change of one input changes the hash. Then the tool finds no split file, and it names the split files of the corpus.
- `loadSplit` of `bench/split.ts` reads the file. `splitFolds` of `layout-contract` refuses a file with a bad schema, corpus or `corpusHash`, a split with no fold, or an unknown split name.
- In each fold, `train` and `heldOut` are not empty and have no common seed. Each seed is a seed of the corpus.

| File | Splits |
|---|---|
| `pack-screen-v1.cf53d6cf7e907de7.json` | `default`: train 1, 2, 4 and 5, held out 3. `loso`: 5 folds, each seed held out once. |
| `pack-free-v1.af6c6985300e1fd1.json` | `default`: train 11, 12, 14 and 15, held out 13. `loso`: 5 folds, each seed held out once. |

## Read the summary

The summary `summary.md` has these sections:

1. The head: the prediction, the commit, the computer, the counts of runs and the counts of the measured and the skipped records.
2. `Strategies`: one row for each strategy. The row has the counts of measured records, skipped records, errors, hard breaks and records that are not deterministic. Then it has the median of each guard measure, the median of `pack.fill` and `pack.whitespace`, and the times.
3. One section for each strategy, with one row for each family of inputs.
4. `Coverage`: one row for each strategy, with the measured inputs of all the inputs and of each container shape.
5. `Ranking`: for each container shape, the common clean inputs, the flag `thin` and the entries of the two-step ranking.
6. `Fill without overflow`: a diagnostic rank of the strategies by the median `pack.fill` of their own records with no overflow. Then the same rank for each container shape.
7. `Overflow`: for each strategy and container shape, the records with overflow and the sum of `pack.outsideExact`. It also gives the means and the medians of the overflow measures.
8. `Distinct outputs`: the output groups, and the cell groups and the pairs of each container shape.
9. `Activation`: for each strategy and container shape, the count of its move and its label.
10. `Portfolio`: for `all` and each container shape, the held-out scores of the oracle, the best single entry, the sets and the composite entries. Then the scores at each limit, the training scores, the sole wins and the losers.
11. `Skipped cells`: each reason of the skipped records of a strategy, with the count of its records.
12. `Hard breaks and determinism`: each measured record with a hard break or with `deterministic` set to `false`. A good run has none. The section starts with the two counts of the determinism gate (k121).
13. `Stability`: the count of records with the stability measures.
14. `Bounds`: for each strategy and objective, the median and the quantile 0.95 of `pack.gap`, and the count of each bound that wins.
15. `Predictions`: each prediction with the id of the run, the measured value and the result of the comparison.

A `run.json` from before k59 has no screen guards. Sections 6 to 9 then show one line that tells it. A `run.json` from before k60 has no ranking, and section 5 shows one line. A `run.json` from before k20 has no portfolio report, and section 10 shows one line.

The guard measures are the measures with a floor in `MEASURE_SPECS`: `pack.aspectError`, `pack.order.inversions`, `pack.overflow` and the 3 stability measures. Lower is better for each guard. The floor is 0.

The column `ms sum` is the sum of the medians. The time of a job is longer, because each pair also has the runs for determinism and the warm-up runs.

## Treemaps against the literature

The file `bench/treemap-literature.ts` compares the treemaps of `src/treemap.ts` with the three log-normal tables of Bederson 2002. The workflow `treemap-literature.yml` starts it. Only `workflow_dispatch` starts this workflow, because the output is a report and not a gate.

- The data is made up, in the form of section 2.3.2 of the paper. It has a log-normal start and a log-normal walk, in a square of side 100.
- The measures are those of section 2.3.1: the unweighted mean aspect, the mean distance of `(x, y, w, h)` and the readability.
- The tables do not tell if the strip row has the lookahead of section 2.2.1. Thus the arms `strip` and `strip-no-lookahead` read the same row.
- The text of the paper gives a variance of 0.05 for the log of each step. The Change column is near a standard deviation of 0.05. Thus the report has a row for each reading of the walk.
- Shneiderman 2001 has the pivot by middle and the pivot by size, but not the pivot by split size. Bruls 2000 has no table of means. Its worked example is a unit test in `src/treemap.test.ts`. Shneiderman 1992 has no measured value.
- Figures 13 and 14 of Bederson 2002 compare the quantum strip treemap with the strip treemap. The section "Quantum strip against strip" has 100 groups in each trial, with uniform counts in five ranges. The figures give no number in the text, thus the section has no published row.
- Wood and Dykes 2008 give Tables 1 to 3 for the ordered squarified treemap and the spatial treemap. The file `bench/treemap-spatial.ts` repeats them, and the report of `treemap-literature.ts` includes its section. The option `--spatial-trials` sets the count of its trials, with the default 1,000 of the paper. With 1,000 trials in a square of side 100, the 27 published values are in the bands.
- The section "Voronoi in the setting of Figure 7 of Nocaj 2012" gives the area error of `treemapVoronoi`. Each instance has 50 weights from a Pareto law with the shape 1.5, in a rectangle of 2 by 1. The paper does not give the exponent, and the figure has only box plots. Thus the section has no published value. The flag `--voronoi-instances` sets the count of instances (100 by default).
- On 100 instances, the median error was 0.0213 after 100 iterations and 0.0150 after 300 iterations. The maximum was 0.0658 after 300 iterations, and 500 iterations did not make it smaller. The radius of a site stops at the distance to its nearest site, as in Figure 3b of the paper. Thus a large weight next to small weights keeps a part of its error.
- Tu and Shen 2007 give no table in the form of Bederson 2002. Thus the arm `spiral` has no published row. The section "Spiral against strip" divides the aspect and the change of `spiral` by those of `strip` on the same trials. It also gives the readability of `spiral` minus that of `strip`.

## The snapshots of the site

The page `results/` of the site shows measured results. It reads only the snapshot files of `packages/site/data/`. Each file is small JSON with the release, the commit, the date and the CI run of its data. The raw records stay out of git.
The script writes compact JSON with no indent, because the site bundles each file as raw text. The limit of the test is 200,000 bytes for each file.

A file `strategies-*` has the form `StrategyFile` of `bench/snapshot.ts`. It keeps only the values that the pages read:

- Each verdict is a row of cells in the order of `columns`. The verdicts of a strategy are in the order of `measures`.
- Each text of a verdict, a group or a reason is in `texts` once. Its cell holds the index of the text.
- The pooled interval, the p and the counts of a verdict stay out, because no page reads them.

The reader `parseSnapshot` of the site makes the full snapshot from the file. It also reads the old form with a full object for each verdict, because the data branch keeps the files of old runs.

The weekly run of 2026-11-11 has 72 strategies and 8 measures. Its file of `pack-select-v1` has 285,425 bytes in the old form and 87,486 bytes in this form. A test of `bench/snapshot.test.ts` makes a file with a strategy for each entry and a verdict for each measure. Its texts are the longest texts of that run. The test fails when that file is not below the limit.

The script `bench/snapshot.ts` writes the files. Do not edit a file by hand. A run folder holds the files of one artifact: `records.jsonl`, `run.json` and `corpus.json`. Download it with `gh run download <id>` into a folder outside git.

A file `strategies-*` has a verdict for each measure of `SNAPSHOT_MEASURES`. `pack.fill` is the win measure. The guards are the order, the aspect, the overflow, the right strip, the ragged edge, the side skew and the gap spread (k216). A file of an earlier run keeps its own measures.

| File | Command, from `packages/packing` | The data |
|---|---|---|
| `strategies-pack-screen-v1.json` | `node bench/snapshot.ts strategies <folder of 40675490363> --run 40675490363` | Each strategy against `rows`, by family, on `pack-screen-v1`. |
| `strategies-pack-free-v1.json` | `node bench/snapshot.ts strategies <folder of 40685309195> --run 40685309195` | The same on `pack-free-v1`. |
| `strategies-pack-select-v1.json` | `node bench/snapshot.ts strategies <folder of 40699801165> --run 40699801165` | The same on `pack-select-v1`. |
| `strategies-pack-select-v2.json` | `node bench/snapshot.ts strategies <folder of 40708970161> --run 40708970161` | The same on `pack-select-v2`. |
| `paired-k67.json` | `node bench/snapshot.ts paired <folder of 40741632077> --run 40741632077 --commit dd0eead --release 0.2.17 --arm-a v0.2.16 --arm-b k67-prune` | The paired time test of k67. |
| `select-table.json` | `node bench/snapshot.ts select --train <folder of 40675490363>=40675490363 --train <folder of 40685309195>=40685309195 --test <folder of 40699801165>=40699801165 --test <folder of 40708970161>=40708970161` | The leaves of `SELECT_TABLE`, with the wins of each training and test run. |
| `releases.json` | `node bench/snapshot.ts releases` | The releases of `CHANGELOG.md`, with the date, the commit and the pull request of each tag. The Pages build writes this file again, so its copy on `main` is not the source. |
| `gaps-pack-select-v2.json` | `node bench/snapshot.ts gaps <folder of 40766464710> --run 40766464710 --measure pack.gap --release 0.2.17` | `pack.gap` of 6 strategies on `pack-select-v2`, by cell, with the kinds of the bounds (k51). |
| `gaps-pack-known-v1.json` | `node bench/snapshot.ts gaps <folder of 40768140939> --run 40768140939 --measure pack.gapToOpt --release 0.2.17` | `pack.gapToOpt` of 6 strategies on `pack-known-v1`, by cell (k45). |
| `coverage.json` | `node bench/snapshot.ts coverage <folder of 40783923164> --run 40783923164 --date 2026-10-28 --release 0.2.17` | The space coverage of 5 strategies on `pack-select-v2` (k105). Each new run adds a point to the trend. The folder `sample` of a run adds the whole space (k112). |
| `measured-entries.json` | `node bench/snapshot.ts measured <folder of 42050010460> --run 42050010460 --date 2026-11-05 --release 0.9.1` | One row for each corpus: its run, its date, and how far the records of each entry reach (k159). |

### The training of the table of select

The script `bench/select-train.ts` fits `SELECT_TABLE` from the records of `rows` and `maxrects-bl` on `pack-screen-v1` and `pack-free-v1`:

```sh
cd packages/packing
node bench/select-train.ts --train <folder>=<run id> --train <folder>=<run id> --test <folder>=<run id> --test <folder>=<run id> --write
```

- The fit takes the table with the most right picks, over all tables of its tests. A tie takes the table with fewer leaves.
- The first test is always `fixed`, because `pack` without a strategy reads that branch. A path has 3 tests or fewer, and a leaf has 10 inputs or more.
- Each threshold is a value that other code uses: the ends of the bands of `countCell`, and `SPREAD_THRESHOLDS`.
- The test corpora `pack-select-v1` and `pack-select-v2` only score the table: the right picks and the mean fill of the pick.
- With `--write`, the script writes the parts between the marks `select-train:begin` and `select-train:end`, the fixture of the training inputs and a changeset.
- A new table is a MINOR version, because the layouts of `pack` can change. New wins with the same table are a PATCH version.
- `bench/select-train.test.ts` trains on the fixture. It fails when the committed table is not the result of the training.
- After a new table, write the fingerprints again with `node bench/fingerprints.ts --write`. `src/select.test.ts` pins an input for each leaf, so a person adapts it.

The page `/results/studies/` has no data stamp yet. A limit of 30 days needs the link of a public ruling, because it is over 14 days. `Site data` writes `select-table.json` each week while the wins of the new records are the committed wins. When a release changes these wins, the file stays old until a training writes the new wins.

### The count of the measured entries

The file `measured-entries.json` gives the count of the entries over the corpora:

- An entry counts when it is planned and one row measures it. A refusal does not count, and a control does not count.
- Each entry stands with its corpus and its run. A row says nothing about the other corpora, and it does not cover each form of its own corpus.
- A row stops early when a budget stopped some of its records, or when its measured records stop at a smaller item count. The page names each such row, and `kpi.json` counts them.
- A run of a corpus replaces only the row of that corpus. Each row keeps its date, because a corpus can be older than the others.
- The corpora have only rectangles, so 4 strategies of circles have no entry. `bench/outside-entries.ts` gives each one its reason and its own benchmark, and the page shows them.
- A test fails when a strategy of the registry has no entry and no reason.
- The count uses the planned list of the last write. A new entry changes the count at the next run of `Site data`.
- A row keeps each planned entry with a record, also with 0 measured records. Such an entry does not count as measured (k197).
- Each entry of a row has `leftOut`: its refused records with the word `other algorithm` or `no meaning` of `bench/skip-words.ts`, by word.
- The share of an entry is its measured records over its records less `leftOut`, pooled over the rows. Each other refusal stays in the share.
- `kpi.json` gives `entries-under-half`, the entries with a share under 50 %. The page and the KPI show each left-out word with its count.
- A row of an earlier bench has no `leftOut`. Then the entry has no read share until the next run of `Site data`.
- A new pair of entry and reason with a left-out word needs a test that the entry has no defined result on that form. `bench/skip-words.test.ts` pins the pairs.

The workflow `site-data.yml` starts these commands in CI from finished runs on `main`. Its input `runs` has the form `pack-free-v1=<id> pack-classes-v1=<id>`.

The command `strategies` makes the summary of each strategy in up to 4 threads (`bench/split-read.ts`). A test holds that the count of threads does not change the file. One thread was too slow for 116 entries: run 51478929408 stopped at its limit of 30 minutes, in the fourth corpus.
A completed run of `coverage-nightly.yml` on `main` also starts this workflow, with its grid as the run of `pack-classes-v1`. So each Monday gives a point of the coverage trend with no dispatch.

A run that a person starts gives a point too, because a point is a measure. A cancelled run gives no point, with one exception. A job at its time limit gives the run of `Coverage nightly` the end `cancelled`. That run gives its point when the job `grid / merge` passed.
Each point records the start of its run: `schedule`, `dispatch` or `push`. The trend shows it with the link of the run. The start does not change the line of a point.
`bench/site-data-trigger.test.ts` holds the condition of the job. Before this change, a filter on the event lost the point of run 41993720877, which measured for 8 hours.

The workflow `site-rerun.yml` reruns the other six corpora of the site each Wednesday, one corpus after another, with the wall budget of each pair. A completed run on `main` also starts `site-data.yml`, which writes the files of each corpus with merged records in that run. A corpus that failed keeps its earlier file. `bench/site-rerun.test.ts` compares the corpora of the two workflows.

The file `bench/site-corpora.json` is the registry of the corpora of the site. Each row has a corpus and the steps of `site-data.yml` for its records:

| Step | What the workflow does |
|---|---|
| `strategies` | It writes the summary of each strategy |
| `gaps <measure>` | It writes the table of the gaps with that measure |
| `train`, `test` | It gives the run to the table of the selector, on that side |
| `coverage` | It writes a point of the coverage trend and its headline |
| `coverage-line` | It writes a point on a line of its own in the trend |

- A corpus with no step has only its row in the count of the entries.
- `bench/site-corpora.ts list` prints the corpora, and `list --with <step>` prints the corpora of one step. `steps <corpus>` prints the steps, and it fails on a corpus with no row.
- For a new corpus of the site, add its manifest to `bench/corpora` and its row to the registry. Then add its weekly job to `site-rerun.yml`. A test fails while the registry and the weekly jobs differ.
- `site-data.yml` reads the registry, so a new corpus needs no change in the workflow. A test holds this.

- A point of the coverage trend has its corpus, its list of strategies and its method. The method is the timed runs, the warm-up runs and the wall budget. A line of the trend joins only points with one corpus and one method.
- A newly measured entry does not restart a line. The snapshot also fits the records of the run over each earlier list with the same method. That share continues the line of the list. The page states the count, for example `54 common of 55`, and the new entry starts its own line.
- An entry that loses its row ends the line of each list that has it. Dropping a hard entry can raise a share, so it does not join. The point has `lost`: each entry with its reason, for example over budget, refused or an error. A censored reason keeps its lower bound on the time. The snapshot step gives a warning for each one.
- A slow pair can lose its row while its entry keeps a row. That line continues, each point has its count of measured records, and the page states a change of that count.
- A step between two points of one line reads the pairs measured in both points, by strategy and input. `site-data.yml` gets the records of the earlier run from its artifact, and both points get a new fit over these pairs. The page shows that figure beside the plain share, with the count, for example 90 common of 100 pairs.
- A point reads the whole space from the sample of its run. A Bench run keeps the sample in the folder `sample` of its records. A coverage run keeps it in the artifact `nightly-held-out`, and `site-data.yml` gives that folder to `snapshot.ts coverage` as `--sample` (k188). Without a sample, the point has no blocks `sampled`, `strata` and `prior`, and its block `uniform` stays from an earlier run.
- A dropped hard pair can raise a plain share, but it cannot raise the figure over the common pairs. Thus the page calls a step a gain only when both figures gain.
- The artifact of a run expires after 90 days. With no records of the earlier run, the step reads "no read" and has no figure. A change of the method and a lost entry end a line, so they have no step.
- An entry that loses its row breaks the line of a list that has it. The earlier run has no share without that entry in the file.
- The job `snapshot` writes the files, starts the tests of the site on them and builds the site. It has no write permission.
- The job `publish` pushes the files to the branch `site-data`, and it starts `pages.yml`. It does not push to `main`.
- Both jobs start only on `main`. `bench/site-data-trigger.test.ts` reads their conditions on `main` and on another ref, and it goes red when a limit goes.
- The script `check:data` of the site reads each data file through the reader of the page. A fault stops it, with the file and the field. The shape of each file comes from its TypeScript type.
- Three workflows start that script. `site-data.yml` starts it before a push to the branch. `pages.yml` starts it before each build, each day and after each run of `Site data`.
- `site-check.yml` starts it over the files of the branch on each push to `main`, and on a pull request that changes the reader. Other pull requests cannot change the result, so they do not wait for a queued run.
- `site-check.yml` lays the branch over the files of `main` with `scripts/overlay.ts`, as the Pages build does. A file of the branch replaces a file of `main` only if its record is later. A test holds the list of files equal to the imports of the gate and of the overlay.
- A new field has an order, because only a run of `Site data` writes the branch, and that run reads the code of `main`:
  1. A pull request adds the writer, and the reader accepts a missing field as `not read`. Merge it.
  2. Start `Site data`.
  3. A second pull request makes the field necessary for the reader.
- The gate prints this order with each fault. A changed field takes the same order, with `either` in its shape.
- A measured cell of `pack.gapToOpt`, or of `pack.gap` from a new run, needs its read at the margin. An old run of `pack.gap` goes without it.
- A red Pages build does not deploy, so the last good page stays up.
- Each build prints the count of the fields that hold a value while their state is `not read`. A row in that state states nothing false, so only this count shows a whole class of such rows.
- A run writes only the files that it changes. The job `snapshot` compares each file with the copy that it made after the overlay, with `snapshot.ts written`. The job `publish` removes nothing from the branch.
- `snapshot.ts written` keeps each file that a command of `site-data.yml` writes, `measured-entries.json` too. A test reads the commands of the workflow and holds this rule.
- A file on the branch stays until a run for its corpus writes it.
- The build in `pages.yml` compares the time in the `origin` of each file. It takes a file of the branch only if that time is later than on `main`. The time is the date of the latest run, then the run id for two runs of one day. A tie goes to `main`.
- A file with no readable time stops the build with the file name, on either side. Each build prints the source of each file of the branch. A build without the branch uses the files of `main`.
- A later file of the branch can still lack a new field, so this rule does not replace a read of each file.
- The overlay joins the trend of both sides. The later file gives each other field, and it gets the points that only the other side has. So a file that lost points gets them back.
- `overlay.ts --fetch <data folder>` reads the branch itself, in up to 4 tries. Only an answer of the remote gives "no branch". A refused fetch stops the job, and no build then starts from the older files of `main`.
- On 2026-12-14, run 49379131855 got the HTTP code 403 from one fetch. The job read that as "no branch", and the trend went from 13 points to 5. The 9 lost points are in the file of `main` again.
- The table of the gaps has one column for each strategy, so the job keeps 6 strategies with `--strategies`.
- `--date` gives the start date of the run. The age of the data counts from that date, and not from the date of the commit.

- A strategy snapshot gives the result of `verdict()` of `@mark1russell7/layout-contract` for each measure, by family, at the level 0.05. The tie of each measure is its `minEffect`.
- The command `select` stops with an error when the training wins differ from `SELECT_LEAF_WINS`. Thus a change of the table also changes the pinned counts and their test.
- A gap snapshot gives the count, the quartiles and the values below 0 of the measure. It gives them for all inputs and for each cell.
- The cell of a gap snapshot is the family up to its container size, for example `perfect-cut.guillotine.fixed`. A record without a finite value counts as missing.
- The commits of the two gap runs come after the tag `v0.2.17`. Thus `--release 0.2.17` gives the release of their packers.
- The Pages build starts the command `releases`. A build starts at each push to main, and again when the workflow Release ends. A tag made with the Actions token starts no workflow. So the news shows a new release after one build. The daily build is the backstop.
- The news and the footer show the last release that has a tag. A version with no tag is not shown as a release.
- The measure `stale-text` adds each version of `CHANGELOG.md`, and the version of the package, that the news does not show. So an old list and a list with a missing release both count.
- A package version with no tag and a version commit under 1 day old is in flight, and it does not count. The measure `release-in-flight` reads 1 and names the version in its unit. Over 1 day, the version counts in `stale-text`, so a failed Release shows.
- After a new bench run, start the command of its corpus again.
- The command `coverage` keeps the earlier points of `coverage.json`. A point of the same run replaces the earlier point. Without a run, a point with the same date and corpus replaces it.
- The section `uniform` of `coverage.json` keeps the last sample with a uniform draw, with its run and its date. A later uniform sample replaces it. A stratified sample keeps it.

## The solved regions

The explorer page shows each cell of a gap snapshot as a region (roadmap items k109 and k216). The build makes the HTML of the section, so the page loads no snapshot and no parser (`packages/site/scripts/solved-regions.ts`). The results page links to the section. `packages/site/data/solved-rule.json` holds the floor, the margins, the words and the search reads as data. This file is a rule and not a result, so a person edits it and `bench/snapshot.ts` only reads it. The page and this section tell the rule in one wording, and a test compares them.

The build reads each file `gaps-<corpus>.json` of `packages/site/data/` (`gapFilesOf` in `src/data.ts`). So a new gap snapshot gets its regions, its table and its run in the stamp with no change of the code.

- The test reads the share of inputs at or under the margin. The 95 % Wilson lower bound of this share must be 0.90 or more.
- The bound of all inputs at the margin decides the smallest count. Thus 35 inputs can pass, and a cell with fewer inputs reads `too few inputs`, with the count.
- A cell of 1,260 inputs needs 1,155 inputs at the margin, a share of 91.7 %.
- A cell that passes reads `holds, no search read` until the search for hard inputs has read it. Then it reads `solved` if the search finds nothing past the margin.
- A search hit makes the region `open` and shows the input. A cell under the bound also reads `open`, with its distance.
- `pack.gapToOpt` compares with a known best value, so its margin stays 0 plus a numeric tolerance.
- `pack.gap` has a margin of 0 until the exact runs measure the slack of the bound. Then a cell takes a high quantile of this slack, with its run.
- A margin of 0 reads `optimal on N inputs`. A measured slack reads `within the bound's slack on N inputs`.
- A row of `pack.gap` from a run before the change of that measure reads `not read on the current measure`. A row of any measure with no read at the margin reads the same. These rows show no distance.
- The best strategy of a row is a pick after the fact: the same inputs choose it and score it. The selector column shows the figure that a user gets.
- The Wilson bound counts the inputs as independent. This page does not prove that they are independent.
- A strategy can also lead a weekly corpus. The count of weeks led needs 4 weekly points.

A snapshot writes `atMargin`, the count at the margin of the rule, in each cell. Regenerate the snapshot after a change of a margin: a file with another margin reads `not read on the current measure`.

## The corpus coverage

The script `bench/corpus-cover.ts` gives the coverage of the taxonomy as numbers (k50). It reads the manifests in `bench/corpora/`, and it generates no input. The cell of a spec comes from `cell` of its generator.

```sh
node bench/corpus-cover.ts [--out <file>]
```

The default output is `packages/site/data/corpus-cover.json`. A test compares that file with the output of the script, so a new corpus needs a new file. The results page shows the numbers, a grid of the dimension pairs and the inputs of each pair.

The output has three counts, for the union of the corpora and for each corpus:

| Count | Meaning |
| --- | --- |
| `cells` | The distinct cells of the specs, against the product of the 10 dimensions |
| `pairs` | The distinct pairs of values of two dimensions, against all the pairs |
| `values` | The values with an input. `empty` lists the other values |

Read these limits:

- The product counts cells that no input can be. So `cellShare` is a lower limit, not a target.
- The dimensions are `containerSize`, `containerShape`, `obstacles`, `itemShape`, `rotation`, `sizes`, `count`, `order`, `groups` and `mode`. `obstacleMove` is not a dimension here, because only a cell with obstacles has it. A cell has no `objective`.
- A cell is the statement of the generator. The script does not compare it with the generated input.
- `pack-adversary-v1`, `pack-adversary-v2` and `pack-adversary-v3` have no specs, so the script lists them in `skipped`.
- A value outside `COVER_DIMENSIONS` stops the script with a `RangeError`.

## The space coverage

The script `bench/coverage.ts` tells how much of the space of strategies and inputs a regression tree can predict (k105). It reads the records and the manifest of one run.

```sh
node bench/coverage.ts --records <folder>/records.jsonl --corpus <folder>/corpus.json --out coverage.json --run <id> --date YYYY-MM-DD
```

The options `--folds` (5), `--seed` (1) and `--by input|spec` (`input`) change the held-out test. The script prints one line for each measure.

With `--min-records <n>`, a run with fewer measured records gives a note in the output file. The script then stops without an error.

The job `merge` of `bench.yml` starts the script after the merge, with `--by spec` and `--min-records 50`. It writes `coverage.json` into the artifact `bench-<corpus>`.
Its lines also go into the summary of the job. A merged folder without records gives a note, and the step stops without an error.

With `--sample <dir>`, the script adds the section `sampled`: the held-out test on the whole space. [The whole space (sampled)](#the-whole-space-sampled) tells more.

### The features

- The strategy features come from the named config of `packSpace`. Each stage gives its option, and each param of the option gives one feature.
- A meta option gives `stage.combine`, its params, and the stages of its one member. A meta option with more members gives `combine.members`.
- The input features are the cell of the input, its family (`generator@version`) and each param of its spec.
- A feature with more than 8 numeric levels goes into 4 bins. Each bin holds the same count of levels. The bins make the cells.

### The model

- The model of each measure is a regression tree. It splits a numeric feature at a threshold and another feature at one value.
- Each split gives the largest drop of the squared error. Each leaf gives the median of its records. The depth is 12 or less, and each leaf has 3 records or more.
- The baseline gives the median of the training records to each record.
- The test is k-fold. A seeded shuffle puts each input into one of 5 parts. The tree learns on 4 parts and predicts the fifth part.
- With `--by spec`, each spec goes into one part with all its seeds. This test is stricter, because the model sees no seed of the spec.
- The same records and the same seed give the same summary.

### The tolerances

These are the current values. A change of a tolerance changes the shares of all later points of the trend.

| Measure | Scale | Tolerance |
|---|---|---|
| `pack.fill` | linear | 0.02 |
| `pack.gap` | linear | 0.02 |
| `pack.overflow.excessArea` | linear | 0.02 |
| `ms` | `log10`, from 0.001 ms | 0.15, a factor of 1.41 |

A skipped record and a value that is not finite count as missing.

### The summary

- `model` and `baseline` give the mean absolute error, the median absolute error and the share of records within the tolerance. The values are raw, with no transform.
- `skill` is 1 minus the model error over the baseline error. A skill of 0.7 tells that the model removes 70% of the error.
- `indices` give the first-order index of each feature: the variance of the means of its levels over the full variance.
- `explained` gives the same index for the strategy, the input spec and the two together. `noise` is 1 minus the joint index. The seeds cause it.
- A cell is one strategy with one bin of each dimension of a family. The space is the sum, over the families, of the products of their bin counts, times the strategy count.
- A cell is covered when it has records and the mean held-out error of its records is at the tolerance or below.
- `share` is the covered cells over the space. `shareOfMeasured` is the covered cells over the cells with records.

### Read it

- A high share tells that the records predict the measure on most of the space. A new run in a covered cell tells little new.
- A low share tells where to measure next. Look at the features with high indices first.
- A high `noise` tells that the seed changes the measure much. More seeds help, but a better model does not.
- An outlier changes the mean error and the indices much. Compare `medianAe` and `mae` before you trust a low index.
- `pack.gap` has a long tail. Its median error is much lower than its mean error.

### The whole space (sampled)

The share of the cells is a share of the bench grid: the named entries of `bench/entries.ts` on the inputs of one corpus. That grid is a very small part of the space (k112).
The script `bench/sample-space.ts` draws random pairs of a config of `packSpace` and an input. Then `coverage.ts --sample` tests the grid model on these pairs.

```sh
node bench/sample-space.ts --out <folder>/sample --n 400 --seed 1
node bench/coverage.ts --records <folder>/records.jsonl --corpus <folder>/corpus.json --out coverage.json --by spec --sample <folder>/sample
```

The draw of a pair:

1. The family is uniform over `corpusFamilies`. Each active dimension is uniform over its supported values or its range, on the scale of the dimension.
2. The knobs `margin` and `gap` are relative to the median side of the items (k118). The option `--knobs absolute` gives the draw of k112: uniform from 0 to 32. The option `--no-knobs` keeps them at 0.
3. An input with more boxes than `--max-count` (1000) goes back. An input that its generator refuses also goes back.
4. The config is uniform over all configs of `packSpace`. The script counts the configs of each option exactly, with big integers, and picks in proportion.
5. Each value of a discrete param counts as one config. A real param counts as one config, and its value is uniform on its scale.
6. A config goes back when `checkConfig` refuses it for the shapes of the input, or when the packer refuses its cell. The script then draws a new config.

- Step 6 is rejection sampling. Thus the draw is uniform over the configs that the input accepts.
- After 20 configs that go back, the script draws a new input. `sample.json` gives the rejection rates and their reasons.
- With `--draw option`, each top option (the base configs and each meta option) gets the same chance. The draw in each option stays uniform.

The relative knobs of roadmap item k118 (`--knobs relative`, the default):

1. Each knob takes one random number `u`. A value `u` below 1/3 gives the ratio 0. Each other value gives a ratio `r` from 0.01 to 0.5 on a log scale (`knobRatio`).
2. `resolveDraw` generates the input with the knobs at 0, and takes the median of the widths and the heights of its items (`medianSide`).
3. The knob is `r` times that median side, with 3 decimals, in the supported range of the dimension (0 to 32).

- An absolute knob also takes one random number. Thus a pair has the same family, params, seed and config with each scale. Only the knobs change.
- A record has the absolute values in `knobs`, so `bench/coverage.ts` generates the input again. A relative draw also adds `knobRatios`.
- `sample.json` gives the scale in `knobScale`. The pinned configs of the tests use `knobs: false`, so they do not change.
- The cause: an absolute margin of 30 on items of side 4 leaves no room for the items. Then the sample measures mostly overflow.
- Most configs of `packSpace` are portfolios with 5 members. Thus a uniform draw gives almost only portfolios. The option `option` gives the other meta options a chance.
- Pair `i` reads its own random stream of the seed. Thus the same seed gives the same pairs, and a larger `--n` keeps the first pairs.

The script packs each pair two times, to check that the output does not change, then times it with `--repeats` (1). It measures the pair like `bench run`.
Since k121, each warm-up pass and each timed pass also counts for `deterministic`.
It writes `records.jsonl` (`layout-record/1`, with the config and the input of each pair) and `sample.json` (the counts, the rejections and the hard breaks).

The pairs that are not deterministic (the count `nondeterministic` of `sample.json`):

- Only a config with the param `limitTime` set to `true` can give two different outputs. The clock of the time limit cuts a different member on each run.
- The k112 sample found one such pair. Since k121, the default draw gives no config with a clock limit ("The determinism gate").
- Since roadmap item k117, the param `limitWork` gives the work limit `budgetWork` (`docs/PACKER.md`, "The work budget"). It cuts at the same member on each run.
- The script draws `limitWork` and `budgetWork` like each other param. Each of the 4 values of `budgetWork` counts as one config.
- Thus 4 of 5 configs of a portfolio or of `restarts` have the work limit, and 1 of 2 configs have the time limit.
- The small list of `budgetWork` keeps the trend of the k112 coverage comparable. A list of 256 values gave the work limit to 256 of 257 configs.

The held-out test:

- The tree of each measure learns on all the records of the grid. The baseline is the median of the grid.
- The features of a sampled pair come from its config and its input, the same as the features of the grid. The grid has no knobs. Thus the tree ignores them.
- A new value of a numeric feature falls between the levels of the grid. Another new value goes to the side "no" of each split.
- A pair is a hit when its error is at the tolerance or below. `share` is the hits over the pairs with a finite value.

The Wilson interval:

- `wilson` gives the Wilson score 95% interval of the share, with `k` hits of `n` pairs and `z` 1.96.
- The interval stays from 0 to 1. It is correct for a share near 0 or near 1, and for a small `n`. A normal interval is not.
- 400 pairs give a half width of approximately 0.05 or less. No pair gives the interval from 0 to 1.

Why the two numbers differ:

- The grid number tests new specs of the corpus, but only with the named entries. The whole space tests new configs, new families and new param values.
- The grid number is a share of cells. The whole-space number is a share of pairs, and each pair has the same weight.
- Thus a high grid number with a low whole-space number tells that the records cover the bench, but not the space.

The job `merge` of `bench.yml` starts the sampler with the input `sample` (400). The value 0 turns it off. The sampler stops after 25 minutes with the pairs that it has.

The shards of a sample (k120):

```sh
node bench/sample-space.ts --out <folder>/s0 --n 400 --seed 1 --shard 0/4
node bench/sample-space.ts merge --out <folder>/sample <folder>/s0 <folder>/s1 <folder>/s2 <folder>/s3
```

- The option `--shard j/S` measures one contiguous block of the pairs 0 to `n - 1`. It does not go with `--pairs`.
- The blocks come from `shardInputs` of `bench/shard.ts`.
- Each pair reads its own random stream. Thus the joined shards of a uniform draw are equal to the sample without shards.
- A stratified draw closes a stratum after its misses, so its shards can differ from one sample.
- The command `merge` fails on a missing shard, a shard that is present two times, a shard that the time limit stopped, or other options.
- Thus a merged sample has all its pairs. The 12-minute limit of one job cut a held-out sample at 125 of 400 pairs.

### The determinism gate (k121)

A pair that is not deterministic without a clock limit is a bug. Thus it fails the run.

- `hasClockLimit` of `bench/run.ts` tells if a config has a clock limit: `limitTime` `true` or a `budgetMs`, in the members too.
- A sampled record has the field `clock` with this value.
- `bench/main.ts run`, `bench/main.ts merge`, `sample-space.ts`, `active.ts` and `coverage.ts` write their files first.
- Then each one exits with the code 1 when a record without a clock limit is not deterministic. It shows the pairs that fail.
- `summary.md`, `sample.json` and `coverage.json` give two counts. `nondeterministic` counts all the pairs that are not deterministic.
- `nondeterministicClock` counts the pairs of `nondeterministic` with a clock limit. They do not fail the run.
- `coverage.json` has the section `determinism`: the counts of the grid, of the sample and of the active sample, and `passed`.

Why the clock limits are outside the coverage:

- A clock limit stops a search after a time. The output then depends on the speed and on the load of the computer.
- Thus a result with a clock limit measures the computer, not the algorithm. No model of the config and the input can predict it.
- The default sample draws from `clockFree` of `packSpace`: the param `limitTime` is always `false`.
- The stratified, uniform, option and active draws thus give 0 pairs with a clock limit. The 29 strata stay the same.
- `packSpace` keeps the clock limits. The option `--timing` of `sample-space.ts` draws them only on request.

The option `--timing`:

- `off` (the default) draws no clock limits.
- `stratum` adds the timing stratum `clock:1` after the 29 strata. It draws the configs of `portfolio`, `cell-portfolio` and `restarts` with `limitTime` `true`.
- `stratum` goes only with `--draw stratified`. The coverage does not read the pairs of `clock:1`, and `sampled.clockPairs` counts them.
- `mixed` draws from the whole space, as before k121. Pair `i` of a sample with `mixed` is pair `i` of the samples of k112 to k118.

The option `--pairs 16,20` measures only those pairs of the sample. Each pair reads its own random stream, so pair 16 is the pair 16 of the full sample.

The pair 16 of the k118 sample (run 40815224148) was not deterministic:

- Its config is `restarts` with `limitTime` `true`, `budgetMs` 2.61 and a work limit of 64000. The input is `ladder@1` with the seed 1019521697.
- With `limitTime` `false`, 10 packs give one hash. The test `bench/determinism.test.ts` pins it.
- With a clock limit of 1 to 6 ms, a local computer gave from 1 to 16 restarts, and two hashes in 40 packs. The CI computer is slower. These local counts show the cause only. They are not a time result.
- The portfolio of the k116 run with `budgetMs` 2.04 has the same cause.

The test `bench/shuffle.test.ts` packs each bench entry and 24 sampled configs on 3 inputs, 5 times each, in a shuffled order. Each pair gives one hash.

### The strata

A uniform draw gives almost only portfolios with 5 members. Thus its share tells little about the other families (k115).
A stratum is a strategy family with one size. `strataOf` and `stratumOf` of `bench/sample-space.ts` make the strata from the config.

- A base config has the family of its option of the stage `placement`, and the size 1. The 11 base families of the registry are `rows`, `skyline`, `shelf`, `maxrects`, `guillotine`, `push`, `bottom-left`, `best-fit`, `hole-degree`, `circle-quasi-physical` and `circle-threshold`.
- A meta option of the stage `combine` is its own family. Its size is its count of members.
- `portfolio` has 2 to 5 members. Each count is one stratum, from `portfolio:2` to `portfolio:5`.
- `cell-portfolio` has a pool. Each value of its param `k` is one stratum: `cell-portfolio:cell`, `cell-portfolio:2` and `cell-portfolio:3`.
- `select` has 2 members. `aspect-fit`, `restarts`, `bbox`, `ruin-recreate`, `overlap-min`, `anneal`, `genetic`, `tabu`, `relax` and `force` have 1 member.
- Each one is one stratum. The family of their member does not count.
- Thus `packSpace` has 29 strata. The id of a stratum is `<family>:<size>`, for example `portfolio:3`.
- A new option of `placement` or `combine` gives new strata.
- A search of the stage `local-search` is a family of its own, for example `local-search.anneal:1`. Its draw gives each placement the same chance.

```sh
node bench/sample-space.ts --out <folder>/sample --n 400 --seed 1 --stratify
```

The stratified draw:

1. Pair `i` takes the stratum `i` modulo the count of the strata. Thus the counts of the strata differ by 1 or less, also after the time limit.
2. The config is uniform over the configs of its stratum. The draw of the input and the rejections stay as in the uniform draw.
3. A rejected config goes back, and the script draws a new config of the same stratum.
4. The same seed gives the same pairs. `--draw stratified` is the same as `--stratify`. The default draw stays `uniform`.
5. A pair tries 200 inputs and 20 configs for each input. A pair that finds no input and config is a miss of its stratum, not an error.
6. One miss closes the stratum (`MAX_STRATUM_MISSES` is 1). The later pairs of a closed stratum draw nothing and count as missed.

The cap keeps the cost of a stratum that no sampled input accepts to 200 inputs and 4000 configs.
For example, `hole-degree`, `circle-quasi-physical` and `circle-threshold` pack only circles, and no corpus family gives circles. Thus `hole-degree:1`, `circle-quasi-physical:1` and `circle-threshold:1` get no pairs.
A stratum that some inputs accept gets a miss only when 200 inputs in a sequence refuse it.

`sample.json` of a stratified sample has `draw: "stratified"` and the field `strata`.
Each stratum has the exact count of the configs (`configs`), the measured pairs (`pairs`) and the missed pairs (`missed`).

The script `coverage.ts --sample` adds the section `strata` next to the section `sampled`. The section `sampled` does not change.

- `stratumOf` gives the stratum of each pair from its config. Thus a uniform sample also gets strata, but most of them have few pairs.
- Each stratum gets its hits, its share and its Wilson 95% interval, with the errors of the section `sampled`.
- A stratum without pairs has the share `null` and the interval `null`, not 0. It is not in the mean.
- With the strata of `sample.json`, each stratum of the section also has its `configs` and its `missed` pairs.
- With the strata of `sample.json`, the section has only those strata. A stratum that the code added after the run gets no row.
- For example, the CI run `40805165103` came before `ruin-recreate:1` of k79. Thus its section has 18 strata.
- `equal` is the mean of the shares of the strata with pairs. Each stratum has the weight `1/k`.

The interval of the mean:

- For the variance, each stratum gets the adjusted share `p = (hits + z²/2) / (n + z²)` of Agresti and Coull, with `z` 1.96.
- The variance of the mean is the sum of `p (1 - p) / (n + z²)` over the strata, divided by `k²`. The standard error `se` is its square root.
- The interval is the mean of the shares (`equal.share`), plus and minus `z` standard errors, from 0 to 1. Thus `low <= share <= high` always.
- The adjustment gives a variance above 0 to a share of 0 or 1. It does not move the center of the interval.
- Before the fix of k115, the center was the mean of the adjusted shares. Each stratum added approximately `1.92 / (n + 3.84)` to it.
- Thus with 22 pairs for each stratum, the old interval of a small share started above the share.
- 400 pairs give 21 or 22 pairs for each stratum. The half width of the mean is then approximately 0.05 or less.

Why the two numbers differ:

- The uniform number weights each config the same. Thus it is approximately the share of `portfolio:5`.
- The mean over the strata weights each family and size the same. A low mean with a high uniform number tells that the grid misses the small families.

The input `stratify` of `bench.yml` (default `false`) adds `--stratify` to the sampler.

### The input features and the active draw (k116)

The first stratified run of k115 found that the sampled inputs are far from the corpus.
The median `pack.fill` of the 378 sampled pairs is 0.303. The median of the corpus records is 0.912.

Many sampled inputs have a fixed container that is too small for their items. Most of their items are then forced out.
Thus the share of `pack.fill` was 0.136 or less in each stratum. The cause is the inputs, not the configs.

#### The headline measure `pack.gapToBound`

Before k118, `pack.gap` was not a share. It was `result/bound − 1`, so it had no upper end. The section "The values of `pack.gap`" below gives the cause. Since k118 it is a share from 0 to 1.
The record measure `pack.gapToBound` of `bench/gap-to-bound.ts` is the headline measure of the coverage. It is from 0 to 1 in each region.

1. The placed items go into a free container without obstacles. `objectiveBound` of k51 gives the lower bound of their hull area.
2. The upper bound of the fill is the area of the placed boxes over that hull bound, at most 1.
3. The value is `1 − pack.fill / upper`, clipped to 0 and 1.

- A hull bound of 0, or no bound, gives the upper bound 1. Then the value is `1 − pack.fill`.
- A layout without a placed item has no value. The record does not have the measure.
- The bound counts the margins of the items and, since k118, the gap between the items (`hull.margin`).
- `pack()` and the other measures do not change. `pack.fill` stays a measure of the coverage.

#### The input features

The option `--features input` of `coverage.ts` gives the model features of each input, in place of the family and its params.
The default stays `--features family`. The pure function `inputFeatures` of `bench/input-features.ts` computes them.

| Feature | The value |
|---|---|
| `in.count` | The count of items |
| `in.locked` | The count of locked items |
| `in.fill` | The sum of the item areas over the container area, with 2 digits. A free container gives `-1`. |
| `in.side.max` | The largest item side over the fixed container side |
| `in.margin`, `in.gap` | The margin and the gap over the mean item side |
| `in.aspect.mean`, `in.aspect.spread`, `in.aspect.max` | The aspect ratios of the items |
| `in.area.cv` | The coefficient of variation of the item areas |
| `in.fixed`, `in.container` | The fixed sides and the shape of the container |
| `in.obstacles`, `in.items`, `in.turnable` | The obstacles, the shapes of the items and the turnable items |

- `in.fill`, `in.side.max`, `in.margin` and `in.gap` tell the forced overflow before a pack.
- The script regenerates each sampled input from its generator, its params, its seed and its knobs. It then checks the input hash.
- Each value is a text with 2 digits, so the tree splits on it as on the other features.

#### The forced-overflow split

`coverage.ts --sample` splits the share of each measure in two parts.
A pair is forced-overflow heavy when its `pack.overflow.forcedArea` is 0.5 or more (`FORCED_HEAVY`).
The field `forced` of the section `sampled` gives `heavy` and `rest`, each with its pairs, its hits, its share and its Wilson interval.
Each measure has the split, `pack.gapToBound` too.

#### The family prior

The section `sampled` gives two shares of each measure. The field `share` gives each pair the same weight, as the sampler draws them.
The field `prior` gives each generator family a weight. `bench/prior.ts` computes the weights.

- The weight of family `f` is `prior(f)`. Its pairs share it, so each pair has the weight `prior(f) / n(f)`.
- The share is `Σ prior(f) · share(f)`, divided by the weight of the families with pairs (`covered`).
- A sampler family without a weight gets the weight 0. The field `zero` gives the count of its pairs.
- The interval is the Wilson interval with the effective count of Kish, `(Σw)² / Σw²` (`nEff`).
- No pair of a family with a weight gives the share `null`.
- The field `families` gives each family with a weight: its weight, its pairs and its hits.
- The rounds of the active draw and the evaluation sample after each round also give the share with the prior.
- Their field `priorCount` gives `nEff`, `weighted` and `zero` of that share.

The effective count `nEff` tells the precision of the share. A share with the prior and `nEff` 30 is approximately as precise as a uniform share of 30 pairs.
The sampler draws each family with the same chance. A family with a large weight and few pairs thus makes `nEff` small.

##### The kinds of the prior (k122)

The prior is a parameter. The option `--prior` gives the kind, and `--prior-power` gives the power of `tempered`.

| Kind | The weight of a family |
|---|---|
| `family-flat` | The same weight for each sampler family, also a family with no inputs in the corpora. This is the default. |
| `union` | Its share of the distinct inputs of all the committed corpora. |
| `tempered` | Its count of `union` to a power from 0 to 1, then scaled. The default power is 0.5. The power 1 gives `union`. |
| `corpus` | Its share of the inputs of the grid manifest only. |

- The headline is `family-flat`. A realistic input means the families, not the count of the grids in the corpora.
- With another headline than `union`, each measure of `sampled` also has `priorBeside`: the share with `union` and its effective count.
- The field `strata` of the basis gives the `adversary` family apart. It has no weight, and the sampler does not draw it, so it has no share.
- `bench/paired-arms.ts` does not read the prior. Thus the fold verdict of the nightly control does not change.
- The headline changes the published prior share of the coverage. The uniform share and the grid numbers do not change.

##### The union of the corpora (k119)

The prior `union` uses all the committed corpora of `bench/corpora`.

1. Each corpus gives its inputs: each spec with each seed, or each input with its generator.
2. The union keeps each distinct input one time. Two inputs are the same when their family, params and seed are the same.
3. The key of a family is `<name>@<version>`, as the sampler counts its pairs. Thus `rect-grid@1` and `rect-grid@2` are 2 families.
4. `samplerFamilyOf` maps each corpus family to the sampler family with the same key. `PRIOR_ALIASES` gives the exceptions.
5. The weight of a family is its count of inputs over the inputs of all the sampler families.

- The order of the corpora does not change the weights.
- A sampler family without inputs in the corpora gets the weight 0. The field `absent` of the basis lists it.
- A corpus family that the sampler does not draw gives no weight. The field `unmapped` of the basis lists it.
- The inputs of `pack-adversary-v1`, `pack-adversary-v2` and `pack-adversary-v3` are searched worst cases, not draws of their origin family. Thus `adversary@1`, `adversary@2` and `adversary@3` are unmapped.

The field `prior` of `coverage.json` keeps the basis: its kind, its corpora, its inputs and the weight of each family. The job summary shows it too.

On 2026-10-29, the union has 12 corpora: `pack-adversary-v1`, `pack-anchor-v1`, `pack-classes-v1`, `pack-free-v1`, `pack-holdout-v1`, `pack-known-v1`, `pack-screen-v1`, `pack-select-v1`, `pack-select-v2`, `pack-strip-v1`, `pack-worst-v1` and `smoke-v1`.
They give 8316 distinct inputs. Each of the 20 sampler families has inputs, so no family has the weight 0.

| Family | Inputs | Weight |
|---|---|---|
| `rect-grid@1` | 4290 | 0.5159 |
| `rect-grid@2` | 2160 | 0.2597 |
| `berkey-wang@1` | 300 | 0.0361 |
| `hopper-turton@1` | 252 | 0.0303 |
| `perfect-cut@1` | 216 | 0.026 |
| `martello-vigo@1` | 200 | 0.0241 |
| `burke-kendall-whitwell@1` | 156 | 0.0188 |
| `beasley-gcut@1` | 120 | 0.0144 |
| The other 12 families | 622 | 0.0748 |

The grid families have 78% of the weight. Thus the pairs of `rect-grid` decide the share with the prior, and `nEff` stays small.

#### The active draw

The script `bench/active.ts` draws the pairs where the model knows least. It measures them in rounds.

```sh
node bench/active.ts --out <folder>/active --records <folder>/records.jsonl --corpus <folder>/corpus.json --n 400 --seed 1 --features input
```

1. The script draws a pool of `20 × n` candidate pairs (`--pool 20`). Candidate `c` is in the stratum `c mod S`, with the `S` strata of `strataOf`. Thus the strata of the pool are equal, as in k115.
2. The script checks each candidate with `checkConfig` and does not pack it. `maxOverlapMoves` of k80 also caps the moves of `overlap-min` in the pool.
3. Each round fits 5 trees of the folds by spec for each measure. The rows are the grid and the measured active pairs.
4. The score of a candidate is the mean over the measures of its scaled fold spread (`--score spread-iqr`, the default).
5. The round packs the candidates from the highest score down, with the diversity rule below. A tie goes to the lower candidate index.
6. Each round has `floor(n·k/R) − floor(n·(k−1)/R)` pairs, with `R` rounds (`--rounds 4`).
7. After a round, its measured pairs join the rows. The next round then fits the trees again.

The score `spread-iqr` of one measure is the standard deviation of the 5 predictions over the scale of the measure, at most 3 (`SCORE_CAP`).

- The scale is the interquartile range of the values of the measure in the rows, or the tolerance when the range is smaller.
- Thus a measure with a wide range, as `pack.gap`, does not decide the score alone.
- The cap stops one measure with very large values. Thus the other measures also count.
- `--score fold-spread` gives the score of the first version: the spread over the tolerance, without a cap.

The diversity rule of a round:

- A stratum gets at most `ceil(quota / S)` pairs in one round. Since k80, `packSpace` has 20 strata.
- A candidate with the stratum and the generator of an earlier pick of the round waits.
- When only these candidates are left, the rules give way. Thus each round gets its quota.

Why the fold spread:

- The trees of the folds disagree where the rows do not decide the value. There, the held-out error is large.
- The spread needs no measured value of the candidate. Thus the script scores 8000 candidates without a pack.
- The score uses `pack.gapToBound`, `pack.fill`, `pack.gap` and `pack.overflow.excessArea`. It does not use `ms`, because a time is different at each measurement.

The same seed, the same grid and the same pool give the same pairs. Each candidate has its own random stream `candidate-<c>`.

The control arm (k120, `--arm control`):

- The control arm draws the same pool, with the same quotas, the same caps and the same `nextPick`.
- Each round takes the candidates in a seeded random order (`controlOrder`) in place of the score order. Thus the arm tells what the score adds.
- The order is a Fisher and Yates shuffle with the stream `control-round-<k>` of the seed, from `random` of `@mark1russell7/rigor-generators`.
- The trees of the control arm learn only on the grid and on the pairs of the control arm. The records keep the score of this model.
- `sample.json` has `active.arm` with the value `control`. The active arm has no field, so its files stay the same as before k120.

The fold seeds (k120, `--fold-seed <r>`):

- The fold seed sets the folds of the score and the stream of the control order. The pool reads only `--seed`.
- Thus the fold seeds of one `--seed` give repeats of one draw with other models. The pool and the evaluation sample stay the same.
- Without `--fold-seed`, the score uses the seed of the coverage (1), and the control order uses `--seed`. The files stay the same as before.
- `sample.json` has `active.foldSeed` only when the option is present.

The paired test of the two arms (k120, `coverage.ts --active <dir> --control <dir> --sample <dir>`):

- Each arm gives one model: the grid and all the pairs of the arm. Both models predict the pairs of `--sample`.
- For each pair, d is the hit of the active model minus the hit of the control model.
- The test of a measure is the exact McNemar test: the two-sided `signTest` of the pairs where only one model hits.
- `holm` corrects the p of the measures at the level 0.05. A measure with `reject` has a change.
- The section `paired` also gives mean(d) with a 95% bootstrap interval (10 000 samples, the seed `k120-paired-<measure>`).
- The module `bench/paired-arms.ts` uses only `@mark1russell7/rigor-statistics`. It has no verdict logic of its own.

The result over the fold seeds (k120, `node bench/paired-arms.ts --out <file> <coverage.json> ...`):

- The command reads the section `paired` of the coverage summary of each fold seed. It needs 5 summaries or more.
- For each measure, `noiseVerdict` of rigor-statistics gives `floor`: the larger of 2 sample SD of the mean(d) and `PAIRED_MARGIN`.
- The margin is 0.05: 1 more prediction in 20 within the tolerance. A smaller gain does not pay for the per-round model fits of the active arm.
- The outcome is `gain` or `loss` only when the mean of the mean(d) is more than `floor` from 0. Otherwise it is `noise`.
- When each seed gives the same mean(d), the outcome is `no-spread`: the seeds pick the same pairs, so the seeds test nothing.
- `rejects` gives the count of the seeds where the Holm correction finds a change.

The nightly control (k120, `coverage-nightly.yml`):

The first valid result of the control (k120):

Run [41769257557](https://github.com/metrograph-labs/packing/actions/runs/41769257557) has 5 of 5 valid cells, and each held-out sample has 400 of 400 pairs. A push of commit `92d441a` started it, not the Monday schedule. A positive value tells that the active arm is better than the control.

| Measure | mean(d) over the seeds | Floor | Seeds with a Holm change | Outcome |
| --- | --- | --- | --- | --- |
| `pack.gap` | 0.0506 | 0.05 | 1 of 5 | `gain` |
| `pack.gapToBound` | -0.0297 | 0.05 | 0 of 5 | `noise` |
| `pack.fill` | -0.014 | 0.05 | 0 of 5 | `noise` |
| `pack.overflow.excessArea` | -0.0225 | 0.0704 | 1 of 5 | `noise` |
| `ms` | -0.0525 | 0.2056 | 3 of 5 | `noise` |

- The active draw beats the control on 1 measure of 5, by 0.0006 over the floor.
- All 5 seeds of `pack.gap` are positive, but only 1 seed has a Holm change.
- Do not read this as a general gain of the active draw. The 4 other measures show no gain.
- The Monday run repeats the test with the same seeds and new code.
- The gain did not repeat. The runs 47817843229, 49355146542 and 50773584591 of December each have 5 of 5 valid cells and read `noise` on all 5 measures. Their mean(d) of `pack.gap` is from -0.0138 to -0.0077.

- A push does not start the workflow. The grid takes approximately 3 hours, and a start from a merge does not pass the check of the free CI slots.
- Thus a change of `src`, or of a file of the draw or the verdict, shows in the next Monday run, not at once. To read it earlier, start the workflow by hand.
- A cancelled run writes no `cells.json`, so the records show only the runs that finished. A weekly run and a manual run have different groups, so one does not hold the other.
- A person can also start the workflow, with other inputs.
- It also starts each Monday at 02:52 UTC as the control. The same seeds and the same code give the same result.
- Each arm has a work budget of 4 rounds of 100 pairs, the same for both arms. Thus a cell is the same on each runner.
- The 60 minutes of `--max-minutes` are only a timeout. An arm that the timeout stops, or an arm with no summary, voids its cell.
- The first timeout was 12 minutes. In run [41735018676](https://github.com/metrograph-labs/packing/actions/runs/41735018676), it stopped 4 of the 5 control arms, at 382, 219, 195 and 196 of 400 pairs. Only 1 of 5 cells stayed, so the run has no verdict.
- The new timeout comes from that run. The slowest arm gives 12 x 400 / 195 = 24.6 minutes, and the arm that finished took approximately 10 minutes. The limit is 24.6 + 14.6 = 39.2, so 40. This is an estimate from arms that the timeout stopped, because the run has no finished slow arm. A later run replaces it.
- The timeout of 40 minutes made the weekly workflow red on 11-23 and on 11-30. Each time, it stopped the arm `control` of seed 1, so only 4 of 5 cells stayed.
- That arm is the slowest arm. It took 33.0 minutes on an Intel Xeon 6975P-C in run [43795039930](https://github.com/metrograph-labs/packing/actions/runs/43795039930).
- In run [46418742172](https://github.com/metrograph-labs/packing/actions/runs/46418742172), it drew the same candidates in its first 3 rounds on an Intel Xeon Platinum 8573C. Each timed pack took 1.28 times as long, and the timeout stopped it at 393 of 400 pairs.
- The speeds of the runners come from the pairs that two arms of these 3 runs share. The AMD EPYC 7763, the Xeon Platinum 8573C and the Xeon Platinum 8370C are the slowest. They are approximately 1.3 times slower than the Xeon 6975P-C.
- Thus the arm needs approximately 33.0 x 1.3 = 43 minutes on the slowest runners. The timeout is 60 minutes, a margin of 1.4 times. The job limit is 80 minutes.
- In run [45102865389](https://github.com/metrograph-labs/packing/actions/runs/45102865389), with older code on an AMD EPYC 7763, the timeout stopped the same arm at 243 of 400 pairs. The cause of that slow run is not known. A run as slow as that run fails also with 60 minutes.
- The records of that arm hold approximately 1.5 minutes of timed packs, and each pair packs 4 times. Thus most of the time of the arm is not in its timed packs.
- A slow first pack stops at its cap. A worker thread makes that pack first, and the draw stops the worker at `--max-pair-seconds` (`bench/pack-guard.ts`). Before, the pack went to its end, and one pack could take many minutes.
- The main thread then makes its own first pack, so the timed passes have the same warm code. Thus a guarded pair packs one time more.
- The active draw also stops the worker at the end of `--max-minutes`, and it reads the clock in the scores of a round. Then `stopped` is `time`, and the arm keeps its records.
- Each pair writes one line to the log: its time, its input, its config and its result. Thus a stopped job names its slow pairs.
- Without the worker, each pair packs 4 times: the first pack, the determinism pack, the timed pack and the pack of the next seed.
- In run [42553495678](https://github.com/metrograph-labs/packing/actions/runs/42553495678), the job limit of 60 minutes stopped 4 arms, and the arm `control` of seed 4 stopped at 390 of 400 pairs. Only 1 of 5 cells stayed.
- The 2 finished arms that show the cause are `control` of seeds 2 and 4. In each, one `raster-nofit` config with 163 trials on 179 boxes had a first pack of 600 and 751 seconds. All the arms read the same pool, so each arm can meet that candidate. The stopped arms wrote no records.
- Thus the active draw sends a candidate back as `slow` when its first pack takes more than 60 seconds (`--max-pair-seconds`). The next slowest first pack of that run was 22 seconds. A slow candidate costs 1 pack, and the reason count `slow` of `sample.json` shows it.
- The limit reads the clock. The rule is the same for both arms, but a slow candidate does not leave the record.
- Each cell of `cells.json` keeps the slow candidates and the pairs of each arm, also a void cell. The step summary of the verdict gives the count and the share of each arm.
- When the slow shares of the two arms differ, the line of the cell says so. Then the arms measured different sets of candidates, and the cap can favor fast strategies.
- `bench/nightly-plan.ts cells` writes the record `cells.json`: the commit, the event, each cell and the seeds of the cells that are not void.
- The job `grid` packs the corpus `pack-classes-v1` with `bench.yml` (by `workflow_call`) and no sample.
- The grid has the wall budget of each pair and a job limit of 130 minutes, so the pairs stop at 120 minutes. A slow entry keeps the rows that it finished. In run [41949891960](https://github.com/metrograph-labs/packing/actions/runs/41949891960), the limit of 120 minutes cut `raster-nofit` with no row, and `near-rects` took 42 minutes. Both are over the earlier limit of 30 minutes, and a cut job fails the grid, so the arms do not start.
- The jobs `sample` pack the held-out sample of 400 pairs in 4 shards, with no time limit. The job `held-out` joins them.
- The merge fails on a missing pair. Thus each arm is tested on all the pairs of the sample.
- Each job `arm` draws one arm (active or control) with one fold seed (1 to 5) on the same grid and pool.
- The job `verdict` gives the paired test of each cell that is not void, then the result over the fold seeds, in the artifact `nightly-verdict`.
- The predictions `packing-k120-nightly` and `packing-k161-weekly-budget` tell the expected outcomes. A change of the inputs needs a new prediction first.

`coverage.ts --active <dir>` adds the section `active`. It has the features, the score, the pool and one entry for each round.

- The round 1 pairs are tested against the grid model. A later round is tested against the grid and the earlier rounds.
- Each round gives its pairs, the hits, the share with its Wilson interval and the MAE.
- With `--sample`, each round also gives the share of the sample after the round. The start gives the share of the grid only.
- The pairs of a round are not a uniform sample. Thus the share of a round is not the coverage of the whole space.

#### The values of `pack.gap`

In the 378 pairs of the first stratified run, 335 pairs have a `pack.gap`. 177 of them are above 1, and the largest is 4100.
In the corpus records, the largest `pack.gap` is 2.9.

| Bound kind | Pairs | Above 1 | Median | Largest |
|---|---|---|---|---|
| `placed.free` | 112 | 87 | 5.1 | 4100 |
| `strip.margin` | 135 | 62 | 0.78 | 30 |
| `hull.margin` | 64 | 21 | 0.55 | 31 |
| `strip.tallest` | 21 | 7 | - | 12 |

The values are correct for the bounds, but the bounds are loose. They are not a defect of the measure.

- `placed.free` is `1 − forcedArea / total`. `overflowBound` of `src/overflow.ts` does not count the margins and the gap.
- With a large margin, few items go in, so the bound over a small placed share gives a very large gap.
- All 87 pairs have a footprint with the margins and the gap larger than the container. Only 22 have an item area larger than the container.
- `strip.margin` and `hull.margin` count the margins but not the gap.
- The sampler draws the margin and the gap up to approximately 32, for each item size. Thus the gap is large next to small items.

A tighter `overflowBound` with the margins and the gap is a change of k51. This item does not change the bound. Roadmap item k118 makes that change.

##### The change of k118

- `overflowBound`, `freeAreaBound`, `strip.margin` and `hull.margin` count the margins and the gap. `docs/PACKER.md` (decision 3) gives the proofs.
- `pack.gap` is the share `boundShare`: `1 - bound / result`, or `1 - result / bound` for an upper bound. It is at most 1 by its definition, and 0 or more when the bound is sound.
- The sampler draws the knobs relative to the median side of the items. `--knobs absolute` keeps the draw of k112.

A local run of 57 stratified pairs (seed 1, 60 pairs asked) gives these values. The first table is the ratio of before k118, with the absolute knobs.

| Bound kind | Pairs | Ratio above 1 | Ratio median | Ratio largest |
|---|---|---|---|---|
| `placed.free` | 19 | 15 | 3.43 | 827 |
| `strip.margin` | 25 | 10 | 0.55 | 30 |
| `hull.margin` | 6 | 2 | 0.64 | 18 |
| `strip.tallest` | 2 | 1 | 1.57 | 3.1 |
| `hull.extent` | 1 | 0 | 0 | 0 |

The same pairs after k118, with the absolute knobs. Each share is from 0 to 1. The ratio is `s / (1 - s)` of the new, tighter bound.

| Bound kind | Pairs | Share above 1 | Share median | Share largest | Ratio above 1 |
|---|---|---|---|---|---|
| `placed.free` | 22 | 0 | 0.49 | 1 | 11 |
| `strip.margin` | 25 | 0 | 0.13 | 0.97 | 5 |
| `hull.margin` | 6 | 0 | 0.33 | 0.95 | 1 |
| `strip.tallest` | 2 | 0 | 0.38 | 0.76 | 1 |
| `hull.extent` | 1 | 0 | 0 | 0 | 0 |

The same pairs with the relative knobs:

| Bound kind | Pairs | Share above 1 | Share median | Share largest | Ratio above 1 |
|---|---|---|---|---|---|
| `placed.free` | 22 | 0 | 0.27 | 0.95 | 5 |
| `strip.margin` | 23 | 0 | 0.21 | 0.97 | 7 |
| `hull.margin` | 6 | 0 | 0.27 | 0.95 | 1 |
| `strip.tallest` | 2 | 0 | 0.62 | 0.72 | 2 |
| `strip.area` | 2 | 0 | 0.55 | 0.59 | 2 |
| `hull.extent` | 1 | 0 | 0 | 0 | 0 |

- No pair has a share below 0. Thus no bound is above its result.
- 3 pairs of `placed.free` had no ratio before k118: the layout placed no item area, and the ratio was `Infinity`. Their share is 1.
- The bound is tighter on 49 of the 53 pairs with a value before and after. The ratios above 1 go from 28 to 17 of these 53 pairs.
- The large ratios that stay come from loose bounds, not from the measure.
- The times of a local run do not count. The run of `bench.yml` with 400 pairs gives the values of record.

#### The inputs of `bench.yml`

- The input `draw` is `uniform` (the default), `option`, `stratified` or `active`.
- `stratify` true with `draw` `uniform` gives `stratified`, as in k115. `stratify` true with `draw` `option` fails.
- With `draw` `active`, the sampler measures the sample first, uniform or stratified, for 12 minutes. Then `active.ts` measures the rounds for 12 minutes.
- The input `features` is `family` (the default) or `input`. It goes to `coverage.ts` and `active.ts`.
- The input `timing` (k121) is `off` (the default), `stratum` or `mixed`. It goes to `sample-space.ts`. The draw `active` takes only `off`.
- The input `pairs` (k121) is a list of pair indexes, for example `16` or `16,20`. The sampler then measures only those pairs, each one `repeats` times.
- To measure pair 16 of the k118 sample again, use `draw` `stratified`, `timing` `mixed`, `pairs` `16` and `repeats` `10`.

#### The weekly trend (a hypothesis)

The hypothesis: with `draw` `active`, the share of the sample after the last round rises from week to week.

- Each week adds the measured active pairs of the region where the model fails. The grid of the corpus does not change.
- The test: the share "sample after" of the last round is above the share of the grid only, and the gap does not shrink over 4 weeks.
- A share after the rounds that stays at the start tells that the model features do not separate the region. Then the features change, not the draw.

#### The points of one line

A line of the trend joins only points with one corpus, one method and one family set. `familySet` of `bench/prior.ts` gives the hash of the set.

- The set is the families of the sampler with their versions, and the ids of the committed corpora.
- A new family or a new corpus changes the prior and the draws of a point. Thus it changes the hash, and the next point starts a new line.
- The counts and the weights are not in the hash. The ids of the corpora have a version, so new inputs mean a new id.
- A point from before the field `families` has no hash. It joins only the other points without a hash.
- The first point of a new line has no earlier point. Thus `coverage-shown` is 0 until the second weekly run with the same set.
- The page shows the hash of each line under the chart.

The headline of `coverage.json` is the corpus `pack-classes-v1`. The command `snapshot.ts coverage-line` adds a point of a second corpus to the trend.

- The corpus `pack-classes-free-v1` has its own line, for the entries of masonry, treemap, columns and `exact-strip`.
- The command does not change the tiles, the sample or the origin of the headline.
- The chart shows the line of a second corpus with dashes, and the note under the chart names its corpus.
- The measure `coverage-shown` reads only the lines of the headline corpus.
- A step in `site-data.yml` starts the command.
- One run gives a dot, and the second run with the same corpus, method and family set draws the line. `measured-rows.test.ts` of the site shows both on 20 inputs.
- The weekly runs 51309773060 (2026-12-23) and 52735513109 (2026-12-30) gave the first two points, so the page has the line. Each point has 4200 measured records.
- The file `coverage.json` of `main` has these two points too. Thus the overlay gives them back to a branch that loses them. The gate of the served data goes red when the line is not there.

#### The first CI run

The run 40810883047 (2026-10-29) used `pack-classes-v1`, `sample` 400, `draw` `active` and `features` `input`.

- The uniform sample measured 125 of the 400 requested pairs in its 12 minutes. These pairs are the evaluation set.
- The active rounds measured 400 pairs: 4 rounds of 100, from a pool of 7611 candidates. Each round used 14 to 16 generators.
- The active pairs had 0 hard breaks, and each was deterministic. The uniform sample had 1 pair that was not deterministic.

The table gives the share of the evaluation pairs within tolerance, with uniform weights, after each round.

| Measure | Grid only | Round 1 | Round 2 | Round 3 | Round 4 |
|---|---|---|---|---|---|
| `pack.gapToBound` (118 pairs) | 0.068 | 0.119 | 0.110 | 0.119 | 0.153 |
| `pack.fill` (125 pairs) | 0.016 | 0.088 | 0.112 | 0.136 | 0.184 |

- The share of `pack.gapToBound` goes from 0.068 to 0.153. The rise is not the same in each round.
- The family prior is thin: 9 of the 118 pairs have a weight, and the effective count is 2.6. k119 widens the prior.
- The run has no uniform draw of the same size. Thus it does not tell if the active draw is better than a uniform draw.

### The site

The section `#coverage` of the results page reads `packages/site/data/coverage.json`. The command `snapshot.ts coverage` computes the coverage two times.

- The large numbers come from the folds by spec, the stricter test.
- The small numbers "by input" come from the folds by input.
- Each tile shows the number "bench grid" and the number "whole space (sampled)" with its 95% interval.
- Under the number of the whole space, the tile shows the number "family prior", with its effective pairs and its pairs of the weight 0.
- The note under the tiles gives the corpora of the prior and the weight of each family (k119).
- The command `snapshot.ts coverage` reads the folder `sample` of the run, or `--sample <dir>`. Without a sample, the tile shows "not measured yet".
- The number "whole space (sampled)" always comes from the last uniform sample. The note under the tiles gives its run and its date.
- With strata, each tile also shows the number "equal weight over strata" with its 95% interval, under the uniform number.
- A stratified sample also gives the number "pooled over strata": the share of all its pairs. It is not a uniform share.
- The chart "The whole space by stratum" shows the share of each stratum of the selected measure, with its interval and the mean.
- A stratum without pairs shows "no pairs" and its count of configs, and no share. It is not in the mean.
- An old snapshot without strata stays readable. The chart then shows a note.
- The line under the strata gives the forced-overflow split of the selected measure (k116).
- The table "The active rounds" shows, for each round, the share of the new pairs and the share of the sample after the round. The first row is the grid only.
- The command `snapshot.ts coverage` reads the folder `active` of the run, or `--active <dir>`. Without it, the table shows a note.
- The error bars show the mean error and the median error of the model against the baseline.

## The row legalizer

`bench/legalize.ts` compares seven arms on the chains of `change-walk` (roadmap item k82). The counts are 20 and 60, the steps are 1 to 5, and the seeds are 1 to 10. Each arm starts from `rows` on step 0.

- `fresh` packs each step again with `rows`.
- `legalizeRows` starts each step from the layout of the step before it.
- `Tetris` is the same code with `placeRow: false`.
- `near-x`, `near-y`, `near-area` and `near-rank` are `legalizeNear` with each order.

A value of this table is the mean of the 100 chains of a kind. `moved` and `distance` come from `pack.stability.*`. The height is the height at step 5.

| Arm | Edit | `moved` | `distance` | Height |
| --- | --- | --- | --- | --- |
| `fresh` | add | 0.404 | 0.0641 | 137.7 |
| `fresh` | remove | 0.451 | 0.0694 | 112.6 |
| `fresh` | resize | 0.561 | 0.0804 | 125.5 |
| `fresh` | reorder | 0.031 | 0.0029 | 126.7 |
| `legalizeRows` | add | 0.249 | 0.0137 | 170.7 |
| `legalizeRows` | remove | 0 | 0 | 125.6 |
| `legalizeRows` | resize | 0.129 | 0.0030 | 150.5 |
| `legalizeRows` | reorder | 0 | 0 | 126.7 |
| `Tetris` | add | 0.242 | 0.0142 | 232.6 |
| `Tetris` | remove | 0 | 0 | 125.6 |
| `Tetris` | resize | 0.104 | 0.0031 | 159.2 |
| `Tetris` | reorder | 0 | 0 | 126.7 |
| `near-x` | resize | 0.088 | 0.0029 | 145.4 |
| `near-y` | resize | 0.052 | 0.0020 | 146.2 |
| `near-area` | resize | 0.040 | 0.0023 | 143.8 |
| `near-rank` | resize | 0.035 | 0.0026 | 152.5 |
| each `near` | add | 0 | 0 | 171.9 |
| each `near` | remove | 0 | 0 | 125.6 |
| each `near` | reorder | 0 | 0 | 126.7 |

- Over add, remove and resize, `legalizeRows` moves 0.267 of the share of `fresh`.
- All 400 steps of each legalizer have 0 breaks and no overflow.
- `legalizeNear` moves no box for a new box, because a new box goes in the free space or under the layout. Its height after add is that of `legalizeRows` within 1 %.
- After a resize, each order of `legalizeNear` moves a smaller share of the boxes than `legalizeRows`, and three of the four orders are also lower. `area` has the least height and `y` the least distance.
- `placeRow` gives 0.963 of the distance of `Tetris`. The paper reports 0.68 on circuits, and that claim does not transfer here. The main gain of `placeRow` here is the height after add: 170.7 against 232.6.
- The mean height over the four edits is 1.142 times the height of `fresh`. Add is the largest cost: 1.240 times `fresh`.

These values are from one bench on made-up chains, and they have no interval. `pack.time.ms` is not a part of this bench.

## The strategies of the zoo

`bench/zoo.ts` measures the strategies of roadmap item k9 on the classes I to X of the literature, up to 100 boxes. A geometry is not a time, so any computer can start it.

```bash
node bench/zoo.ts --out <file.json> [--entries flex-wrap,steinberg] [--most 100]
```

The area is the area of the layout over the area of the boxes, so 1 is a layout with no free space. The first table has 250 strips of `pack-classes-v1`. The first three rows are known packers.

| Entry | Area, mean | Area, 90 percent | Pairs in the wrong order |
| --- | --- | --- | --- |
| `shelf` | 1.290 | 1.395 | 0.496 |
| `shelf-breaks` | 1.585 | 1.814 | 0.000 |
| `maxrects-bl` | 1.145 | 1.258 | 0.498 |
| `flex-wrap` | 1.643 | 1.902 | 0.000 |
| `flex-grow` | 1.643 | 1.902 | 0.000 |
| `justified-greedy` | 3.112 | 5.826 | 0.000 |
| `ragged-breaks` | 1.647 | 1.909 | 0.000 |
| `rows-stack` | 1.581 | 1.786 | 0.001 |
| `shelf-harmonic` | 2.423 | 3.183 | 0.151 |
| `shelf-lookahead` | 1.412 | 1.606 | 0.033 |
| `rank-maxrects` | 1.161 | 1.271 | 0.468 |
| `reverse-fit` | 1.269 | 1.364 | 0.404 |
| `steinberg` | 1.640 | 1.955 | 0.499 |
| `insertion` | 1.306 | 1.496 | 0.320 |
| `grid-template` | 3.296 | 4.813 | 0.000 |

- `reverse-fit` and `insertion` are near to `shelf`. `reverse-fit` is the best of the packers with a proved bound of 2.
- `rank-maxrects` is 0.016 above `maxrects-bl`, and it has 3 points fewer pairs in the wrong order.
- `rows-stack` is the lowest of the packers that keep the breaks of the reading order. `shelf-breaks` is second.
- `ragged-breaks` has an even right edge as its goal, not a low height. It is no lower than `flex-wrap`.
- `justified-greedy` and `grid-template` lose here. The boxes have no `resize`, so a row cannot fill its width, and the templates fit cards of one kind.
- `flex-grow` gives the layout of `flex-wrap`, because no box of the classes can be wider.

The second table has 500 inputs of `pack-classes-free-v1` with a free width and a free height.

| Entry | Area, mean | Area, 90 percent | Pairs in the wrong order |
| --- | --- | --- | --- |
| `maxrects-bl` | 1.074 | 1.123 | 0.498 |
| `masonry-shortest` | 2.102 | 2.682 | 0.057 |
| `treemap-squarified` | 45.110 | 102.824 | 0.507 |
| `masonry-differencing` | 1.994 | 2.572 | 0.108 |
| `columns-css-balance` | 2.080 | 2.761 | 0.311 |
| `css-grid-lanes` | 2.102 | 2.682 | 0.058 |
| `css-grid-sparse` | 3.973 | 4.743 | 0.000 |
| `treemap-shelf` | 2.468 | 3.127 | 0.510 |
| `treemap-voronoi` | 18.438 | 32.354 | 0.498 |
| `word-spiral` | 1.389 | 1.492 | 0.504 |

- `word-spiral` is the best of the new entries. It is far above `maxrects-bl`.
- `masonry-differencing` has less area than `masonry-shortest`, with two times the share of the pairs in the wrong order.
- `css-grid-lanes` gives the area of `masonry-shortest`. `css-grid-sparse` keeps the order and has the most area of the column layouts.
- The two treemaps with one cell for each box lose, because the smallest cell sets the scale of the map. `treemap-voronoi` has 0.41 times the area of `treemap-squarified`.

Each layout of the two tables has 0 breaks of a hard rule. No entry refused an input. The tables have no interval.

## The entries with a free size only

The 7 entries of `masonry`, `treemap` and columns take only `freeAspect` and `freeArea`. `bench/free-rows.ts` gives the row of each one on `pack-classes-free-v1`. A geometry is not a time, so any computer can start it.

```bash
node bench/free-rows.ts [--records <records.jsonl of a run>] [--write ../../docs/BENCH.md]
```

<!-- free rows: start -->

| Entry | Inputs | Measured | Refused | Hard rule breaks |
|---|---:|---:|---|---:|
| `columns-linear-partition` | 600 | 500 | 100: `unsupported containerSize: freeHeight` | 0 |
| `masonry-lpt` | 600 | 500 | 100: `unsupported containerSize: freeHeight` | 0 |
| `masonry-shortest` | 600 | 500 | 100: `unsupported containerSize: freeHeight` | 0 |
| `treemap-pivot-split` | 600 | 500 | 100: `unsupported containerSize: freeHeight` | 0 |
| `treemap-slice-dice` | 600 | 500 | 100: `unsupported containerSize: freeHeight` | 0 |
| `treemap-squarified` | 600 | 500 | 100: `unsupported containerSize: freeHeight` | 0 |
| `treemap-strip` | 600 | 500 | 100: `unsupported containerSize: freeHeight` | 0 |

Each cell of the second table has the median, then the worst value.

| Measure | Better | `columns-linear-partition` | `masonry-lpt` | `masonry-shortest` | `treemap-pivot-split` | `treemap-slice-dice` | `treemap-squarified` | `treemap-strip` |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `pack.fill` | higher | 0.505, 0.299 | 0.523, 0.311 | 0.499, 0.308 | 0.013, 0 | 0.029, 0.01 | 0.041, 0.005 | 0.009, 0 |
| `pack.order.inversions` | lower | 0.32, 0.401 | 0.498, 0.705 | 0.045, 0.163 | 0.314, 0.484 | 0, 0 | 0.505, 0.637 | 0, 0 |
| `pack.aspectError` | lower | 0.703, 1.54 | 0.665, 1.521 | 0.71, 1.587 | 0.025, 0.236 | 6.225, 8.377 | 0.016, 0.095 | 0.056, 0.16 |
| `pack.overflow.excessArea` | lower | 0, 0 | 0, 0 | 0, 0 | 0, 0 | 0, 0 | 0, 0 | 0, 0 |
| `pack.balance.side.right` | lower | 0.471, 0.805 | 0.467, 0.787 | 0.556, 0.856 | 0.988, 1 | 1, 1 | 0.966, 0.997 | 0.992, 1 |
| `pack.raggedness` | lower | 0.738, 0.99 | 0.225, 0.997 | 0.749, 0.983 | 0.962, 1 | 0.053, 0.948 | 0.956, 0.987 | 0.976, 0.999 |
| `pack.balance.sideRange` | lower | 0.164, 0.692 | 0.142, 0.653 | 0.179, 0.837 | 0.002, 0.05 | 0, 0.007 | 0.006, 0.057 | 0.002, 0.075 |
| `pack.balance.gapCv` | lower | 0, 0 | 0, 0 | 0, 0 | 0.344, 0.491 | 0.652, 0.923 | 0.556, 0.771 | 0.363, 0.682 |
| `pack.gap` | lower | 0.495, 0.701 | 0.477, 0.689 | 0.501, 0.692 | 0.988, 1 | 0.971, 0.99 | 0.96, 0.995 | 0.991, 1 |

<!-- free rows: end -->

- Each entry has a measured value on 500 of 500 inputs with a free size. The 100 refused inputs are the short strips for `exact-strip`.
- The corpus gives boxes with a width and a height. The adapter of a treemap reads the area of each box, so the set needs no converter.
- A treemap puts each box in the center of its cell with no resize, and the cells scale up until each box fits. Thus one thin cell can set the scale. The fill of the 4 treemaps is near 0.
- A record keeps 3 decimals, so a value of 0 can be a small number.
- These tables come from one pack of the corpus on a local computer, not from the weekly run. With `--records`, the script reads the records of a run.
- The weekly run 51309773060 measured the same inputs. On 2026-12-30, the served means of its 8 measures were equal to the means of these records within 0.0003. That comparison ran one time, and no test repeats it.
- `free-rows.test.ts` packs the complete corpus and compares these tables. The script writes no table when an entry has a fault.
- The gate of the served data goes red when a row of these entries is not there. It also goes red when an entry refuses a free size. A pair that a time budget stopped does not make it red.

The tables have no interval. The times are in the weekly run only.

## The physical passes

`bench/physical.ts` measures the passes of the stages `refine` and `compact` on made-up inputs (roadmap item k217). A geometry is not a time, so any computer can start it.

```bash
node bench/physical.ts --out <file.json> [--seeds 30]
```

The first table has 30 rooms of 200 by 200. Each room has 14 boxes with sides from 10 to 49, and 6 links. The start is `maxrects` with the rule `bl`. Each value is a mean over the rooms.

| Pass | Clearance to the nearest box | Distance of a linked pair | Movement of a box |
| --- | --- | --- | --- |
| `start` | 0.0 | 82.0 | 0.0 |
| `relax` | 4.1 | 126.6 | 51.1 |
| `relax-pull` | 0.0 | 69.8 | 13.1 |
| `force` | 17.3 | 109.0 | 61.6 |
| `spring` | 0.7 | 85.6 | 30.3 |
| `repulsion` | 11.1 | 124.2 | 68.2 |
| `stress` | 0.8 | 85.5 | 19.4 |
| `prism` | 8.5 | 110.1 | 56.6 |
| `vpsc` | 3.4 | 93.6 | 28.2 |
| `force-scan` | 1.1 | 107.2 | 77.5 |

- `force` gives the largest clearance, then `repulsion`, then `prism`.
- `relax-pull` gives the shortest links. `stress` and `spring` keep the links near to the start with some clearance.
- `stress` moves a box the least of the six physical passes. `force-scan` moves a box the most, and it gives little clearance. Its result stays in the table.

The second table has 30 strips with the width 100 and 12 boxes. The start is a shelf pack with free space between its rows. The height is a share of the height of the start.

| Direction | Height | Distance of a linked pair | Shorter than `left-up` |
| --- | --- | --- | --- |
| `up` | 0.667 | 58.2 | 0 of 30 |
| `left` | 1.000 | 81.6 | 0 of 30 |
| `left-up` | 0.667 | 58.2 | 0 of 30 |
| `linked` | 0.667 | 57.8 | 0 of 30 |
| `exact` | 0.598 | 57.3 | 27 of 30 |

- `exact` is shorter than `left-up` on 27 of the 30 strips. Its mean height is 0.897 times the mean height of `left-up`.
- Each layout of the two tables has 0 breaks of a hard rule, and no pass gave its start back.

These values are from made-up inputs, and they have no interval.

## The Sleator strip

`bench/sleator.ts` measures `sleatorStrip` of roadmap item k52. A height is not a time, so any computer can start it. The prediction is `packing-k52-sleator`.

```bash
node bench/sleator.ts --out <file.json> [--seeds 30] [--counts 20,100,500]
```

The strip has a width of 200. Each family has made-up items with a height from 1 to 100. The widths of `narrow` go from 1 to 50, of `mixed` from 1 to 200, and of `wide` from 67 to 200.

| Family | Items | Mean height over the larger of area / width and the tallest item | Mean height over `maxrects-bl` | Share where `maxrects-bl` is lower or equal |
| --- | --- | --- | --- | --- |
| narrow | 20 | 1.301 | 1.097 | 93.3 % |
| narrow | 100 | 1.200 | 1.123 | 100 % |
| narrow | 500 | 1.192 | 1.162 | 100 % |
| mixed | 20 | 1.353 | 1.112 | 96.7 % |
| mixed | 100 | 1.349 | 1.190 | 100 % |
| mixed | 500 | 1.329 | 1.231 | 100 % |
| wide | 20 | 1.350 | 1.064 | 100 % |
| wide | 100 | 1.322 | 1.088 | 100 % |
| wide | 500 | 1.312 | 1.116 | 100 % |

Over the 270 inputs, the mean height over the larger bound is 1.301, and `maxrects-bl` is lower or equal on 98.9 %. The hard rules have 0 breaks. The first column uses a lower bound, not the optimum, so it is above the true ratio.

## The shelf with the best breaks

`bench/breaks.ts` compares `shelfBreaks` of roadmap item k29 with the strategy `shelf` and the option `sortOrder: "input"`. A height is not a time, so any computer can start it. The prediction is `packing-k29-optimal-breaks`.

```bash
node --no-warnings bench/breaks.ts [corpus]
```

The script reads each input of a corpus of `bench/corpora`, with `pack-screen-v1` as the default. It packs each input that `shelfBreaksRefusal` accepts with the two strategies. It writes one JSON line. The line has the counts of refusals, of higher heights and of lower heights. It also has the mean and the least ratio of the two heights.

| Corpus | Inputs | Accepted | Higher | Lower | Mean ratio | Least ratio |
| --- | --- | --- | --- | --- | --- | --- |
| `pack-screen-v1` | 1305 | 20 | 0 | 10 | 0.979 | 0.891 |
| `pack-strip-v1` | 528 | 264 | 0 | 216 | 0.955 | 0.763 |

The script refuses each input with no fixed width. Thus `pack-screen-v1` gives only 20 inputs. No height is higher than the greedy height, and the proof in `docs/PACKER.md` gives the same result. The mean ratio of `pack-screen-v1` is above 0.97, so the prediction of a mean ratio of at most 0.97 is false. The row of `pack-strip-v1` is a second read, not the measure of the prediction.

## The online shelf

`bench/online.ts` compares `shelfOnline` of roadmap item k30 with its bound and with the strategy `shelf` with `sortOrder: "input"`. A height is not a time, so any computer can start it. The prediction is `packing-k30-online-shelf`.

```bash
node --no-warnings bench/online.ts [corpus]
```

The script reads each input of a corpus of `bench/corpora`, with `pack-strip-v1` as the default. It packs each input that `shelfOnlineRefusal` accepts with `r: 0.5` and each fit. It writes one JSON line. For each fit, the line has the count of heights at or over the bound. It also has the mean and the largest ratio to the greedy height, and the largest share of the bound.

| Corpus | Accepted | Fit | Over the bound | Mean ratio | Largest ratio | Largest share of the bound |
| --- | --- | --- | --- | --- | --- | --- |
| `pack-strip-v1` | 264 | `next` | 0 | 1.061 | 1.730 | 0.538 |
| `pack-strip-v1` | 264 | `first` | 0 | 1.009 | 1.730 | 0.487 |
| `pack-screen-v1` | 20 | `next` | 0 | 1.192 | 1.945 | 0.498 |
| `pack-screen-v1` | 20 | `first` | 0 | 1.175 | 1.945 | 0.498 |

No height is at or over the bound, and the proof in `docs/PACKER.md` gives the same result. The greedy shelf knows each item of its row before the next row starts. The online shelf does not, so a ratio over 1 is the cost of a place that does not move later.

## Side anchors

`bench/side-anchors.ts` measures `packSideAnchors` of roadmap item `k110`. A height is not a time, so any computer can start it. The prediction is `packing-k110-side-anchors`.

```bash
node bench/side-anchors.ts --out <file.json> [--seeds 30] [--count 40] [--anchors 4]
```

The family has 40 made-up rectangles on a strip of width 200, with 4 anchors on random sides. The member is `maxrects` with the rule `bl`. The stream draws again when two anchors overlap at each height.

| Measure, 30 seeds | Value |
| --- | --- |
| Mean height over the height with no anchors | 2.01 |
| Median of that ratio | 1.09 |
| Worst of that ratio | 9.55 |
| Seeds where the anchors alone force more height | 15 |
| Mean height over the larger of the plain and the forced height | 1.02 |
| Worst of that ratio | 1.09 |
| Median packs for one call | 11 |
| Most packs for one call | 17 |
| Breaks of the hard rules and of `anchor-kept` | 0 |

The mean is high because of the input, not the search. A fraction and an offset on one side overlap over a range of heights, and the layout must go past that range.

The plain band is shorter on 12 seeds, but each of those 12 layouts has an overlap of its anchors. The search is shorter on all 18 other seeds. This family has random anchors, so it says little about a designed layout.

## Groups as near rectangles

The workflow `Near rects` measures `packNearRects` of roadmap item `k97`. It has the inputs `seeds` (default 30) and `count` (default 40). The artifact `near-rects` has `near-rects.json`.

- The made-up family is `raster-k92`. Each input has stars, boxes and circles.
- The arms are `bbox`, `bbox-best`, `near-rects`, `near-rects-best` and `raster-nofit` at 64 trials.
- The arms with `best` have the option `keep: "best"`. `bbox-best` has no join round, so it shows the gain of the rules alone.
- The public instances are the 12 sets of the workflow `Raster no-fit`. Each arm but `raster-nofit` packs them.
- The cell is the finest cell of the bench of `k92`: the mean box side over 32, and the strip width over 160.
- The density is `densityOf`, and `crossingPairs` audits each output with no grid.
- The time of the pair search is the median over 5 inputs of 100 items, in one CI process.

The file holds a paired comparison for each pair of arms, with a two-sided sign test. The prediction is `packing-k97-near-rects`.

The densities do not depend on the machine. These values are from a run of 2026-12-22 on the family, with 30 seeds of 40 items and a two-sided sign test:

| Arm | Against | Mean density | Points | Wins and losses | p |
|---|---|---|---|---|---|
| `near-rects` | `bbox` | 69.90 % against 67.81 % | +2.09 | 26 and 4 | 0.00006 |
| `near-rects-best` | `near-rects` | 70.61 % against 69.90 % | +0.70 | 8 and 0 | 0.008 |
| `near-rects-best` | `bbox-best` | 70.61 % against 67.94 % | +2.67 | 28 and 0 | below 0.00001 |
| `bbox-best` | `bbox` | 67.94 % against 67.81 % | +0.12 | 3 and 0 | 0.25 |
| `near-rects-best` | `raster-nofit` | 70.61 % against 75.42 % | -4.81 | 0 and 30 | below 0.00001 |

- The groups give the gain, and not the rules: the rules alone do not separate from `bbox`.
- The raster no-fit is denser on each input. The groups are the cheaper method, because their time has no search over orders.
- `crossings` was 0 for each output. The rows of the public instances need a CI run, because the workflow fetches the files.

## Phi-functions

`bench/phi-nlp.ts` compares `packPhi` of roadmap item `k99` with the baselines for nesting and for circles. The densities do not depend on the machine, so any computer can start it. The times need a CI run.

```bash
node bench/phi-nlp.ts --out <file.json> [--seeds 30] [--count 30] [--starts 32] [--trials 64]
```

- The set `nest` is the family `raster-k92`: stars, boxes and circles on a strip.
- The set `circles` is the circle family of `shapes-k91`: circles of many sizes on a strip.
- The density is `densityOf`, and `crossingPairs` audits each output with no phi-function.
- `near-rects` has `keep: "best"`, and `raster-nofit` has cells of 1/32 of the mean box side.

These values are from a run of 2026-12-22, with 30 seeds of 30 items, 32 starts, 64 trials and a two-sided sign test:

| Set | Against | Mean density | Points | Wins and losses | p |
|---|---|---|---|---|---|
| `nest` | `bbox` | 75.75 % against 67.09 % | +8.66 | 30 and 0 | below 0.00001 |
| `nest` | `near-rects` | 75.75 % against 69.68 % | +6.08 | 30 and 0 | below 0.00001 |
| `nest` | `raster-nofit` | 75.75 % against 75.11 % | +0.64 | 18 and 12 | 0.36 |
| `circles` | `bbox` | 79.52 % against 68.05 % | +11.47 | 30 and 0 | below 0.00001 |
| `circles` | `raster-nofit` | 79.52 % against 75.98 % | +3.54 | 30 and 0 | below 0.00001 |
| `circles` | `hole-degree` | 79.52 % against 81.44 % | -1.92 | 3 and 27 | 0.00001 |

- `crossings` was 0 for each output.
- On the nesting set, `phi-nlp` does not separate from the raster no-fit.
- On circles, the special method `hole-degree` stays denser. The phi-functions are the general method, and they have no rule for circles.

With 256 starts, the search takes near 10 times as long:

| Set | Against | Mean density | Points | Wins and losses | p |
|---|---|---|---|---|---|
| `nest` | `raster-nofit` at 64 trials | 78.63 % against 75.11 % | +3.52 | 30 and 0 | below 0.00001 |
| `circles` | `hole-degree` | 80.96 % against 81.44 % | -0.48 | 11 and 19 | 0.20 |

The raster no-fit had 64 trials in both runs, so the row with 256 starts does not compare at an equal time.

## Packers on no-fit polygons

`bench/polygon-nest.ts` compares the packers on exact no-fit polygons with one box for each shape and with the other nesting packers. The densities do not depend on the machine, so any computer can start it. The times need a CI run.

```bash
node bench/polygon-nest.ts --out <file.json> [--seeds 30] [--count 30] [--trials 32] [--passes 400]
```

- The inputs are the family `raster-k92`: stars, boxes and circles on a strip.
- `auditShapes` counts the overlaps of each output with the collision engine, not with the no-fit polygons. The count was 0 for each output.
- `polygon-blf-1` decodes one order, by area. `polygon-blf` and `raster-nofit` decode 32 orders, and `phi-nlp` has 32 starts.
- `polygon-gls` starts from the layout of `polygon-blf`, and it has 400 passes.

These values are from a run of 2026-12-22. The test is a two-sided sign test over the seeds.

| Arm | 30 seeds of 30 items | 10 seeds of 60 items |
|---|---|---|
| `bbox` | 67.09 % | 69.21 % |
| `near-rects` | 69.68 % | 72.87 % |
| `raster-nofit` | 74.68 % | 76.42 % |
| `phi-nlp` | 75.75 % | 76.94 % |
| `polygon-blf-1` | 74.04 % | 77.53 % |
| `polygon-blf` | 77.60 % | 80.08 % |
| `polygon-gls` | 78.78 % | 80.27 % |

| Arm | Against | Items | Points | Wins and losses | p |
|---|---|---|---|---|---|
| `polygon-blf` | `bbox` | 30 | +10.51 | 30 and 0 | below 0.00001 |
| `polygon-blf` | `raster-nofit` | 30 | +2.92 | 28 and 2 | below 0.00001 |
| `polygon-blf` | `phi-nlp` | 30 | +1.85 | 27 and 3 | 0.00001 |
| `polygon-blf` | `polygon-blf-1` | 30 | +3.56 | 30 and 0 | below 0.00001 |
| `polygon-blf` | `raster-nofit` | 60 | +3.66 | 10 and 0 | 0.002 |
| `polygon-blf` | `phi-nlp` | 60 | +3.14 | 10 and 0 | 0.002 |
| `polygon-gls` | `phi-nlp` | 30 | +3.03 | 29 and 1 | below 0.00001 |
| `polygon-gls` | `polygon-blf` | 30 | +1.18 | 27 and 0 | below 0.00001 |
| `polygon-gls` | `polygon-blf` | 60 | +0.18 | 3 and 0 | 0.25 |

- The exact places are worth 3 to 4 points against the same fill on a grid of 1/32 of the mean box side.
- The search over the order is worth 3 to 4 points against one order.
- With 256 starts, `phi-nlp` gets 78.63 % on the 30 items (see "Phi-functions"). Thus a longer search of `phi-nlp` is denser than 32 orders of the fill.
- The overlap minimization is worth 1.2 points on 30 items and near nothing on 60 items with 400 passes. It cannot lose, because it starts from the fill.

The time of the overlap minimization is near 5 times the time of the fill. Thus a second run gave more orders to the fill, on 8 seeds. In this run `polygon-gls` started from 8 orders:

| Items | `polygon-blf` | `polygon-gls` | Wins of `polygon-gls` |
|---|---|---|---|
| 30 | 79.63 % with 256 orders | 80.10 % with 2000 passes | 4 of 8 |
| 60 | 80.80 % with 160 orders | 80.29 % with 1200 passes | 3 of 8 |

- The fill took 0.6 s and 2.2 s, and the overlap minimization took 3.2 s and 7.1 s on one computer. Thus more orders of the fill are the better use of time on this family.
- The published result of the survey is different: there the overlap minimization has the best densities. This function has fewer moves and no pool of layouts, and the inputs here are small.

## The learned order

`bench/pointer-train.ts` trains the pointer network of `packLearnedOrder` (roadmap item `k89`) and reads it. The weights and the heights do not depend on the clock. The program has no gate and no workflow.

```bash
node bench/pointer-train.ts --out <file.json> --steps 6000 --batch 16 --samples 16 --rate 0.001 --max-items 200 --gain best [--write]
node bench/pointer-train.ts --out <file.json> --read [--fresh 300]
```

- The strips come from the free-height specs of `pack-strip-v1`. The training, the choice of the weights and the read with `--fresh` each have their own seeds.
- Each step draws 16 orders of 16 strips. The rule `best` raises the chance of the lowest order of each strip (REINFORCE, with Adam).
- 160 validation strips choose the weights: the lowest mean height with 16 orders. The option `--write` writes them to `src/pointer-weights.ts`.
- `start` is the control: the network before its training, with the same decoder and the same draws. Its first order is near `height-desc`.
- `sorts` is the best of the 11 sort orders of that run. The program reads each order of `SORT_ORDERS`, so a new run also reads the 3 orders with two keys (roadmap item `k210`).
- `restarts` has 16 iterations. Each method packs with the rule `bl`, but `restarts` has its own rules.

These values are from a run of 2026-12-22, over 300 strips that no training and no choice read. A value is the mean height over the objective bound:

| Method | Packs | All 300 strips | 182 strips to 60 items | 118 strips above 60 items |
|---|---|---|---|---|
| `height-desc` | 1 | 1.1226 | 1.1565 | 1.0703 |
| `learned`, one order | 1 | 1.1208 | 1.1393 | 1.0922 |
| `start`, 16 orders | 16 | 1.0962 | 1.1109 | 1.0736 |
| `restarts` | 16 | 1.1011 | 1.1276 | 1.0602 |
| `sorts` | 11 | 1.0919 | 1.1072 | 1.0682 |
| `learned`, 16 orders | 16 | 1.0925 | 1.1006 | 1.0800 |

The sign tests are two-sided. The wins are strips where the learned order is lower:

| Strips | Against | Wins and losses | p |
|---|---|---|---|
| All | `start`, 16 orders | 135 and 99 | 0.022 |
| All | `sorts` | 103 and 130 | 0.088 |
| All | `restarts` | 108 and 127 | 0.24 |
| To 60 items | `start`, 16 orders | 98 and 32 | below 0.00001 |
| To 60 items | `sorts` | 78 and 54 | 0.045 |
| To 60 items | `restarts` | 98 and 29 | below 0.00001 |
| Above 60 items | `sorts` | 25 and 76 | below 0.00001 |
| Above 60 items | `restarts` | 10 and 98 | below 0.00001 |

- Over all strips, the learned order does not separate from the best of the sort orders, and it packs 16 times against 11.
- To 60 items it is the lowest method of the table. Above 60 items it loses to each other method with more than one pack.
- On the 264 strips of the corpus it loses to `sorts`: 1.0977 against 1.0894, with 63 wins and 131 losses.
- A read of the corpus with earlier weights showed the limit of 60 items first. Those weights came from strips of 60 items or fewer. The new strips confirm the limit, also with weights from strips to 200 items.
- A network of width 32 was 0.5 % lower on the validation strips to 60 items. It has near 3.7 times the parameters, so the package has the width 16.

The cost of the network does not depend on the machine. The time needs a CI run:

| Items | Parameters | Multiplications of one order |
|---|---|---|
| 20 | 1,222 | 22,476 |
| 50 | 1,222 | 72,306 |
| 100 | 1,222 | 199,356 |
| 200 | 1,222 | 618,456 |

## The evolved place score

The workflow `GP score` (`.github/workflows/gp-score.yml`, roadmap item k83) searches for a place score of `maxrects` with genetic programming. It has no gate.

- A score is a tree of `+`, `-`, `*`, a protected `/`, `min` and `max`. Its leaves are the box, the leftovers, the place and the top of the layout, as shares of the width.
- The first population has the fixed rules as trees. The rule `cp` has no tree.
- The search reads generated strips from the specs of `pack-strip-v1`, with seeds that the corpus does not hold. The search reads inputs of 200 items or fewer.
- Each search has its own seed. Seeds that the search did not read choose one tree.
- The program then reads the 264 free-height inputs of `pack-strip-v1`. No choice comes from them, and `--skip-held-out` keeps them out of a smoke test.

The report gives the mean height over the objective bound, the gain over the best fixed rule, and a two-sided sign test. The numbers are in the artifact `gp-score`.

The score tree stays in `bench/gp-score.ts`, and `packMaxRects` reads only a function. The strategy `maxrects-evolved` gives the best tree as plain code, and no default uses it.

Two local searches gave these numbers. Each search had 200 trees and 60 generations. A gain is the mean height against `bl`, the best fixed rule on these strips.

| Training strips | Validation strips | Runs | Best tree | Gain on `pack-strip-v1` | Sign test |
| --- | --- | --- | --- | --- | --- |
| 40 | 60 | 8 | 31 nodes | -0.10 % | 67 wins, 81 losses, p = 0.29 |
| 160 | 600 | 4 | `min(bw, 6 * lw)` | 0.10 % | 67 wins, 56 losses, p = 0.37 |

- With few strips, the search learned the strips, and its tree is not better than `bl`. The defaults of the bench are thus 160 and 600 strips.
- The program read `pack-strip-v1` one time for each of the two trees. The next section has a second comparison on 1,000 strips with fresh seeds.

## The score that a language model writes

`bench/llm-score.ts` is a loop where a language model writes the place score of `maxrects`, after the idea of Romera-Paredes 2024. It has no gate.

```
node bench/llm-score.ts --replies bench/fixtures/llm-score.json --out report.json --held-out --fresh 1000
```

1. The archive starts with four fixed rules as programs.
2. Each round shows the four best programs to the model, with their mean ratio of the height to the bound. The model replies with up to 16 new programs.
3. The bench scores each new program on 600 training strips. The archive keeps each program one time.
4. The 8 best programs of the search go to 600 validation strips, and the best one there wins.

- A program is text in a small language: numbers, the seven values of a place, four operations, `min`, `max`, names and one form of choice. The parser makes a tree with at most 200 nodes. No text runs as code, and there is no loop, so each program ends.
- The bench calls no model. The file `bench/fixtures/llm-score.json` has the recorded replies, and the bench plays them back with the same result each time. With `--ask prompt.txt`, it writes the prompt of the next round for a new reply.
- The recorded loop has 8 rounds and 110 programs. The published loops have many thousands, so this loop is a small one.

The table compares the two evolved scores with `bl`. The strips of the second and the third row have seeds that no search and no choice read.

| Score | Strips | Gain | Sign test |
| --- | --- | --- | --- |
| `program` | 264 of `pack-strip-v1` | 0.26 % | 86 wins, 61 losses, p = 0.047 |
| `program` | 1,000 fresh | 0.29 % | 295 wins, 265 losses, p = 0.22 |
| `tree` | 1,000 fresh | 0.21 % | 283 wins, 178 losses, p below 0.001 |

The score `program` has the lower mean height, and its wins are larger than its losses. The score `tree` wins more often against `bl`, with a smaller gain.

## The binary search on the height

The workflow `Binary height` (`.github/workflows/binary-height.yml`, roadmap item k81) has the input families of the exact bench. It has no gate.

- At 6, 8 and 10 items, it counts the cases where `packBinaryHeight` meets a height that `exactStrip` proves. A case at the node limit does not count.
- At 20, 50 and 100 items, it gives each height as a ratio to the area bound, for each family and over all families.
- Each line has the wins and the losses of the search against that method, with a two-sided sign test.
- The line `first-layout` shows the height before the search.

The inputs are `seeds` and `trials`. The numbers are in the artifact `binary-height`.

## Circles in a circle against the literature

Roadmap item k94 compares the strategy `circle-quasi-physical` with the best-known packings, and roadmap item k100 adds `circle-threshold`. The tables of Packomania are the reference (roadmap item k103). The comparison has its own script and its own workflow, because the corpora of the benchmark have only rectangles.

```sh
gh workflow run circles.yml -R metrograph-labs/packing --ref main -f sizes=10,20,30,50,100 -f seeds=5 -f iterations=2000
```

The workflow `circles.yml` does these steps:

1. It fetches the two tables of Packomania. The repository and the package do not keep them, because the site states no license.
2. It starts `bench/circles.ts`, which packs each case with both strategies and with seeds 1 to `seeds`, two times for each seed.
3. It writes the table of the gaps and the hash of each table to the job summary.
4. It keeps `records.json` and `summary.md` as the artifact `circles-<sha>`.

| Family | Radii | Table |
|---|---|---|
| `equal` | `r_i = 1` | <https://www.packomania.com/cci/txt/ratio.txt> |
| `unit` | `r_i = i` | <https://www.packomania.com/ccin/txt/ratio.txt> |

A record has the strategy, the radius, the gap to the table in percent, the density and the time. It also has the counts of the moves, the energy evaluations and the repeats, and the exact checks. The checks read the geometry of the input at the tolerance `1e-9`.
The job fails only on an exact break: an overlap, a circle outside or two different outputs of one seed. A gap does not fail the job.

The values of the tables on 2026-11-03, for the default cases, are:

| `n` | `equal` | `unit` |
|---|---|---|
| 10 | 3.8130256313981 | 22.0001930127 |
| 20 | 5.1223207369915 | 58.4005674790 |
| 30 | 6.1977410708792 | 104.5403637652 |
| 50 | 7.9475152747835 | 220.5654002624 |
| 100 | 11.0821497243104 | 615.8160668874 |

The strategy gives these gaps to the values above, with 5 seeds and 2000 moves for each seed. A gap is the radius over the best-known radius, in percent. No layout has an overlap or a circle outside, and each seed gives the same bytes two times.

| Family | `n` | Best gap | Median gap | Worst gap | Density | Density of `hole-degree` in a square |
| --- | --- | --- | --- | --- | --- | --- |
| `equal` | 10 | 0.000 % | 0.000 % | 0.000 % | 0.6878 | - |
| `equal` | 20 | 0.000 % | 0.000 % | 0.000 % | 0.7622 | 0.6634 |
| `equal` | 30 | 0.000 % | 0.000 % | 0.000 % | 0.7810 | 0.6847 |
| `equal` | 50 | 0.000 % | 0.000 % | 0.000 % | 0.7916 | 0.6611 |
| `equal` | 100 | 0.005 % | 0.006 % | 0.006 % | 0.8142 | 0.7854 |
| `unit` | 10 | 0.000 % | 0.000 % | 2.267 % | 0.7954 | - |
| `unit` | 20 | 0.268 % | 0.582 % | 0.903 % | 0.8370 | 0.8186 |
| `unit` | 30 | 1.372 % | 1.447 % | 1.797 % | 0.8419 | 0.8290 |
| `unit` | 50 | 1.123 % | 1.587 % | 1.863 % | 0.8629 | 0.8408 |
| `unit` | 100 | 1.258 % | 1.445 % | 1.600 % | 0.8702 | 0.8473 |

- Equal circles meet the best-known radius to 50 circles. At 100 circles the gap is 0.005 %.
- Unequal circles meet it at 10 circles. From 20 to 100 circles, the best gap is 0.3 % to 1.4 %.
- The gaps do not depend on the machine. A CI run also checks the newest table.
- The sign `-` tells that the script does not start the baseline at 10 circles.
- The tables change when a better packing arrives. Thus the job reads the current table, and the hash in the summary tells which one it was.
- The table of Grosso 2010 is not here. The paper is behind a paywall, so its values are not verified. The table of Packomania has the later records.
- The baseline is `hole-degree` in its smallest square, from a search by halving. Its container is a square and the other one is a circle, so only the density compares them.
- The front chain of Wang 2006 (roadmap item k93) is not built. Thus the comparison has no row for it.
- The two strategies get the same count of moves. One move of `circle-threshold` does fewer energy evaluations, and the summary gives the median of the evaluations.
- The constants of the moves came from short local packs of the same two families, seeds 1 to 3. Thus a gap of these families is not a held-out measure.
- The constants of `circle-threshold` came from the same two families, seeds 101 to 124. The job starts at seed 1, so its seeds are new, and its families are not.
- The time of a move is a CI measure. A local time is not a record.

This table compares the mean radius of the two strategies, with no table of the literature. A local run gives it, because a radius is not a time.
Each `circle-threshold` pack has 800 moves for `unit` and 300 for `equal`. The other strategy gets moves until it has at least as many energy evaluations.

| Family | `n` | Seeds | Mean radius, change | `circle-threshold` smaller | `circle-threshold` larger |
|---|---|---|---|---|---|
| `unit` | 10 | 1 to 20 | -1.13 % | 13 | 0 |
| `unit` | 12 | 1 to 20 | -0.21 % | 11 | 4 |
| `unit` | 14 | 21 to 50 | -0.25 % | 19 | 6 |
| `unit` | 16 | 1 to 20 | -0.24 % | 14 | 3 |
| `unit` | 20 | 1 to 20 | +0.05 % | 7 | 12 |
| `unit` | 20 | 21 to 50 | +0.03 % | 14 | 16 |
| `unit` | 30 | 21 to 50 | -0.13 % | 21 | 9 |
| `equal` | 20, 31, 50, 61 | 1 to 12 | 0.00 % | 1 | 2 |

- The gain is clear for 10 to 16 circles with unequal radii. At 20 circles there is no gain, and at 30 it is small.
- For equal circles, the two strategies give the same radius.

## The front chain

`bench/front-chain.ts` compares `packFrontChain` of roadmap item k93 with `circle-quasi-physical` at 256 moves. Each arm packs circles into the smallest circle. The script reads no time, so any computer can start it.

```bash
node bench/front-chain.ts [--iterations 256] [--seeds 10] [--out <file.json>]
```

The density is the area of the circles over the area of the container. The radius is the radius of the order `radius` over the radius of the search. The family `drawn` has radii from 1 to 16, uniform in their logarithm.

| Family | `n` | Inputs | Density, `radius` | Density, `input` | Density, search | Radius | Breaks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `equal` | 10 | 1 | 0.502 | 0.502 | 0.688 | 1.171 | 0 |
| `equal` | 30 | 1 | 0.758 | 0.758 | 0.781 | 1.015 | 0 |
| `equal` | 100 | 1 | 0.745 | 0.745 | 0.814 | 1.045 | 0 |
| `unit` | 10 | 1 | 0.703 | 0.504 | 0.773 | 1.049 | 0 |
| `unit` | 30 | 1 | 0.766 | 0.639 | 0.830 | 1.041 | 0 |
| `unit` | 100 | 1 | 0.785 | 0.611 | 0.842 | 1.036 | 0 |
| `drawn` | 10 | 10 | 0.730 | 0.588 | 0.751 | 1.014 | 0 |
| `drawn` | 30 | 10 | 0.774 | 0.635 | 0.841 | 1.043 | 0 |
| `drawn` | 100 | 10 | 0.791 | 0.668 | 0.852 | 1.038 | 0 |

- With the largest circle first, the radius is 1 to 5 percent over the radius of the search. The one exception is 10 equal circles.
- The reading order costs 0.12 to 0.20 of the density on circles of different sizes.
- The search is denser on each row. The front chain has no search, so it is the choice for a tree with many groups.

## The standalone strategies

Roadmap item k141 adds 14 entries to `ENTRIES`: `STANDALONE_ENTRIES` of `bench/entries.ts`. `docs/PACKER.md` tells the strategies.

- Each entry supports fewer cells than the older entries. A run records a skip for each other cell. On `smoke-v1`, `exact-strip` has no measured input: 11 inputs are outside its cells, and it refuses 2. The other entries have 1 to 11 measured inputs of 13.
- The entries are in `packSpace` since roadmap item k142. Each entry has a named config. `bench/pack-space.test.ts` compares its output with the entry on inputs that it accepts.
- Roadmap item k142 adds 9 strata to the sampler, 38 in all. The strata `exact-strip:1` and `treemap:1` accept few inputs, so a short sample misses them.
- The entries are not members of the adversary or of the portfolio tools, because they do not support each cell.

## The global placement

`bench/global-place.ts` packs large strips with `packGlobalPlace` and with three fast strategies. The sides of the boxes are 4 to 31, and the strip is as wide as the side of a full square. Each row is the mean of 5 seeds.

```
node bench/global-place.ts --out report.json --sizes 1000,10000 --seeds 5
```

- The links have three families. In `grid`, each box has links to its neighbors on a hidden grid. In `clusters`, the links stay in small groups. In `none`, there is no link.
- The column "height" is the height divided by the area bound. The column "wire" is the mean Manhattan distance between the centers of a link.

| Links | Boxes | Strategy | Height | Wire |
| --- | --- | --- | --- | --- |
| `grid` | 10,000 | `global-place` | 1.143 | 64.9 |
| `grid` | 10,000 | `maxrects`, rule `wire` | 1.018 | 857.6 |
| `grid` | 10,000 | `maxrects`, rule `bl` | 1.002 | 1,167.7 |
| `clusters` | 10,000 | `global-place` | 1.132 | 65.4 |
| `clusters` | 10,000 | `maxrects`, rule `wire` | 1.019 | 834.0 |
| `clusters` | 10,000 | `maxrects`, rule `bl` | 1.002 | 1,170.5 |
| `none` | 10,000 | `global-place` | 1.144 | - |
| `none` | 10,000 | `maxrects`, rule `bl` | 1.002 | - |

The heights and the wires do not change with the computer. One local run took 0.7 to 2.0 seconds for 10,000 boxes with `global-place`, and less than 0.1 seconds with `maxrects`. The workflow `global-place.yml` gives the times of a CI runner.

## The graph order

`bench/graph-order.ts` compares the order `graph-bfs` with `area-desc` and `input` on inputs with links (roadmap item k131). The inputs of the corpora have no links. There, `graph-bfs` gives the layout of `area-desc`, so an entry of `ENTRIES` tells nothing.

```
node bench/graph-order.ts --sizes 100 --seeds 30
```

- The strips are those of `bench/global-place.ts`. The family `tree` links each box to one box before it, so it has no cycle.
- Each value is the geometric mean of the ratio of `graph-bfs` to the base order, over 30 pairs. The range is the bootstrap interval of 95 %. A value below 1 is a gain of `graph-bfs`.
- The order makes the wires 21 % to 40 % shorter than `area-desc`, and the strip 2 % to 10 % higher.
- Against `input`, the wires are 26 % to 46 % shorter. The height is the same within 2 %, or lower.
- The largest gain on the wires against `area-desc` comes with the rule `wire` of `maxrects`, which also reads the links.
- The report has no time, so it is the same on each computer. `bench/graph-order.test.ts` is the gate: it fails when a packer loses the shorter wires.

| Links | Boxes | Packer | Base order | Wire | Height |
| --- | --- | --- | --- | --- | --- |
| `grid` | 100 | `rows` | `area-desc` | 0.73 (0.71 to 0.76) | 1.07 (1.05 to 1.10) |
| `grid` | 100 | `rows` | `input` | 0.56 (0.54 to 0.58) | 0.72 (0.71 to 0.73) |
| `grid` | 100 | `shelf-first` | `area-desc` | 0.72 (0.70 to 0.74) | 1.08 (1.06 to 1.10) |
| `grid` | 100 | `shelf-first` | `input` | 0.68 (0.67 to 0.70) | 1.00 (0.98 to 1.01) |
| `grid` | 100 | `skyline` | `area-desc` | 0.65 (0.63 to 0.67) | 1.03 (1.02 to 1.05) |
| `grid` | 100 | `skyline` | `input` | 0.60 (0.58 to 0.62) | 0.99 (0.98 to 1.00) |
| `grid` | 100 | `maxrects-bl` | `area-desc` | 0.73 (0.72 to 0.75) | 1.06 (1.05 to 1.07) |
| `grid` | 100 | `maxrects-bl` | `input` | 0.69 (0.68 to 0.71) | 1.00 (0.99 to 1.01) |
| `grid` | 100 | `maxrects-wire` | `area-desc` | 0.60 (0.58 to 0.62) | 1.10 (1.09 to 1.12) |
| `grid` | 100 | `maxrects-wire` | `input` | 0.54 (0.53 to 0.55) | 1.02 (1.01 to 1.04) |
| `clusters` | 100 | `rows` | `area-desc` | 0.76 (0.75 to 0.78) | 1.07 (1.05 to 1.09) |
| `clusters` | 100 | `rows` | `input` | 0.59 (0.58 to 0.62) | 0.71 (0.70 to 0.73) |
| `clusters` | 100 | `shelf-first` | `area-desc` | 0.76 (0.74 to 0.78) | 1.07 (1.06 to 1.09) |
| `clusters` | 100 | `shelf-first` | `input` | 0.73 (0.70 to 0.75) | 0.99 (0.98 to 1.01) |
| `clusters` | 100 | `skyline` | `area-desc` | 0.72 (0.70 to 0.75) | 1.02 (1.01 to 1.04) |
| `clusters` | 100 | `skyline` | `input` | 0.68 (0.66 to 0.70) | 0.98 (0.97 to 0.99) |
| `clusters` | 100 | `maxrects-bl` | `area-desc` | 0.78 (0.76 to 0.80) | 1.05 (1.04 to 1.06) |
| `clusters` | 100 | `maxrects-bl` | `input` | 0.74 (0.72 to 0.76) | 0.99 (0.98 to 1.00) |
| `clusters` | 100 | `maxrects-wire` | `area-desc` | 0.70 (0.68 to 0.73) | 1.08 (1.07 to 1.09) |
| `clusters` | 100 | `maxrects-wire` | `input` | 0.63 (0.62 to 0.65) | 1.00 (0.99 to 1.01) |
| `tree` | 100 | `rows` | `area-desc` | 0.78 (0.75 to 0.81) | 1.08 (1.05 to 1.10) |
| `tree` | 100 | `rows` | `input` | 0.58 (0.56 to 0.60) | 0.72 (0.71 to 0.74) |
| `tree` | 100 | `shelf-first` | `area-desc` | 0.78 (0.76 to 0.80) | 1.07 (1.05 to 1.09) |
| `tree` | 100 | `shelf-first` | `input` | 0.74 (0.72 to 0.76) | 0.99 (0.97 to 1.00) |
| `tree` | 100 | `skyline` | `area-desc` | 0.75 (0.73 to 0.77) | 1.02 (1.01 to 1.04) |
| `tree` | 100 | `skyline` | `input` | 0.68 (0.65 to 0.70) | 0.99 (0.97 to 1.00) |
| `tree` | 100 | `maxrects-bl` | `area-desc` | 0.79 (0.76 to 0.81) | 1.06 (1.05 to 1.07) |
| `tree` | 100 | `maxrects-bl` | `input` | 0.74 (0.72 to 0.76) | 1.00 (0.99 to 1.01) |
| `tree` | 100 | `maxrects-wire` | `area-desc` | 0.66 (0.63 to 0.69) | 1.08 (1.07 to 1.09) |
| `tree` | 100 | `maxrects-wire` | `input` | 0.58 (0.55 to 0.61) | 1.01 (1.00 to 1.02) |

## The split of the free space

`bench/split-fill.ts` reads 4 placements alone and through each split of roadmap items k41 and k42. It has 120 inputs of `rect-grid`: 6 obstacle layouts, a fixed size and a free height, 10 seeds and 60 items. The prediction of `obstacle-cuts` is `packing-k41-split-stage`. The split `one-region` is the placement alone. The height is the mean over the inputs with a free height.

| Placement | Split | Parts | Fill | Overflow | Height |
| --- | --- | --- | --- | --- | --- |
| `skyline` | `one-region` | 1.0 | 0.5854 | 176 | 546.3 |
| `skyline` | `obstacle-cuts` | 11.5 | 0.6260 | 95 | 516.0 |
| `skyline` | `maximal-rects` | 9.6 | 0.6409 | 51 | 505.1 |
| `skyline` | `slabs` | 10.7 | 0.5378 | 49 | 508.6 |
| `skyline` | `cells` | 42.5 | 0.5502 | 112 | 521.0 |
| `maxrects` | `one-region` | 1.0 | 0.5246 | 45 | 552.0 |
| `maxrects` | `obstacle-cuts` | 11.5 | 0.5887 | 94 | 548.5 |
| `maxrects` | `maximal-rects` | 9.6 | 0.6037 | 51 | 526.6 |
| `maxrects` | `slabs` | 10.7 | 0.5656 | 49 | 524.9 |
| `maxrects` | `cells` | 42.5 | 0.5445 | 112 | 565.7 |
| `rows` | `one-region` | 1.0 | 0.7046 | 215 | 530.7 |
| `rows` | `obstacle-cuts` | 11.5 | 0.6178 | 95 | 518.0 |
| `rows` | `maximal-rects` | 9.6 | 0.6483 | 51 | 504.4 |
| `rows` | `slabs` | 10.7 | 0.5816 | 49 | 505.4 |
| `rows` | `cells` | 42.5 | 0.5601 | 112 | 523.1 |
| `shelf` | `one-region` | 1.0 | 0.7046 | 215 | 530.7 |
| `shelf` | `obstacle-cuts` | 11.5 | 0.6167 | 95 | 518.0 |
| `shelf` | `maximal-rects` | 9.6 | 0.6395 | 51 | 505.8 |
| `shelf` | `slabs` | 10.7 | 0.5555 | 49 | 508.7 |
| `shelf` | `cells` | 42.5 | 0.5527 | 112 | 524.8 |

- `maximal-rects` has the highest fill of the four splits that cut the space, for each placement. Its overflow is 51 items, and `obstacle-cuts` has 94 or 95.
- `maximal-rects` is better than `skyline` and `maxrects` alone in fill and height. For `skyline`, it also lowers the overflow from 176 to 51.
- `slabs` has the least overflow of the splits, 49 items, because an upright slab holds a tall item. Its fill is lower than that of `maximal-rects`.
- `cells` has 42.5 parts, and the most overflow of the splits. It cuts space that no obstacle divides.
- Through a split, `rows` and `shelf` have a lower fill and fewer overflow items. The fill reads only the placed items, so a placement with more items in the overflow can have a higher fill.
- The prediction told a lower fill for `skyline` through `obstacle-cuts`. The fill is higher, so this outcome is a miss.
- No layout of the table breaks a hard rule. These values have no interval.

## The new ideas

`bench/ideas.ts` compares six ideas of roadmap item k31 with the method that each prediction names. It measures layouts and no time, so any computer can start it.

```bash
node --no-warnings bench/ideas.ts [seeds]
```

The inputs are 40 made-up inputs of 60 items for each family. The width is 800, or free for `new-treemap-shelf`. The family `mixed` has many sizes, `cards` has 12 sizes, and `wide` has some boxes of a width up to 400. A lower value is better in each row.

| Idea | Against | Family | Measure | Idea | Other |
| --- | --- | --- | --- | --- | --- |
| `new-rank-maxrects` | `maxrects-bl` | mixed | `pack.whitespace` | 0.125 | 0.091 |
| `new-rank-maxrects` | `maxrects-bl` | mixed | `pack.order.inversions` | 0.424 | 0.504 |
| `new-rank-maxrects` | `maxrects-bl` | cards | `pack.whitespace` | 0.047 | 0.041 |
| `new-rank-maxrects` | `maxrects-bl` | cards | `pack.order.inversions` | 0.305 | 0.344 |
| `new-rank-maxrects` | `maxrects-bl` | wide | `pack.whitespace` | 0.115 | 0.096 |
| `new-rank-maxrects` | `maxrects-bl` | wide | `pack.order.inversions` | 0.446 | 0.498 |
| `new-shelf-lookahead` | `shelf-nf` | mixed | `pack.whitespace` | 0.375 | 0.337 |
| `new-shelf-lookahead` | `shelf-nf` | mixed | `pack.order.inversions` | 0.037 | 0.016 |
| `new-shelf-lookahead` | `shelf-nf` | cards | `pack.whitespace` | 0.261 | 0.211 |
| `new-shelf-lookahead` | `shelf-nf` | cards | `pack.order.inversions` | 0.034 | 0.016 |
| `new-shelf-lookahead` | `shelf-nf` | wide | `pack.whitespace` | 0.308 | 0.388 |
| `new-shelf-lookahead` | `shelf-nf` | wide | `pack.order.inversions` | 0.037 | 0.007 |
| `new-shelf-lookahead` | the same with `k = 1` | mixed | `pack.whitespace` | 0.375 | 0.442 |
| `new-shelf-lookahead` | the same with `k = 1` | mixed | `pack.order.inversions` | 0.037 | 0.000 |
| `new-shelf-lookahead` | the same with `k = 1` | cards | `pack.whitespace` | 0.261 | 0.382 |
| `new-shelf-lookahead` | the same with `k = 1` | cards | `pack.order.inversions` | 0.034 | 0.000 |
| `new-shelf-lookahead` | the same with `k = 1` | wide | `pack.whitespace` | 0.308 | 0.424 |
| `new-shelf-lookahead` | the same with `k = 1` | wide | `pack.order.inversions` | 0.037 | 0.000 |
| `new-treemap-shelf` | `shelf-nfdh` | mixed | `pack.whitespace` | 0.513 | 0.137 |
| `new-treemap-shelf` | `shelf-nfdh` | mixed | `pack.aspect` | 1.107 | 1.017 |
| `new-treemap-shelf` | `shelf-nfdh` | cards | `pack.whitespace` | 0.372 | 0.095 |
| `new-treemap-shelf` | `shelf-nfdh` | cards | `pack.aspect` | 1.087 | 1.035 |
| `new-treemap-shelf` | `shelf-nfdh` | wide | `pack.whitespace` | 0.563 | 0.159 |
| `new-treemap-shelf` | `shelf-nfdh` | wide | `pack.aspect` | 1.099 | 1.020 |
| `new-kp-rows-fill` | `rows-gap-fill` | mixed | `pack.whitespace` | 0.397 | 0.120 |
| `new-kp-rows-fill` | `rows-gap-fill` | mixed | `pack.raggedness` | 0.766 | 0.433 |
| `new-kp-rows-fill` | `rows-gap-fill` | mixed | `pack.order.breaks` | 0.000 | 29.450 |
| `new-kp-rows-fill` | `rows-gap-fill` | cards | `pack.whitespace` | 0.322 | 0.048 |
| `new-kp-rows-fill` | `rows-gap-fill` | cards | `pack.raggedness` | 0.500 | 0.317 |
| `new-kp-rows-fill` | `rows-gap-fill` | cards | `pack.order.breaks` | 0.000 | 22.150 |
| `new-kp-rows-fill` | `rows-gap-fill` | wide | `pack.whitespace` | 0.397 | 0.094 |
| `new-kp-rows-fill` | `rows-gap-fill` | wide | `pack.raggedness` | 0.726 | 0.361 |
| `new-kp-rows-fill` | `rows-gap-fill` | wide | `pack.order.breaks` | 0.000 | 29.700 |
| `new-group-recursive` | `maxrects-bl` | mixed | `pack.area` | 793707 | 527467 |
| `new-group-recursive` | `maxrects-bl` | mixed | `pack.groups.area` | 609649 | 3226017 |
| `new-group-recursive` | `maxrects-bl` | cards | `pack.area` | 754410 | 525720 |
| `new-group-recursive` | `maxrects-bl` | cards | `pack.groups.area` | 585150 | 2774370 |
| `new-group-recursive` | `maxrects-bl` | wide | `pack.area` | 1069148 | 803845 |
| `new-group-recursive` | `maxrects-bl` | wide | `pack.groups.area` | 918645 | 5099231 |
| `new-port-aware` | `maxrects-bl` | mixed | `pack.whitespace` | 0.117 | 0.091 |
| `new-port-aware` | `maxrects-bl` | mixed | `pack.links.length` | 21616 | 29164 |
| `new-port-aware` | `maxrects-bl` | cards | `pack.whitespace` | 0.072 | 0.041 |
| `new-port-aware` | `maxrects-bl` | cards | `pack.links.length` | 22197 | 27976 |
| `new-port-aware` | `maxrects-bl` | wide | `pack.whitespace` | 0.111 | 0.096 |
| `new-port-aware` | `maxrects-bl` | wide | `pack.links.length` | 29433 | 37284 |

- `pack.groups.area` is the sum of the areas of the group hulls. `pack.links.length` is the distance between the centers of the linked boxes, on the two axes. The bench calculates the two.
- The rule `wire` holds its prediction on each family. The look-ahead shelf holds its prediction on the family `wide` only.
- `rowsStack` has no order break, but its last row is short, and `pack.raggedness` counts that row.
- The other three predictions failed. The catalog of the methods gives the result of each one.

## The rank window

`bench/window.ts` measures the curve of the idea `new-rank-window` of roadmap item k31. A height and an order are not a time, so any computer can start it. The prediction is `packing-k31-rank-window`.

```bash
node bench/window.ts --out <file.json> [--seeds 30] [--count 100] [--windows 1,2,3,4,6,8,12,16,32,100]
```

The inputs are made-up strips of width 200 with 100 items and 30 seeds. The rank of an item is its input place. The pack is `maxrects` with the rule `bl` and the option `sortOrder: "input"`. The gain is the share of the height gain from window 1 to window 100.

| Window | Mean height | Gain | `pack.order.inversions` |
| --- | --- | --- | --- |
| 1 | 888.9 | 0.00 | 0.177 |
| 2 | 887.1 | 0.02 | 0.177 |
| 3 | 885.7 | 0.04 | 0.181 |
| 4 | 884.5 | 0.06 | 0.183 |
| 6 | 881.9 | 0.09 | 0.192 |
| 8 | 877.3 | 0.15 | 0.197 |
| 12 | 874.3 | 0.19 | 0.230 |
| 16 | 860.3 | 0.38 | 0.251 |
| 32 | 831.1 | 0.76 | 0.360 |
| 100 | 813.3 | 1.00 | 0.503 |

- The curve has no knee at a small window. Half of the gain comes only between window 16 and window 32.
- The mean height falls at each listed window. The hard rules have 0 breaks.
- Window 1 has inversions of 0.177, because `maxrects` can put a box above an earlier box.
- The count of 100 items sets the scale of the windows. This run does not measure a window as a share of the count.

## The power of the order read

`bench/order-power.ts` reads the count of inputs at which a paired test finds a rise of 0.01 of `pack.order.inversions` (k181). It packs each input with `maxrects-bl` and with the shuffle control `restarts-maxrects-bl-shuffle-k16`. The measure is not a time, so any computer can start it.

```bash
node bench/order-power.ts [--corpus pack-order-v1] [--base <entry>] [--candidate <entry>] [--delta 0.01] [--tests 1,5]
```

| Corpus | Inputs with an order | Mean difference | Standard deviation | Rises, falls, ties | Inputs for 1 test | Inputs for 5 tests |
|---|---|---|---|---|---|---|
| `pack-free-v1` | 360 | +0.0086 | 0.0742 | 26, 25, 309 | 434 | 645 |
| `pack-order-v1` | 1200 | -0.0012 | 0.0990 | 224, 219, 757 | 771 | 1147 |

- The counts come from `optionFloor` of `rigor-statistics`, with the power 0.8 and the two-sided level 0.05 of the family.
- On `pack-order-v1`, the 95% interval of the mean is -0.0068 to +0.0044. Thus the control has no rise of 0.01 on the containers with a fixed width.
- On `pack-free-v1`, the interval is +0.0010 to +0.0163, which is too wide for a claim on a rise of 0.01. Its containers have no fixed width, so the two reads have different cells.
- The sign test cannot replace the test of the mean. The rises and the falls have equal counts, so the sign test finds nothing at any count.
- At 100 items, the 16 tries of the control find no better layout, and each difference is 0. Thus `pack-order-v1` has only 10 and 30 items.
- The screen corpora and the holdout corpus have no input with an order. More inputs of their cells do not help the order read.

`node bench/order.ts` writes the corpus, and `--check` compares the file with the builder.

## Repack and match

`bench/match.ts` compares `matchPlaces` of roadmap item k31 with a fresh pack, and with `pinUnchanged` and `compactUp`, on the chains of `bench/pin.ts`. A height and a movement are not a time, so any computer can start it. The prediction is `packing-k31-move-matching`.

```bash
node bench/match.ts --out <file.json> [--seeds 30] [--count 100] [--share 0.05] [--steps 10]
```

The family `cards` rounds each size up to steps of 20 and 25, so it has 12 sizes. The family `free` has no step. The hard rules have 0 breaks, and each item has a place.

| Family | Entry | Method | Moved | Distance | Cost, step 10 |
| --- | --- | --- | --- | --- | --- |
| `cards` | `maxrects-bl` | fresh | 0.712 | 0.323 | 1 |
| `cards` | `maxrects-bl` | match | 0.591 | 0.250 | 1 |
| `cards` | `maxrects-bl` | pin and compaction | 0.067 | 0.033 | 1.119 |
| `cards` | `skyline` | fresh | 0.715 | 0.300 | 1 |
| `cards` | `skyline` | match | 0.598 | 0.227 | 1 |
| `cards` | `skyline` | pin and compaction | 0.136 | 0.065 | 1.213 |
| `cards` | `rows` | fresh | 0.679 | 0.325 | 1 |
| `cards` | `rows` | match | 0.554 | 0.261 | 1 |
| `cards` | `rows` | pin and compaction | 0.072 | 0.038 | 1.149 |
| `free` | `maxrects-bl` | fresh | 0.757 | 0.355 | 1 |
| `free` | `maxrects-bl` | match | 0.756 | 0.354 | 1 |
| `free` | `skyline` | fresh | 0.808 | 0.333 | 1 |
| `free` | `skyline` | match | 0.808 | 0.333 | 1 |
| `free` | `rows` | fresh | 0.751 | 0.297 | 1 |
| `free` | `rows` | match | 0.750 | 0.296 | 1 |

- The match has the height of a fresh pack at each step, on each entry and family.
- On `cards`, the match moves 16 to 18 % fewer boxes and gives 20 to 24 % less distance. The prediction asked for 20 % fewer boxes and half the distance, so both claims failed.
- On `free`, the match gives no gain. Almost each size has one box.
- Pin and compaction moves far fewer boxes, and it costs 12 to 21 % of height at step 10. The match is the choice when the height cannot rise.
- The 100 items share 12 sizes, so a class has approximately 8 boxes. This run does not measure other class sizes.

## The pin and repack

`bench/repack.ts` compares `repackPinned` of roadmap item k31 with a fresh pack, on the chains of `bench/pin.ts` in a container of fixed size. A movement is not a time, so any computer can start it. The prediction is `packing-k31-pin-repack`.

```bash
node bench/repack.ts --out <file.json> [--seeds 30] [--count 100] [--share 0.05] [--steps 10] [--slack 1.1]
```

The container has the width 200 and `slack` times the height of the first fresh pack of the strip. The columns Pin, Prefix and Fresh are the shares of the steps where `repackPinned` keeps that pack. The hard rules have 0 breaks.

| Slack | Entry | Moved, fresh | Moved, repack | Ratio | Pin | Prefix | Fresh | Fresh overflows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | `maxrects-bl` | 0.757 | 0.352 | 0.465 | 0.537 | 0.330 | 0.133 | 2 |
| 1.1 | `skyline` | 0.807 | 0.403 | 0.499 | 0.553 | 0.013 | 0.433 | 16 |
| 1.05 | `maxrects-bl` | 0.754 | 0.549 | 0.727 | 0.277 | 0.303 | 0.420 | 40 |
| 1.05 | `skyline` | 0.804 | 0.637 | 0.792 | 0.240 | 0.027 | 0.733 | 55 |
| 1.2 | `maxrects-bl` | 0.757 | 0.089 | 0.118 | 0.893 | 0.100 | 0.007 | 0 |
| 1.2 | `skyline` | 0.808 | 0.156 | 0.194 | 0.847 | 0.010 | 0.143 | 0 |
| 1.3 | `maxrects-bl` | 0.757 | 0.026 | 0.034 | 0.980 | 0.020 | 0 | 0 |
| 1.3 | `skyline` | 0.808 | 0.069 | 0.085 | 0.940 | 0.003 | 0.057 | 0 |

- The prediction is on the slack 1.1. It asked for 0 steps where the fresh pack places each item and the repack does not, and the read has 0. It also asked for a ratio of at most 0.5 on each entry. Both entries hold the claim, `skyline` with 0.4988, only 0.0012 under the limit.
- The rows of the other slacks were read after the first read, and they are not a prediction.
- The free room decides the gain. With more room, the pin fits on more steps, and the repack moves fewer boxes.
- `skyline` rarely keeps the prefix. A low box of the prefix pushes the suffix below it, and the suffix overflows. Refer to "The kept prefix".
- The moved column counts each step, also a step where the fresh pack overflows.

## The kept prefix

`bench/prefix.ts` compares `keepPrefix` of roadmap item k30 with a fresh pack, and with `pinUnchanged` and `compactUp`, on the chains of `bench/pin.ts`. A height and a movement are not a time, so any computer can start it. The prediction is `packing-k30-keep-prefix`.

```bash
node bench/prefix.ts --out <file.json> [--seeds 30] [--count 100] [--share 0.05] [--steps 10]
```

The column Pinned is the share of the items that `keepPrefix` pins. The hard rules have 0 breaks, and each item has a place.

| Entry | Method | Moved | Distance | Cost, step 1 | Cost, step 10 | Worst cost | Pinned |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `maxrects-bl` | fresh | 0.757 | 0.355 | 1 | 1 | 1 | |
| `maxrects-bl` | pin and compaction | 0.146 | 0.028 | 1.071 | 1.192 | 1.290 | |
| `maxrects-bl` | prefix | 0.571 | 0.331 | 1.033 | 1.040 | 1.172 | 0.252 |
| `skyline` | fresh | 0.808 | 0.333 | 1 | 1 | 1 | |
| `skyline` | pin and compaction | 0.221 | 0.052 | 1.080 | 1.229 | 1.383 | |
| `skyline` | prefix | 0.727 | 1.872 | 1.529 | 2.020 | 4.195 | 0.252 |
| `rows` | fresh | 0.751 | 0.297 | 1 | 1 | 1 | |
| `rows` | pin and compaction | 0.223 | 0.032 | 1.053 | 1.219 | 1.329 | |
| `rows` | prefix | 0.651 | 0.594 | 1.304 | 1.281 | 1.876 | 0.252 |

- The prediction asked for at most 0.8 of the fresh movement and a lower cost at step 10 than pin and compaction, on each entry. Only `maxrects-bl` holds both. `skyline` and `rows` fail both.
- On `maxrects-bl`, the prefix costs 4 % of height at step 10, and pin and compaction costs 19 %. The prefix moves 3.9 times as many boxes.
- `skyline` starts at the bottom edge of each locked box, across its width. Thus a low box of the prefix pushes the suffix below it. Its distance of 1.872 widths is more than 5 times the fresh distance.
- The first change comes after approximately a quarter of the list, because 5 edits take random places. A change near the end of the list keeps more boxes, and this run does not measure that case.

## The orthogonal order

`bench/orthogonal.ts` compares `keepOrthogonal` of roadmap item k29 with a fresh pack, and with `pinUnchanged` and `compactUp`, on the chains of `bench/pin.ts`. A height and a movement are not a time, so any computer can start it. The prediction is `packing-k29-orthogonal`.

```bash
node bench/orthogonal.ts --out <file.json> [--seeds 30] [--count 100] [--share 0.05] [--steps 10]
```

The column Flips is the share of the ordered pairs of staying boxes that change their strict order on `x` or `y`, over each step. The column Pinned is the share of the staying boxes that `keepOrthogonal` pins. The hard rules have 0 breaks.

| Entry | Method | Moved | Distance | Flips | Cost, step 1 | Cost, step 10 | Worst cost | Pinned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `maxrects-bl` | fresh | 0.757 | 0.355 | 0.190 | 1 | 1 | 1 | |
| `maxrects-bl` | pin and compaction | 0.146 | 0.028 | 0.008 | 1.071 | 1.192 | 1.290 | |
| `maxrects-bl` | orthogonal | 0.437 | 0.070 | 0.016 | 1.074 | 1.278 | 1.422 | 0.966 |
| `skyline` | fresh | 0.808 | 0.333 | 0.178 | 1 | 1 | 1 | |
| `skyline` | pin and compaction | 0.221 | 0.052 | 0.011 | 1.080 | 1.229 | 1.383 | |
| `skyline` | orthogonal | 0.540 | 0.115 | 0.020 | 1.110 | 1.398 | 1.607 | 0.972 |

- `keepOrthogonal` loses to pin and compaction on each column. The prediction asked for fewer flips, a lower cost at step 10 and a movement of at most half of a fresh pack. Each of these 3 claims failed on both entries.
- The flips of `keepOrthogonal` come from the boxes that it leaves free. The test of 200 made-up inputs has 0 flips of pinned boxes.
- The cause is the weak order. A pushed box moves each box with an old `x` between its old and its new `x`, also a box in another row. Thus one wider box moves many boxes, and some of them go past the right side.

Two other forms were measured after the first read of this table, and neither stays in the code. They are not a new prediction.

- A second pass pulled the boxes back from the right side. The cost at step 10 rose to 1.330 for `maxrects-bl` and 1.496 for `skyline`, and the share of pinned boxes fell to 0.960 for `maxrects-bl`.
- With both that pass and a hold of each `y` until a push, the moved share fell to 0.292 and 0.278. The cost at step 10 rose to 1.371 and 1.638.

## The pin of unchanged boxes

`bench/pin.ts` measures `pinUnchanged` of roadmap item k29. A height and a movement are not a time, so any computer can start it. The prediction is `packing-k29-pin-unchanged`.

```bash
node bench/pin.ts --out <file.json> [--seeds 30] [--count 100] [--share 0.05] [--steps 10]
```

The inputs are made-up strips of width 200 with 100 items. Each seed is a chain of 10 change steps. One step has 5 edits: 2 removed items, 2 added items and 1 resized item. The cost is the pinned height over the fresh height of the same step.

| Entry | Moved, fresh | Moved, pinned | Cost, step 1 | Cost, step 10 | Worst cost |
| --- | --- | --- | --- | --- | --- |
| `maxrects-bl` | 0.757 | 0.010 | 1.072 | 1.215 | 1.328 |
| `skyline` | 0.808 | 0.010 | 1.082 | 1.318 | 1.462 |

- The moved column is the mean `pack.stability.moved`. A resized box stays in that measure, and it moves. That is the 0.010 of the pinned arm.
- The hard rules have 0 breaks, and each item has a place.
- These are the first values of `pack.stability.*`. They come from this script, not from a corpus.

## The beam search

`bench/beam.ts` measures `beamStrip` of roadmap item k85. A height is not a time, so any computer can start it. The prediction is `packing-k85-beam`.

```bash
node bench/beam.ts --out <file.json> [--seeds 10] [--count 100] [--widths 1,4,16]
```

The family is the 10 classes of `berkeyWang` and `martelloVigo`, with 100 items and 10 seeds. The gap is `(height / (area / width) - 1) * 100`, the form of Wen 2025. Lower is better.

| Class | `maxrects-bl` | Width 1 | Width 4 | Width 16 |
| --- | --- | --- | --- | --- |
| Berkey and Wang I | 7.19 | 6.97 | 4.21 | 3.79 |
| Berkey and Wang II | 2.37 | 3.80 | 1.19 | 0.88 |
| Berkey and Wang III | 13.92 | 15.53 | 9.52 | 8.82 |
| Berkey and Wang IV | 7.09 | 7.65 | 3.61 | 2.81 |
| Berkey and Wang V | 13.20 | 15.54 | 10.02 | 9.91 |
| Berkey and Wang VI | 8.12 | 8.83 | 4.76 | 4.00 |
| Martello and Vigo VII | 19.71 | 18.85 | 16.06 | 15.70 |
| Martello and Vigo VIII | 11.63 | 10.92 | 6.56 | 5.36 |
| Martello and Vigo IX | 25.42 | 24.56 | 24.12 | 23.89 |
| Martello and Vigo X | 9.63 | 11.84 | 6.73 | 6.16 |
| Mean | 11.83 | 12.45 | 8.68 | 8.13 |

- Width 16 is lower than or equal to `maxrects-bl` on 100 of 100 inputs.
- The hard rules have 0 breaks. The three widths together have a mean of 18084 greedy completions for one input.
- Wen 2025 gives a gap of 7.56 for the set BWMV with no turns at 60 seconds. Those instances are not these inputs, and that method has blocks. The value is only a scale, and this table makes no parity claim.
- The gap uses a lower bound, not the optimum. In class IX, large items make that bound weak.
The third arm pins, packs and then applies `compactUp` (roadmap item k30). The prediction is `packing-k30-compact-up`.

| Entry | Moved | Distance, fresh | Distance, compacted | Cost, step 1 | Cost, step 10 | Worst cost |
| --- | --- | --- | --- | --- | --- | --- |
| `maxrects-bl` | 0.146 | 0.355 | 0.028 | 1.071 | 1.192 | 1.290 |
| `skyline` | 0.221 | 0.333 | 0.052 | 1.080 | 1.229 | 1.383 |

- The distance is the mean `pack.stability.mean`. Its unit is the width of the strip.
- The compaction takes back only a small part of the height cost: 1.215 goes to 1.192 for `maxrects-bl`. It moves few boxes, and each move is short.

## The law pairs

`bench/law-cover.ts` (roadmap item k146) counts the item laws that the corpus really emits. It generates each committed spec and examines the boxes. The label of a generator has no effect on the result, so one generator with law params gets each pair that it emits.

Each spec gets three laws. A pair of two laws is covered when some spec has both.

| Dimension | Levels | Count |
| --- | --- | --- |
| Area law | identical, narrow, uniform, normal, exponential, log-normal, Pareto, bimodal, multimodal | 9 |
| Aspect law | fixed, narrow, wide, extreme mixed, discrete | 5 |
| Assortment | all differ, few types, cut from a box | 3 |

There are 87 pairs: 45 of area and aspect, 27 of area and assortment, 15 of aspect and assortment. The full cross of the three dimensions has 135 cells, and it is a later rung.

### The rules of the read

- The read pools the items of each spec over its seeds. It takes out the mean log area of each input only when the means differ by more than the count of items explains.
- A spread of the log area of at most 0.02 is identical, and at most `ln 1.5` is narrow.
- A mode needs 10 percent of the items and a valley under half of its height. Two modes are bimodal, and three or more are multimodal.
- The other areas get the smooth law with the highest likelihood. Each candidate has 2 fitted numbers, so the values compare directly.
- An aspect is discrete with 2 to 8 clusters. It is extreme mixed with 15 percent of the items past `ln 3` each way and at most 15 percent within `ln 2`.
- An assortment is a cut when the areas of each input fill the container exactly. For an open strip, the sides are whole and the sum of the areas is a multiple of the width. It is few types when most inputs have at most 16 types and 4 items for each type.

### The floor of items

A spec with fewer than 200 pooled items gives no law, and the result counts it as refused. The floor comes from the recovery of 100 made-up samples for each level, on the seeds of the tuning.

| Items | The worst level | Its recovery |
| --- | --- | --- |
| 100 | log-normal | 59 of 100 |
| 150 | log-normal | 80 of 100 |
| 200 | log-normal | 92 of 100 |
| 400 | each level | 100 of 100 |

The test `bench/law-cover.test.ts` holds each of the 14 levels at 90 of 100 or more at the floor. Its seeds are not the seeds of the tuning.

### The first reading

The corpus covers 81 of the 87 pairs. The read gives laws for 678 specs and refuses 361. Of the refused specs, 156 are `rect-grid` specs with 150 or 170 items. Before `pack-laws-v1` (roadmap item k190), the corpus covered 31 pairs with 624 specs. `packages/site/data/law-cover.json` holds the cells and the missing pairs, and a test compares it with the read. The manifest `pack-adversary-v1` holds its inputs with no specs, so the read leaves it out.

The 6 missing pairs all have the assortment `cut-from-box`. A cut of a box fixes the laws of its pieces, so `item-law` does not make a cut. The cuts of the corpus give no narrow, exponential, log-normal or pareto area law, and no narrow or extreme mixed aspect law.

A refused spec adds no pair, and a misread spec can add a false pair, so the number is not a bound in either direction.

### The corpus of the item laws

The corpus `pack-laws-v1` (roadmap item k190) holds a spec for each cell of the law pairs. The generator `item-law` gives one area law, one aspect law and one assortment for each input.

- It has 54 specs and 396 inputs of 80 items each, in a strip. The width of the strip is not a divisor of the item area, so no input claims a cut of a box.
- 45 specs have the assortment `all-differ`, one for each area law and each aspect law, with the seeds 1 to 4.
- 9 specs have the assortment `few-types`, one for each area law with the aspect laws in turn, with the seeds 1 to 24. An input has 16 types, one in each stratum of the area law.
- Identical areas with the aspect law `fixed` or `discrete` give at most 5 types. The read gives them the assortment `few-types`.
- The builder `bench/laws.ts` writes the file. `node bench/laws.ts --check` and a test compare the file with the builder.
- The test `bench/laws.test.ts` reads the laws of each spec back with `lawOf`. A spec that gives another cell fails the test.

The specs were read again over other sets of seeds. With 4 seeds, the `all-differ` cells gave 0 misses of 360. With 24 seeds, the `few-types` cells gave 0 misses of 270. With 8 seeds, the 90 cells gave 10 misses of 450, all in `few-types` cells, because a pool has too few distinct areas.

### The second reading

The first count of modes joined many tight clusters, and with 12 clusters it could give 0. The fixed count gives 2 to 20 clusters at each tested size, and it keeps 1 for the areas of whole-number sides. The normal and log-normal scores are exact likelihoods.

The review of that count found one more fault: groups of equal values gave a count that changed with the size of the sample. Of the 544 specs, 51 have 24 or fewer distinct areas, and 24 of them reach the count of modes. So the count reads few distinct values from their counts, and the result does not change with the size. No spec moved in that read.

A third review found that the count changed under a flip of the axis. So neighbouring humps join in the order of the depth of their valleys. The read also looks at a list of 4 values for its shape. No spec moved in that read. Two constants of the direct read are choices. `SHAPE_RATIO` at 1.3125 moves 16 specs of `half-wide` and gives 33 pairs. `FEW_VALUES` at 30 moves 2 specs of `consecutive-squares` and gives 33 pairs. The other values, at 25 percent up and down, move no spec.

The number stays 31 of 87, and the 56 missing pairs do not change. Of the 544 specs, 4 change their area law. 2 `bl-trap` specs go from bimodal to multimodal, and 2 `burke-kendall-whitwell` specs go from uniform to normal. One cell of 16 goes, and its pairs have other cells.

Each of the 31 pairs has a spec with 300 items or more, or a spec with an area law that is not smooth. Under 300 items the choice of a smooth law is weak. 8 pairs have only one generator. At half and at three times its size, each spec with few distinct areas keeps its class of 1, 2 or more modes. 14 specs with 40 or more distinct areas change that class, because a kernel reads them. No pair of an area law rests only on their generators. The number stays an estimate: at 300 items the read gives the normal law for 85 percent of normal samples, and at 1,000 items for 97 percent.

### The third reading

The corpus covers 35 of the 87 pairs. The read gives laws for 668 specs and refuses 368. The corpora with an order, a margin, a gap and a moved obstacle add 44 of the 668 specs. 8 of the new `rect-grid` specs give the 4 new pairs. They have a narrow or an extreme mixed aspect law, where the second reading had none over the floor with items that all differ.
