// Films Termine in the unpacked Windows app: demo data, throwaway profile, nothing installed. node film.mjs <repo> <exe> <part> <out>
import { createRequire } from "node:module";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const [root, exe, part, out] = process.argv.slice(2);
const { _electron } = createRequire(join(root, "apps/desktop/package.json"))("@playwright/test");
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => s.replace(/[­⁠]/g, "").replace(/\s+/g, " ");
const WIDE = [1280, 800], NARROW = [480, 800];
// Each scene: name, window, steps. A step is [what, value].
const month = (title) => [["see", title], ["shot", "monat"]];
const SCENES = {
  1: [["breit", WIDE, [...month("November 2026"), ["tap", "Nächster Monat"], ["see", "Dezember 2026"], ["shot", "dezember"], ["tap", "Nächster Monat"], ["see", "Januar 2027"], ["tap", "Nächster Monat"], ["see", "Februar 2027"], ["tap", "Nächster Monat"], ["see", "März 2027"], ["shot", "maerz"], ["tap", "Zu heute"], ["see", "November 2026"], ["tab", "Alles"], ["tap", "Do 19."], ["shot", "alles"], ["wheel", 500], ["shot", "tag"]]],
      ["schmal", NARROW, [["see", "November 2026"], ["shot", "monat"], ["tap", "Nächster Monat"], ["see", "Dezember 2026"], ["tap", "Zu heute"], ["tap", "Mi 18."], ["wheel", 500], ["shot", "tag"]]]],
  2: [["breit", WIDE, [["see", "November 2026"], ["tap", "Mi 18."], ["shot", "liste"], ["wheel", 600], ["shot", "liste-2"], ["wheel", 900], ["shot", "liste-3"]]],
      ["schmal", NARROW, [["tap", "Mi 18."], ["wheel", 600], ["shot", "liste"], ["wheel", 900], ["shot", "liste-2"]]]],
  3: [["breit", WIDE, [["tap", "Di 17."], ["shot", "tag"], ["wheel", 500], ["shot", "tag-2"], ["wheel", -500], ["tap", "Mi 18."], ["shot", "mittwoch"]]],
      ["schmal", NARROW, [["tap", "Di 17."], ["wheel", 500], ["shot", "tag"], ["wheel", 700], ["shot", "tag-2"]]]],
  4: [["breit", WIDE, [["see", "November 2026"], ["shot", "monat"], ["tap", "Nächster Monat"], ["see", "Dezember 2026"], ["tap", "Voriger Monat"], ["see", "November 2026"], ["tap", "Nächster Monat"], ["see", "Dezember 2026"], ["tap", "Zu heute"], ["see", "November 2026"], ["shot", "zurueck"]]],
      ["schmal", NARROW, [["see", "Vorlesungswoche 6 von 16"], ["shot", "woche"], ["tap", "Nächste Woche"], ["see", "Vorlesungswoche 7 von 16"], ["shot", "woche-7"], ["tap", "Zu heute"], ["see", "Vorlesungswoche 6 von 16"], ["tab", "Monat"], ["see", "26 27 28 29 30 31 1 2"], ["shot", "monat"], ["tap", "Nächster Monat"], ["see", "Dienstag, 1. Dezember"], ["shot", "dezember"]]]],
  5: [["breit", WIDE, [["see", "Vorlesungswoche 6 von 16"], ["shot", "woche"], ["tap", "Nächste Woche"], ["see", "Vorlesungswoche 7 von 16"], ["shot", "woche-7"], ["tap", "Zu heute"], ["see", "Vorlesungswoche 6 von 16"], ["tab", "Monat"], ["see", "November 2026"], ["shot", "monat"], ["tab", "Semester"], ["shot", "semester"], ["wheel", 600], ["shot", "semester-2"], ["wheel", -600], ["tab", "Woche"], ["see", "Vorlesungswoche 6 von 16"]]],
      ["schmal", NARROW, [["see", "Vorlesungswoche 6 von 16"], ["shot", "woche"], ["tap", "Nächste Woche"], ["see", "Vorlesungswoche 7 von 16"], ["tab", "Semester"], ["shot", "semester"], ["tap", "Nächstes Semester"], ["see", "SS 2027"], ["shot", "ss-2027"]]]],
};
const log = [];
const say = (s) => { log.push(s); console.log(s); writeFileSync(join(out, "result.txt"), log.join("\n") + "\n"); };
let failed = 0;
for (const [name, [width, height], steps] of SCENES[part]) {
  const profile = mkdtempSync(join(tmpdir(), "sa-termine-"));
  const video = mkdtempSync(join(tmpdir(), "sa-video-"));
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  let app;
  try {
    app = await _electron.launch({ executablePath: exe, args: [`--sa-profile=${profile}`, "--sa-query=?saDemo=1&saDate=2026-11-16&saRoute=/termine"], env, timeout: 90000, recordVideo: { dir: video, size: { width, height } } });
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }, [w, h]) => { const win = BrowserWindow.getAllWindows()[0]; win.unmaximize(); win.setContentSize(w, h); }, [width, height]);
    await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120000 });
    await sleep(2500);
    say(`T${part} ${name}: window ${await page.evaluate(() => `${innerWidth}x${innerHeight}`)}`);
    const until = async (what, test, ms = 10000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await test()) return; throw new Error(`timed out: ${what}`); };
    for (const [what, value] of steps) {
      if (what === "see") await until(`see ${value}`, async () => clean(await page.evaluate(() => document.body.innerText)).includes(value));
      else if (what === "shot") await page.screenshot({ path: join(out, `t${part}-windows-${name}-${value}.png`) });
      else if (what === "wheel") { await page.mouse.move(width * 0.6, height * 0.6); for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, value / 20); await sleep(25); } }
      else {
        const all = page.getByRole(what === "tab" ? "tab" : "button").filter({ visible: true });
        let hit;
        await until(`${what} ${value}`, async () => { for (const el of await all.all()) { const label = clean((await el.getAttribute("aria-label")) ?? (await el.innerText().catch(() => ""))).trim(); if (label.startsWith(value)) { hit = el; return true; } } return false; });
        await hit.click({ timeout: 8000 });
      }
      await sleep(1100);
    }
    say(`T${part} ${name}: ok`);
  } catch (e) {
    failed = 1; say(`T${part} ${name}: FAILED ${String(e.message).slice(0, 300)}`);
    const page = app?.windows()[0];
    if (page) { await page.screenshot({ path: join(out, `t${part}-windows-${name}-FAILED.png`) }).catch(() => undefined); }
  }
  await app?.close().catch(() => undefined);
  await sleep(1500);
  for (const f of readdirSync(video)) { try { copyFileSync(join(video, f), join(out, `t${part}-windows-${name}.webm`)); } catch { say(`${name}: video not moved`); } }
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(failed);
