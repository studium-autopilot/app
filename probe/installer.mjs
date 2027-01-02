// The installer's app (its check copy, which takes the demo) at Darstellung, on GitHub's Windows.
/* global document */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { release, tmpdir } from "node:os";
import { join } from "node:path";

const { chromium } = createRequire(join(process.cwd(), "apps/desktop/package.json"))("@playwright/test");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
mkdirSync("out", { recursive: true });
const app = spawn(join(process.cwd(), "artifacts/desktop-check/win-unpacked/Studium Autopilot.exe"), [
  `--sa-profile=${mkdtempSync(join(tmpdir(), "sa-"))}`,
  "--sa-query=?saDemo=1&saDate=2026-11-16&saRoute=/einstellungen/darstellung",
  "--remote-debugging-port=9444",
]);
let browser;
for (let i = 0; i < 60 && !browser; i++) {
  await sleep(1000);
  browser = await chromium.connectOverCDP("http://127.0.0.1:9444").catch(() => undefined);
}
const page = browser.contexts()[0].pages()[0];
await page.getByText("Farben wie das App-Symbol").first().waitFor({ timeout: 60000 });
await sleep(3000);
await page.screenshot({ path: "out/installer-darstellung.png" });
const text = await page.evaluate(() => document.body.innerText);
console.log(`Windows ${release()}; "Widget" on the page: ${text.includes("Widget")}; "Größe": ${text.includes("Größe")}`);
app.kill();
process.exit(0);
