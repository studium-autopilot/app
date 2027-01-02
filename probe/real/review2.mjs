// The second review's hand on the demo's page. review2.mjs toast <title> <route> [<title> <route>…] | count | counted | back | close
const [what, ...rest] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page;
for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch("http://127.0.0.1:9222/json")).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } if (!page) await sleep(500); }
if (!page) { console.log("no page"); process.exit(1); }
const socket = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (socket.onopen = r));
let n = 0; const open = new Map(); socket.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d); };
const run = (expression) => new Promise((r, no) => { open.set(++n, (d) => (d.result?.exceptionDetails ? no(new Error(JSON.stringify(d.result.exceptionDetails))) : r(d.result?.result?.value))); socket.send(JSON.stringify({ id: n, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
for (let i = 0; i < 120 && !(await run("!!document.documentElement?.hasAttribute('data-sa-ready')")); i++) await sleep(500);
if (what === "toast") for (let i = 0; i < rest.length; i += 2) { await run(`studiumDesktop.notifications.present({ title: ${JSON.stringify(rest[i])}, body: "Demo S100", route: ${JSON.stringify(rest[i + 1])} })`); await sleep(1200); }
// Every page change from now on, with its address.
if (what === "count") await run(`(() => { window.__steps = []; for (const k of ["pushState", "replaceState"]) { const was = history[k].bind(history); history[k] = (...a) => { const before = location.pathname; was(...a); if (k === "pushState" || before !== location.pathname) window.__steps.push(k + " " + location.pathname); }; } })()`);
if (what === "counted") console.log(await run("JSON.stringify({ at: location.pathname, history: history.length, steps: window.__steps, visible: document.visibilityState, focused: document.hasFocus() })"));
if (what === "back") { await run("history.back()"); await sleep(1500); console.log("one step back:", await run("location.pathname")); }
process.exit(0);
