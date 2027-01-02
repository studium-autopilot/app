/**
 * Builds the Windows app's main process, preload and PDF reader into `dist/` (esbuild, CommonJS: Electron loads the main process with
 * `require`, and a sandboxed preload must be one file). `--web` also exports the app for web into `dist/web` (Expo, about two
 * minutes), which the main process serves; without it the last export stays.
 *
 * Which build the main process is (`SA_BUILD`, `src/main/launch.ts`): from source by default, which takes the launch switches the
 * smoke test and the dev start pass; `--release` for the installer (`dist.mjs`), which takes none; `--check` for the install
 * check's copy of the release, which differs from it in that one value.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { APP_ID, releaseEnv } from "./installer.mjs";
import { CLICK_CLASS_ID } from "./storeExtensions.mjs";

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const root = join(here, "..", "..");

const kind = process.argv.includes("--release") ? "release" : process.argv.includes("--check") ? "check" : "source";
// Urgent fixes of the page (`src/main/pageUpdate`): a build for a test takes them from the site and for the certificate these name.
// The release has no source yet, so it asks for none.
const { SA_TEST_PAGE_SITE: site, SA_TEST_PAGE_CERTIFICATE: certificate } = process.env;
const pageSource =
  kind !== "release" && site && certificate ? { site, certificate: readFileSync(certificate, "utf8") } : null;
const common = {
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  external: ["electron"],
  sourcemap: "linked",
  logLevel: "warning",
  define: {
    SA_BUILD: JSON.stringify(kind),
    SA_PAGE_SOURCE: JSON.stringify(pageSource),
    SA_APP_ID: JSON.stringify(APP_ID),
    SA_CLICK_CLASS_ID: JSON.stringify(CLICK_CLASS_ID),
  },
};
await build({ ...common, entryPoints: [join(here, "src/main/main.ts")], outfile: join(here, "dist/main.cjs") });
await build({
  ...common,
  entryPoints: [join(here, "src/preload/preload.ts")],
  outfile: join(here, "dist/preload.cjs"),
});
// The PDF reader's process (`src/main/files/pdfText.ts`), with PDFium beside it. The package's `require` entry by name: esbuild takes
// the `import` one for an import, whose `import.meta.url` is empty in a CommonJS bundle.
const pdfium = createRequire(import.meta.url);
await build({
  ...common,
  entryPoints: [join(here, "src/pdfText/process.ts")],
  outfile: join(here, "dist/pdfText.cjs"),
  alias: { "@hyzyla/pdfium": pdfium.resolve("@hyzyla/pdfium") },
});
const pdfiumWasm = pdfium.resolve("@hyzyla/pdfium/pdfium.wasm");
copyFileSync(pdfiumWasm, join(here, "dist/pdfium.wasm"));
// The licences of PDFium's own parts ship beside the app, as Chromium's do (`installer.mjs`).
copyFileSync(join(dirname(pdfiumWasm), "../THIRD_PARTY_NOTICES.md"), join(here, "dist/LICENSES.pdfium.md"));
console.log(`built dist/main.cjs, dist/preload.cjs and dist/pdfText.cjs (${kind})`);

if (process.argv.includes("--web")) {
  console.log("exporting the app for web into dist/web …");
  const expoCli = createRequire(join(root, "apps/mobile/package.json")).resolve("expo/bin/cli");
  const result = spawnSync(
    process.execPath,
    [expoCli, "export", "--platform", "web", "--output-dir", join(here, "dist/web")],
    {
      cwd: join(root, "apps/mobile"),
      // CI=1: plain lines, never a question. The release and the check's copy never carry the debug screens or the shell's
      // `EXPO_PUBLIC_*` values, also when built without `dist.mjs` (`releaseEnv`); a build from source keeps them for development.
      env: { ...(kind === "source" ? process.env : releaseEnv(process.env)), CI: "1", EXPO_NO_TELEMETRY: "1" },
      stdio: "inherit",
    },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
