/**
 * Builds the Windows app's main process and preload into `dist/` (esbuild, CommonJS: Electron loads the main process with
 * `require`, and a sandboxed preload must be one file). `--web` also exports the app for web into `dist/web` (Expo, about two
 * minutes), which the main process serves; without it the last export stays.
 *
 * Which build the main process is (`SA_BUILD`, `src/main/launch.ts`): from source by default, which takes the launch switches the
 * smoke test and the dev start pass; `--release` for the installer (`dist.mjs`), which takes none; `--check` for the install
 * check's copy of the release, which differs from it in that one value.
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { releaseEnv } from "./installer.mjs";

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const root = join(here, "..", "..");

const kind = process.argv.includes("--release") ? "release" : process.argv.includes("--check") ? "check" : "source";
const common = {
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  external: ["electron"],
  sourcemap: "linked",
  logLevel: "warning",
  define: { SA_BUILD: JSON.stringify(kind) },
};
await build({ ...common, entryPoints: [join(here, "src/main/main.ts")], outfile: join(here, "dist/main.cjs") });
await build({
  ...common,
  entryPoints: [join(here, "src/preload/preload.ts")],
  outfile: join(here, "dist/preload.cjs"),
});
console.log(`built dist/main.cjs and dist/preload.cjs (${kind})`);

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
