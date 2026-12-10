/**
 * The text-fit sweep's findings (`web-shot.mjs --fit`): deduplicated over widths, compared with the committed known failures
 * (`scripts/fit-baseline.json`), written as `fit.txt`. A finding is one text at one text size of one screen (a group, `fitGroup`),
 * with the widths it fails at; the baseline knows it with those widths as ranges, and a run that finds
 * it more than one sweep step outside them (`WIDTH_SLACK` at least: its edges move by a point whenever anything else on the
 * screen does) counts it as new: a known text cut at 320 pt that now breaks at 393 pt is the regression the check exists for.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/** The longest text a line repeats; the rest is "…". */
const TEXT_LIMIT = 110;
/** How many points past its known widths a known failure may reach and stay known, when the sweep's step is smaller. */
const WIDTH_SLACK = 4;

/**
 * A finding as the baseline keeps it: text size, kind, text, and for a broken word the word. A cut or overflowing text is one
 * finding whichever of its words is hidden first, which changes with the width. A time of day reads `HH:MM`: the clock runs on
 * from 14:00, so "Aktualisiert 14:00" says whichever minute the refresh landed in.
 */
export const findingKey = ({ scale, kind, text, word }) =>
  `×${scale} ${kind}: ${text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT)}…` : text}${kind === "broken" ? ` » ${word}` : ""}`.replace(
    /\b\d{1,2}:\d{2}\b/g,
    "HH:MM",
  );

/** A finding's line in `fit.txt`: its key, then where the word broke, or which word was hidden, at the narrowest width. */
const findingLine = (entry) => `${entry.key}${entry.kind === "broken" ? ` (${entry.marked})` : ` » ${entry.word}`}`;

/** Sorted widths as runs of one step: `320-334,340`. */
export function widthRanges(widths, step = 1) {
  const sorted = [...new Set(widths)].sort((a, b) => a - b);
  const runs = [];
  for (const width of sorted) {
    const last = runs.at(-1);
    if (last && width - last[1] <= step) last[1] = width;
    else runs.push([width, width]);
  }
  return runs.map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`)).join(",");
}

/**
 * A group's name, its key in the baseline: the screen a sweep looked at (route, demo, viewport, day and time, steps). The first
 * start (`no-demo`, whatever `--demo` says) and the Windows app's screens (`desktop`) are other screens than the demo's at the
 * same route: groups of their own, so their sweep neither reads nor overwrites the demo's entry.
 */
export const fitGroup = ({ route, demo, noDemo, desktop, viewport, date, time, steps }) =>
  `${route} ${noDemo ? "no-demo" : demo}${desktop ? " desktop" : ""} ${viewport} ${date} ${time}` +
  steps.map(({ kind, value }) => ` ${kind} ${value}`).join("");

/** Collects the probe's findings of one group: one entry per key, with every width it failed at. */
export function createFindings() {
  const byKey = new Map();
  return {
    add(scale, width, failures) {
      for (const failure of failures) {
        const key = findingKey({ scale, ...failure });
        if (!byKey.has(key)) byKey.set(key, { key, scale, ...failure, widths: [] });
        byKey.get(key).widths.push(width);
      }
    },
    entries: () => [...byKey.values()],
  };
}

export function readBaseline(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
}

/**
 * Whether a baseline group (`{ sweep, failures: { key: "320-334,340" } }`) knows a failure at a width: its key is listed and
 * the width lies within one sweep `step` (at least `WIDTH_SLACK` points) of one of its ranges.
 */
export function knownAt(known, step) {
  const slack = Math.max(step, WIDTH_SLACK);
  const ranges = new Map(
    Object.entries(known?.failures ?? {}).map(([key, spec]) => [key, spec.split(",").map((run) => run.split("-").map(Number))]),
  );
  return (key, width) => ranges.get(key)?.some(([from, to = from]) => width >= from - slack && width <= to + slack) ?? false;
}

/**
 * The run's findings against the baseline's entry for their group: new ones (a text it doesn't list, or one failing at a width
 * outside its known ranges, `knownAt`), known ones, and the known ones that no longer fail. Those count only when the run swept
 * what the baseline did (`sweep`): a narrower sweep can't say an entry is gone.
 */
