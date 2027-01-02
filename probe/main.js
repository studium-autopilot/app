// The probe's app. With a plan it hands the reminders to Windows and quits; without one it is a start by hand or by a click.
const { app, BrowserWindow, Notification } = require("electron");
const { execFileSync, spawn } = require("node:child_process");
const { appendFileSync, existsSync, readFileSync, renameSync } = require("node:fs");
const { join } = require("node:path");
const folder = "C:\\ProgramData\\sa-probe";
// A file "share.json" {mode, files} makes the app's helper open Windows' share window for the app's window.
function share(window) {
  const order = join(folder, "share.json");
  setInterval(() => {
    if (!existsSync(order)) return;
    const { mode, files } = JSON.parse(readFileSync(order, "utf8").replace(/^\uFEFF/, "")); renameSync(order, `${order}.used`);
    window.focus(); const handle = window.getNativeWindowHandle().readBigUInt64LE(0).toString();
    log(`share ${mode} window ${handle}`); spawn(join(process.resourcesPath, "..", "share.exe"), [mode, handle, ...files]);
  }, 500);
}
const log = (line) => appendFileSync(join(folder, "app.log"), `${new Date().toISOString()} ${line}\n`);
const helper = (...args) => {
  try { return execFileSync(join(process.resourcesPath, "..", "reminders.exe"), ["-", ...args], { encoding: "utf8" }).trim(); }
  catch (error) { return `failed: ${error.stdout} ${error.message}`; }
};
app.setToastActivatorCLSID("{1F0C6A52-9D0E-4C0B-8A53-7C1B5D2E9A41}");
log(`started ${JSON.stringify(process.argv.slice(1))} store=${process.windowsStore === true}`);
app.whenReady().then(() => {
  // Electron answers a click of Windows only once its notifications were asked for something; a start by a click does nothing else with them.
  log(`supported ${Notification.isSupported()}`);
  Notification.handleActivation((details) => { log(`activated ${JSON.stringify(details)}`); window?.loadURL(`data:text/html,<h1>Opened ${encodeURIComponent(details.arguments)}</h1>`); });
  let window;
  if (process.argv.includes("--refresh")) {
    window = new BrowserWindow({ show: false }); window.loadURL("data:text/html,<h1>Refresh</h1>");
    let ticks = 0;
    setInterval(() => {
      log(`refresh ${++ticks * 15} s, ${Math.round(app.getAppMetrics().reduce((sum, one) => sum + one.memory.privateBytes, 0) / 1024)} MB`);
      if (ticks === 16) { log("refresh done"); app.quit(); }
    }, 15_000);
    return;
  }
  const plan = join(folder, "plan.json");
  if (!existsSync(plan)) { window = new BrowserWindow({ width: 700, height: 400 }); window.loadURL("data:text/html,<h1>Start page</h1>"); share(window); return; }
  const { task, reminders } = JSON.parse(readFileSync(plan, "utf8").replace(/^\uFEFF/, ""));
  renameSync(plan, `${plan}.used`);
  const now = Math.floor(Date.now() / 1000);
  log(`identity ${helper("identity")}`);
  if (task) log(helper("register-task", String(task)).replace(/\r?\n/g, "; "));
  for (const { tag, after } of reminders) log(helper("schedule", tag, String(now + after), "loud", "Frist morgen", `Abgabe ${tag} in S100 morgen, 12:00`, `/termine/${tag}`));
  log(`cancel: ${helper("cancel", "cancelled")}`);
  log(helper("list").replace(/\r?\n/g, "; "));
  log(`t0 ${now}`);
  app.quit();
});
app.on("window-all-closed", () => app.quit());
