/**
 * The journey manifests' argument builders (`journeys.mjs`, `journeys-edge.mjs`, `journeys-done.mjs`): web-shot's options and
 * steps as an array, as its command line reads them.
 */

/** Monday of lecture week 6 in the winter semester 2026/27, at a time of day: the demo's reference day. */
export const monday = (time) => ["--date", "2026-11-16", "--time", time];
export const IPHONE = ["--viewport", "iphone"];
export const expect = (...texts) => texts.flatMap((text) => ["--expect", text]);
export const aria = (...lines) => lines.flatMap((line) => ["--expect-aria", line]);
export const inView = (...texts) => texts.flatMap((text) => ["--expect-in-view", text]);
export const tap = (...labels) => labels.flatMap((label) => ["--tap", label]);
/**
 * Weiter, `times` times, by its exact name: `--tap` takes the first visible match, and a row of the programme step holds the
 * word too ("B.A. Soziale Arbeit und Weiterbildung").
 */
export const next = (times = 1) => Array.from({ length: times }, () => ["--tap-exact", "Weiter"]).flat();
/** The programme step's answer, found by its search: nothing is preselected, and Weiter waits for it. */
export const ecoba = [
  "--field",
  "Studiengang suchen",
  "--type",
  "ecoba",
  "--tap-exact",
  "B.Sc. Economics and Business Administration",
];
export const MENU = ["--tap", "Seiten und Einstellungen"];
/** A tab of a switch by its exact name ("Monat" is a word of other rows too). */
export const tab = (name) => ["--role", "tab", "--tap-exact", name];
/** A phone's Termine with the optional dates too: the choice stands behind the filter in its head. */
export const showAll = tap("Zeigt nur Pflicht", "Alles, auch");
