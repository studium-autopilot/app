#!/usr/bin/env node
/**
 * The shot server: the web harness kept running, so an agent gets a screen's shot in about a second (`shot.mjs` is its client
 * and starts it when it isn't running; nobody needs to start it by hand).
 *
 *   node scripts/shot-server.mjs [--live] [--idle MINUTES] [--depth N]
 *
 * It serves this checkout's web export (`artifacts/web/export`, made by `web-shot.mjs --build`), or with --live the app from a
 * Metro of its own that follows every code change (`shot-live.mjs`), keeps one Chromium and warm pages per kind of page
 * (`shot-pool.mjs`), and answers on 127.0.0.1 at a free port, written with its pid to `artifacts/web/shot-server.json`:
 *   POST /shot  {"args": [web-shot's page options and steps], "out": dir, "cwd": dir}  → {"ok", "files", "lines"}
 *   GET /status → {"pid", "root", "mode", "version", "pool", "busy"}       POST /stop → stops
 * A shot is what `web-shot.mjs` takes with the same arguments (the same page code, steps and checks; its header says what each
 * does): demo routes open warm, in a fresh app on Heute that pushes the route as the launch does (`shot-route.mjs`); the first
 * start (--no-demo) and links to removed pages load cold, as web-shot does. A new export is picked up by itself. It stops after
 * --idle minutes without a shot (default 30); its log is `artifacts/web/shot-server.log` when the client started it.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SCREEN_PAGE } from "./screens.mjs";
import { startLive } from "./shot-live.mjs";
import { createPool } from "./shot-pool.mjs";
import { openRoute, warmable } from "./shot-route.mjs";
import { parseArgs, stepError } from "./web-args.mjs";
import { PAGE_FLAGS, PAGE_OPTIONS, pageSettings, unmangleSteps } from "./web-options.mjs";
import { capture, launchChromium, openPage, serveExport, shotName, shotRoute, sizeOf } from "./web-page.mjs";
import { runSteps } from "./web-steps.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "artifacts/web/export");
const STATE = join(root, "artifacts/web/shot-server.json");
const readState = () => {
  try {
    return JSON.parse(readFileSync(STATE, "utf8"));
  } catch {
    return null;
  }
};

const parsed = parseArgs(process.argv.slice(2), { options: { idle: "30", depth: "1" }, flags: { live: false } });
if (parsed.error || !(Number(parsed.options.idle) > 0) || !/^[1-4]$/.test(parsed.options.depth)) {
  console.error(`${parsed.error ?? "--idle takes minutes, --depth 1 to 4"}\nUsage: see the header of scripts/shot-server.mjs`);
  process.exit(2);
}
const { idle, depth } = parsed.options;
const { live } = parsed.flags;
const mode = live ? "live" : "export";
const log = (line) => console.log(`${new Date().toISOString().slice(11, 19)} ${line}`);

const index = join(site, "index.html");
if (!live && !existsSync(index)) {
  console.error(`no web export in ${site}: run node scripts/web-shot.mjs --build, or shoot with --live`);
  process.exit(1);
}
if (live) log("starting Metro (minutes on a cold cache) …");
const app = live ? await startLive({ root, log }) : null;
if (app?.error) {
  console.error(app.error);
  process.exit(1);
}
/** The build the pages run: the export's time (a --build swaps the folder), or live, the count of code changes. */
const version = app?.version ?? (() => (existsSync(index) ? String(statSync(index).mtimeMs) : "none"));
const served = live ? null : await serveExport(site);
const base = app?.base ?? served.base;
const launched = await launchChromium();
if (launched.error) {
  console.error(launched.error);
  process.exit(1);
}
const { browser } = launched;
const pool = createPool({ browser, base, version, depth: Number(depth), log });
// Live, a code change closes the warm pages at once and loads them again, so the next shot finds them ready.
app?.onChange(() => pool.refresh());

/** The page settings and steps of a shot's arguments, as web-shot reads them, or `{ error }`. */
function plan(args, cwd) {
  const read = parseArgs(args, { options: { ...PAGE_OPTIONS }, flags: { ...PAGE_FLAGS } });
  if (read.error) return { error: read.error };
  const settings = pageSettings(read.options, read.flags);
  if (settings.error) return { error: settings.error };
  const steps = unmangleSteps(read.steps);
  for (const step of steps) {
    const error = stepError(step, { hasTime: read.options.time !== null, sizeOf, exists: (path) => existsSync(resolve(cwd, path)) });
    if (error) return { error };
  }
  return { settings, steps };
}

