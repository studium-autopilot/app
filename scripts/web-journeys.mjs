#!/usr/bin/env node
/**
 * The journey suite: the verification map's main journeys (`journeys.mjs`) against the last web export, each a web-shot run
 * with its checks, in one server and one Chromium. Run it before landing a change to a screen (`verify-app/SKILL.md`).
 *
 *   npm run journeys                                       every journey (about 2–3.5 min on the PC)
 *   npm run journeys:smoke                                 fast smoke subset (`SMOKE_JOURNEYS`, one or two per area)
 *   node scripts/web-journeys.mjs [--build [--export-limit S]] [--smoke | --only <id|area>[,…]]... [--jobs N] [--name RUN]
 *
 * Without `--build`, it shoots `artifacts/web/export` as it is (built by `--build` here or `node scripts/web-shot.mjs --build`).
 * `--smoke` runs `SMOKE_JOURNEYS`; `--only` runs the journeys with that id or area (a feature file's name: heute, termine, …);
 * `--jobs N` runs N journeys at a time (default 4, each in a browser context of its own; more makes the 10 s a step waits too
 * short on a busy PC). Each journey writes the shot sets web-shot writes (`<viewport>[_<route>].*`, `.after.*` after its steps,
 * `.errors.txt` when the page logged errors) and `log.txt` (its lines, the failures among them) into
 * `artifacts/web/journeys-<RUN>/<id>/` (RUN: --name, else the time).
 *
 * One line per journey as it ends: its id, `ok` or `FAILED`, its seconds and, when it failed, its first failure (a step that
 * found nothing, a check that didn't hold, a screen that never got ready, the page throwing); the console errors the page logged,
 * which fail nothing, are counted on that line. Then the totals and the run's folder. Exit 0 when every journey held, 1 when one
 * failed or there is no export or Chromium, 2 for a usage error or a malformed journey (`npm run lint` catches those first).
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseJourneyArgs, planJourney, selectJourneys } from "./journey-plan.mjs";
import { JOURNEYS, SMOKE_JOURNEYS } from "./journeys.mjs";
import { exportWeb } from "./web-export.mjs";
import { capture, launchChromium, openPage, serveExport, shotName, shotRoute, sizeOf } from "./web-page.mjs";
import { runSteps } from "./web-steps.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "artifacts/web/export");

const usage = (message) => {
  console.error(`${message}\nUsage: see the header of scripts/web-journeys.mjs`);
  process.exit(2);
};

const parsed = parseJourneyArgs(process.argv.slice(2), process.env);
if (parsed.error) usage(parsed.error);
const { only, smoke, build, jobs, name, exportLimit } = parsed;

const picked = selectJourneys(JOURNEYS, smoke ? SMOKE_JOURNEYS : only, { idsOnly: smoke });
if (picked.error) usage(picked.error);
const plans = picked.journeys.map((journey) => ({ journey, ...planJourney(journey) }));
for (const plan of plans) if (plan.error) usage(plan.error);

if (build) {
  const error = await exportWeb({ root, site, limit: exportLimit });
  if (error) {
    console.error(error);
    process.exit(1);
  }
}

if (!existsSync(join(site, "index.html"))) {
  console.error(`no web export in ${site}: run with --build or node scripts/web-shot.mjs --build`);
  process.exit(1);
}
const t0 = Date.now();
const two = (n) => String(n).padStart(2, "0");
const now = new Date();
const stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
const out = join(root, "artifacts/web", `journeys-${name ?? stamp}`);
mkdirSync(out, { recursive: true });

const server = await serveExport(site);
const launched = await launchChromium();
if (launched.error) {
  console.error(launched.error);
  server.close();
  process.exit(1);
}
const { browser } = launched;

/** Runs one journey: every viewport it names in turn, a fresh context each. Resolves to its verdict. */
async function runJourney({ journey, settings, steps }) {
  const started = Date.now();
  const dir = join(out, journey.id);
  mkdirSync(dir, { recursive: true });
  const lines = [];
  const failures = [];
  const log = (line) => lines.push(line);
  const fail = (line) => (lines.push(line), failures.push(line.trim()));
  let consoleErrors = 0;
  for (const viewport of settings.viewports) {
    const file = shotName(viewport, shotRoute(settings));
    try {
      const opened = await openPage(browser, settings, {
        base: server.base,
        viewport,
        scale: settings.textScale,
        errorsPath: join(dir, `${file}.errors.txt`),
        log,
      });
      if (!opened.ready) fail(`  ${viewport}: the screen never signalled ready`);
      await capture(opened.page, join(dir, file));
      const shot = (suffix) => capture(opened.page, join(dir, `${file}.${suffix}`));
      await runSteps(opened.page, steps, { label: viewport, shot, sizeOf, base: root, log: fail, info: log });
      if (steps.length > 0) await capture(opened.page, join(dir, `${file}.after`));
      const { errors } = await opened.close();
      consoleErrors += errors.filter((error) => error.startsWith("console")).length;
      const thrown = errors.find((error) => error.startsWith("pageerror"));
      if (thrown) fail(`  ${viewport}: the page threw: ${thrown.slice("pageerror: ".length).split("\n")[0]}`);
    } catch (error) {
      fail(`  ${viewport}: ${String(error.message).split("\n")[0]}`);
    }
  }
  writeFileSync(join(dir, "log.txt"), `${lines.join("\n")}\n`);
  return {
    id: journey.id,
    ok: failures.length === 0,
    seconds: (Date.now() - started) / 1000,
    failure: failures[0],
    consoleErrors,
  };
}

const width = Math.max(...plans.map((plan) => plan.journey.id.length));
const verdicts = [];
const queue = [...plans];
const worker = async () => {
  for (let plan = queue.shift(); plan; plan = queue.shift()) {
    const verdict = await runJourney(plan);
    verdicts.push(verdict);
    const errors =
      verdict.consoleErrors > 0 ? ` · ${verdict.consoleErrors} console errors (${plan.journey.id}/*.errors.txt)` : "";
    const line = `${verdict.id.padEnd(width)}  ${verdict.ok ? "ok    " : "FAILED"}  ${verdict.seconds.toFixed(1).padStart(5)} s${verdict.ok ? "" : `  ${verdict.failure}`}${errors}`;
    (verdict.ok ? console.log : console.error)(line);
  }
};
try {
  await Promise.all(Array.from({ length: Math.min(jobs, plans.length) }, worker));
} finally {
  await browser.close();
  server.close();
}

const failed = verdicts.filter((verdict) => !verdict.ok);
const seconds = ((Date.now() - t0) / 1000).toFixed(1);
console.log(
  `${verdicts.length} journeys: ${verdicts.length - failed.length} ok, ${failed.length} failed (${seconds} s, ${Math.min(jobs, plans.length)} at a time) · ${out}`,
);
if (failed.length > 0) console.error(`FAILED: ${failed.map((verdict) => verdict.id).join(", ")}`);
process.exit(failed.length > 0 ? 1 : 0);
