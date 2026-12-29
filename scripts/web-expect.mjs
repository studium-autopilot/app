/**
 * The checks of `web-shot.mjs`: --expect and --expect-not on the page's text, --expect-aria and --expect-aria-not on its
 * accessibility tree, --expect-in-view on what stands whole on the screen. Each runs in step order and waits up to the steps' 10 s for its condition; a failed one is logged like a
 * failed tap and the next step runs.
 */

/** The checks, as `--<kind> <text>`. */
export const CHECK_KINDS = ["expect", "expect-not", "expect-aria", "expect-aria-not", "expect-in-view"];

/**
 * The text as a reader sees it, as `.txt` is grepped (the verification map's README › Driving conventions): soft hyphens
 * (U+00AD) and word joiners (U+2060) removed, no-break spaces (U+00A0) as spaces; then every run of white space (a line break
 * between two elements too) as one space, so a needle written with spaces matches a text the page draws over two lines.
 */
export const normalise = (text) =>
  String(text)
    .replace(/[\u00ad\u2060]/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** What a check looks at, for its failure line. */
const LOOKED_AT = {
  text: "the page's visible text and accessible names, with `.txt`'s `# …` lines (what `.txt` and `.aria.txt`'s names hold, normalised)",
  aria: "the accessibility tree (what `.aria.txt` holds, normalised)",
  view: "the names and texts that stand whole on the screen (compared whole, normalised)",
};

/**
 * A check from its kind and needle: what it reads (`text`, `aria` or `view`), whether the needle must be there or gone, and the needle
 * normalised as the page's text is. Null for an empty needle, which every page holds.
 */
export function checkOf(kind, value) {
  if (!CHECK_KINDS.includes(kind)) return null;
  const needle = normalise(value);
  if (needle === "") return null;
  const source = kind === "expect-in-view" ? "view" : kind.startsWith("expect-aria") ? "aria" : "text";
  return { source, present: !kind.endsWith("-not"), needle };
}

/**
 * The accessible names in an accessibility snapshot (`- button "Rückgängig" [disabled]` gives `Rückgängig`): what an icon
 * button shows a student, who sees its symbol, while the page's text has nothing of it.
 */
export function namesOf(aria) {
  const names = [];
  for (const match of String(aria).matchAll(/^\s*- '?[a-z]+ "((?:[^"\\]|\\.)*)"/gm))
    names.push(match[1].replace(/\\(.)/g, "$1"));
  return names;
}

/** Whether a check holds on the texts it read (each on its own): case-sensitive, a part of one of them; in view, all of one. */
export const holds = (check, texts) =>
  [texts].flat().some((text) => {
    const read = normalise(text);
    return check.source === "view" ? read === check.needle : read.includes(check.needle);
  }) === check.present;

/** Whether `box` lies whole inside every one of `frames` (the window and what clips it), give or take a point. */
export const wholeIn = (box, frames) =>
  box.right > box.left &&
  box.bottom > box.top &&
  frames.every(
    (frame) =>
      box.left >= frame.left - 1 &&
      box.right <= frame.right + 1 &&
      box.top >= frame.top - 1 &&
      box.bottom <= frame.bottom + 1,
  );

/**
 * The names and texts on the screen, each with its box and the boxes that clip it: the window, and every container that scrolls
 * or hides what overflows. A page beside the one in sight, or a line under a clipped edge, is in the text and the tree all the same.
 */
async function inView(page) {
  const found = await page.evaluate(() => {
    const { document, getComputedStyle, innerWidth, innerHeight } = globalThis;
    const boxOf = (element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { left, right, top, bottom };
    };
    const out = [];
    for (const element of document.body.querySelectorAll("*")) {
      const text = element.getAttribute("aria-label") ?? (element.childElementCount ? null : element.textContent);
      if (!text?.trim() || !element.getClientRects().length) continue;
      const frames = [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight }];
      for (let up = element.parentElement; up; up = up.parentElement)
        if (getComputedStyle(up).overflow !== "visible") frames.push(boxOf(up));
      out.push({ text, box: boxOf(element), frames });
    }
    return out;
  });
  return found.filter(({ box, frames }) => wholeIn(box, frames)).map(({ text }) => text);
}

/** The failure line's reason: what was missing or still there, where, how long it was waited for. */
export function failure(check, seconds, { length, dialog }) {
  const what = check.present ? "not found in" : "still in";
  const where = `${LOOKED_AT[check.source]}, ${length} characters${dialog ? `, a dialog open: "${dialog}"` : ""}`;
  return `"${check.needle}" ${what} ${where} after ${seconds} s`;
}

/**
 * Reads what a check looks at, in the page: the body's text, every accessible name and each line the app handed to the system
 * as `.txt` writes it (`# opened: <url>`, `# opened document: <name>`, `# shared: <names>`, `# copied: <text>`), with `.txt`'s
 * first line, how far each container is scrolled (`# scrollTop: 0` on a page at its top); or the accessibility snapshot.
 */
async function read(page, source) {
  if (source === "view") return inView(page);
  const aria = await page.locator("body").ariaSnapshot();
  if (source === "aria") return [aria];
  const [text, handed, offsets] = await page.evaluate(() => [
    globalThis.document.body.innerText,
    globalThis.__saHarnessLog ?? [],
    [...globalThis.document.querySelectorAll("*")].map((element) => element.scrollTop).filter((top) => top > 0),
  ]);
  return [text, ...namesOf(aria), `# scrollTop: ${offsets.join(",") || 0}`, ...handed.map((line) => `# ${line}`)];
}

/** The topmost open dialog's name or first line, for the failure line; null without one. */
const openDialog = (page, selector) =>
  page.evaluate((dialogs) => {
    const open = [...globalThis.document.querySelectorAll(dialogs)].filter(
      (element) => element.getClientRects().length > 0,
    );
    const top = open.at(-1);
    if (!top) return null;
    return (top.getAttribute("aria-label") || top.innerText.split("\n").find((line) => line.trim()) || "")
      .trim()
      .slice(0, 60);
  }, selector);

/**
 * Runs one check: reads the page every 200 ms until it holds or `timeout` ms passed. Throws with the reason when it never held.
 * The text is the whole page's (an open dialog's text is part of it), as `.txt` holds it: what is drawn, without the screens
 * hidden underneath; with it the accessible names of what is shown.
 */
export async function runCheck(page, { kind, value }, { timeout, dialogs }) {
  const check = checkOf(kind, value);
  if (!check) throw new Error(`--${kind} needs a text`);
  const deadline = Date.now() + timeout;
  for (;;) {
    const texts = await read(page, check.source);
    if (holds(check, texts)) return;
    if (Date.now() > deadline) {
      const dialog = await openDialog(page, dialogs);
      throw new Error(failure(check, timeout / 1000, { length: normalise(texts.join(" ")).length, dialog }));
    }
    await page.waitForTimeout(200);
  }
}
