#!/usr/bin/env node
/**
 * Web harness: the demo app in Chromium on the PC (react-native-web, Playwright), no Mac. It proves content and flows, not native look (SF fonts and symbols, Dynamic Type, safe areas, native sheets, widgets): those need the Mac or Android.
 *
 *   node scripts/web-shot.mjs --build [--export-limit S]   web export into artifacts/web/export, then shoot (20–130 s, a cold
 *                                                     Metro cache and a busy PC the upper end)
 *   node scripts/web-shot.mjs [--route /studium/suche] [--date 2027-02-08] [--time 10:00] [--viewport iphone,ipad] [--dark]
 *                             [--text-scale 1.35] [--no-demo] [--notifications granted|denied|silent] [--network open|outside|offline|slow]
 *                             [--connector connected|ended|unsupported|offline|end-fails|seal-fails|deck|deck-new|deck-broken|plan|plan-new|plan-broken|plan-missing|plan-decks|plan-decks-new|
 *                                         plan-cards|plan-new-deck|plan-list|plan-list-late|text-off|cards-off|
 *                                         link-off|link-refused|link-expired|link-used|link-full|link-today|link-open-today|apple|
 *                                         key-fails|work-fails]
 *                             [--sync empty|restore|off|full] [--mirror up|offline|full|login|other-device|slow]
 *                             [--relay empty|pad|offline|writes-paused|paused|full|lone-full|removed|expired|no-key|new-devices|gate-off|proof-refused|
 *                                     challenge-expired|challenge-used|open-full|work|attest|unsupported]
 *                             [--central paused|stale|bundled] [--mensa down|broken|partial|break]
 *                             [--mail slow|no-copy|fails|wrong-recipient|too-large|empty|one|many|edge|offline|lost|gone|no-trash]
 *                             [--name RUN | --out DIR] [--url URL]
 *                             [[--role tab] [--files a.txt,b.pdf] (--tap | --tap-exact | --long-press) "Label" | (--swipe-left | --swipe-right | --roll-then-tap) "Label"]... [--back]... [--link /path]...
 *                             [(--expect | --expect-not | --expect-aria | --expect-aria-not | --expect-in-view) "Text"]...
 *                             [[--field "An"] --type "Text"]... [--scroll 1500]... [--resize ipad-narrow]...
 *                             [--demo normal|worst|worst-<name>|edge|large|done|new] [--desktop] [--moving-ground] [--assistant-reminder] [--runtime N]
 *
 * --build exports one at a time per checkout: a second --build in the same checkout waits for the first (a line every 15 s),
 * then exports itself; the export goes to `export.next` and replaces `export` only when it worked, so a run shooting the last
 * export meanwhile keeps a whole one (`web-export.mjs`). Expo's lines show as `  expo: …`, and `still exporting, N s of L s`
 * after 15 s without one. The export gets --export-limit S seconds (or SA_WEB_EXPORT_LIMIT=S; default 480): then it is stopped
 * with everything it started, the last export stays, and the run ends with exit 1, naming the limit. `--export-limit 5` forces
 * that.
 * Without --build it shoots the last export. It serves the export, opens `/?saDemo=1&saRoute=<route>[&saDate=<day>]` per viewport
 * (iPhone 393×852 @3x, iPad landscape 1366×1024 @2x, and on request `ipad-portrait` 820×1180 @2x, an 11" iPad Air, and
 * `ipad-narrow` 400×640 @2x, an iPad app in a narrow Stage Manager window; with a safe area as iOS reports it (CSS `env()` through
 * Chromium's DevTools): `iphone-landscape` 874×402 @3x, an iPhone 18 Pro turned, 62 pt at either side and 21 at the bottom, and
 * `ipad-13` 1376×1032 @2x and `ipad-11` 1180×820 @2x, a 13" iPad Pro and an 11" iPad Air in landscape, 20 pt at the bottom (the
 * status bar's 24 at the top left out, as on every viewport)); de-DE,
 * Europe/Berlin) and waits for `html[data-sa-ready]`. Each viewport
 * writes `<viewport>[_<route>].png`, `.aria.txt` (accessibility tree) and `.txt` (scroll offsets, then the page text) into
 * artifacts/web/<run>/ (run: --name, else the time), and `.errors.txt` when the page logged errors. Steps run in the order
 * given, then a second set `….after.*` is written: diff the two `.txt` files to prove what a step did. --url shoots a running
 * `npx expo start --web`.
 *
 * Page: --date moves the app's day (YYYY-MM-DD) and keeps the time of day; --time HH:MM sets the Berlin wall time on that day
 * (else today) with Playwright's clock, which runs on from there and is the app's clock too. --no-demo opens the first start
 * (`saDemo=0`) instead of the demo; a --route then is the page's own address with its query, as a link the app starts from
 * (`--no-demo --route "/einrichtung?von=obsidian&v=1"`), since the app opens `saRoute` only once set up. --notifications granted
 * runs with notifications allowed (default denied), silent as on a phone that never answers whether they are. --desktop shows the screens as the Windows app does (`saDesktop=1`,
 * docs/desktop.md); the data stays the demo's. --moving-ground (`saGround`) has the first start's road move, as on
 * nearly every computer; without it the page shows the pictures of it that a very slow one has.
 * The AI connector is a stand-in in the page (apps/mobile/src/native/
 * webConnector.ts): the page links through Einstellungen › KI-Assistenten, and claude.ai connects 4 s after a code. --connector
 * (`saConnector`) sets what it knows instead: a link made starts with claude.ai and a new chatgpt.com (`connected`), the same with
 * a connection that ended unseen (`ended`); or the device has no App Attest (`unsupported`), or the server is unreachable (`offline`);
 * or claude.ai connects as without it but Trennen fails (`end-fails`), or sealing the upload throws (`seal-fails`); or claude.ai,
 * connected, sent a deck that Karteikarten shows once the page linked (`deck`), chatgpt.com, new, sent it and it shows only after
 * "Neue Verbindung" is answered "Ja" (`deck-new`), or the deck doesn't open (`deck-broken`); or claude.ai sent a Lernplan change
 * (S100's chapters 3 to 5 understood, „Alles verstanden nach“ 60 %) that the app applies once the page linked and shows on Heute
 * and in the Lernplan (`plan`), chatgpt.com, new, sent it and it applies only after "Ja" (`plan-new`), it doesn't open
 * (`plan-broken`), or it names a chapter the list doesn't have (`plan-missing`), or it deletes the demo's S100 deck, shown under
 * Karteikarten too (`plan-decks`, from chatgpt.com, new: `plan-decks-new`), or it renames that deck and adds, rewrites and deletes
 * a card of it (`plan-cards`), or it sends a new deck (`plan-new-deck`), or the chapters of
 * a module that has none (`plan-list`: E210 in --demo new; `plan-list-late`: 11 s after the link); or the server keeps no document text yet (`text-off`) or no
 * cards (`cards-off`); or the device links through gates, as an Android does, and its key attestation fails (`key-fails`) or it has
 * none and refuses the server's work (`work-fails`). --sync (`saSync`) gives the page a stand-in for
 * iCloud (apps/mobile/src/native/webSync.ts), which only a page without the demo syncs with (`--no-demo`): empty (`empty`),
 * another device of the student's in it, so the first start is skipped (`restore`), signed out (`off`) or full (`full`).
 * --relay (`saRelay`) gives the page a stand-in for our sync relay with App Attest (apps/mobile/src/native/webRelay.ts, whose
 * comment says what each start does), set up through Einstellungen › Unterlagen und Daten › Über unseren Server abgleichen; like
 * iCloud's it syncs only without the demo (`--no-demo`), and its field "Code von deinem anderen Gerät" joins with K7Q2M 9XH4T 3RW8B ZP6NA.
 * The student's own WebDAV server is a stand-in in the page too (apps/mobile/src/native/webMirror.ts), set up through
 * Einstellungen › Unterlagen und Daten › Eigener Server with https://dav.example.org/ablage/, student, app-passwort; --mirror
 * (`saMirror`) sets how it behaves: `up` (default), `offline`, `full`, `login` (another password), `other-device` (another
 * device's copy is there) or `slow` (1.5 s per upload).
 * --network takes the demo device off campus once its first sync is done
 * (`saNetwork`): `outside` the university network without eduVPN, ILIAS and Alma time out, so the first refresh
 * ends with the eduVPN notice; `offline` every host does, and it ends offline; `slow` ILIAS and Alma answer each request 1.5 s
 * late, so a pull's refresh runs for some seconds after its spinner (the sync note); `open` is the campus itself, for a
 * --no-demo start that signs in. Scenarios on top of the demo,
 * web only: --central (`saCentral`) `paused` the central data's emergency stop, `stale` its manifest unreadable, both
 * once the demo student synced, so a --pull (or a later refresh) shows them; `bundled` serves the first start (--no-demo only)
 * the bundled central data, so its road holds the published lectures. --mensa (`saMensa`) the Studierendenwerk answers 503 (`down`), a page
 * that isn't the feed (`broken`), a plan with two unreadable entries (`partial`) or a closure over days the feed lists (`break`). --mail (`saMail`) the demo Postfach sends in
 * 3 s (`slow`, a --shot catches "Sendet …"), without its copy under Gesendet (`no-copy`), not at all (`fails`, `wrong-recipient`,
 * `too-large`), has no mail (`empty`), one (`one`), 500 (`many`), or one more without a sender and with a mailto link (`edge`, uid
 * 109); or searching, changing and sending find no network (`offline`), or deleting loses the connection (`lost`), finds the mail
 * gone (`gone`) or no trash (`no-trash`). --assistant-reminder (`saReminder`) shows Heute's
 * card asking to link an assistant, which the demo otherwise never shows. --runtime N (`saRuntime`) makes the page an iOS binary
 * of runtime N, so Heute shows the App Store card of a frozen one (4 or 5; never with --desktop). --text-scale F stands in for a Dynamic Type size, F being its factor for body
 * text (1.35 the largest normal size, 3.12 the largest accessibility size, AX5): the app reads it as `fontScale` and every text
 * grows by it up to its own limit, as on iOS (`web-shims/react-native/index.js`); the font is still not SF Pro. --demo worst
 * loads the demo with the worst texts real data brings (`saDemo=worst`): long titles, rooms and
 * holidays, and a three-word first name; `worst-long`, `worst-two`, `worst-hyphen`, `worst-arabic` and `worst-hebrew` the same with
 * another first name. --demo edge loads the edge case (`saDemo=edge`): the rarer states the normal demo
 * never shows (a central notice, dates per tutorial group, a leech, a resit date, …), web only. --demo large loads a module at a
 * real course's size (`saDemo=large`), web only. --demo done gives the demo a
 * student who has finished (`saDemo=1&saStudent=done`), web only. --demo new gives it one who has just set the app up
 * (`saDemo=new`): no chapter ticked, so the Lernplan asks where they stand, web only. Default `normal`, the demo App
 * Review sees.
 *
 * Steps act on visible elements only, never on the screens hidden underneath, and in the topmost open dialog (an alert, an
 * action sheet, ≡, a menu) before the page; each waits up to 10 s for its target:
 *   --tap L         the first button, link, tab, checkbox, radio, switch, option or menu item whose name contains L, or element
 *                   whose text does (any case), in page order; in a dialog those roles before its text. --tap-exact L: the
 *                   first of those roles whose whole name is L (case too), else the first element whose whole text is L.
 *   --long-press L  the --tap target, held for 800 ms; one without a long-press action takes it as a tap.
 *                   A target that something else still lies over after the 10 s (the month's "+3", in a view that lets taps
 *                   through to its day) is pressed at the middle of its own box, as a finger would, logged with what lay over
 *                   it (`web-tap.mjs`); never anywhere else: nothing found, or no box, still fails.
 *   --swipe-left L, --swipe-right L   draws the --tap target 150 px sideways and lets go, as a finger does with a row that has
 *                   an action behind it (the Postfach's).
 *   --roll-then-tap L   rolls the pages in sight (a calendar's weeks, months) one on and presses the --tap target before they
 *                   have come to rest.
 *   --role R        before one of these: only elements of that ARIA role (tab, checkbox, button, …), by name; no text match.
 *   --files P[,P]   before one of these: the press must open a file chooser (expo-document-picker's), which gets those files
 *                   (paths from the working directory); none within 20 s of the press landing fails the step.
 *   --type T        fills the first text field; --field F before it fills the first whose name or own label (the text right
 *                   before it, a TextField's caption) is F, else the first whose name or label contains F (any case). A field
 *                   is named by its label (`textbox "Benutzername"`); a placeholder names only a field without a label, so
 *                   a labelled field is found by its label, never by its placeholder ("zxabc01"). A time or date field is named
 *                   by its row's label (`--field Bis --type 08:00`, a date `24.12.2026`; `ui/rows/DateTimeRow.web.tsx`).
 *   --key K         presses K on the keyboard wherever the focus is, as Playwright names keys (`Escape`, `Alt+ArrowLeft`,
 *                   `Space`, `3`): the Windows app's keys (`runtime/pageKeys.ts`).
 *   --scroll N      wheel N pixels (negative scrolls up) over the middle of the viewport.
 *   --resize V      gives the window another size, a viewport's name or WxH points (a Stage Manager window dragged wider or
 *                   narrower), and waits for the app to lay itself out again.
 *   --pull          pulls the topmost visible page down to refresh, as a finger would (the RefreshControl stand-in, web-shims).
 *   --wait MS       waits MS ms; the app's clock runs on with it. --clock MS moves the app's clock MS ms ahead at once, as a
 *                   phone left unused (needs --time). Neither waits the 0.8 s the other steps do.
 *   --shot NAME     writes `<viewport>[_<route>].<NAME>.*` now, and logs how long after the last --pull it was taken.
 *   --link P        a link from outside reaching the running app, P its path from the first / (`studiumautopilot://einrichtung?v=1`
 *                   is `/einrichtung?v=1`): the intent expo-router's native listener queues (`web-back.mjs`). `+native-intent.tsx`
 *                   is not run; its `replacedPath` is unit-tested.
 *   --back          what the student's back swipe does: `router.back()` (`web-back.mjs`), not the browser's Back, which lands
 *                   elsewhere once ≡ moved a page to the top. It closes a page or a sheet; a --route opens over Heute (or its
 *                   parent page), so only Heute has nothing to go back to: the swipe does nothing there, and the step fails,
 *                   `nothing to go back to: <path> is the first page of the history`. It fails too while ≡, an alert, an action
 *                   sheet or a menu is open, which the swipe never reaches past: close it with a --tap first.
 * Checks (`web-expect.mjs`) change nothing and don't wait the 0.8 s; each waits up to 10 s for its condition, in step order:
 *   --expect T      the page's visible text (what `.txt` holds: an open dialog's text with the page's, never a screen hidden
 *                   underneath), one accessible name in `.aria.txt` (an icon button such as "Rückgängig" has only that) or one
 *                   line the app handed to the system as `.txt` writes it (`# opened: mailto:…`, below) contains T;
 *                   --expect-not T: none does, or none does any more within 10 s. Case-sensitive; both sides normalised: soft
 *                   hyphens (U+00AD) and word joiners (U+2060) removed, no-break spaces (U+00A0) as spaces, every run of white
 *                   space (a line break too) as one space.
 *   --expect-aria T, --expect-aria-not T   the same on the whole accessibility tree (what `.aria.txt` holds), roles and states
 *                   included: `button "Heute" [pressed]`, `button "Rückgängig" [disabled]`.
 *   --expect-in-view T   something whose whole name or text is T stands whole on the screen: inside the window and every
 *                   container that clips it. The two others hold a page beside the one in sight, too.
 * A failed check is logged like a failed tap (`expect "T" failed: "T" not found in the page's visible text …`), the next step
 * runs, and the run ends with exit 1.
 * What the app hands to the system shows as lines after the first of `.txt`: `# opened: <url>` (a link, `app-settings:`),
 * `# opened document: <name>`, `# shared: <names>`, `# copied: <text>`, `# announced: <text>` (what VoiceOver would read out,
 * with `(<s> s after the pull)` after a --pull) (stand-ins in apps/mobile/web-shims/react-native/, openDocument.web.ts and copyText.web.ts).
 *
 * The journey suite (`web-journeys.mjs`, `npm run journeys`) runs the verification map's main journeys as such runs, through the
 * same page code (`web-page.mjs`, `web-options.mjs`).
 *
 * Exit 0 when every screen got ready, every step found its target and every check held; 1 when a screen never got ready, the
 * page threw, a step found nothing or a check failed, the export failed or ran past its limit, there is no export to shoot or
 * Chromium is not installed; 2 for a usage error.
 */
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, stepError } from "./web-args.mjs";
import { EXPORT_LIMIT, exportWeb, parseLimit } from "./web-export.mjs";
import { PAGE_FLAGS, PAGE_OPTIONS, pageSettings, unmangleSteps } from "./web-options.mjs";
import { capture, launchChromium, openPage, serveExport, shotName, shotRoute, sizeOf } from "./web-page.mjs";
import { runSteps } from "./web-steps.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "artifacts/web/export");

