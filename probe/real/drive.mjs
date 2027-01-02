// Drives the real app's page over the debugging port the demo start opened. drive.mjs plan <label>=<seconds>… | shot <png> | text <selector> | real | quit
import { writeFileSync } from "node:fs";
const [what, ...rest] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page;
for (let i = 0; i < 90 && !page; i++) { try { page = (await (await fetch("http://127.0.0.1:9222/json")).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } if (!page) await sleep(1000); }
if (!page) { console.log("no page"); process.exit(1); }
const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (socket.onopen = r));
let n = 0; const open = new Map(); socket.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d); };
const send = (method, params = {}) => new Promise((r) => { open.set(++n, r); socket.send(JSON.stringify({ id: n, method, params })); });
const run = async (expression) => { const { result } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text); return result.result.value; };
for (let i = 0; i < 120 && !(await run("!!document.documentElement?.hasAttribute('data-sa-ready')")); i++) await sleep(1000);
if (what === "state") console.log(await run("JSON.stringify({ path: location.pathname, whenClosed: studiumDesktop.remindersWhenClosed, text: document.body.innerText.slice(0, 1500) })"));
if (what === "log") {
  await sleep(1500);
  console.log(await run(`(() => { const plain = (t) => t.replace(/[\u00ad\u2060]/g, ""); const row = [...document.querySelectorAll('[role=button],button,[tabindex="0"]')].filter((e) => plain(e.innerText).includes("Wann und wie die App aktualisiert hat")).pop(); row?.click(); return row ? "opened the log" : "no row"; })()`));
  await sleep(2500); console.log(await run(`document.body.innerText.replace(/[\u00ad\u2060]/g, "").split("Wann und wie die App aktualisiert hat").pop().replace(/\n+/g, " | ").slice(0, 900)`));
}
if (what === "shot") { const { result } = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(rest[0], Buffer.from(result.data, "base64")); console.log("picture", rest[0]); }
if (what === "plan") {
  const now = Date.now();
  const plan = rest.map((one) => { const [label, after] = one.split("="); return { id: label, at: now + Number(after) * 1000, title: "Frist morgen", body: `Abgabe ${label} in S100 morgen, 12:00`, route: "/einstellungen/mitteilungen" }; });
  await run(`studiumDesktop.notifications.replace(${JSON.stringify(plan)})`); console.log(`plan handed over, t0 ${Math.floor(now / 1000)}`);
}
if (what === "tell") { await run(`studiumDesktop.notifications.present({ title: "Neue Unterlagen", body: "3 neue Unterlagen in S100", route: ${JSON.stringify(rest[0])} })`); console.log(await run("location.pathname + ' history ' + history.length")); }
if (what === "where") { console.log(await run("location.pathname + ' history ' + history.length")); await run("history.back()"); await sleep(1500); console.log("after one step back:", await run("location.pathname")); }
if (what === "present") { await run(`studiumDesktop.notifications.present({ title: "Neue Unterlagen", body: "3 neue Unterlagen in S100", route: ${JSON.stringify(rest[0])} })`); await sleep(1500); }
if (what === "click") {
  const place = await run(`(() => { const e = [...document.querySelectorAll('[role=button],button')].find((one) => one.innerText.replace(/[\u00ad\u2060]/g, "").trim() === ${JSON.stringify(rest[0])}); e?.scrollIntoView({ block: "center" }); const r = e?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
  if (place) for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...place, button: "left", clickCount: 1 });
  console.log(place ? `clicked ${rest[0]}` : `no ${rest[0]}`);
}
if (what === "share") console.log("shared:", await Promise.race([run(`studiumDesktop.files.share(${JSON.stringify(rest)}).then((n) => "over, " + n, (e) => e.message)`), sleep(3000).then(() => "open")]));
if (what === "size") console.log("size", JSON.stringify(await run(`studiumDesktop.window.zoom(${JSON.stringify(rest[0] ?? "get")})`)), "factor", await run("devicePixelRatio"));
if (what === "network") console.log("the page hears:", await run("studiumDesktop.network.dataUse()"));
if (what === "quit" || what === "plan" || what === "present") { await Promise.race([send("Browser.close"), sleep(3000)]); console.log("closed"); }
process.exit(0);
