import { defineConfig } from "tsdown";

// The build of the package for npm: an ES module and its declarations in build/ for each entry of `exports`. The
// subpaths of roadmap item k132 are in build/entry/. The workspace uses the source.
const entry = {
  index: "src/index.ts",
  "entry/circle-quasi-physical": "src/entry/circle-quasi-physical.ts",
  "entry/default": "src/entry/default.ts",
  "entry/guillotine": "src/entry/guillotine.ts",
  "entry/hole-degree": "src/entry/hole-degree.ts",
  "entry/maxrects": "src/entry/maxrects.ts",
  "entry/push": "src/entry/push.ts",
  "entry/rows": "src/entry/rows.ts",
  "entry/shelf": "src/entry/shelf.ts",
  "entry/skyline": "src/entry/skyline.ts",
  "entry/strategy-catalog": "src/entry/strategy-catalog.ts",
};

/** The settings of the two builds */
const shared = { entry, outDir: "build", format: "esm", platform: "neutral", hash: false } as const;

// The first build keeps one file for each module. Thus a bundler drops each strategy that a consumer of the index does
// not import. The second build puts the declarations in one file for each entry, with shared chunks. The two builds run
// at the same time, so each one cleans only its own files.
export default defineConfig([
  { ...shared, unbundle: true, clean: ["build/**/*.js", "build/**/*.js.map"], dts: false, sourcemap: true },
  { ...shared, clean: ["build/**/*.d.ts", "build/**/*.d.ts.map"], dts: { dtsOnly: true }, publint: true, attw: { profile: "esm-only" } },
]);
