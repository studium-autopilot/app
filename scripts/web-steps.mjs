import { resolve } from "node:path";
import { back, link } from "./web-back.mjs";
import { CHECK_KINDS, runCheck } from "./web-expect.mjs";
import { press } from "./web-tap.mjs";

/**
 * The steps of `web-shot.mjs` (its header has every one): each acts on visible elements only, never on the screens hidden
 * underneath, and in the topmost open dialog before the page, and waits up to 10 s for its target; the checks (`web-expect.mjs`)
 * wait as long for theirs.
 */
const STEP_TIMEOUT = 10_000;
const SWIPE = 150;
const TAPPABLE = ["button", "link", "tab", "checkbox", "radio", "switch", "option", "menuitem"];
const DIALOGS = "[role=dialog], [role=alertdialog], [aria-modal=true]";

/** The steps that act on the page or check it, as `--<kind> <value>`; `role` and `field` qualify the next one. */
export const STEP_KINDS = [
  "tap",
  "tap-exact",
  "long-press",
  "swipe-left",
  "swipe-right",
  "roll-then-tap",
  "type",
  "key",
  "scroll",
  "resize",
  "link",
  "wait",
  "clock",
  "shot",
  ...CHECK_KINDS,
];

/** The steps without a value, as `--<kind>`. */
export const BARE_STEP_KINDS = ["pull", "back"];

/**
 * The first visible element of the first candidate list with one, inside the topmost open dialog before the page: a screen
 * hidden underneath keeps its elements in the DOM. Waits up to 10 s; the error counts the hidden matches.
 */
async function find(page, candidates) {
  const deadline = Date.now() + STEP_TIMEOUT;
  for (;;) {
    const dialog = page.locator(DIALOGS).filter({ visible: true }).last();
    const scopes = (await dialog.count()) > 0 ? [dialog, page] : [page];
    for (const scope of scopes) {
      for (const candidate of candidates(scope, scope === dialog)) {
        const visible = candidate.filter({ visible: true });
        if ((await visible.count()) > 0) return visible.first();
      }
    }
    if (Date.now() > deadline) {
      const hidden = (await Promise.all(candidates(page, false).map((candidate) => candidate.count()))).reduce(
        (a, b) => a + b,
        0,
      );
      throw new Error(`nothing visible matches within ${STEP_TIMEOUT / 1000} s${hidden ? ` (${hidden} hidden)` : ""}`);
    }
    await page.waitForTimeout(200);
  }
}

/**
 * What --tap, --tap-exact and --long-press may press: tappable roles by name and, without --role, any element by its text, the
 * first in page order. In a dialog the tappable roles come before its text, whose title often holds a button's word ("Lernstand
 * zurücksetzen?" over "Zurücksetzen"); with --tap-exact everywhere, so a button whose text is the label but whose name says more
 * ("Datei hinzufügen", showing "Hinzufügen") never wins over the one named so.
 */
const pressable =
  ({ value, kind, role }) =>
  (scope, inDialog) => {
    const exact = kind === "tap-exact";
    const named = (role ? [role] : TAPPABLE)
      .map((name) => scope.getByRole(name, { name: value, exact }))
      .reduce((a, b) => a.or(b));
    if (role) return [named];
    const text = scope.getByText(value, { exact });
    return inDialog || exact ? [named, text] : [named.or(text)];
  };

/**
 * What --type fills: the first field, or with --field the one whose own name or own label (the text right before it: a
 * TextField's caption) is the label, else whose name or label contains it. Only a field's own label counts: a text that is the
 * label elsewhere on the page ("ECTS" over a table) never hands the step to the next field after it.
 */
const fillable =
  ({ field }) =>
  (scope) => {
    const fields = (name, exact) =>
      scope.getByRole("textbox", { name, exact }).or(scope.getByRole("searchbox", { name, exact }));
    if (field === undefined) return [scope.getByRole("textbox").or(scope.getByRole("searchbox"))];
    const own = "xpath=following-sibling::*[1][self::input or self::textarea]";
    const labelled = (exact) => scope.getByText(field, { exact }).locator(own);
    return [fields(field, true).or(labelled(true)), fields(field, false).or(labelled(false))];
  };

/** Draws the element sideways as a finger does, far enough for the action behind a row (`ui/rows/swipe.ts`), and lets go. */
async function swipe(page, target, direction) {
  await target.scrollIntoViewIfNeeded({ timeout: STEP_TIMEOUT });
  const { x, y, width, height } = await target.boundingBox();
  const from = { x: x + width / 2, y: y + height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + direction * SWIPE, from.y, { steps: 12 });
  await page.mouse.up();
}

/**
 * Rolls the pages in sight (`ui/primitives/Pager.tsx`) one on and presses the element in the same moment, before they have come
 * to rest: two steps of their own would leave them the time to.
 */
