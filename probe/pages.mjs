// A start by link and links to the running app, on the screen: where each leads.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../apps/desktop/package.json", import.meta.url))("@playwright/test");
const follow = (link) => spawnSync("powershell", ["-NoProfile", "-Command", `Start-Process '${link}'`], { stdio: "inherit" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// First a start as from the Start menu, so the profile is set up (in the demo); then the app is closed.
const first = spawn(process.env.CHECK_EXE, [`--sa-profile=${process.env.TEMP}\\links`, "--sa-query=?saDemo=1&saDate=2026-11-16"], { stdio: "ignore" });
await sleep(25_000); spawnSync("taskkill", ["/PID", String(first.pid)], { stdio: "inherit" }); await sleep(6000);
console.log(`set up, and closed: ${first.exitCode}`);
follow("studiumautopilot://termine");
let page;
for (let i = 0; i < 60 && !page; i++) {
  await sleep(1000);
  const browser = await chromium.connectOverCDP("http://127.0.0.1:9444").catch(() => null);
  page = browser?.contexts().flatMap((c) => c.pages()).find((p) => p.url().startsWith("app://studium"));
}
await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
const at = async (wanted) => {
  await page.waitForFunction((to) => location.pathname + location.search === to, wanted, { timeout: 20_000 }).catch(async (error) => {
    console.log(`wanted ${wanted}, at ${await page.evaluate(() => location.href)}`);
    await page.screenshot({ path: "out/failed-page.png" });
    throw error;
  });
  await sleep(1500);
  await page.screenshot({ path: `out/page-${wanted.replace(/\W+/g, "-").slice(0, 30)}.png` });
  console.log(`at ${wanted}`);
};
await at("/termine");
follow("studiumautopilot://studium/B180"); await at("/studium/B180");
follow("studiumautopilot://anmeldungen"); await at("/termine?ab=laeuft");
// A half-written mail stays under the page a link opens.
follow("studiumautopilot://mail-neu"); await at("/mail-neu");
await page.getByRole("textbox", { name: "Betreff" }).fill("Noch nicht fertig");
follow("studiumautopilot://mensa"); await at("/mensa");
await page.goBack(); await sleep(1500);
const kept = await page.getByRole("textbox", { name: "Betreff" }).inputValue();
console.log(`the mail reads: ${kept}`);
follow("studiumautopilot://stundenplan"); await sleep(3000);
await page.screenshot({ path: "out/page-mail-asks.png" });
console.log(`a link to Heute over the mail: at ${await page.evaluate(() => location.pathname)}`);
process.exit(kept === "Noch nicht fertig" ? 0 : 1);
