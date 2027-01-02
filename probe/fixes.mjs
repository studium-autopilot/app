// An urgent fix of the page in the real app on Windows: downloaded, shown at the next start, offline, and given up when it is bad. Demo data.
import { spawn, spawnSync } from "node:child_process"; import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs"; import { createRequire } from "node:module"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { siteServer } from "../scripts/update-serve.mjs";
const require = createRequire(new URL("../apps/desktop/package.json", import.meta.url)); const { _electron } = require("@playwright/test");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), say = (t) => console.log(`fixes: ${t}`); let bad = 0; const check = (what, ok) => { say(`${ok ? "ok    " : "FAILED"} ${what}`); if (!ok) bad++; };
const shot = (n) => spawnSync("powershell", ["-NoProfile", "-Command", `. probe/common.ps1; Shot '${n}'`]);
let server = null, asked = []; const serve = async (site) => { server?.closeAllConnections(); await new Promise((r) => (server ? server.close(r) : r())); server = null; if (!site) return; server = siteServer(join("made", `site-${site}`)); server.on("request", (q) => asked.push(q.url)); await new Promise((r) => server.listen(8787, "127.0.0.1", r)); };
const profile = mkdtempSync(join(tmpdir(), "fixes-")), env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const film = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "gdigrab", "-framerate", "10", "-i", "desktop", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-pix_fmt", "yuv420p", "out/film.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
let n = 0;
/** One start: what the page shows, what the main process says, and the picture; then the window closes as the student closes it. */
async function start(what, { asks = 1, white = false, extra } = {}) {
  asked = []; const log = []; const began = Date.now();
  const app = await _electron.launch({ executablePath: require("electron"), args: [join(process.cwd(), "apps/desktop"), `--sa-profile=${profile}`, "--sa-query=?saDemo=1&saDate=2026-11-16&saRoute=/einstellungen/ueber"], env });
  app.process().stdout.on("data", (d) => log.push(...String(d).split(/\r?\n/).filter((l) => /fix/.test(l)))); const page = await app.firstWindow();
  const text = () => page.evaluate(() => document.body.innerText).catch(() => ""); let seen = "";
  for (let i = 0; i < (white ? 12 : 90) && !/Datenschutz/.test(seen); i++) { await sleep(1000); seen = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript("document.body.innerText")).catch(() => text()); }
  const took = Date.now() - began; for (let i = 0; i < 40 && asks && !log.some((l) => /fix of the page: /.test(l)); i++) await sleep(500); await sleep(1500);
  shot(`${++n}-${what.replace(/[^a-z]+/gi, "-")}`); const shows = /Datenschutz/.test(seen) ? (/repariert/.test(seen) ? "fix" : "built-in") : "nothing"; if (extra) await extra(app, seen);
  say(`start ${n}, ${what}: shows ${shows} after ${Math.round(took / 1000)} s, asked ${asked.length}x; ${log.map((l) => l.replace("Studium Autopilot: ", "")).join(" | ")}`); await app.close().catch(() => 0); await sleep(1500); return { shows, log: log.join("\n"), seen, asked: asked.length };
}
try {
  let s = await start("nobody answers"); check("without an answer the built-in page runs", s.shows === "built-in" && /failed/.test(s.log));
  await serve("fix"); s = await start("a fix is there"); check("the first start shows the built-in page and downloads the fix", s.shows === "built-in" && /ready/.test(s.log)); say(`  files fetched: ${s.asked - 1}`);
  s = await start("the next start"); check("the next start shows the fix and says when it was made", s.shows === "fix" && /Update von heute/.test(s.seen) && /kept/.test(s.log)); check("and asks once, for the list alone", s.asked === 1);
  await serve(null); s = await start("offline"); check("offline the fix stays", s.shows === "fix");
  await serve("crash"); s = await start("a bad one is there"); check("a bad fix is downloaded behind the good one", s.shows === "fix" && /ready/.test(s.log));
  s = await start("it crashes"); check("it crashes: the built-in page comes in the same window", s.shows === "built-in" && /ended/.test(s.log)); check("and the bad one isn't fetched again", /kept/.test(s.log));
  s = await start("after the crash"); check("the next start goes back to the good fix", s.shows === "fix");
  await serve("white"); s = await start("a white one is there"); check("the white one is downloaded", s.shows === "fix" && /ready/.test(s.log));
  s = await start("white once", { white: true }); check("white once", s.shows === "nothing"); s = await start("white twice", { white: true }); check("white twice", s.shows === "nothing");
  s = await start("after two white starts"); check("then the good fix is back", s.shows === "fix");
  const folder = readdirSync(profile, { recursive: true }).find((f) => String(f).endsWith("page-update")), files = join(profile, String(folder), "files"); for (const f of readdirSync(files)) writeFileSync(join(files, f), Buffer.concat([readFileSync(join(files, f)), Buffer.from("x")]));
  await serve(null); s = await start("files changed on the disk"); check("changed files are never shown", s.shows === "built-in");
} catch (error) { check(String(error.stack), false); shot("failed"); }
film.stdin.write("q"); await Promise.race([new Promise((r) => film.on("exit", r)), sleep(10_000)]); process.exit(bad ? 1 : 0);
