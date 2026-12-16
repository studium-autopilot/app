/**
 * `shot.mjs`'s side of the shot server: finding this checkout's server (`artifacts/web/shot-server.json`), starting it in the
 * background when none answers (one client at a time, through a lock folder), asking it for shots, and the gallery page of a
 * catalog run.
 */
import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const SITE = join(ROOT, "artifacts/web/export");
const STATE = join(ROOT, "artifacts/web/shot-server.json");
const LOCK = join(ROOT, "artifacts/web/shot-server.lock");
const LOG = join(ROOT, "artifacts/web/shot-server.log");
/** How long a server may take to come up: Chromium on a busy PC, or live, Metro's first bundle on a cold cache. */
const START_LIMIT = { export: 90_000, live: 660_000 };

const readState = () => {
  try {
    return JSON.parse(readFileSync(STATE, "utf8"));
  } catch {
    return null;
  }
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** The status of the server `state` names, or null when it doesn't answer as this checkout's. */
async function statusOf(state) {
  if (!state?.port) return null;
  try {
    const response = await fetch(`http://127.0.0.1:${state.port}/status`, { signal: AbortSignal.timeout(2000) });
    const status = await response.json();
    return resolve(status.root) === ROOT ? status : null;
  } catch {
    return null;
  }
}

const client = (state, status) => ({
  status,
  async shoot(body) {
    try {
      const response = await fetch(`http://127.0.0.1:${state.port}/shot`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
      return await response.json();
    } catch (error) {
      // The next shot starts a new server.
      return { ok: false, lines: [`the shot server didn't answer (${error.cause?.code ?? error.message}): see ${LOG}`], files: [] };
    }
  },
});

/** Takes the start lock, or returns false while another client holds it (one younger than a live start may take). */
function lock() {
  try {
    mkdirSync(LOCK);
    return true;
  } catch {
    try {
      if (Date.now() - statSync(LOCK).mtimeMs > START_LIMIT.live) rmSync(LOCK, { recursive: true, force: true });
    } catch {
      // Gone meanwhile: the next round takes it.
    }
    return false;
  }
}

/**
 * This checkout's server as `{ status, shoot }`: the running one, else (with `start`) one started now in the background and
 * waited for; `{ error }` when it didn't come up (its log's path in the message). Without `start`, null when none runs.
 * `live`: a server in live mode; one running from the export is stopped for it. Without it, a running live server serves too
 * (it shows the code as it is now).
 */
export async function serverFor({ start, live = false, log = () => {} }) {
  const running = await statusOf(readState());
  if (running && (!live || running.mode === "live")) return client(readState(), running);
  if (!start) return null;
  if (running) {
    log("stopping the shot server of the export for a live one …");
    await stopServer();
    for (let i = 0; i < 40 && (await statusOf(readState())); i++) await sleep(250);
  }
  const deadline = Date.now() + START_LIMIT[live ? "live" : "export"];
  let mine = false;
  while (Date.now() < deadline) {
    const state = readState();
    const status = await statusOf(state);
    if (status) {
      if (mine) rmSync(LOCK, { recursive: true, force: true });
      return client(state, status);
    }
    if (!mine && lock()) {
      mine = true;
      log(`starting the shot server${live ? " with Metro (minutes on a cold cache)" : ""}; it stays for 30 idle minutes …`);
      mkdirSync(dirname(LOG), { recursive: true });
      const out = openSync(LOG, "a");
      spawn(process.execPath, [join(ROOT, "scripts/shot-server.mjs"), ...(live ? ["--live"] : [])], { cwd: ROOT, detached: true, stdio: ["ignore", out, out], windowsHide: true }).unref();
    }
    await sleep(250);
  }
  if (mine) rmSync(LOCK, { recursive: true, force: true });
  return { error: `the shot server didn't come up within ${START_LIMIT[live ? "live" : "export"] / 1000} s: see ${LOG}` };
}

/** Stops this checkout's server; resolves to whether one ran. */
export async function stopServer() {
  const state = readState();
  if (!(await statusOf(state))) return false;
  await fetch(`http://127.0.0.1:${state.port}/stop`, { method: "POST" }).catch(() => {});
  return true;
}

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * Writes `<dir>/index.html`, every screen of the run with its shots side by side (each `.png` the server wrote, in its order:
 * the screen, its named --shot sets, then `.after`), failures marked, and returns its path.
 */
export function writeGallery(dir, screens, results) {
  const byId = new Map(results.map((result) => [result.screen.id, result]));
  const sections = screens.map((screen) => {
    const result = byId.get(screen.id);
    const pngs = (result?.files ?? []).filter((file) => file.endsWith(".png"));
    const figures = pngs
      .map((file) => `<figure><a href="${escape(relative(dir, file).replace(/\\/g, "/"))}"><img loading="lazy" src="${escape(relative(dir, file).replace(/\\/g, "/"))}"></a><figcaption>${escape(basename(file, ".png"))}</figcaption></figure>`)
      .join("");
    const failure = result?.ok ? "" : `<pre>${escape((result?.lines ?? ["not shot"]).join("\n"))}</pre>`;
    return `<section id="${escape(screen.id)}"><h2>${escape(screen.id)} <small>${escape(screen.area)} · ${escape(screen.what)}</small></h2>${failure}<div class="row">${figures}</div></section>`;
  });
  const page = `<!doctype html><meta charset="utf-8"><title>Shots ${escape(basename(dir))}</title>
<style>body{font:14px system-ui;margin:16px;background:#f4f1ea;color:#222}h2{font-size:16px;margin:24px 0 8px}small{color:#777;font-weight:400}
.row{display:flex;gap:12px;overflow-x:auto;align-items:flex-start}figure{margin:0}img{max-height:560px;border:1px solid #ccc;border-radius:6px;background:#fff}
figcaption{font-size:12px;color:#666}pre{color:#a00;white-space:pre-wrap}nav a{margin-right:8px}</style>
<h1>${escape(basename(dir))}: ${screens.length} screens</h1><nav>${screens.map((s) => `<a href="#${escape(s.id)}">${escape(s.id)}</a>`).join("")}</nav>
${sections.join("\n")}`;
  const path = join(dir, "index.html");
  writeFileSync(path, page);
  return path;
}
