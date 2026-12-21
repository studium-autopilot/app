#!/usr/bin/env node
/**
 * Shots of the app within seconds: a screen of the catalog by name, or any route with web-shot's options and steps, from the
 * shot server (`shot-server.mjs`), which this starts in the background when it isn't running (first shot about 5 s, then about
 * 1 s per screen; it stops itself after 30 idle minutes).
 *
 *   node scripts/shot.mjs termine modul-menue                        catalog screens by id (`screens.mjs`; --list shows them)
 *   node scripts/shot.mjs studium lernen --viewport ipad --dark       every screen of those areas, with options for all of them
 *   node scripts/shot.mjs all [--jobs 4]                              the whole catalog, with a gallery page to review it in
 *   node scripts/shot.mjs --route /studium/S100 --tap Kursseite       no screen named: exactly a web-shot run (its header)
 *   node scripts/shot.mjs --list | --status | --stop
 *   node scripts/shot.mjs --build …                                   a new web export first (after a code change)
 *   node scripts/shot.mjs --live …                                    the code as it is now, no export (for design work)
 *
 * Words before the first option name screens; the options after them apply to each (they come after the screen's own, so
 * --viewport, --dark, --date or --demo given here win). Catalog shots go to `artifacts/web/shots-<RUN>/<screen>/`, with an
 * `index.html` there showing every shot of the run side by side; a run without screens writes where web-shot does
 * (`artifacts/web/<RUN>/`). RUN is --name, else the time. --out DIR writes there instead.
 *
 * Shots are taken from this checkout's last export (`artifacts/web/export`): after a code change run with --build once (or
 * `node scripts/web-shot.mjs --build`, 75–130 s); the server notices the new export. With --live the server runs a Metro of its
 * own instead (`shot-live.mjs`): its first start bundles for minutes, then a shot shows each saved change after about 15 s (the
 * pages load again once), and 1–2 s while nothing changes. A live server also serves shots without --live until it stops.
 * Prints each shot's files and the server's lines, then
 * `ok` or `FAILED`. Exit 0 when every shot and check held, 1 when one failed (a step found nothing, a check failed, the page
 * threw, no export), 2 for a usage error or an unknown screen.
 */
import { resolve } from "node:path";
import { parseArgs } from "./web-args.mjs";
import { EXPORT_LIMIT, exportWeb } from "./web-export.mjs";
import { PAGE_FLAGS, PAGE_OPTIONS } from "./web-options.mjs";
import { SCREENS, SCREEN_PAGE, pickScreens } from "./screens.mjs";
import { ROOT, SITE, serverFor, stopServer, writeGallery } from "./shot-client.mjs";

const usage = (message) => {
  console.error(`${message}\nUsage: see the header of scripts/shot.mjs`);
  process.exit(2);
};

const argv = process.argv.slice(2);
const own = { build: false, live: false, list: false, status: false, stop: false };
const ownValues = { name: null, out: null, jobs: "4" };
const rest = [];
for (let i = 0; i < argv.length; i++) {
  const flag = argv[i].replace(/^--/, "");
  if (argv[i].startsWith("--") && Object.hasOwn(own, flag)) own[flag] = true;
  else if (argv[i].startsWith("--") && Object.hasOwn(ownValues, flag) && i + 1 < argv.length) ownValues[flag] = argv[++i];
  else rest.push(argv[i]);
}
const firstOption = rest.findIndex((arg) => arg.startsWith("--"));
const words = firstOption < 0 ? rest : rest.slice(0, firstOption);
const extra = firstOption < 0 ? [] : rest.slice(firstOption);

if (own.list) {
  for (const screen of SCREENS) console.log(`${screen.id.padEnd(28)} ${screen.area.padEnd(14)} ${screen.what}`);
  process.exit(0);
}
if (own.stop) {
  console.log((await stopServer()) ? "stopped" : "no shot server running");
  process.exit(0);
}
if (own.status) {
  const server = await serverFor({ start: false });
  console.log(server ? JSON.stringify(server.status, null, 2) : "no shot server running");
  process.exit(0);
}
if (!/^[1-9]$/.test(ownValues.jobs)) usage(`--jobs takes 1 to 9: ${ownValues.jobs}`);
if (ownValues.name !== null && !/^[\w.-]+$/.test(ownValues.name)) usage(`--name takes letters, digits, dots and dashes: ${ownValues.name}`);
const picked = pickScreens(words);
if (picked.error) usage(picked.error);
// The extra arguments are read once here, so a typo fails before anything is shot.
const checked = parseArgs(extra, { options: { ...PAGE_OPTIONS }, flags: { ...PAGE_FLAGS } });
if (checked.error) usage(checked.error);

const t0 = Date.now();
const seconds = () => `${((Date.now() - t0) / 1000).toFixed(1)} s`;
if (own.build && own.live) usage("--build makes an export, --live needs none: give one of them");
if (own.build) {
  console.log(`exporting for web (limit ${EXPORT_LIMIT} s) …`);
  const failure = await exportWeb({ root: ROOT, site: SITE, limit: EXPORT_LIMIT });
  if (failure) {
    console.error(failure);
    process.exit(1);
  }
  console.log(`exported (${seconds()})`);
}

const server = await serverFor({ start: true, live: own.live, log: console.log });
if (server.error) {
  console.error(server.error);
  process.exit(1);
}
const two = (n) => String(n).padStart(2, "0");
const now = new Date();
const run = ownValues.name ?? `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
const cwd = process.cwd();

/** Shoots one request and prints its files and lines; resolves to the server's answer. */
async function request(label, args, out) {
  const answer = await server.shoot({ args, out, cwd });
  const head = label ? `${label}: ` : "";
  for (const line of answer.lines) (answer.ok ? console.log : console.error)(`${head}${line.trim()}`);
  for (const file of answer.files) console.log(`  ${file}`);
  if (answer.usage) usage(answer.lines.join("\n"));
  return answer;
}

let failed = false;
if (picked.screens.length === 0) {
  const answer = await request(null, extra, ownValues.out ? resolve(ownValues.out) : resolve(ROOT, "artifacts/web", run));
  failed = !answer.ok;
} else {
  const dir = ownValues.out ? resolve(ownValues.out) : resolve(ROOT, "artifacts/web", `shots-${run}`);
  const queue = [...picked.screens];
  const results = [];
  const runViewports = checked.options.viewport.split(",");
  const worker = async () => {
    for (let screen = queue.shift(); screen; screen = queue.shift()) {
      // A screen only some layouts have (a tab the iPad shows as a column) is shot on those of the run's viewports.
      const viewports = runViewports.filter((viewport) => !screen.viewports || screen.viewports.includes(viewport));
      if (viewports.length === 0) {
        console.log(`${screen.id}: skipped, only on ${screen.viewports.join(", ")}`);
        results.push({ screen, ok: true, lines: [], files: [] });
        continue;
      }
      const answer = await request(screen.id, [...SCREEN_PAGE, ...screen.args, ...extra, "--viewport", viewports.join(",")], resolve(dir, screen.id));
      results.push({ screen, ...answer });
      if (!answer.ok) failed = true;
    }
  };
  await Promise.all(Array.from({ length: Math.min(Number(ownValues.jobs), queue.length) }, worker));
  if (picked.screens.length > 1) console.log(`gallery: ${writeGallery(dir, picked.screens, results)}`);
}
console.log(`${failed ? "FAILED" : "ok"} (${seconds()})`);
process.exit(failed ? 1 : 0);
