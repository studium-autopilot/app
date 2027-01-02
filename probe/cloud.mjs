// The documents in a folder whose files are online-only, as OneDrive's "Speicherplatz freigeben" makes them: what does the app download?
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, lstatSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { createInterface } from "node:readline";
const require = createRequire(new URL("../apps/desktop/package.json", import.meta.url));
const { _electron } = require("@playwright/test");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (t) => console.log(`cloud: ${t}`);
let bad = 0; const check = (what, ok) => { say(`${ok ? "ok    " : "FAILED"} ${what}`); if (!ok) bad++; };
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const profile = mkdtempSync(join(tmpdir(), "cloud-"));
const home = join(profile, "Documents", "Studium Autopilot"), root = "C:\\ProbeCloud", target = join(root, "Uni", "Studium Autopilot");
const journal = () => { try { return JSON.parse(readFileSync(join(profile, "userData/data/folder.json"), "utf8")); } catch { return null; } };
const shot = (n) => spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", `. probe/common.ps1; Shot '${n}'`]);
const walk = (d) => !existsSync(d) ? [] : readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });
const hashes = (d) => walk(d).map((f) => `${relative(d, f)} | ${createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 16)} | ${Math.floor(statSync(f).mtimeMs)}`).sort();
const names = (d) => walk(d).map((f) => `${relative(d, f)} | ${Math.floor(statSync(f).mtimeMs)} | ${statSync(f).size}`).sort();
const online = (d) => { const o = spawnSync("powershell", ["-NoProfile", "-Command", `@(Get-ChildItem -LiteralPath '${d}' -Recurse -File -Force | Where-Object { ([int]$_.Attributes -band 0x400000) -ne 0 }).Count`], { encoding: "utf8" }); return Number(o.stdout.trim()); };
const cloud = spawn("out/cloud.exe", [root, "C:\\ProbeStore"], { stdio: ["pipe", "pipe", "inherit"] });
const heard = []; let hear = () => {}; createInterface({ input: cloud.stdout }).on("line", (l) => { heard.push(l); if (!l.startsWith("fetch ")) say(`[cloud] ${l}`); hear(); });
const until = async (test) => { while (!heard.some(test)) await new Promise((r) => { hear = r; setTimeout(r, 500); }); };
const tell = async (cmd) => { const from = heard.length; cloud.stdin.write(`${cmd}\n`); while (!heard.slice(from).some((l) => l.endsWith(`done ${cmd}`))) await new Promise((r) => { hear = r; setTimeout(r, 500); }); };
const since = (from) => { const f = heard.slice(from).filter((l) => l.startsWith("fetch ")); const by = {}; for (const l of f) { const who = l.replace("REFUSED ", "").split(" ")[1]; by[who] = (by[who] ?? 0) + 1; } return { count: f.length, refused: f.filter((l) => l.includes("REFUSED")).length, by: JSON.stringify(by), files: new Set(f.map((l) => l.split(/\/\d+ /)[1])).size }; };
let app, page;
const launch = async () => { app = await _electron.launch({ executablePath: require("electron"), args: [join(process.cwd(), "apps/desktop"), `--sa-profile=${profile}`, "--sa-query=?saDemo=1&saDate=2026-11-16&saRoute=/einstellungen/daten"], env }); app.process().stderr?.on("data", (d) => /could not be moved/.test(String(d)) && say(`[app] ${String(d).trim()}`)); page = await app.firstWindow(); await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 }); };
const shows = (text, ms = 60_000) => page.waitForFunction((t) => document.body.innerText.includes(t), text, { timeout: ms }).then(() => true, () => false);
const row = () => page.evaluate(() => document.body.innerText.split("\n").filter((l) => /^(In |Die App erreicht|Dort|Deine Unterlagen|Das Verschieben|Verschiebe)/.test(l)).join(" | "));
const pick = async (folder) => { await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, folder); await page.getByText("Auf diesem PC").first().click(); };
const settled = async (gone) => { for (let i = 0; i < 600 && (existsSync(gone) || journal()?.move); i++) await sleep(200); };
try {
  await until((l) => l.startsWith("connect ")); mkdirSync(join(root, "Uni"), { recursive: true });
  await launch(); await shows("In Dokumente › Studium Autopilot");
  for (let i = 0, n = -1; i < 60; i++) { const now = walk(home).length; if (now > 3 && now === n) break; n = now; await sleep(2000); }
  writeFileSync(join(home, "Mitschrift.txt"), "mine"); const start = hashes(home), listed = names(home); say(`${start.length} files at the start`);
  await pick(join(root, "Uni")); check("moves into the cloud folder", await shows(`In ${target}`)); await settled(home);
  check("every file is there", hashes(target).join() === start.join());
  await app.close(); await tell("free");
  say(`online-only now: ${online(target)} of ${walk(target).length}`); check("every file is online-only", online(target) === start.length);
  const kinds = {}; for (const e of readdirSync(target, { recursive: true, withFileTypes: true })) { const k = e.isDirectory() ? "folder" : e.isFile() ? "file" : e.isSymbolicLink() ? "LINK" : "other"; kinds[k] = (kinds[k] ?? 0) + 1; } say(`node sees ${JSON.stringify(kinds)}; lstat says link: ${walk(target).filter((f) => lstatSync(f).isSymbolicLink()).length}`);
  check("names, times and sizes as before", names(target).join() === listed.join());

  let from = heard.length; await launch(); await shows(`In ${target}`); await sleep(5000); await page.keyboard.press("F5"); await sleep(20_000);
  let f = since(from); say(`a start and a refresh: ${f.count} fetches of ${f.files} files by ${f.by}`); check("a start and a refresh download nothing", f.count === 0 && online(target) === start.length);
  from = heard.length; await page.evaluate(() => window.location.assign("/?saDemo=1&saDate=2026-11-16&saRoute=/studium/suche")); await page.waitForSelector("html[data-sa-ready]", { state: "attached" }); await page.getByRole("search").getByRole("textbox").fill("Gewinnfunktion"); await sleep(8000);
  f = since(from); say(`a search: ${f.count} fetches of ${f.files} files by ${f.by}`);
  await app.close(); await launch(); await shows(`In ${target}`);

  await tell("offline"); from = heard.length; await pick(join(profile, "Documents")); await sleep(1500); for (let i = 0; i < 300 && (await row()).startsWith("Verschiebe"); i++) await sleep(200);
  f = since(from); say(`moving away without internet: the row says "${await row()}"; ${f.refused} refused; journal move ${JSON.stringify(journal()?.move !== null)}`); shot("cloud-offline");
  check("the row names the cloud and the internet", /nur in der Cloud.*Verbinde dich mit dem Internet/.test(await row()));
  check("without internet nothing moves and nothing is gone", names(target).join() === listed.join() && walk(home).length === 0 && journal()?.folder === target);

  await tell("online"); from = heard.length; const t0 = Date.now(); await pick(join(profile, "Documents")); check("with internet it moves", await shows("In Dokumente › Studium Autopilot", 180_000)); await settled(target);
  f = since(from); say(`moving away: ${f.count} fetches of ${f.files} files by ${f.by}, ${Date.now() - t0} ms`);
  const end = hashes(home); check("every file is back with its bytes and time", end.join() === start.join()); if (end.join() !== start.join()) say(`missing: ${start.filter((l) => !end.includes(l)).slice(0, 5).join(" ; ")}`);
  const left = walk(target); check("the cloud folder is empty", left.length === 0); if (left.length) say(`left: ${left.length}, e.g. ${left.slice(0, 3)}`); shot("cloud-end");

  // Half of it: what is in the cloud folder is online-only when a cut-off move goes on.
  await pick(join(root, "Uni")); await shows(`In ${target}`); await settled(home); await tell("free"); const pid = app.process().pid;
  await pick(join(profile, "Documents")); for (let i = 0; i < 400 && walk(home).length < 5; i++) await sleep(5);
  spawnSync("taskkill", ["/F", "/T", "/PID", String(pid)]); await sleep(1500); say(`killed with ${walk(home).length} files in Dokumente, folder ${journal()?.folder === target ? "still the cloud" : "Dokumente"}`);
  await launch(); await shows("In Dokumente › Studium Autopilot", 120_000); await settled(target); check("a cut-off move out of the cloud folder finishes", hashes(home).join() === start.join() && walk(target).length === 0);
  await app.close();
} catch (error) { say(`FAILED ${error.stack}`); bad++; shot("cloud-failed"); }
cloud.stdin.write("quit\n"); await sleep(1500); writeFileSync("out/fetches.txt", heard.join("\n")); process.exit(bad ? 1 : 0);
