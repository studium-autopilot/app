// The reviewer's hand on the demo's page. page.mjs switch | switch-close | close | where
const what = process.argv[2]; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page; for (let i = 0; i < 90 && !page; i++) { try { page = (await (await fetch("http://127.0.0.1:9222/json")).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } if (!page) await sleep(500); }
if (!page) { console.log("no page"); process.exit(1); }
const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (socket.onopen = r));
let n = 0; const open = new Map(); socket.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d); };
const run = (expression) => new Promise((r) => { open.set(++n, (d) => r(d.result?.exceptionDetails ? "threw " + JSON.stringify(d.result.exceptionDetails) : d.result?.result?.value)); socket.send(JSON.stringify({ id: n, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
for (let i = 0; i < 120 && !(await run("!!document.documentElement?.hasAttribute('data-sa-ready')")); i++) await sleep(500);
const first = "[...document.querySelectorAll('[role=switch],input[type=checkbox]')][0]";
if (what.startsWith("switch")) { await sleep(1500); console.log("switch:", await run(`(() => { const s = ${first}; if (!s) return "none"; const was = s.checked ?? s.getAttribute("aria-checked"); s.click(); return was + " -> clicked"; })()`)); }
if (what === "switch-close") await sleep(150);
if (what.endsWith("close")) await Promise.race([run("window.close()"), sleep(300)]);
if (what === "where") console.log(await run("location.pathname"));
process.exit(0);
