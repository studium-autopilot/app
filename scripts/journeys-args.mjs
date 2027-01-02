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
 * The programme picked by its name in the first start's list or in Einstellungen, found by the search: `--tap` takes the first
 * visible match, and a row may hold the word of another.
 */
export const programme = (query, name) => ["--field", "Studiengang suchen", "--type", query, "--tap-exact", name];
export const ecoba = programme("ecoba", "B.Sc. Economics and Business Administration");
/** From the first words to the list: the harness has no network, and the first start then offers the way by hand. */
export const toList = tap("Mit der Uni verbinden", "Studiengang selbst wählen");
/** The first start by hand, without the Uni-Login, up to Heute: a first semester of `picked`, whose Variante is asked only where it matters. */
export const byHand = (picked = ecoba, variante = null) => [
  ...toList,
  ...picked,
  ...tap("1. Semester"),
  ...(variante ? ["--tap-exact", variante] : []),
  "--tap-exact",
  "Weiter",
];
export const MENU = ["--tap", "Seiten und Einstellungen"];
/** A tab of a switch by its exact name ("Monat" is a word of other rows too). */
export const tab = (name) => ["--role", "tab", "--tap-exact", name];
/** A phone's Termine with the optional dates too: the choice stands behind the filter in its head. */
export const showAll = tap("Zeigt nur Pflicht", "Alles, auch");