export function compare(entries, known, sweep, step) {
  const isKnown = knownAt(known, step);
  const listed = Object.keys(known?.failures ?? {});
  const seen = new Set(entries.map((entry) => entry.key));
  const fresh = entries.filter((entry) => !entry.widths.every((width) => isKnown(entry.key, width)));
  return {
    fresh,
    kept: entries.filter((entry) => !fresh.includes(entry)),
    gone: known && known.sweep === sweep ? listed.filter((key) => !seen.has(key)) : [],
    unseen: known && known.sweep !== sweep ? listed.filter((key) => !seen.has(key)).length : 0,
    ranges: known?.failures ?? {},
  };
}

/**
 * The baseline with these groups' entries replaced by what the run found, each with its widths as ranges; the other groups
 * stay. Keys sorted, one per line. Refuses, writing nothing, when the baseline holds a group with another sweep: a narrower one
 * would drop every failure it didn't reach. Returns the groups refused.
 */
export function writeBaseline(path, baseline, groups) {
  const refused = groups.filter(({ group, sweep }) => baseline[group] && baseline[group].sweep !== sweep).map(({ group }) => group);
  if (refused.length > 0) return refused;
  const next = { ...baseline };
  for (const { group, sweep, step, entries } of groups) {
    const byKey = new Map(entries.map((entry) => [entry.key, entry]));
    const failures = [...byKey.keys()].sort().map((key) => [key, widthRanges(byKey.get(key).widths, step)]);
    next[group] = { sweep, failures: Object.fromEntries(failures) };
  }
  const sorted = Object.fromEntries(Object.keys(next).sort().map((group) => [group, next[group]]));
  writeFileSync(path, `${JSON.stringify(sorted, null, 1)}\n`);
  return [];
}

const order = (a, b) => a.scale - b.scale || a.kind.localeCompare(b.kind) || a.text.localeCompare(b.text) || a.word.localeCompare(b.word);

/**
 * `fit.txt`: per group a head line, then one line per finding (`new` or `known`, widths, text size, kind, text » word) and one per
 * baseline entry that no longer fails (`gone`); the summary last. Returns the text, the counts, and the `new` and `gone` lines
 * each with its group, for the console.
 */
export function fitReport(groups, { seconds, layouts }) {
  const lines = [];
  const alerts = [];
  const total = { fresh: 0, kept: 0, gone: 0, cut: 0, broken: 0, overflow: 0 };
  for (const { group, sweep, step, entries, verdict } of groups) {
    lines.push(`# ${group} — ${sweep}${verdict.unseen ? ` (the baseline swept otherwise: ${verdict.unseen} of its entries not seen)` : ""}`);
    const status = new Map([...verdict.fresh.map((entry) => [entry, "new"]), ...verdict.kept.map((entry) => [entry, "known"])]);
    for (const entry of [...entries].sort(order)) {
      const was = status.get(entry) === "new" && verdict.ranges[entry.key] ? ` (known at ${verdict.ranges[entry.key]})` : "";
      lines.push(`${status.get(entry).padEnd(5)} w ${widthRanges(entry.widths, step)} ${findingLine(entry)}${was}`);
      if (status.get(entry) === "new") alerts.push(`${group}: ${lines.at(-1)}`);
      total[entry.kind] += 1;
    }
    for (const key of verdict.gone) lines.push(`gone  ${key}`);
    alerts.push(...verdict.gone.map((key) => `${group}: gone  ${key}`));
    total.fresh += verdict.fresh.length;
    total.kept += verdict.kept.length;
    total.gone += verdict.gone.length;
  }
  const summary =
    `fit: ${total.fresh + total.kept} failures (${total.fresh} new, ${total.kept} known), ${total.gone} known no longer fail; ` +
    `${total.cut} cut, ${total.broken} broken, ${total.overflow} overflow; ${layouts} layouts in ${seconds.toFixed(0)} s`;
  lines.push(summary);
  return { text: `${lines.join("\n")}\n`, summary, total, alerts };
}
