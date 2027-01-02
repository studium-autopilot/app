// The own server from the Windows app, signed in at an invented university: the window that asks, what goes out, what stays when the line breaks.
import { spawn, spawnSync } from "node:child_process"; import { createHash } from "node:crypto";
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs"; import { createRequire } from "node:module"; import { tmpdir } from "node:os"; import { join } from "node:path";
const require = createRequire(new URL("../apps/desktop/package.json", import.meta.url)); const { _electron } = require("@playwright/test");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), say = (t) => console.log(`server: ${t}`);
const ps = (...a) => spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", ...a], { encoding: "utf8" }).stdout.trim(); const shot = (n) => ps("-Command", `. probe/common.ps1; Shot '${n}'`);
const answer = (button, name = "", tries = 30) => { const said = ps("-File", "probe/message.ps1", "-Button", button, "-Shot", name, "-Tries", String(tries)).replace(/\r?\n/g, " "); say(`  ${said}`); return said; };
let bad = 0; const check = (what, ok) => { say(`${ok ? "ok    " : "FAILED"} ${what}`); if (!ok) bad++; };
const dav = spawn(process.execPath, ["probe/dav.mjs"], { stdio: ["ignore", "pipe", "inherit"] }); await new Promise((r) => dav.stdout.once("data", r));
const server = async (path = "/") => (await fetch(`http://127.0.0.1:8099${path}`)).json();
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; const profile = mkdtempSync(join(tmpdir(), "server-"));
const app = await _electron.launch({ executablePath: require("electron"), args: [join(process.cwd(), "apps/desktop"), `--sa-profile=${profile}`], env });
await app.evaluate((_e, file) => void process.getBuiltinModule("node:module").createRequire(file)(file), join(process.cwd(), "out-uni.cjs"));
const page = await app.firstWindow(); const docs = join(profile, "Documents", "Studium Autopilot");
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]); const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const film = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "gdigrab", "-framerate", "10", "-i", "desktop", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-pix_fmt", "yuv420p", "out/film.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
const shows = (text, ms = 60_000) => page.waitForFunction((t) => document.body.innerText.includes(t), text, { timeout: ms }).then(() => true, () => false);
const go = async (route) => { await page.evaluate((r) => window.location.assign(`/?saRoute=${r}`), route); await sleep(1500); await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 }); };
const click = (name) => page.getByRole("button", { name, exact: true }).last().click();
const fill = async (address) => { await page.getByLabel("Adresse").fill(address); await page.getByLabel("Benutzername").fill("student"); await page.getByLabel(/^Passwort/).fill("app-passwort"); };
const blobs = (s, host) => Object.entries(s.files).filter(([k]) => k.startsWith(`${host}/`) && k.includes("/blobs/")); const manifest = (s, host) => { const m = Object.entries(s.files).find(([k]) => k.startsWith(`${host}/`) && k.endsWith("manifest.json")); return m ? JSON.parse(m[1].text) : null; };
const whole = (s, host) => blobs(s, host).every(([k, f]) => k.endsWith(f.sha)) && new Set(manifest(s, host)?.files.map((f) => f.sha256)).size === blobs(s, host).length;
const idle = async () => { await sleep(3000); while (await app.evaluate(() => Date.now() - globalThis.saUni.last < 5000)) await sleep(500); };
const refresh = async () => { await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].focus()); await page.keyboard.press("F5"); await idle(); for (let i = 0, n = -1; i < 60; i++) { const l = (await server()).log.length; if (l === n) break; n = l; await sleep(1500); } };
try {
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  await page.getByRole("button", { name: "Los geht’s" }).click(); await page.getByRole("textbox", { name: /Studiengang suchen/ }).fill("ecoba"); await page.getByText("B.Sc. Economics and Business Administration", { exact: true }).first().click();
  for (let i = 0; i < 4; i++) { await page.getByRole("button", { name: "Weiter", exact: true }).click(); await sleep(900); }
  await page.getByRole("textbox", { name: "Benutzername" }).fill("zxprobe"); await page.getByLabel("Passwort").first().fill("Geheim-4711"); await page.getByRole("button", { name: "Verbinden", exact: true }).click();
  await page.getByRole("button", { name: "Aktualisieren", exact: true }).waitFor({ timeout: 120_000 }); await idle();
  for (let i = 0, n = -1; i < 40; i++) { const now = walk(docs).length; if (now > 3 && now === n) break; n = now; await sleep(2000); } say(`signed in, ${walk(docs).length} files`);

  await go("/einstellungen/daten"); await shows("Auf eigenen Server kopieren"); shot("1-row"); await page.getByText("Auf eigenen Server kopieren").first().click(); await shows("Was auf deinen Server geht"); shot("2-sheet");
  await fill("https://dav.example.org/ablage"); await page.getByText("Verbindung prüfen").last().scrollIntoViewIfNeeded();
  await click("Verbindung prüfen"); let said = answer("Abbrechen", "3-asks"); check("a new address opens a window that names the host", /dav\.example\.org/.test(said));
  check("no: the sheet says so", await shows("Du hast die Adresse nicht bestätigt.")); check("no: nothing reached the server", (await server()).log.length === 0);
  await fill("https://fremd.example.org/ablage"); await click("Verbindung prüfen"); answer("Bestätigen"); check("a certificate nobody knows: not reachable", await shows("Server nicht erreichbar.")); { const got = await server(); say(`  the server saw: ${got.log.join(" | ")}`); check("the app saw that certificate and hung up", got.log.some((l) => l === "TLS hello for fremd.example.org") && got.log.every((l) => l.startsWith("TLS "))); check("and no password went there", got.logins.length === 0); }
  shot("4a-unknown-certificate"); await fill("https://dav.example.org/ablage"); await click("Verbindung prüfen"); answer("Bestätigen"); check("the home server's own authority, known to Windows alone: the check works", await shows("Verbindung geprüft")); shot("4-checked");
  await click("Verbindung prüfen"); check("confirmed once: no second window", answer("none", "", 6).includes("no window"));
  check("before the consent only the test file", (await server()).log.every((l) => !/blobs\/./.test(l)) && blobs(await server(), "dav.example.org").length === 0);
  await fill("https://dav.example.org/umgezogen"); await click("Verbindung prüfen"); answer("Bestätigen"); check("an address that redirects: not reachable", await shows("Server nicht erreichbar.")); shot("4b-redirect");
  { const l = (await server()).log; check("and nothing follows it", l.some((x) => x.includes("umgezogen")) && !l.some((x) => x.includes("other."))); }
  await fill("https://dav.example.org/ablage");
  await click("Zustimmen und einschalten"); check("on", await shows("dav.example.org/ablage")); check("the copy is complete", await shows("vollständig", 120_000)); shot("5-complete");
  let s = await server(); const mine = new Set(walk(docs).filter((f) => statSync(f).size <= 50 * 1024 * 1024).map(sha)); const there = blobs(s, "dav.example.org");
  check(`every document is there with its bytes (${there.length} of ${mine.size})`, there.length > 3 && whole(s, "dav.example.org") && there.every(([, f]) => mine.has(f.sha)) && [...mine].filter((h) => !there.some(([, f]) => f.sha === h)).length === 0);
  check("one login, the typed one", s.logins.join() === "student:app-passwort");

  const inside = await page.evaluate(async () => { const b = window.studiumDesktop; const no = (p) => p.then((v) => JSON.stringify(v), (e) => `refused: ${String(e).slice(-60)}`); const pass = await b.secrets.get("mirror.password"); const h = { authorization: `Basic ${btoa(`student:${pass}`)}` };
    return { pass, other: await no(b.mirror.send(9001, { method: "PUT", url: "https://other.example.org/neu/studium-autopilot/manifest.json", headers: h, body: "x" })), outside: await no(b.mirror.send(9002, { method: "GET", url: "https://dav.example.org/ablage/privat.txt", headers: h })), list: await no(b.secrets.set("main.mirror-addresses", '["https://other.example.org/neu/"]')) }; });
  say(`the page tries: ${JSON.stringify({ ...inside, pass: "…" })}`); check("the page never gets the password", inside.pass !== "app-passwort" && inside.pass.startsWith("sa-stored-password-"));
  check("the page reaches no other place", inside.other === "null" && inside.outside === "null" && inside.list.startsWith("refused") && (await server()).log.every((l) => !/other\.|privat/.test(l)));
  check("the vault holds no password in plain text", !readFileSync(join(profile, "userData/data/secrets.json"), "utf8").includes("app-passwort"));

  const note = walk(docs).filter((f) => f.endsWith(".pdf")).sort()[0]; appendFileSync(note, "notes 1"); const first = sha(note); await refresh(); s = await server(); check("notes go there", whole(s, "dav.example.org") && blobs(s, "dav.example.org").some(([, f]) => f.sha === first));
  appendFileSync(note, "notes 2"); const second = sha(note); await server("/cut"); await refresh(); s = await server(); const cutSeen = s.log.some((l) => l.startsWith("CUT"));
  const oldThere = blobs(s, "dav.example.org").some(([, f]) => f.sha === first), newWhole = blobs(s, "dav.example.org").some(([, f]) => f.sha === second);
  say(`  after the cut: the older version ${oldThere ? "is there" : "is gone"}, the newer one ${newWhole ? "is whole" : "is not whole"}`); check("the line broke in the upload: the older version stays until the newer one is whole", cutSeen && (oldThere || newWhole));
  await refresh(); s = await server(); check("the next refresh brings the newer one whole, then the older one goes", whole(s, "dav.example.org") && blobs(s, "dav.example.org").some(([, f]) => f.sha === second) && !blobs(s, "dav.example.org").some(([, f]) => f.sha === first));

  await go("/eigener-server"); await shows("Passwort (neu eingeben)"); await fill("https://other.example.org/neu"); await click("Sichern"); said = answer("Bestätigen", "6-other-address"); check("another address asks again", /other\.example\.org/.test(said));
  await sleep(2500); await go("/einstellungen/daten");
  check("the copy goes to the new server", await shows("other.example.org/neu") && await shows("vollständig", 120_000)); check("whole there too", whole(await server(), "other.example.org") && blobs(await server(), "other.example.org").length === there.length); shot("7-other");
  await page.getByText("Auf dem Server löschen").last().click(); await sleep(1000); shot("8-delete"); await page.getByRole("button", { name: "Löschen", exact: true }).last().click(); await shows("Auf dem Server gelöscht."); s = await server();
  check("deleted there, and only there", blobs(s, "other.example.org").length === 0 && blobs(s, "dav.example.org").length === there.length);
  await go("/eigener-server"); await shows("Server entfernen"); await page.getByText("Server entfernen").last().click(); await sleep(800); await page.getByRole("button", { name: "Entfernen", exact: true }).last().click(); await sleep(2500);
  await go("/eigener-server"); await fill("https://dav.example.org/ablage"); await click("Verbindung prüfen"); said = answer("Abbrechen"); check("after removing the server the address is asked about again", /dav\.example\.org/.test(said)); shot("9-end");
  say(`dialled, and stopped here: ${JSON.stringify([...new Set(await app.evaluate(() => globalThis.saDialled))])}`);
} catch (error) { say(`FAILED ${error.stack}`); bad++; shot("failed"); await page.screenshot({ path: "out/failed-app.png" }).catch(() => 0); say((await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 1500)); }
film.stdin.write("q"); await Promise.race([new Promise((r) => film.on("exit", r)), sleep(10_000)]); dav.kill(); process.exit(bad ? 1 : 0);