/** One viewport of a shot: a page, its route, the shot set, the steps, the set after them. Resolves to its lines and verdict. */
async function shootViewport({ settings, steps, viewport, out, cwd }) {
  const started = Date.now();
  const lines = [];
  const files = [];
  const name = shotName(viewport, shotRoute(settings));
  const errorsPath = join(out, `${name}.errors.txt`);
  let ok = true;
  const fail = (line) => ((ok = false), lines.push(line));
  const warmed = !settings.noDemo && warmable(settings.route);
  const opened = warmed
    ? await pool.take(settings, viewport, settings.textScale)
    : await openPage(browser, settings, { base, viewport, scale: settings.textScale, errorsPath, log: () => {} });
  try {
    if (!opened.ready) fail(`  ${viewport}: the screen never signalled ready`);
    if (warmed) await openRoute(opened.page, settings.route);
    const shoot = async (prefix) => files.push(...(await capture(opened.page, join(out, prefix))));
    await shoot(name);
    const passed = await runSteps(opened.page, steps, { label: viewport, shot: (suffix) => shoot(`${name}.${suffix}`), sizeOf, base: cwd, log: fail, info: (line) => lines.push(line) });
    if (!passed) ok = false;
    if (steps.length > 0) await shoot(`${name}.after`);
  } catch (error) {
    fail(`  ${viewport}: ${String(error.message).split("\n")[0]}`);
  } finally {
    const { errors, path } = await opened.close(errorsPath);
    if (path) {
      files.push(path);
      lines.push(`  ${viewport}: ${errors.length} errors in the page (${path})`);
      if (errors.some((error) => error.startsWith("pageerror"))) ok = false;
    }
  }
  const how = warmed ? (opened.warm ? "warm" : "loaded") : "cold";
  const build = live ? `, ${version()}` : "";
  lines.unshift(`${viewport}: ${how}, ${((Date.now() - started) / 1000).toFixed(1)} s${build}`);
  return { ok, lines, files };
}

async function shoot({ args, out, cwd }) {
  const planned = plan(args, cwd ?? root);
  // Live, a change saved just before the shot is waited for: the shot shows the code as it is on disk now.
  await app?.settled();
  if (planned.error) return { ok: false, usage: true, lines: [planned.error], files: [] };
  mkdirSync(out, { recursive: true });
  const { settings } = planned;
  const results = await Promise.all(settings.viewports.map((viewport) => shootViewport({ ...planned, viewport, out, cwd: cwd ?? root })));
  return { ok: results.every((r) => r.ok), lines: results.flatMap((r) => r.lines), files: results.flatMap((r) => r.files) };
}

/** Warms the kind most shots need before the first one asks: the catalog's page (`screens.mjs`); others warm on first use. */
for (const viewport of ["iphone", "ipad"]) pool.warm(plan(SCREEN_PAGE, root).settings, viewport, null);

let last = Date.now();
let busy = 0;
const body = (request) =>
  new Promise((done, failed) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk)).on("end", () => done(Buffer.concat(chunks).toString("utf8"))).on("error", failed);
  });
const answer = (response, status, value) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));

const server = createServer(async (request, response) => {
  last = Date.now();
  try {
    if (request.method === "GET" && request.url === "/status") {
      return answer(response, 200, { pid: process.pid, root, mode, version: version(), pool: pool.stats(), busy });
    }
    if (request.method === "POST" && request.url === "/stop") {
      answer(response, 200, { stopping: true });
      return stop("asked to");
    }
    if (request.method === "POST" && request.url === "/shot") {
      const { args, out, cwd } = JSON.parse(await body(request));
      if (!Array.isArray(args) || args.some((arg) => typeof arg !== "string") || typeof out !== "string") {
        return answer(response, 400, { ok: false, usage: true, lines: ["POST /shot takes {args: string[], out: dir}"], files: [] });
      }
      busy++;
      try {
        const result = await shoot({ args, out: resolve(out), cwd });
        log(`${result.ok ? "ok" : "FAILED"} ${args.join(" ")}`);
        return answer(response, 200, result);
      } finally {
        busy--;
        last = Date.now();
      }
    }
    answer(response, 404, { error: "GET /status, POST /shot, POST /stop" });
  } catch (error) {
    answer(response, 500, { ok: false, lines: [String(error.stack ?? error)], files: [] });
  }
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const { port } = server.address();
writeFileSync(STATE, JSON.stringify({ pid: process.pid, port, root, mode, since: new Date().toISOString() }));
log(`shot server on http://127.0.0.1:${port}, shooting ${live ? `Metro at ${app.base}` : site}`);

let stopping = false;
async function stop(why) {
  if (stopping) return;
  stopping = true;
  log(`stopping: ${why}`);
  if (readState()?.pid === process.pid) rmSync(STATE, { force: true });
  server.close();
  pool.close();
  await browser.close().catch(() => {});
  served?.close();
  app?.close();
  process.exit(0);
}
setInterval(() => busy === 0 && Date.now() - last > Number(idle) * 60_000 && void stop(`idle for ${idle} minutes`), 30_000).unref();
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => void stop(signal));
// Without its Chromium the server can't shoot: stopping lets the next shot start a whole one.
browser.on("disconnected", () => void stop("Chromium went away"));
