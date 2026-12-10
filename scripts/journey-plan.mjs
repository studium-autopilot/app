/**
 * The journey suite's rules for one journey of the manifest (`journeys.mjs`): its arguments read as web-shot reads them
 * (`web-args.mjs`, `web-options.mjs`) into the page settings and steps the runner (`web-journeys.mjs`) drives, and which journeys
 * `--only` picks. Pure; tests: `journey-plan.test.mjs`.
 */
import { parseArgs, stepError } from "./web-args.mjs";
import { PAGE_FLAGS, PAGE_OPTIONS, pageSettings } from "./web-options.mjs";
import { sizeOf } from "./web-page.mjs";

const ID = /^[a-z][a-z0-9-]*$/;

/**
 * A journey as `{ settings, steps }` for the runner, or `{ error }`: its id is lower case with dashes, it covers at least one
 * sub-feature, its arguments are web-shot's page options and steps (no --build, --fit, --name, --out, --url: the runner owns
 * those), with both --date and --time (the demo's dates and the hour-dependent lines hang on them; without --date the run would
 * take the real day), and at least one check.
 */
export function planJourney(journey) {
  const said = `journey ${journey.id ?? "(no id)"}`;
  if (typeof journey.id !== "string" || !ID.test(journey.id)) return { error: `${said}: id must be lower case letters, digits and dashes` };
  if (typeof journey.area !== "string" || !ID.test(journey.area)) return { error: `${said}: area must name a feature file (heute for heute.md)` };
  if (!Array.isArray(journey.covers) || journey.covers.length === 0) return { error: `${said}: covers names no sub-feature` };
  if (!Array.isArray(journey.args) || journey.args.some((arg) => typeof arg !== "string")) return { error: `${said}: args must be a list of strings` };
  const parsed = parseArgs(journey.args, { options: { ...PAGE_OPTIONS }, flags: { ...PAGE_FLAGS } });
  if (parsed.error) return { error: `${said}: ${parsed.error}` };
  const { options, flags, steps } = parsed;
  if (options.date === null || options.time === null) return { error: `${said}: give both --date and --time` };
  const settings = pageSettings(options, flags);
  if (settings.error) return { error: `${said}: ${settings.error}` };
  for (const step of steps) {
    const error = stepError(step, { hasTime: true, sizeOf });
    if (error) return { error: `${said}: ${error}` };
  }
  if (!steps.some((step) => step.kind.startsWith("expect"))) return { error: `${said}: asserts nothing (no --expect…)` };
  return { settings, steps };
}

/** The ids that appear more than once. */
export const duplicateIds = (journeys) => journeys.map((j) => j.id).filter((id, i, ids) => ids.indexOf(id) !== i);

/**
 * The journeys `--only` picks: each value an id or an area, the journeys in manifest order; `{ error }` naming a value that is
 * neither. Without values, all.
 */
export function selectJourneys(journeys, only) {
  if (only.length === 0) return { journeys };
  const unknown = only.filter((value) => !journeys.some((j) => j.id === value || j.area === value));
  if (unknown.length > 0) return { error: `--only: no journey or area ${unknown.join(", ")}` };
  return { journeys: journeys.filter((j) => only.includes(j.id) || only.includes(j.area)) };
}

/**
 * What doesn't hold between the manifest and the verification map: `areas` maps each area of the map's feature table to the
 * sub-feature ids of its file. Every journey's area is one of them and every id it covers is in that area's file; every area has
 * a journey or a reason in `uncovered` (and a reason only for an area that has none and that the table lists).
 */
export function coverageProblems(journeys, uncovered, areas) {
  const problems = [];
  for (const journey of journeys) {
    const ids = areas.get(journey.area);
    if (!ids) {
      problems.push(`journey ${journey.id}: area ${journey.area} is not in the feature table of features/README.md`);
      continue;
    }
    for (const id of journey.covers ?? []) if (!ids.has(id)) problems.push(`journey ${journey.id}: covers ${id}, which features/${journey.area}.md doesn't name`);
  }
  for (const area of areas.keys()) {
    const has = journeys.some((j) => j.area === area);
    if (!has && !uncovered[area]) problems.push(`area ${area}: no journey covers it and journeys.mjs gives no reason (UNCOVERED)`);
  }
  for (const area of Object.keys(uncovered)) {
    if (!areas.has(area)) problems.push(`UNCOVERED ${area}: not an area of the feature table`);
    else if (journeys.some((j) => j.area === area)) problems.push(`UNCOVERED ${area}: it has a journey; drop the reason`);
  }
  return problems;
}
