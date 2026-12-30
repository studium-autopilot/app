/**
 * The Microsoft Store listing's pictures, from the Windows app itself (Electron from source, never the web harness, so the
 * desktop branches show), in demo mode with a throwaway profile, so the real app data and Documents stay untouched.
 *
 *   node apps/desktop/store/shoot.mjs --profile <empty folder> [--from <checkout>] [<screen>…]
 *                                          the screenshots (all, or the named ones), the hero art and the 300×300 tile icon
 *   node apps/desktop/store/shoot.mjs --profile <empty folder> --demo-login <out folder>
 *                                          the certification notes' demo steps, typed as a tester types them, one picture per step
 *
 * The pictures must show the version that is submitted: `--from` takes a checkout of that commit when it isn't this one. The
 * checkout needs its packages and the desktop build with the web export (`pnpm --filter @studium-autopilot/desktop run build -- --web`).
 *
 * Each screen is taken at the top of its page and set into a Windows window (`frame.mjs`), at 3840×2160 whatever the display's
 * scale. It also runs the web harness's text-fit probe (`scripts/fit-probe.mjs`) and the framing check (`framing.mjs`): the script
 * fails when a text in the picture is cut, sticks out, breaks inside a word or lies under a floating control. The demo's clock is
 * Tuesday 17.11.2026, 9:41.
 */
/* global window, document -- inside page.evaluate, which runs in the page */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, _electron as electron } from "@playwright/test";
import { PROBE_SOURCE } from "../../../scripts/fit-probe.mjs";
import { CANVAS, heroPage, PAGE, windowPage } from "./frame.mjs";
import { FRAMING_SOURCE } from "./framing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const WIDTH = 1536;
const HEIGHT = 864;
const QUERY = "?saDemo=1&saDate=2026-11-17";
/**
 * In the listing's order: the Store's row starts with the first and shows about two before a visitor scrolls, so Heute (the whole
 * promise) and a module's ILIAS folders (why most students install it) lead. `prepare` brings the screen into the state shown.
 */
const SCREENS = [
  { name: "01-heute", route: "/" },
  {
    name: "02-unterlagen",
    route: "/studium/S100",
    prepare: (page) =>
      page
        .getByLabel(/^Vorlesungsfolien.*aufklappen$/)
        .first()
        .click(),
  },
  { name: "03-pruefungen", route: "/pruefungen" },
  // The month after today's: it shows every kind of date and names no company or foundation, which the bundled November does.
  {
    name: "04-termine",
    route: "/termine",
    prepare: async (page) => {
      await page.getByRole("tab", { name: "Monat", exact: true }).first().click();
      await page.getByLabel("Nächster Monat", { exact: true }).first().click();
    },
  },
  { name: "05-studium", route: "/studium" },
  { name: "06-lernplan", route: "/lernplan" },
  { name: "07-karteikarten", route: "/karteikarten" },
  // A mail open beside the list. Its rows end a mail's first words with "…" on purpose; a subject is far shorter than those.
  {
    name: "08-postfach",
    route: "/postfach",
    prepare: (page) => page.getByText("Prüfungsanmeldung: Fristen und Hinweise", { exact: false }).first().click(),
    shortened: (text) => text.length > 100,
  },
];

const arg = (name) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const profileArg = arg("--profile");
const demoLogin = arg("--demo-login");
const repo = resolve(arg("--from") ?? join(here, "../../.."));
const desktop = join(repo, "apps/desktop");
const names = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && !all[i - 1]?.startsWith("--"));
const unknown = names.filter((name) => !SCREENS.some((screen) => screen.name === name));
if (unknown.length) {
  console.error(`unknown screen ${unknown.join(", ")}; known: ${SCREENS.map((screen) => screen.name).join(", ")}`);
  process.exit(2);
}
if (!profileArg) {
  console.error(
    "usage: node apps/desktop/store/shoot.mjs --profile <empty folder> [--from <checkout>] [<screen>…] | --demo-login <out folder>",
  );
  process.exit(2);
}
const profile = resolve(profileArg);
if (existsSync(profile) && readdirSync(profile).length > 0) {
  console.error(`${profile} is not empty: give a new folder, so the demo starts from a first start`);
  process.exit(2);
}
mkdirSync(profile, { recursive: true });

