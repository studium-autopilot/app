// The whole way of approving an assistant by link: our sign-in page in Edge, Windows' question, the app, and the code back to the client.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(new URL("../apps/desktop/package.json", import.meta.url));
const { chromium, _electron } = require("@playwright/test");
const exe = require("electron");
const here = join(process.cwd(), "apps/desktop");
const profile = mkdtempSync(join(tmpdir(), "approve-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (t) => console.log(`approve: ${t}`);
const shot = (n) => spawnSync("powershell", ["-NoProfile", "-Command", `. probe/common.ps1; Shot '${n}'`]);
const key = "HKCU\\Software\\Classes\\studiumautopilot";
const reg = (...a) => execFileSync("reg", ["add", ...a, "/f"]);
reg(key, "/v", "URL Protocol", "/d", "");
reg(`${key}\\shell\\open\\command`, "/ve", "/d", `"${exe}" "${here}" "--sa-profile=${profile}" "%1"`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await _electron.launch({ executablePath: exe, args: [here, `--sa-profile=${profile}`, "--sa-query=?saDemo=1"], env });
const page = await app.firstWindow();
await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
// Our server's own code, on this machine instead of the live one.
await app.evaluate(({ BrowserWindow }) => {
  const real = globalThis.fetch; const live = "https://mcp.studium-autopilot.de";
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith(live)) return real(url, init);
    const answer = await real("http://127.0.0.1:8787" + String(url).slice(live.length), init);
    return Object.defineProperty(answer, "url", { value: String(url) });
  };
  BrowserWindow.getAllWindows()[0].setBounds({ x: 700, y: 20, width: 880, height: 820 });
});
const film = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "gdigrab", "-framerate", "12", "-i", "desktop", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-pix_fmt", "yuv420p", "out/film.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
let code = 1, got = null;
const client = createServer((q, r) => { const at = new URL(q.url, "http://localhost"); if (at.pathname === "/callback") got = at.searchParams; /* Edge asks for a favicon too. */ r.end("<h1>Claude Code: verbunden</h1>"); }).listen(7777);
try {
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({ response_type: "code", client_id: "https://claude.ai/oauth/claude-code-client-metadata", redirect_uri: "http://localhost:7777/callback", state: "s1", code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", resource: "http://127.0.0.1:8787/mcp" });
  const edge = await chromium.launch({ channel: "msedge", headless: false, args: ["--window-position=0,20", "--window-size=690,820"] });
  const web = await (await edge.newContext({ viewport: null })).newPage();
  await web.goto(`http://127.0.0.1:8787/authorize?${query}`);
  await sleep(1500); await web.screenshot({ path: "out/1-sign-in.png" });
  await web.getByText("In der App bestätigen").click();
  const button = web.getByText("In der Windows-App öffnen"); await button.waitFor({ timeout: 15_000 });
  await web.screenshot({ path: "out/2-wait.png" }); await sleep(1000);
  await button.click(); await sleep(7000); shot("3-edge-asks");
  // Edge's own question, answered by its button, more than one reload of the page later.
  const names = execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "probe/press.ps1", "^(Open|Öffnen)"], { encoding: "utf8" });
  say(`Edge: ${names.trim()}`);
  await page.waitForFunction(() => location.pathname === "/ki-bestaetigen", null, { timeout: 20_000 });
  await sleep(1500); shot("4-app-asks");
  await page.getByRole("button", { name: "Zustimmen und verbinden" }).click();
  await page.getByText("Verbinden mit").waitFor({ timeout: 60_000 }); await sleep(1500); shot("5-question");
  say(`before Ja the client has ${got ? "a code" : "nothing"}`); if (got) throw new Error("a code before Ja");
  await page.getByRole("button", { name: "Ja, verbinden" }).click();
  for (let i = 0; i < 40 && !got; i++) await sleep(500);
  await sleep(4000); shot("6-done");
  const answer = await fetch("http://127.0.0.1:8787/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code: got.get("code"), client_id: "https://claude.ai/oauth/claude-code-client-metadata", redirect_uri: "http://localhost:7777/callback", code_verifier: verifier, resource: "http://127.0.0.1:8787/mcp" }) });
  say(`the client's code is taken: ${answer.status} ${answer.status === 200 ? "" : await answer.text()}`);
  code = answer.status === 200 ? 0 : 1;
} catch (error) { say(`FAILED ${error.stack}`); shot("failed"); await page.screenshot({ path: "out/failed-app.png" }).catch(() => 0); }
film.stdin.write("q"); await Promise.race([new Promise((r) => film.on("exit", r)), sleep(10_000)]);
process.exit(code);