const rollThenPress = (target) =>
  target.evaluate(async (element) => {
    const { document, getComputedStyle } = globalThis;
    const pages = [...document.querySelectorAll("*")].find(
      (one) =>
        getComputedStyle(one).scrollSnapType.startsWith("x") &&
        one.scrollWidth > one.clientWidth &&
        one.checkVisibility(),
    );
    if (!pages) throw new Error("no pages to roll");
    await new Promise((done) => {
      // The app's own listener on the pages comes first.
      pages.addEventListener("scroll", () => done(element.click()), { once: true });
      pages.scrollBy({ left: pages.clientWidth, behavior: "instant" });
    });
  });

/** `tap "Label"`, with the step's --role or --field, for the failure line. */
const describe = ({ kind, value, role, field, files }) =>
  `${kind}${value === "" ? "" : ` "${value}"`}${role ? ` (role ${role})` : ""}${field !== undefined ? ` (field "${field}")` : ""}${files ? ` (files ${files})` : ""}`;

/** The first line of Playwright's error, plus the line of its call log that says why an element could not be acted on. */
// eslint-disable-next-line no-control-regex -- Playwright colours its call log.
const ANSI_ESCAPE = /\x1b\[[0-9;]*m/g;

const reason = (error) => {
  const lines = String(error.message).replace(ANSI_ESCAPE, "").split("\n");
  const why = lines.find((line) => /intercepts pointer events|is not visible|is not enabled|is not stable/.test(line));
  return why ? `${lines[0]} (${why.trim()})` : lines[0];
};

/**
 * Runs the steps on a page in order; a failed step is logged and the next one runs. `shot(suffix)` writes a `….<NAME>.*` set,
 * `sizeOf(value)` gives a --resize value's size, `base` is the folder --files paths are read from (default the working
 * directory), `log` takes the failure lines and `info` the --shot lines and a press's fallback line (`web-tap.mjs`; by default the
 * console's error and output streams). Resolves to true when every step found its target.
 */
export async function runSteps(
  page,
  steps,
  { label, shot, sizeOf, base = process.cwd(), log = console.error, info = console.log },
) {
  /** When the last --pull went out: the shots after it say how long after. */
  let pulledAt = null;
  const perform = async ({ kind, value, ...step }) => {
    if (kind === "wait") return page.waitForTimeout(Number(value));
    if (kind === "clock") return page.clock.fastForward(Number(value));
    // A check changes nothing, so nothing settles after it.
    if (CHECK_KINDS.includes(kind)) return runCheck(page, { kind, value }, { timeout: STEP_TIMEOUT, dialogs: DIALOGS });
    if (kind === "shot") {
      info(
        `  shot ${value}${pulledAt === null ? "" : ` ${((Date.now() - pulledAt) / 1000).toFixed(1)} s after the pull`}`,
      );
      return shot(value);
    }
    if (kind === "pull") {
      if (!(await page.evaluate(() => globalThis.__saPull?.() ?? false)))
        throw new Error("no visible page can be pulled to refresh");
      pulledAt = Date.now();
    } else if (kind === "back") {
      await back(page, { dialogs: DIALOGS });
    } else if (kind === "link") {
      await link(page, value);
    } else if (kind === "tap" || kind === "tap-exact" || kind === "long-press") {
      const target = await find(page, pressable({ kind, value, ...step }));
      const files = step.files ? step.files.split(",").map((path) => resolve(base, path)) : null;
      // react-native-web's Pressable fires onLongPress after 500 ms held, and then drops the click.
      const hold = kind === "long-press" ? 800 : 0;
      await press(page, target, {
        hold,
        files,
        timeout: STEP_TIMEOUT,
        info: (line) => info(`  ${label}: ${describe({ kind, value, ...step })}: ${line}`),
      });
    } else if (kind === "swipe-left" || kind === "swipe-right") {
      await swipe(page, await find(page, pressable({ kind, value, ...step })), kind === "swipe-left" ? -1 : 1);
    } else if (kind === "roll-then-tap") {
      await rollThenPress(await find(page, pressable({ kind, value, ...step })));
    } else if (kind === "type") {
      const field = await find(page, fillable(step));
      // `fill` reaches a field that something invisible covers; a student's click doesn't.
      await field.click({ trial: true, timeout: STEP_TIMEOUT });
      // A date field (`DateTimeRow.web.tsx`) takes only `YYYY-MM-DD`; a step gives the day as the student reads it.
      const day = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
      const date = day && (await field.evaluate((node) => node.type === "date"));
      await field.fill(date ? `${day[3]}-${day[2].padStart(2, "0")}-${day[1].padStart(2, "0")}` : value, {
        timeout: STEP_TIMEOUT,
      });
    } else if (kind === "key") {
      await page.keyboard.press(value);
    } else if (kind === "resize") {
      await page.setViewportSize(sizeOf(value));
    } else {
      const { width, height } = page.viewportSize();
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(0, Number(value));
    }
    // Long enough for a navigation or a list to settle; the app signals ready only after the launch.
    await page.waitForTimeout(800);
  };
  let ok = true;
  for (const step of steps) {
    try {
      await perform(step);
    } catch (error) {
      ok = false;
      log(`  ${label}: ${describe(step)} failed: ${reason(error)}`);
    }
  }
  return ok;
}