// An agent's shell can carry ELECTRON_RUN_AS_NODE, which would start Electron as plain Node.
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const executablePath = createRequire(join(desktop, "package.json"))("electron");
const args = [desktop, `--sa-profile=${profile}`, ...(demoLogin ? [] : [`--sa-query=${QUERY}`])];
const app = await electron.launch({ executablePath, args, env, timeout: 60_000 });
let failed;
try {
  const page = await app.firstWindow();
  page.on("pageerror", (error) => console.error(`page error: ${error.message}`));
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h),
    [WIDTH, HEIGHT],
  );
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  const shot = (path) => page.screenshot({ path, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
  if (demoLogin) failed = !(await walkDemoLogin(page, shot, resolve(demoLogin)));
  else failed = !(await shootListing(app, page));
} finally {
  await app.close();
  rmSync(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/** The listing's screenshots, the hero art and the tile icon; false when a screen's text doesn't fit. */
async function shootListing(app, page) {
  const out = join(here, "screenshots");
  mkdirSync(out, { recursive: true });
  await page.addInitScript(morning);
  // The first refresh brings the demo's second version: its notice on Heute says it has arrived.
  await page
    .getByText(/\d Änderungen/)
    .first()
    .waitFor({ timeout: 120_000 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: PAGE.width,
    height: PAGE.height,
    deviceScaleFactor: CANVAS.scale,
    mobile: false,
  });
  const icon = join(repo, "apps/mobile/assets/icon.png");
  const browser = await chromium.launch();
  let fits = true;
  try {
    const canvas = await browser.newPage({
      viewport: { width: CANVAS.width, height: CANVAS.height },
      deviceScaleFactor: CANVAS.scale,
    });
    const draw = async (html, path) => {
      await canvas.setContent(html, { waitUntil: "load" });
      await canvas.evaluate(() => document.fonts.ready);
      await canvas.screenshot({ path });
      console.log(path);
    };
    for (const { name, route, prepare, shortened } of SCREENS.filter(
      (screen) => !names.length || names.includes(screen.name),
    )) {
      await page.evaluate(
        ([query, to]) => window.location.assign(`/${query}&saRoute=${encodeURIComponent(to)}`),
        [QUERY, route],
      );
      await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
      // Windows draws a scrollbar beside the page only because the picture's window is one page high.
      await page.addStyleTag({ content: "*{scrollbar-width:none!important}" });
      await page.waitForTimeout(2000);
      if (prepare) {
        await prepare(page);
        await page.mouse.move(0, 0);
        await page.waitForTimeout(1000);
      }
      fits = (await reportProblems(page, name, shortened)) && fits;
      const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
      const visible = await page.evaluate(quietEdge, PAGE);
      await draw(windowPage(Buffer.from(data, "base64"), readFileSync(icon), visible), join(out, `${name}.png`));
    }
    if (!names.length) await draw(heroPage(), join(here, "hero-3840x2160.png"));
  } finally {
    await browser.close();
  }
  if (names.length) return fits;
  // The Store's 1:1 app tile icon (300×300), from the app's icon at its full size.
  const tile = await app.evaluate(({ nativeImage }, path) => {
    const image = nativeImage.createFromPath(path).resize({ width: 300, height: 300, quality: "best" });
    return { png: image.toPNG().toString("base64"), size: image.getSize() };
  }, icon);
  if (tile.size.width !== 300 || tile.size.height !== 300) throw new Error(`tile icon is ${JSON.stringify(tile.size)}`);
  writeFileSync(join(here, "tile-300.png"), Buffer.from(tile.png, "base64"));
  console.log(join(here, "tile-300.png"));
  return fits;
}

/** Runs in the page: the height nearest to `visible`, at most `play` px off, at which the picture's edge cuts the fewest lines. */
function quietEdge({ visible, play }) {
  const lines = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(document.body, window.NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.data.trim() || !node.parentElement?.checkVisibility()) continue;
    range.selectNodeContents(node);
    lines.push(...range.getClientRects());
  }
  const cuts = (y) => lines.filter((line) => line.top < y && line.bottom > y).length;
  let best = visible;
  for (let off = 1; off <= play; off++)
    for (const y of [visible - off, visible + off]) if (cuts(y) < cuts(best)) best = y;
  return best;
}

/** Runs in the page before its own scripts: the clock starts at 9:41, so Heute greets "Guten Morgen" whenever this runs. */
function morning() {
  const Real = Date;
  const now = new Real();
  const shift = ((9 - now.getHours()) * 60 + 41 - now.getMinutes()) * 60_000;
  globalThis.Date = class extends Real {
    constructor(...args) {
      if (args.length) super(...args);
      else super(Real.now() + shift);
    }
    static now() {
      return Real.now() + shift;
    }
  };
}

/**
 * Prints every text of the picture's part of the page that doesn't fit or lies under a floating control; true when none does.
 * `shortened` names the texts the screen cuts on purpose.
 */
async function reportProblems(page, name, shortened = () => false) {
  const fit = (await page.evaluate(PROBE_SOURCE))
    .filter((f) => !(f.kind === "cut" && shortened(f.text)))
    .map((f) => `${f.kind} "${f.text}" (${f.marked ?? f.word})`);
  const covered = (await page.evaluate(FRAMING_SOURCE))
    .filter((f) => f.kind === "covered" && f.top < PAGE.visible)
    .map((f) => `covered "${f.text}" under "${f.control}"`);
  const problems = [...fit, ...covered];
  for (const problem of problems) console.log(`${name}: ${problem}`);
  if (!problems.length) console.log(`${name}: every text fits, none is covered`);
  return !problems.length;
}

/**
 * A first start as the certification notes describe it: "Los geht’s", the programme found by its search, "Weiter" on each step
 * with what is preselected otherwise, then user name "demo" and a password on the last step, "Verbinden". True when Heute shows
 * the demo's next deadline.
 */
async function walkDemoLogin(page, shot, out) {
  mkdirSync(out, { recursive: true });
  const click = async (label) => page.getByRole("button", { name: label, exact: true }).first().click();
  let step = 0;
  const record = async (what) => {
    step += 1;
    const file = join(out, `${String(step).padStart(2, "0")}-${what}.png`);
    await page.waitForTimeout(800);
    await shot(file);
    console.log(`${file}`);
  };
  await page.getByRole("button", { name: "Los geht’s", exact: true }).first().waitFor({ timeout: 60_000 });
  await record("willkommen");
  await click("Los geht’s");
  await page.getByRole("textbox", { name: "Studiengang suchen", exact: true }).fill("Economics and Business");
  await click("B.Sc. Economics and Business Administration");
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(800);
    const userName = page.getByLabel("Benutzername", { exact: true });
    if (await userName.isVisible().catch(() => false)) break;
    const heading = await page.evaluate(() => document.querySelector("[role=heading]")?.textContent ?? "");
    await record(
      `schritt-${
        heading
          .replace(/­/g, "")
          .replace(/[^A-Za-zÄÖÜäöüß]+/g, "-")
          .replace(/^-|-$/g, "") || i + 1
      }`,
    );
    await click("Weiter");
  }
  await page.getByLabel("Benutzername", { exact: true }).fill("demo");
  await page.getByLabel("Passwort", { exact: true }).fill("beliebig");
  await record("uni-login");
  await click("Verbinden");
  const deadline = page.getByText("Abgabe Übungsblatt 4").first();
  const arrived = await deadline.waitFor({ timeout: 120_000 }).then(
    () => true,
    () => false,
  );
  await page.waitForTimeout(6000);
  await record(arrived ? "heute" : "kein-heute");
  console.log(arrived ? "demo login: Heute shows the demo's next deadline" : "demo login: Heute never showed the demo");
  return arrived;
}
