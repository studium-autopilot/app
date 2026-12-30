#!/usr/bin/env node
/**
 * How long the student waits for current data, on a full semester at the fake university: `node scripts/freshness.mjs [--courses 9]
 * [--network wifi|slow] [--out file.json] [--bundle file.mjs]`. Bundled once, so it runs in seconds; `--bundle` only writes the
 * bundle, to run it on another machine with Node 24.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const { values } = parseArgs({
  options: {
    courses: { type: "string", default: "9" },
    network: { type: "string" },
    out: { type: "string" },
    bundle: { type: "string" },
  },
});

const entry = `
import { measureFreshness } from "./apps/mobile/src/state/testing/freshness";
import { SLOW, WIFI } from "./apps/mobile/src/state/testing/universityWorld";
const [, , courses, network] = process.argv;
const { out, errors } = await measureFreshness(network === "slow" ? SLOW : WIFI, Number(courses));
process.stdout.write(JSON.stringify({ out, errors }));
process.exit(0);
`;
const outfile = values.bundle
  ? resolve(values.bundle)
  : join(mkdtempSync(join(tmpdir(), "freshness-")), "freshness.mjs");
await build({
  stdin: { contents: entry, resolveDir: root, loader: "ts" },
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  logLevel: "error",
  define: { __DEV__: "false" },
  banner: { js: 'import { createRequire as r } from "node:module"; const require = r(import.meta.url);' },
  plugins: [
    {
      name: "raw-and-test-only",
      setup(b) {
        b.onResolve({ filter: /\?raw$/ }, async ({ path, resolveDir, importer, kind }) => {
          const found = await b.resolve(path.slice(0, -4), { resolveDir, importer, kind });
          return { path: found.path, namespace: "raw" };
        });
        b.onLoad({ filter: /.*/, namespace: "raw" }, async ({ path }) => {
          const { readFile } = await import("node:fs/promises");
          return { contents: await readFile(path, "utf8"), loader: "text" };
        });
        // Only `onTestFinished`, which a measurement never registers.
        b.onResolve({ filter: /^vitest$/ }, () => ({ path: "vitest", namespace: "none" }));
        b.onLoad({ filter: /.*/, namespace: "none" }, () => ({
          contents: "export const onTestFinished = () => {}, vi = {};",
        }));
      },
    },
  ],
});
if (values.bundle) process.exit(0);

const results = {};
for (const network of values.network ? [values.network] : ["wifi", "slow"]) {
  const text = execFileSync(process.execPath, ["--no-warnings", outfile, values.courses, network], {
    encoding: "utf8",
  });
  const { out, errors } = JSON.parse(text);
  results[network] = out;
  console.log(`\n${network}, ${values.courses} courses (seconds)`);
  for (const [name, part] of Object.entries(out)) {
    const shown = Object.entries(part).map(([key, value]) =>
      typeof value === "number" && /(?:^ms|done|firstPage|Ready|Shown|File|allFiles|timetable|deadline)$/.test(key)
        ? `${key} ${(value / 1000).toFixed(1)}`
        : `${key} ${value}`,
    );
    console.log(`  ${name.padEnd(14)} ${shown.join("  ")}`);
  }
  if (errors.length) console.log("  errors", errors);
}
if (values.out) writeFileSync(values.out, JSON.stringify(results, null, 1));
