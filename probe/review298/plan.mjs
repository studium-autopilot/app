// Hands a plan from a file over to Windows through the demo's page, as the app does. plan.mjs <file> [close]
import { readFileSync } from "node:fs";
const [file, then] = process.argv.slice(2); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page; for (let i = 0; i < 90 && !page; i++) { try { page = (await (await fetch("http://127.0.0.1:9222/json")).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } if (!page) await sleep(500); }
if (!page) { console.log("no page"); process.exit(1); }
const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (socket.onopen = r));
let n = 0; const open = new Map(); socket.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d); };
const run = (expression) => new Promise((r) => { open.set(++n, (d) => r(d.result?.exceptionDetails ? "threw " + JSON.stringify(d.result.exceptionDetails.exception?.description ?? d.result.exceptionDetails.text) : d.result?.result?.value)); socket.send(JSON.stringify({ id: n, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
for (let i = 0; i < 120 && !(await run("!!document.documentElement?.hasAttribute('data-sa-ready')")); i++) await sleep(500);
const plan = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "")).map((one) => ({ id: one.id, at: one.at, title: one.title ?? "Frist morgen", body: one.body.replace("HALF", "\ud83d"), route: "/einstellungen/mitteilungen" }));
const began = Date.now(); const answer = await run(`studiumDesktop.notifications.replace(${JSON.stringify(plan)}).then(() => "taken", (e) => "refused: " + e.message)`);
console.log(`plan of ${plan.length}: ${answer}, ${Date.now() - began} ms`);
if (then === "close") await Promise.race([run("window.close()"), sleep(500)]);
process.exit(0);
