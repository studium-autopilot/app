// Links to addresses the app doesn't know, handed to Windows as a browser does, to the running app and as its start.
import { execFileSync, spawn, spawnSync } from "node:child_process"; import { mkdtempSync } from "node:fs"; import { createRequire } from "node:module"; import { tmpdir } from "node:os"; import { join } from "node:path";
const require = createRequire(new URL("../apps/desktop/package.json", import.meta.url)); const { chromium } = require("@playwright/test"); const exe = require("electron");
const part = process.env.PART, here = join(process.cwd(), "apps/desktop"), profile = mkdtempSync(join(tmpdir(), "unknown-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), say = (t) => console.log(`${part}: ${t}`);
const ps = (c) => spawnSync("powershell", ["-NoProfile", "-Command", c], { encoding: "utf8" }); const shot = (n) => ps(`. probe/common.ps1; Shot '${n}'`);
let bad = 0; const check = (what, ok) => { say(`${ok ? "ok    " : "FAILED"} ${what}`); if (!ok) bad++; };
const key = "HKCU\\Software\\Classes\\studiumautopilot", reg = (...a) => execFileSync("reg", ["add", ...a, "/f"]); const flags = [here, `--sa-profile=${profile}`, "--sa-query=?saDemo=1&saDate=2026-11-16", "--remote-debugging-port=9444"];
reg(key, "/v", "URL Protocol", "/d", ""); reg(`${key}\\shell\\open\\command`, "/ve", "/d", [exe, ...flags, "%1"].map((a) => `"${a}"`).join(" "));
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const follow = (link) => { ps(`Start-Process '${link}'`); };
const connect = async () => { for (let i = 0; i < 90; i++) { await sleep(1000); const b = await chromium.connectOverCDP("http://127.0.0.1:9444").catch(() => null); const p = b?.contexts().flatMap((c) => c.pages()).find((x) => x.url().startsWith("app://studium")); if (p) return p; } throw new Error("no app"); };
const ready = (p) => p.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
const film = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "gdigrab", "-framerate", "10", "-i", "desktop", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-pix_fmt", "yuv420p", "out/film.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
let n = 0;
// What the student sees, read from the screen's own text, not the address.
const see = async (page, what, wanted) => { await sleep(4000); const at = await page.evaluate(() => { const t = document.elementsFromPoint(innerWidth / 2, innerHeight / 2); const seen = [...document.querySelectorAll("h1,[role=heading]")].filter((h) => { const r = h.getBoundingClientRect(); return r.width && r.top >= 0 && r.top < innerHeight && document.elementsFromPoint(r.x + 3, r.y + 3).includes(h); }).map((h) => h.textContent.replace(/\u00ad/g, "")); return { path: location.pathname, seen, english: t.some((e) => /Unmatched Route/.test(e.textContent ?? "")) && /Unmatched Route/.test(document.body.innerText) }; });
  shot(`${++n}-${what.replace(/[^a-z]+/gi, "-")}`); check(`${what}: wanted ${wanted}, at ${at.path}${at.english ? ", ENGLISH PAGE" : ""}, headings ${at.seen.slice(0, 3).join(" | ")}`, at.path === wanted && !at.english); };
try {
  spawn(exe, flags, { env, stdio: "ignore", detached: true }).unref(); let page = await connect(); await ready(page); await sleep(5000);
  follow("studiumautopilot://termine/a/b"); await see(page, "unknown under Termine", "/termine");
  follow("studiumautopilot://mensa"); await see(page, "next link, Mensa", "/mensa");
  follow("studiumautopilot://gibt-es-nicht"); await see(page, "unknown name", "/");
  follow("studiumautopilot://studium/B180"); await see(page, "next link, a module", "/studium/B180");
  await page.goBack(); await see(page, "back", "/");
  ps("Get-Process electron -ErrorAction SilentlyContinue | Stop-Process -Force"); await sleep(4000);
  follow("studiumautopilot://termine/a/b"); page = await connect(); await ready(page).catch(() => say("never ready")); await see(page, "started by an unknown link", "/termine");
  follow("studiumautopilot://mensa"); await see(page, "next link after that start", "/mensa");
} catch (error) { check(String(error.stack), false); shot("failed"); }
film.stdin.write("q"); await Promise.race([new Promise((r) => film.on("exit", r)), sleep(10_000)]); ps("Get-Process electron -ErrorAction SilentlyContinue | Stop-Process -Force"); process.exit(bad ? 1 : 0);
