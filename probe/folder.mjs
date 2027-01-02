// Another folder for the documents on a real Windows, with Windows' own dialog, real drives, a kill midway and a drive unplugged. Demo data.
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
const require = createRequire(new URL("../apps/desktop/package.json", import.meta.url));
const { _electron } = require("@playwright/test");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (t) => console.log(`folder: ${t}`);
const ps = (...a) => spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", ...a], { encoding: "utf8" }).stdout.trim();
const shot = (n) => ps("-Command", `. probe/common.ps1; Shot '${n}'`);
let bad = 0;
const check = (what, ok) => { say(`${ok ? "ok    " : "FAILED"} ${what}`); if (!ok) bad++; };
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const profile = mkdtempSync(join(tmpdir(), "folder-"));
const home = join(profile, "Documents", "Studium Autopilot");
const journal = () => { try { return JSON.parse(readFileSync(join(profile, "userData/data/folder.json"), "utf8")); } catch { return null; } };
const mark = (f) => { try { return /ZoneId=3/.test(readFileSync(`${f}:Zone.Identifier`, "utf8")); } catch { return false; } };
const list = (folder, withMark = true, withTime = true) => !existsSync(folder) ? [] : readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
  .map((f) => [relative(folder, f), createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 16), withTime ? Math.floor(statSync(f).mtimeMs) : "", withMark ? mark(f) : ""].join(" | ")).sort();
