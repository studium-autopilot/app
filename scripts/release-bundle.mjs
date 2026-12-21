#!/usr/bin/env node
// The release bundles, iOS and Android, compiled to Hermes bytecode as an over-the-air update or a store build ships them, and the
// check that they hold no debug tools. Checks runs both commands; they run the same here.
//
//   node scripts/release-bundle.mjs export <dir> [--debug]   `expo export` of both platforms into <dir>, with source maps (about
//                                                           3 min), with the release env: EXPO_NO_DOTENV, no EXPO_PUBLIC_SA_DEBUG.
//                                                           --debug builds the screenshot build's bundles (EXPO_PUBLIC_SA_DEBUG=1)
//                                                           instead, to see the check fail
//   node scripts/release-bundle.mjs check <dir> [--platform <ios|android|web>]...
//                                                           exit 0 when no bundle holds a debug marker; 1 naming each bundle and
//                                                           marker found; 2 when a platform has no bundle in <dir>. Without
//                                                           --platform iOS and Android (Checks' export); release.sh checks the one
//                                                           platform it exported, and `web` the web export (`_expo/static/js/web`)
//
// Debug tools exist only in simulator screenshot builds (scripts/README.md › Screenshot builds): Metro folds
// `process.env.EXPO_PUBLIC_SA_DEBUG === "1"` and drops what only that branch reaches. A marker is a string only such code holds, so
// finding one in a release bundle means the fold failed. Hermes keeps strings and names as plain bytes, which a byte search finds.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const PLATFORMS = ["ios", "android"];
/** Every platform `check` reads: the web export is the Windows app's page. */
export const CHECKABLE = [...PLATFORMS, "web"];
const NATIVE = ["ios", "android"];
const EVERY = [...NATIVE, "web"];

/**
 * Strings only debug code holds, each with what holds it and the platforms whose release bundle must not hold it. The web build
 * reads `saDemo`, `saRoute` and sets `data-sa-ready` in every build (the harness and the Windows app's own switches,
 * src/runtime/launchArgs.web.ts, src/debug/screenshotReady.web.ts), so those are markers for the native bundles only.
 */
export const DEBUG_MARKERS = [
  ["WidgetPreview", "the widget preview screen (app/debug-widgets.tsx)", EVERY],
  ["MailCheck", "the mail socket check (app/debug-mail.tsx)", EVERY],
  ["ComponentGallery", "the component library gallery (app/debug-ui.tsx)", EVERY],
  ["saRoute", "the iOS launch arguments (src/runtime/launchArgs.ts)", NATIVE],
  [
    "sa-debug",
    "the debug deep link studiumautopilot://sa-debug (src/runtime/launchArgs.ts, app/+native-intent.tsx)",
    NATIVE,
  ],
  ["saDemo", "the demo launch argument of screenshot builds (src/runtime/launchArgs.ts)", NATIVE],
  ["sa-ready", "the screenshot run's ready file (src/debug/screenshotReady.ts)", NATIVE],
  ["sa-emulator-relay", "the emulators' relay wiring, Android debug builds only (src/debug/emulatorRelay.ts)", EVERY],
  ["deck-broken", "the web harness's connector stand-in, on iOS for -saConnector (src/native/webConnector.ts)", NATIVE],
];

/** The env of a release export: no .env file (git ignores them, so a commit can't show one) and no debug switch. A copy. */
export function exportEnv(env, { debug = false } = {}) {
  const out = { ...env, EXPO_NO_DOTENV: "1", EXPO_NO_TELEMETRY: "1" };
  if (debug) out.EXPO_PUBLIC_SA_DEBUG = "1";
  else delete out.EXPO_PUBLIC_SA_DEBUG;
  return out;
}

/** Exports both platforms' bundles, with source maps for the licence list, into `dir`. */
export function exportBundles(dir, { debug = false } = {}) {
  const platforms = PLATFORMS.flatMap((platform) => ["--platform", platform]);
  const args = ["export", ...platforms, "--source-maps", "--output-dir", resolve(dir)];
  const expoCli = createRequire(join(root, "apps/mobile/package.json")).resolve("expo/bin/cli");
  execFileSync(process.execPath, [expoCli, ...args], {
    cwd: join(root, "apps/mobile"),
    env: exportEnv(process.env, { debug }),
    stdio: "inherit",
  });
}

/** The folder of a platform's bundle and source map in an export. */
export const bundleDir = (dir, platform) => join(dir, "_expo/static/js", platform);

/** The markers in a bundle's bytes; `platform` picks the markers that count for it (all native ones by default). */
export function markersIn(bytes, platform = "ios") {
  const text = bytes.toString("latin1");
  return DEBUG_MARKERS.filter(([marker, , on]) => on.includes(platform) && text.includes(marker)).map(
    ([marker]) => marker,
  );
}

/** A platform's bundle files: Hermes bytecode for the native ones, plain JavaScript for the web. */
const isBundle = (platform, name) => (platform === "web" ? name.endsWith(".js") : name.endsWith(".hbc"));

/**
 * Each platform's bundles in an export, read: `{ missing, found }`, with the platforms that have none and one
 * `{ file, markers }` per bundle holding a marker.
 */
export function checkExport(dir, platforms = PLATFORMS) {
  const missing = [];
  const found = [];
  for (const platform of platforms) {
    const js = bundleDir(dir, platform);
    const bundles = existsSync(js) ? readdirSync(js).filter((name) => isBundle(platform, name)) : [];
    if (bundles.length === 0) missing.push(platform);
    for (const name of bundles) {
      const markers = markersIn(readFileSync(join(js, name)), platform);
      if (markers.length > 0) found.push({ file: join(js, name), markers });
    }
  }
  return { missing, found };
}

/** `--platform <p>` pairs after `check <dir>`: the platforms named, or null when the arguments are anything else. */
export function checkPlatforms(rest) {
  if (rest.length === 0) return PLATFORMS;
  if (rest.length % 2 !== 0) return null;
  const platforms = [];
  for (let at = 0; at < rest.length; at += 2) {
    if (rest[at] !== "--platform" || !CHECKABLE.includes(rest[at + 1])) return null;
    if (!platforms.includes(rest[at + 1])) platforms.push(rest[at + 1]);
  }
  return platforms;
}

function main([command, dir, ...rest]) {
  if (command === "export" && dir && rest.every((arg) => arg === "--debug"))
    return exportBundles(dir, { debug: rest.length > 0 });
  const platforms = command === "check" && dir ? checkPlatforms(rest) : null;
  if (platforms === null) {
    console.error(
      "usage: node scripts/release-bundle.mjs export <dir> [--debug] | check <dir> [--platform <ios|android|web>]...",
    );
    process.exit(2);
  }
  const { missing, found } = checkExport(dir, platforms);
  if (missing.length > 0) {
    console.error(`No bundle for ${missing.join(", ")} in ${bundleDir(dir, "<platform>")}: export first.`);
    process.exit(2);
  }
  if (found.length > 0) {
    console.error("The bundle contains debug-only code:");
    for (const { file, markers } of found) {
      for (const marker of markers)
        console.error(`  ${file}: ${marker}, ${DEBUG_MARKERS.find(([m]) => m === marker)[1]}`);
    }
    process.exit(1);
  }
  const checked = DEBUG_MARKERS.filter(([, , on]) => platforms.some((p) => on.includes(p))).map(([m]) => m);
  console.log(`No debug markers (${checked.join(", ")}) in the ${platforms.join(" and ")} bundles`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
