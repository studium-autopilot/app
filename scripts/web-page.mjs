/**
 * The page side of the web harness, shared by `web-shot.mjs` (one command) and `web-journeys.mjs` (the journey suite): the
 * viewports, the server of the web export, Chromium, opening the app at a viewport with the page options (`web-options.mjs`)
 * and writing a shot set. Plain functions: each caller keeps its own run folder, log and verdict.
 */
import { createReadStream, existsSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, sep } from "node:path";

export const VIEWPORTS = {
  iphone: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  ipad: { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  "ipad-portrait": { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  // A 13" iPad Pro and an 11" iPad Air in landscape with the home indicator's 20 pt, which decides where a page ends above the
  // screen's bottom edge (Heute's cards, Philip 14.12.). The status bar's 24 pt stay out: the web page has no UIKit inset to
  // keep the page under it, and the band over it would cover the head.
  "ipad-13": {
    viewport: { width: 1376, height: 1032 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    safeArea: { top: 0, left: 0, right: 0, bottom: 20 },
  },
  "ipad-11": {
    viewport: { width: 1180, height: 820 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    safeArea: { top: 0, left: 0, right: 0, bottom: 20 },
  },
  // The app in a narrow Stage Manager window, as Philip had it on 18.11.: about 400 × 640 pt.
  "ipad-narrow": { viewport: { width: 400, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  // An iPhone turned, the Dynamic Island at one side: the page must keep clear of its safe area (simulator, 23.11.).
  "iphone-landscape": {
    viewport: { width: 874, height: 402 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    safeArea: { top: 0, left: 62, right: 62, bottom: 21 },
  },
};
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".ttf": "font/ttf",
  ".json": "application/json",
  ".wasm": "application/wasm",
};

/** A --resize value as a size: a viewport's name or `WxH` in points. */
export const sizeOf = (value) => {
  if (VIEWPORTS[value]) return VIEWPORTS[value].viewport;
  const match = /^(\d{3,4})x(\d{3,4})$/.exec(value);
  return match ? { width: Number(match[1]), height: Number(match[2]) } : null;
};

/** A shot set's file name without suffix: the viewport, then the route with each run of other characters than letters and digits as `_`. */
export const shotName = (viewport, route) =>
  route === "/" ? viewport : `${viewport}${route.replace(/[^a-z0-9]+/gi, "_").replace(/_$/, "")}`;

/** Berlin's offset from UTC at an instant, in ms. */
const berlinOffset = (instant) => {
  const name = new Intl.DateTimeFormat("en", { timeZone: "Europe/Berlin", timeZoneName: "longOffset" })
    .formatToParts(instant)
    .find((part) => part.type === "timeZoneName").value;
  const [, sign, hours, minutes] = /GMT([+-])(\d\d):(\d\d)/.exec(name) ?? [null, "+", "0", "0"];
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) * 60_000;
};

/** --time (`[hours, minutes]`) on --date (else today) as an instant: the wall time read as UTC, less Berlin's offset at the instant it names. */
export const clockStart = (date, clock) => {
  if (!clock) return null;
  const day = date ?? new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
  const wall = Date.parse(`${day}T${clock[0].padStart(2, "0")}:${clock[1]}:00Z`);
  return wall - berlinOffset(wall - berlinOffset(wall));
};

/** Serves the export (a single-page app: every path that isn't a file gets index.html) on a free port. */
export async function serveExport(site) {
  const server = createServer((request, response) => {
    let file = join(site, decodeURIComponent(new URL(request.url, "http://local").pathname));
    if (!file.startsWith(site + sep) || !existsSync(file) || statSync(file).isDirectory())
      file = join(site, "index.html");
    // A --build in this checkout may swap the export away for a moment: a file gone then is a 404, not a crash.
    createReadStream(file)
      .on("error", () => (response.headersSent ? response.destroy() : response.writeHead(404).end()))
      .once("open", () =>
        response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }),
      )
      .pipe(response);
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

/**
 * Playwright's Chromium, or `{ error }` saying how to install it. In German, as the Windows app starts its Chromium
 * (`apps/desktop/src/main/sessions.ts`): the browser's date and time fields read and show `TT.MM.JJJJ` and 24 hours by Chromium's
 * own language, not the page's locale.
 */
export async function launchChromium() {
  const { chromium } = await import("@playwright/test");
  try {
    return { browser: await chromium.launch({ args: ["--lang=de-DE"] }) };
  } catch (error) {
    return {
      error: `${String(error.message).split("\n")[0]}\nInstall the browser once: npx playwright install chromium`,
    };
  }
}

/**
 * Where the page opens: with the demo at `/`, the route in `saRoute`; without it at the route's own path and query, as a link
 * the app starts from (`--no-demo --route "/einrichtung?von=obsidian&v=1"`), since the app opens `saRoute` only once set up.
 */
const address = (settings) => {
  if (!settings.noDemo) return { path: "/", own: "" };
  const [path, ...query] = settings.route.split("?");
  return { path, own: query.join("?") };
};

/** The route a shot set is named after: without the demo the address's path alone, since a link's query made names past 150 characters. */
export const shotRoute = (settings) => (settings.noDemo ? address(settings).path : settings.route);

/** The app's query string for the page options at a text size (`scale`, or none). */
export const pageQuery = (settings, scale) =>
  new URLSearchParams({
    ...Object.fromEntries(new URLSearchParams(address(settings).own)),
    // The finished student is the normal demo with another student (`saStudent`), not one of `saDemo`'s values.
    saDemo: settings.noDemo ? "0" : settings.demo === "normal" || settings.demo === "done" ? "1" : settings.demo,
    ...(!settings.noDemo && settings.demo === "done" ? { saStudent: "done" } : {}),
    ...(settings.noDemo ? {} : { saRoute: settings.route }),
    ...(settings.date ? { saDate: settings.date } : {}),
    ...(settings.notifications !== "denied" ? { saNotifications: settings.notifications } : {}),
    ...(settings.network !== null ? { saNetwork: settings.network } : {}),
    ...(settings.connector !== null ? { saConnector: settings.connector } : {}),
    ...(settings.sync !== null ? { saSync: settings.sync } : {}),
    ...(settings.relay !== null ? { saRelay: settings.relay } : {}),
    ...(settings.mirror !== null ? { saMirror: settings.mirror } : {}),
    ...(settings.central !== null ? { saCentral: settings.central } : {}),
    ...(settings.mensa !== null ? { saMensa: settings.mensa } : {}),
    ...(settings.mail !== null ? { saMail: settings.mail } : {}),
    ...(settings.reminder ? { saReminder: "1" } : {}),
    ...(settings.runtime ? { saRuntime: settings.runtime } : {}),
    ...(settings.desktop ? { saDesktop: "1" } : {}),
    ...(scale !== null ? { saFontScale: String(scale) } : {}),
  });

/**
 * Opens the app in a fresh context of `browser` at a viewport and text size (`scale`) with the page options (`settings` from
 * `web-options.mjs`) and waits for `html[data-sa-ready]`. Resolves to `{ page, ready, close }`; `close()` writes the page's
 * errors to `errorsPath` when it logged any, closes the context and resolves to `{ errors, path }` (path null without errors).
 */
export async function openPage(browser, settings, { base, viewport, scale, errorsPath, log = console.log }) {
  const { safeArea, ...device } = VIEWPORTS[viewport];
  const context = await browser.newContext({
    ...device,
    colorScheme: settings.dark ? "dark" : "light",
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
  });
  // A link the app opens past Linking (window.open) is recorded like one through it, instead of a tab nobody sees.
  await context.addInitScript(() => {
    globalThis.open = (url) => {
      (globalThis.__saHarnessLog ??= []).push(`opened: ${url}`);
      return null;
    };
  });
  // Whether the first start's road moves (`start/stage/stage.ts`, which loads too late to read it from the address).
  await context.addInitScript(
    (ground) => {
      globalThis.__saGround = ground;
    },
    settings.ground ? "moves" : "pictures",
  );
  const start = clockStart(settings.date, settings.clock);
  if (start !== null) await context.clock.install({ time: start });
  const page = await context.newPage();
  if (safeArea)
    await (await context.newCDPSession(page)).send("Emulation.setSafeAreaInsetsOverride", { insets: safeArea });
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => message.type() === "error" && errors.push(`console: ${message.text()}`));
  const query = pageQuery(settings, scale);
  const { path } = address(settings);
  log(`${viewport}: ${base}${path}?${query}${start !== null ? ` at ${new Date(start).toISOString()}` : ""}`);
  await page.goto(`${base}${path}?${query}`, { waitUntil: "commit", timeout: 180_000 });
  let ready = true;
  try {
    await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  } catch {
    ready = false;
  }
  const close = async () => {
    const path = errors.length > 0 ? errorsPath : null;
    if (path) writeFileSync(path, errors.join("\n"));
    await context.close();
    return { errors, path };
  };
  return { page, ready, close };
}

/**
 * Writes the shot set `<prefix>.png`, `.aria.txt` and `.txt` and resolves to their paths. `.txt`'s first line says how far each
 * scrolled container is, so a scroll step shows in the text diff too; then what the app handed to the system so far
 * (apps/mobile/src/debug/harnessLog.web.ts), then the page's text.
 */
export async function capture(page, prefix) {
  const png = `${prefix}.png`;
  await page.screenshot({ path: png });
  writeFileSync(`${prefix}.aria.txt`, await page.locator("body").ariaSnapshot());
  writeFileSync(
    `${prefix}.txt`,
    await page.evaluate(() => {
      const { document } = globalThis;
      const offsets = [...document.querySelectorAll("*")]
        .filter((element) => element.scrollTop > 0)
        .map((element) => element.scrollTop);
      const handed = (globalThis.__saHarnessLog ?? []).map((line) => `# ${line}\n`).join("");
      return `# scrollTop: ${offsets.join(",") || 0}\n${handed}${document.body.innerText}`;
    }),
  );
  return [png, `${prefix}.aria.txt`, `${prefix}.txt`];
}
