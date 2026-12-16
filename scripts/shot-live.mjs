/**
 * The shot server's live mode (`shot-server.mjs --live`, `shot.mjs --live`): the app from Metro instead of the export, so a code
 * change shows in the next shot without a 75–130 s export.
 *
 * - **Metro** runs as the server's child with the export's `EXPO_PUBLIC_SA_DEBUG=1` (not its CI=1) and serves a minified
 *   production bundle (`--no-dev --minify`): no dev overlays and warnings, the export's pixels (checked 13.12.). Its first bundle
 *   takes minutes on a cold cache.
 * - **Cache:** Metro bundles every request again (3–4 s), which made a page load 13 s. The server keeps each answer until the
 *   code changes, so only the first load after a change waits for Metro.
 * - **Changes:** a watcher on the app's and the packages' sources notices a change (after 400 ms of quiet), then waits until
 *   Metro's bundle differs: Metro's own watcher can be later, and a bundle cached before it would be the old code (seen 13.12.).
 *   The page asks for one bundle, not one per route (`lazy=false`), so that bundle is all there is to compare. Each new bundle
 *   counts as a build: the pool closes every warm page and loads them again, which also fills the cache.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { watch } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

const WATCHED = ["apps/mobile/app", "apps/mobile/src", "apps/mobile/web-shims", "apps/mobile/assets", "packages"];
const IGNORED = /(^|[\\/])(node_modules|dist|\.expo)([\\/]|$)|\.test\.ts$/;
const QUIET = 400;
/** How long a change may take to reach Metro's bundle. */
const SETTLE = 10_000;
/** A cold Metro cache bundles the whole app first (93–124 s on 13.12.). */
const METRO_LIMIT = 600_000;

const freePort = () =>
  new Promise((done) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const hash = (body) => createHash("sha256").update(body).digest("hex");

/**
 * Starts Metro for `root`'s app and a caching server in front of it. Resolves to `{ base, version, onChange, settled, close }`
 * once the app's page and bundle answer (`onChange(fn)`: fn after each new build; `settled()`: resolves when no saved change is
 * still on its way into a build), or `{ error }`. `log` gets Metro's lines.
 */
export async function startLive({ root, log }) {
  const port = await freePort();
  const { CI: _ci, ...withoutCi } = process.env;
  const metro = spawn(process.execPath, [join(root, "node_modules/expo/bin/cli"), "start", "--web", "--port", String(port), "--no-dev", "--minify"], {
    cwd: join(root, "apps/mobile"),
    // Not CI=1 as the export: in CI mode Metro doesn't watch the files (seen 13.12.). Its stdin is closed, so it asks nothing.
    env: { ...withoutCi, EXPO_PUBLIC_SA_DEBUG: "1", EXPO_NO_TELEMETRY: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  const lines = (chunk) => chunk.toString("utf8").split(/\r?\n/).filter(Boolean).forEach((line) => log(`metro: ${line}`));
  metro.stdout.on("data", lines);
  metro.stderr.on("data", lines);
  const origin = `http://127.0.0.1:${port}`;

  let changes = 0;
  let cache = new Map();
  const listeners = [];
  let bundle = null;
  let bundleHash = null;

  /** One answer of Metro's for `url`, from the cache while the build is the same. */
  const fetchCached = (url) => {
    if (!cache.has(url)) {
      const answer = fetch(`${origin}${url}`).then(async (response) => ({ status: response.status, type: response.headers.get("content-type"), body: Buffer.from(await response.arrayBuffer()) }));
      cache.set(url, answer);
      // A failed answer is asked again next time.
      answer.then((got) => got.status !== 200 && cache.get(url) === answer && cache.delete(url), () => cache.get(url) === answer && cache.delete(url));
    }
    return cache.get(url);
  };

  /** Waits for Metro's bundle to differ from the build's, then makes it the new build; an edit that changes no code gives up. */
  const settle = async (file) => {
    const deadline = Date.now() + SETTLE;
    while (Date.now() < deadline) {
      const body = await fetch(`${origin}${bundle}`)
        .then(async (response) => (response.status === 200 ? Buffer.from(await response.arrayBuffer()) : null))
        .catch(() => null);
      if (body && hash(body) !== bundleHash) {
        bundleHash = hash(body);
        changes++;
        cache = new Map([[bundle, Promise.resolve({ status: 200, type: "application/javascript", body })]]);
        log(`source changed (${file}): build ${changes}`);
        listeners.forEach((listener) => listener());
        return;
      }
      await sleep(300);
    }
    log(`source changed (${file}), the bundle didn't: same build`);
  };
  let settling = null;
  let next = null;
  const changed = (file) => {
    if (settling) return void (next = file);
    settling = settle(file).finally(() => {
      settling = null;
      const queued = next;
      next = null;
      if (queued) changed(queued);
    });
  };
  let timer = null;
  const watchers = WATCHED.map((dir) =>
    watch(join(root, dir), { recursive: true }, (_event, file) => {
      if (!bundle || (file && IGNORED.test(file))) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        changed(file);
      }, QUIET);
    }),
  );

  /** Resolves once no change is waiting to reach a build, so a shot after an edit never shows the code before it. */
  const settled = async () => {
    while (timer !== null || settling !== null) await (settling ?? sleep(100));
  };

  const proxy = createServer(async (request, response) => {
    try {
      const got = await fetchCached(request.url);
      // One bundle, not one per route: a change then shows in the one bundle `settle` compares.
      const body = got.type?.startsWith("text/html") ? got.body.toString("utf8").replace(/lazy=true/g, "lazy=false") : got.body;
      response.writeHead(got.status, got.type ? { "content-type": got.type } : {}).end(body);
    } catch (error) {
      response.writeHead(502).end(String(error.message));
    }
  });
  await new Promise((ready) => proxy.listen(0, "127.0.0.1", ready));
  const base = `http://127.0.0.1:${proxy.address().port}`;
  const close = () => {
    watchers.forEach((watcher) => watcher.close());
    proxy.close();
    metro.kill();
  };

  // Ready once the page and its bundle answer: the first bundle is the long wait, and it fills the cache.
  const deadline = Date.now() + METRO_LIMIT;
  while (Date.now() < deadline) {
    if (metro.exitCode !== null) return { error: `Metro stopped (exit ${metro.exitCode}): see the server's log` };
    try {
      const page = await (await fetch(`${base}/`)).text();
      const found = /src="([^"]+\.bundle[^"]*)"/.exec(page)?.[1]?.replace(/&amp;/g, "&");
      const got = found ? await fetchCached(found) : null;
      if (got?.status === 200) {
        bundle = found;
        bundleHash = hash(got.body);
        return { base, version: () => `live-${changes}`, onChange: (listener) => listeners.push(listener), settled, close };
      }
    } catch {
      // Metro not listening yet.
    }
    await sleep(2000);
  }
  close();
  return { error: `Metro's bundle didn't answer within ${METRO_LIMIT / 1000} s` };
}
