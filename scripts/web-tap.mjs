/**
 * How web-shot's --tap, --tap-exact and --long-press press the element `web-steps.mjs` found: Playwright's click, which waits
 * until nothing lies over the element; when something still does after the step's 10 s, a press at the middle of the element's
 * own box, as a finger would (the month's "+n" lies in a view that lets touches through to its day, `ui/charts/MonthGrid.tsx`). Only
 * for an element that lets touches through (`pointer-events: none`): a finger on one that takes them itself, such as a button
 * under a dialog, presses what lies over it, so that stays a failure. And only when what Playwright saw lies under the element,
 * not over it: were the element to take touches, it would be the topmost thing at its middle (the "+n" over its day yes, a label
 * under a dialog or a fixed bar no, as `pointer-events: none` is inherited by every text in such a view). Never anywhere else:
 * no element found is still a failure, and so is one without a box. With --files the press must open a file chooser, which gets
 * those files. Tests: `web-tap.test.mjs`.
 */

/** Playwright's call log line naming what lies over the element. */
const COVERED = / intercepts pointer events/;

/**
 * What lies over the element when that is why a click failed: its tag and accessible label (`button "Do 29., 4 Termine"`) from
 * the element Playwright names (`<button … aria-label="…">…</button> from <div …> subtree intercepts pointer events`), the tag
 * alone without a label. Null when the click failed for another reason (not visible, not enabled, not stable, detached).
 */
// eslint-disable-next-line no-control-regex -- Playwright colours its call log.
const ANSI_ESCAPE = /\x1b\[[0-9;]*m/g;

export function coveredBy(error) {
  const lines = String(error?.message ?? error)
    .replace(ANSI_ESCAPE, "")
    .split("\n");
  const line = lines.find((each) => COVERED.test(each));
  if (!line) return null;
  const element = /<([a-z][\w-]*)([^>]*)>/i.exec(line);
  if (!element) return "an element";
  const label = /aria-label="([^"]*)"/.exec(element[2]);
  return label ? `${element[1]} "${label[1]}"` : element[1];
}

/** The middle of a box (Playwright's `boundingBox()`), or null for no box or one without area. */
export const centreOf = (box) =>
  box && box.width > 0 && box.height > 0 ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;

/**
 * Runs in the page: whether `element` would be the topmost thing at `point` (or hold it) if it took touches, so whether what
 * lies over its middle is only what it lets touches through to. Its own inline `pointer-events` is set for the hit test and put
 * back; `important`, as react-native-web marks a view's `none` so.
 */
export function topmostIfItTookTouches(element, { x, y }) {
  const { style } = element;
  const before = [style.getPropertyValue("pointer-events"), style.getPropertyPriority("pointer-events")];
  style.setProperty("pointer-events", "auto", "important");
  try {
    const hit = element.ownerDocument.elementFromPoint(x, y);
    return hit !== null && element.contains(hit);
  } finally {
    if (before[0]) style.setProperty("pointer-events", before[0], before[1]);
    else style.removeProperty("pointer-events");
  }
}

/**
 * Presses `target` (a Playwright locator of one element on `page`), held `hold` ms for a long press; `timeout` ms for each wait.
 * `files` (absolute paths, or none): the press opens a file chooser within 2 × `timeout` ms of landing, and they are chosen in
 * it. `info` takes the line that says the press went to the middle of the box. Throws Playwright's error when the element can't be pressed otherwise (also when it
 * is covered but takes touches itself, or something lies over it), and when `files` were given and no chooser opened in time.
 */
export async function press(page, target, { hold = 0, files = null, timeout, info }) {
  // Listening from before the press, as the chooser may open while the click still runs; the 2 × timeout to wait count from the
  // press itself, however long the press took to land (the fallback after a covered click took up to `timeout` of them).
  const chooser = files ? listenForChooser(page) : null;
  try {
    await pressTarget(page, target, { hold, timeout, info });
    if (!chooser) return;
    const opened = await chooser.within(2 * timeout);
    if (!opened) throw new Error(`no file chooser opened within ${(2 * timeout) / 1000} s of the press`);
    await opened.setFiles(files);
  } finally {
    chooser?.stop();
  }
}

/** The first file chooser the page opens from now on; `within(ms)` waits that long for it (null when none), `stop` stops listening. */
function listenForChooser(page) {
  let opened = null;
  let wake = () => undefined;
  const onChooser = (chooser) => {
    opened ??= chooser;
    wake();
  };
  page.on("filechooser", onChooser);
  return {
    async within(ms) {
      if (!opened) {
        let timer;
        await new Promise((done) => {
          wake = done;
          timer = setTimeout(done, ms);
        });
        clearTimeout(timer);
      }
      return opened;
    },
    stop: () => page.off("filechooser", onChooser),
  };
}

/** Playwright's click, or the press at the middle of the element's own box (the header says when). */
async function pressTarget(page, target, { hold, timeout, info }) {
  const delay = hold > 0 ? { delay: hold } : {};
  try {
    await target.click({ timeout, ...delay });
  } catch (error) {
    const cover = coveredBy(error);
    if (cover === null) throw error;
    // Runs in the page; the element's own window, as the lint knows only Node's globals here.
    const letsTouchesThrough = (element) =>
      element.ownerDocument.defaultView.getComputedStyle(element).pointerEvents === "none";
    if (!(await target.evaluate(letsTouchesThrough))) throw error;
    await target.scrollIntoViewIfNeeded({ timeout });
    const point = centreOf(await target.boundingBox());
    if (!point) throw error;
    if (!(await target.evaluate(topmostIfItTookTouches, point))) throw error;
    info(`${cover} lies over it: pressed the middle of its own box, as a finger would`);
    await page.mouse.click(point.x, point.y, delay);
  }
}
