/**
 * The text-fit sweep of `web-shot.mjs --fit`: per viewport and text size one page (the size is read at launch), then the window
 * set to each width in turn, the layout left to settle and every visible text probed (`fit-probe.mjs`). The window keeps the
 * viewport's height. Timing: scripts/README.md › Web harness (Text fit); defaults: below.
 */
import { PROBE_SOURCE, settleLayout } from "./fit-probe.mjs";
import { createFindings, findingKey } from "./fit-report.mjs";

/** Widths per viewport, in points: the devices and windows of that kind (every iPhone; iPads upright, across, in a narrow window). */
export const FIT_WIDTHS = {
  iphone: "320-440:1",
  "iphone-landscape": "568-956:4",
  "ipad-narrow": "320-700:4",
  "ipad-portrait": "744-1032:4",
  ipad: "1024-1376:4",
};
/**
 * `--demo`: the demo's data, `normal`, the worst case with one of its first names, the edge case or `large`, the real-size one
 * (`demoVariantOf` in packages/demo; `fit-sweep.test.mjs` holds the two lists together).
 */
export const DEMOS = ["normal", "worst", "worst-long", "worst-two", "worst-hyphen", "worst-arabic", "worst-hebrew", "edge", "large"];
/** Text sizes: the default, the largest normal size, an accessibility size, the largest (AX5). */
export const FIT_SCALES = "1,1.35,2,3.12";
/** How long one layout may take to settle after a resize. */
const SETTLE_LIMIT = 2000;
/** How long a failure the baseline doesn't know waits for its second probe. */
const CONFIRM_MS = 300;

/** `320-440:2` or `320,375,393` (or both, comma-separated): the widths, or null when malformed. */
export function parseWidths(spec) {
  const widths = [];
  for (const part of spec.split(",")) {
    const match = /^(\d{3,4})(?:-(\d{3,4})(?::(\d{1,3}))?)?$/.exec(part.trim());
    if (!match) return null;
    const [from, to, step] = [Number(match[1]), Number(match[2] ?? match[1]), Number(match[3] ?? 1)];
    if (to < from || step < 1 || from < 200 || to > 2000) return null;
    for (let width = from; width <= to; width += step) widths.push(width);
    if (widths.at(-1) !== to) widths.push(to);
  }
  return [...new Set(widths)].sort((a, b) => a - b);
}

/** `1,1.35,2,3.12`: the text sizes, or null when malformed or outside what --text-scale takes. */
export function parseScales(spec) {
  const scales = spec.split(",").map((part) => Number(part.trim()));
  return scales.every((scale) => scale >= 0.8 && scale <= 3.2) ? scales : null;
}

/** The step of a sweep's widths, for writing them back as ranges: their most common gap (1 for a single width). */
export function widthStep(widths) {
  const gaps = new Map();
  widths.slice(1).forEach((width, i) => gaps.set(width - widths[i], (gaps.get(width - widths[i]) ?? 0) + 1));
  return [...gaps].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 1;
}

/**
 * Sweeps one viewport: `open(scale)` loads the screen at that text size and runs the steps (resolving to `{ page, close }`, or
 * null when it never got ready). The text sizes run side by side, a page each: a layout waits on the page's own frames, which
 * Chromium draws in a process per page. A failure `known(key, width)` doesn't know at that width (`knownAt`, the baseline)
 * counts only when a second probe after `CONFIRM_MS` finds it again: a layout caught between two passes of the app's own
 * measuring can show a failure once, at one width, that no later layout has.
 * Resolves to the findings and the number of layouts probed.
 */
export async function sweepViewport({ open, widths, scales, known = () => false, log }) {
  const findings = createFindings();
  let layouts = 0;
  const probe = async (page) => {
    await page.evaluate(settleLayout, SETTLE_LIMIT);
    return page.evaluate(PROBE_SOURCE);
  };
  await Promise.all(scales.map(async (scale) => {
    const began = Date.now();
    const screen = await open(scale);
    if (!screen) return;
    const { height } = screen.page.viewportSize();
    const keyOf = (failure) => findingKey({ scale, ...failure });
    for (const width of widths) {
      await screen.page.setViewportSize({ width, height });
      const failures = await probe(screen.page);
      const isKnown = (failure) => known(keyOf(failure), width);
      let again = new Set();
      if (!failures.every(isKnown)) {
        await screen.page.waitForTimeout(CONFIRM_MS);
        again = new Set((await probe(screen.page)).map(keyOf));
      }
      findings.add(scale, width, failures.filter((failure) => isKnown(failure) || again.has(keyOf(failure))));
      layouts += 1;
    }
    await screen.close();
    log(`  ×${scale}: ${widths.length} widths in ${((Date.now() - began) / 1000).toFixed(1)} s`);
  }));
  return { entries: findings.entries(), layouts };
}
