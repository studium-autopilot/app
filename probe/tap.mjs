// After a consent: which input lets the stored password out again, and how often. Counted at the invented university's sign-in server.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(new URL("../apps/desktop/package.json", import.meta.url));
const { _electron } = require("@playwright/test");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (t) => console.log(`tap: ${t}`);
const ps = (...a) => spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", ...a], { encoding: "utf8" }).stdout.trim();
const shot = (n) => ps("-Command", `. probe/common.ps1; Shot '${n}'`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await _electron.launch({ executablePath: require("electron"), args: [join(process.cwd(), "apps/desktop"), `--sa-profile=${mkdtempSync(join(tmpdir(), "tap-"))}`], env });
await app.evaluate((_e, file) => void process.getBuiltinModule("node:module").createRequire(file)(file), join(process.cwd(), "out-uni.cjs"));
const page = await app.firstWindow();
let bad = 0;
const check = (what, ok) => { say(`${ok ? "ok    " : "FAILED"} ${what}`); if (!ok) bad++; };
const film = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "gdigrab", "-framerate", "10", "-i", "desktop", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-pix_fmt", "yuv420p", "out/film.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
try {
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  await page.getByRole("button", { name: "Los geht’s" }).click();
  await page.getByRole("textbox", { name: /Studiengang suchen/ }).fill("ecoba");
  await page.getByText("B.Sc. Economics and Business Administration", { exact: true }).first().click();
  for (let i = 0; i < 4; i++) { await page.getByRole("button", { name: "Weiter", exact: true }).click(); await sleep(900); }
  await page.getByRole("textbox", { name: "Benutzername" }).fill("zxprobe");
  await page.getByLabel("Passwort").first().fill("Geheim-4711");
  await page.getByRole("button", { name: "Verbinden", exact: true }).click();
  const button = page.getByRole("button", { name: "Aktualisieren", exact: true }); await button.waitFor({ timeout: 120_000 });
  // Done when the invented university hasn't been asked for 7 s: a click while a refresh still runs only joins it.
  const idle = async () => { await sleep(4000); while (await app.evaluate(() => Date.now() - globalThis.saUni.last < 7000)) await sleep(500); await button.waitFor({ timeout: 30_000 }); };
  const uni = (mode, forget) => app.evaluate(async (_e, a) => { if (a.forget) await globalThis.saForget(); if (a.mode) globalThis.saUni.mode = a.mode; return globalThis.saUni.passwords.filter((p) => p.startsWith("idp.")).length; }, { mode, forget });
  const at = async () => { const b = await button.boundingBox(); const c = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setAlwaysOnTop(true); w.focus(); return w.getContentBounds(); }); return [Math.round(c.x + b.x + b.width / 2), Math.round(c.y + b.y + b.height / 2)]; };
  const input = async (what, times = 1) => { const [x, y] = await at(); return ps("-File", "probe/input.ps1", "-What", what, "-X", String(x), "-Y", String(y), "-Times", String(times)); };
  const pageClick = () => button.evaluate((b) => b.click());
  const sent = async (what, act, wanted) => { const before = await uni(); const said = await act(); await idle(); const now = (await uni()) - before; const trace = await app.evaluate(() => globalThis.saUni.trace.splice(0)); if (now !== wanted) say(`  asked: ${trace.join(" · ") || "nothing"}`);  check(`${what}${said ? ` (${String(said).split(/\s+/).join(" ")})` : ""}: ${now} login(s), wanted ${wanted}`, now === wanted); };
  await idle(); await app.evaluate(() => void globalThis.saUni.trace.splice(0)); say(`signed in, ${await uni()} login(s)`); shot("1-signed-in");

  await uni("consent", true);
  await sent("ILIAS wants a consent", pageClick, 1); shot("2-consent");
  say(`the app says: ${(await page.evaluate(() => document.body.innerText)).split("\n").filter((l) => /Browser|Passwort|pausiert/.test(l)).join(" | ")}`);
  await uni("ok", true);
  for (let i = 1; i <= 3; i++) await sent(`the page clicks by itself, ${i}`, pageClick, 0);
  await sent("one real click", () => input("click"), 1); shot("3-after-one-click");
  await uni("consent", true);
  await sent("ILIAS wants a consent again", pageClick, 1);
  await sent("one real click, still no consent", () => input("click"), 1);
  await sent("the page goes on by itself", pageClick, 0);
  say(`a screen reader's press: ${ps("-File", "probe/press.ps1", "^Aktualisieren$")}`); await idle(); say(`  it let ${await uni()} login(s) out in all`);
  await sent("a finger's tap", () => input("tap"), 1);
  await uni("ok", true);
  await sent("one real F5", () => input("f5"), 1);
  await uni("rejected", true);
  await sent("ILIAS rejects the password", () => input("click"), 1);
  await uni("ok", true);
  for (let i = 1; i <= 3; i++) await sent(`a real click after the rejection, ${i}`, () => input("click"), 0);
  shot("4-locked");
  say(`dialled, and stopped here: ${JSON.stringify(await app.evaluate(() => globalThis.saDialled))}`);
  say(`all: ${JSON.stringify(await app.evaluate(() => globalThis.saUni.passwords))}`);
} catch (error) { say(`FAILED ${error.stack}`); bad++; shot("failed"); await page.screenshot({ path: "out/failed-app.png" }).catch(() => 0); }
film.stdin.write("q"); await Promise.race([new Promise((r) => film.on("exit", r)), sleep(10_000)]);
process.exit(bad ? 1 : 0);