const usage = (message) => {
  console.error(`${message}\nUsage: see the header of scripts/web-shot.mjs`);
  process.exit(2);
};

const parsed = parseArgs(process.argv.slice(2), {
  options: { ...PAGE_OPTIONS, name: null, out: null, url: null, "export-limit": null },
  flags: { ...PAGE_FLAGS, build: false },
});
if (parsed.error) usage(parsed.error);
const { options, flags } = parsed;
// Git Bash hands `--link /einstellungen/daten` over as a Windows path, as it does `--route`.
const steps = unmangleSteps(parsed.steps);
const limitGiven = options["export-limit"] ?? process.env.SA_WEB_EXPORT_LIMIT;
const exportLimit = parseLimit(limitGiven) ?? (limitGiven ? null : EXPORT_LIMIT);
if (exportLimit === null) usage(`--export-limit (or SA_WEB_EXPORT_LIMIT) takes seconds: ${limitGiven}`);
const settings = pageSettings(options, flags);
if (settings.error) usage(settings.error);
const { viewports, textScale } = settings;
for (const step of steps) {
  const error = stepError(step, {
    hasTime: options.time !== null,
    sizeOf,
    exists: (path) => existsSync(resolve(path)),
  });
  if (error) usage(error);
}

const t0 = Date.now();
const elapsed = () => `${((Date.now() - t0) / 1000).toFixed(1)} s`;