const same = (a, b) => a.length > 0 && a.join("\n") === b.join("\n");
const launch = async () => {
  const app = await _electron.launch({ executablePath: require("electron"), args: [join(process.cwd(), "apps/desktop"), `--sa-profile=${profile}`, "--sa-query=?saDemo=1&saDate=2026-11-16&saRoute=/einstellungen/daten"], env });
  const page = await app.firstWindow(); await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 }); return { app, page };
};
const film = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "gdigrab", "-framerate", "10", "-i", "desktop", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-pix_fmt", "yuv420p", "out/film.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
let app, page;
const shows = (text, ms = 60_000) => page.waitForFunction((t) => document.body.innerText.includes(t), text, { timeout: ms }).then(() => true, () => false);
const rowSays = () => page.evaluate(() => document.body.innerText.split("\n").filter((l) => /^(In |Die App erreicht|Dort|Das Verschieben|Verschiebe)/.test(l)).join(" | "));
const pick = async (folder, name = "") => { await page.getByText("Auf diesem PC").first().click({ clickCount: 2, delay: 20 }); const said = ps("-File", "probe/dialog.ps1", "-Folder", folder, "-Shot", name); return said; };
try {
  ({ app, page } = await launch());
  await shows("In Dokumente › Studium Autopilot");
  for (let i = 0, n = -1; i < 60; i++) { const now = list(home).length; if (now > 3 && now === n) break; n = now; await sleep(2000); }
  mkdirSync(join(home, "Eigene Dateien"), { recursive: true });
  writeFileSync(join(home, "Eigene Dateien", "Mitschrift Übung.txt"), "mine"); spawnSync("attrib", ["+r", join(home, "Eigene Dateien", "Mitschrift Übung.txt")]);
  const start = list(home); say(`${start.length} files at the start, ${start.filter((l) => l.endsWith("true")).length} with the mark`); shot("1-before");

  mkdirSync("U:\\Uni");
  say(`dialog: ${await pick("U:\\Uni", "2-dialog")}`);
  check("the row names the new folder", await shows("In U:\\Uni\\Studium Autopilot")); await sleep(1500); shot("3-moved");
  check("every file is on U: with its bytes, time and mark", same(list("U:\\Uni\\Studium Autopilot"), start));
  check("the old folder is gone", !existsSync(home));
  check("one double click opened one dialog", journal()?.picks === 1);

  // A kill in the middle: 1.6 GB on the way back.
  const big = join("U:\\Uni\\Studium Autopilot", "Eigene Dateien"); const block = randomBytes(40 * 1024 * 1024);
  for (let i = 0; i < 40; i++) { block.writeUInt32LE(i); writeFileSync(join(big, `Video ${i}.mp4`), block); }
  const full = list("U:\\Uni\\Studium Autopilot");
  say(`dialog: ${await pick(join(profile, "Documents"))}`);
  for (let i = 0; i < 400 && !list(home, false, false).length; i++) await sleep(50);
  await sleep(700); shot("4-moving"); say(`the row while it moves: ${await rowSays()}`);
  const pid = app.process().pid; spawnSync("taskkill", ["/F", "/T", "/PID", String(pid)]); await sleep(2500);
  const half = readdirSync(home, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length;
  say(`killed with ${half} of ${full.length} files there; the journal: ${JSON.stringify(journal()).replaceAll(JSON.stringify(profile).slice(1, -1), "<profile>")}`);
  check("the kill came midway", half > 0 && half < full.length && journal()?.move !== null);
  check("nothing is gone from U: after the kill", same(list("U:\\Uni\\Studium Autopilot"), full));
  ({ app, page } = await launch());
  check("the next start finishes the move", await shows("In Dokumente › Studium Autopilot", 120_000)); for (let i = 0; i < 300 && existsSync("U:\\Uni\\Studium Autopilot"); i++) await sleep(200);
  check("every file is back, none is half or twice", same(list(home), full)); { const now = list(home); const extra = now.filter((l) => !full.includes(l)), gone = full.filter((l) => !now.includes(l)); if (extra.length + gone.length) say(`  more: ${extra.slice(0, 5).join(" ; ")}  less: ${gone.slice(0, 5).join(" ; ")}`); } check("the folder on U: is gone", !existsSync("U:\\Uni\\Studium Autopilot")); shot("5-after-the-kill");

  // No room, and a folder the app refuses.
  say(`dialog: ${await pick("X:\\")}`);
  const room = await shows("In X:\\Studium Autopilot", 120_000); check("to exFAT, which keeps no marks", room);
  for (let i = 0; i < 300 && existsSync(home); i++) await sleep(200);
  check("every file is on X: with its bytes", same(list("X:\\Studium Autopilot", false, false), list("X:\\Studium Autopilot", false, false)) && list("X:\\Studium Autopilot", false, false).join() === full.map((l) => l.split(" | ").slice(0, 2).concat("", "").join(" | ")).join()); shot("6-exfat");
  writeFileSync("U:\\fill.bin", ""); spawnSync("fsutil", ["file", "setvaliddata", "U:\\fill.bin", "0"]); const free = Number(ps("-Command", "(Get-PSDrive U).Free")); spawnSync("fsutil", ["file", "createnew", "U:\\fill2.bin", String(free - 300 * 1024 * 1024)]);
  await pick("U:\\Uni"); check("no room: it says so", await shows("Dort ist nicht genug Platz.")); shot("7-no-room");
  check("no room: every file stays, no empty folder is left", list("X:\\Studium Autopilot", false, false).length === full.length && !existsSync("U:\\Uni\\Studium Autopilot"));
  await pick(join(profile, "userData")); check("the app's own folder is refused", await shows("Dorthin können die Unterlagen nicht."));

  // The stick is pulled out, and comes back.
  const detach = (what) => { writeFileSync("out-d.txt", `select vdisk file="${process.env.TEMP}\\disk-X.vhdx"\n${what} vdisk\n`); return spawnSync("diskpart", ["/s", "out-d.txt"], { encoding: "utf8" }).status; };
  await app.close(); detach("detach"); check("the stick is out", !existsSync("X:\\"));
  ({ app, page } = await launch());
  check("the app starts without the stick and says it", await shows("Die App erreicht X:\\Studium Autopilot nicht mehr.")); shot("8-stick-out");
  check("it makes no empty folder instead", !existsSync(home));
  await page.keyboard.press("F5"); await sleep(6000); say(`after a refresh: ${(await page.evaluate(() => document.body.innerText)).split("\n").filter((l) => /Ordner für Unterlagen/.test(l)).join(" | ") || "no note seen"}`);
  detach("attach"); for (let i = 0; i < 30 && !existsSync("X:\\"); i++) await sleep(500);
  await page.keyboard.press("F5"); check("the stick is back, and so is the folder", await shows("In X:\\Studium Autopilot")); await sleep(6000);
  check("nothing was deleted or loaded again", list("X:\\Studium Autopilot", false, false).length === full.length);

  // A file open in another program, which shares it only for reading, as Word does.
  const note = "X:\\Studium Autopilot\\Eigene Dateien\\Mitschrift Übung.txt"; spawnSync("attrib", ["-r", note]);
  const holder = spawn("powershell", ["-NoProfile", "-Command", `$f=[IO.File]::Open('${note}','Open','ReadWrite','Read'); 'held'; Start-Sleep 600`]); await new Promise((r) => holder.stdout.once("data", r));
  await pick(join(profile, "Documents")); check("a move with a file held open", await shows("In Dokumente › Studium Autopilot", 120_000)); for (let i = 0; i < 600 && list("X:\\Studium Autopilot", false, false).length > 1; i++) await sleep(200); await sleep(1000);
  check("the held file is copied and stays in the old place too", list("X:\\Studium Autopilot", false, false).length === 1 && list(home).length === full.length && journal()?.move !== null);
  holder.kill(); await app.close(); await sleep(1000); ({ app, page } = await launch()); await shows("In Dokumente › Studium Autopilot"); for (let i = 0; i < 50 && existsSync("X:\\Studium Autopilot"); i++) await sleep(200);
  check("the next start takes it", !existsSync("X:\\Studium Autopilot") && journal()?.move === null && list(home).length === full.length); shot("9-end");

  // The stick goes before the last old file is deleted, and the old folder is picked again: that file must stay.
  const homeNote = join(home, "Eigene Dateien", "Mitschrift Übung.txt");
  const second = spawn("powershell", ["-NoProfile", "-Command", `$f=[IO.File]::Open('${homeNote}','Open','ReadWrite','Read'); 'held'; Start-Sleep 600`]); await new Promise((r) => second.stdout.once("data", r));
  await pick("X:\\"); await shows("In X:\\Studium Autopilot", 120_000); for (let i = 0; i < 600 && list(home, false, false).length > 1; i++) await sleep(200); await sleep(1000);
  await app.close(); second.kill(); await sleep(1000); detach("detach");
  const left = list(home); check("the stick is out, one old file is still in Dokumente", left.length === 1 && !existsSync("X:\\") && journal()?.move !== null);
  ({ app, page } = await launch()); await shows("Die App erreicht X:\\Studium Autopilot nicht mehr.");
  await pick(join(profile, "Documents")); check("Dokumente picked again", await shows("In Dokumente › Studium Autopilot")); await sleep(2000);
  check("the old file is still there", left.every((l) => list(home).includes(l)) && journal()?.folder === null && journal()?.move === null); shot("10-picked-again");
  await app.close(); detach("attach"); for (let i = 0; i < 30 && !existsSync("X:\\"); i++) await sleep(500);
  check("the files on the stick are all there", list("X:\\Studium Autopilot", false, false).length === full.length);
} catch (error) { say(`FAILED ${error.stack}`); bad++; shot("failed"); say(`the row: ${await rowSays().catch(() => "")}`); }
film.stdin.write("q"); await Promise.race([new Promise((r) => film.on("exit", r)), sleep(10_000)]);
process.exit(bad ? 1 : 0);