if (flags.build) {
  console.log(`exporting for web (limit ${exportLimit} s) …`);
  const failure = await exportWeb({ root, site, limit: exportLimit });
  if (failure) {
    console.error(`${failure} (${elapsed()})`);
    process.exit(1);
  }
  console.log(`exported ${site} (${elapsed()})`);
}
if (!options.url && !existsSync(join(site, "index.html"))) {
  console.error(`no web export in ${site}: run with --build`);
  process.exit(1);
}

const now = new Date();
const two = (n) => String(n).padStart(2, "0");
const stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
const run = options.name ?? stamp;
const out = options.out ? resolve(options.out) : join(root, "artifacts/web", run);
mkdirSync(out, { recursive: true });

const server = await serveExport(site);
const base = options.url?.replace(/\/$/, "") ?? server.base;
const launched = await launchChromium();
if (launched.error) {
  console.error(launched.error);
  server.close();
  process.exit(1);
}
const { browser } = launched;

let failed = false;
const written = [];

/**
 * Opens the route in a fresh context at a viewport (with `scale`, a text size) and waits for the screen; `close` writes the
 * page's errors (`<name>[<suffix>].errors.txt`) and closes it.
 */
async function open(viewport, scale, suffix = "") {
  const name = shotName(viewport, shotRoute(settings));
  const opened = await openPage(browser, settings, {
    base,
    viewport,
    scale,
    errorsPath: join(out, `${name}${suffix}.errors.txt`),
  });
  if (!opened.ready) {
    failed = true;
    console.error(`  ${viewport}: the screen never signalled ready`);
  }
  const close = async () => {
    const { errors, path } = await opened.close();
    if (!path) return;
    written.push(path);
    console.error(`  ${viewport}: ${errors.length} errors in the page (${path})`);
    if (errors.some((error) => error.startsWith("pageerror"))) failed = true;
  };
  return { page: opened.page, name, ready: opened.ready, close };
}

const shoot = async (page, name) => written.push(...(await capture(page, join(out, name))));

try {
  for (const viewport of viewports) {
    const { page, name, close } = await open(viewport, textScale);
    await shoot(page, name);
    const shot = (suffix) => shoot(page, `${name}.${suffix}`);
    if (!(await runSteps(page, steps, { label: viewport, shot, sizeOf }))) failed = true;
    if (steps.length > 0) await shoot(page, `${name}.after`);
    await close();
  }
} finally {
  await browser.close();
  server.close();
}

for (const path of written) console.log(`  ${path}`);
console.log(`${failed ? "FAILED" : "ok"} (${elapsed()})`);
process.exit(failed ? 1 : 0);
