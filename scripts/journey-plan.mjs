/**
 * The journey suite's rules for one journey of the manifest (`journeys.mjs`): its arguments read as web-shot reads them
 * (`web-args.mjs`, `web-options.mjs`) into the page settings and steps the runner (`web-journeys.mjs`) drives, CLI options for
 * the runner, and which journeys `--only` or `--smoke` picks.
 */
import { parseArgs, stepError } from "./web-args.mjs";
import { EXPORT_LIMIT, parseLimit } from "./web-export.mjs";
import { PAGE_FLAGS, PAGE_OPTIONS, pageSettings } from "./web-options.mjs";
import { sizeOf } from "./web-page.mjs";

const ID = /^[a-z][a-z0-9-]*$/;

/**
 * A journey as `{ settings, steps }` for the runner, or `{ error }`: its id is lower case with dashes, it covers at least one
 * sub-feature, its arguments are web-shot's page options and steps (no --build, --name, --out, --url: the runner owns
 * those), with both --date and --time (the demo's dates and the hour-dependent lines hang on them; without --date the run would
 * take the real day), and at least one check.
 */
export function planJourney(journey) {
  const said = `journey ${journey.id ?? "(no id)"}`;
  if (typeof journey.id !== "string" || !ID.test(journey.id))
    return { error: `${said}: id must be lower case letters, digits and dashes` };
  if (typeof journey.area !== "string" || !ID.test(journey.area))
    return { error: `${said}: area must be lower case letters, digits and dashes (e.g. heute)` };
  if (!Array.isArray(journey.covers) || journey.covers.length === 0)
    return { error: `${said}: covers names no sub-feature` };
  if (!Array.isArray(journey.args) || journey.args.some((arg) => typeof arg !== "string"))
    return { error: `${said}: args must be a list of strings` };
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
  if (!steps.some((step) => step.kind.startsWith("expect")))
    return { error: `${said}: asserts nothing (no --expect…)` };
  return { settings, steps };
}

/**
 * CLI arguments for `web-journeys.mjs`, or `{ error }`. `--smoke` and `--only` are mutually exclusive; `--export-limit` takes
 * seconds (> 0) and defaults to `SA_WEB_EXPORT_LIMIT` or `EXPORT_LIMIT`.
 */
export function parseJourneyArgs(argv, env = {}) {
  const only = [];
  let sawOnly = false;
  let smoke = false;
  let build = false;
  let jobs = 4;
  let name = null;
  let rawLimit;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--smoke") {
      smoke = true;
      continue;
    }
    if (flag === "--build") {
      build = true;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined) return { error: `${flag} needs a value` };
    i++;
    if (flag === "--only") {
      sawOnly = true;
      const values = value.split(",").filter(Boolean);
      if (values.length === 0) return { error: `unknown or malformed option ${flag} ${value}` };
      only.push(...values);
    } else if (flag === "--jobs" && /^[1-9]\d?$/.test(value)) jobs = Number(value);
    else if (flag === "--name" && /^[\w.-]+$/.test(value)) name = value;
    else if (flag === "--export-limit" && value !== "") rawLimit = value;
    else return { error: `unknown or malformed option ${flag} ${value}` };
  }
  if (smoke && sawOnly) return { error: "--smoke and --only cannot be combined" };
  const parsedLimit = parseLimit(rawLimit ?? env.SA_WEB_EXPORT_LIMIT);
  if (parsedLimit === null) return { error: `malformed --export-limit ${rawLimit ?? env.SA_WEB_EXPORT_LIMIT}` };
  return { only, smoke, build, jobs, name, exportLimit: parsedLimit ?? EXPORT_LIMIT };
}

/**
 * The journeys `--only` picks: each value an id or an area, the journeys in manifest order; `{ error }` naming a value that is
 * neither. With `idsOnly` (`--smoke`), matches only exact journey ids so an id that shares an area's name (like `lernplan` or
 * `postfach`) doesn't pull in the whole area. Without values, all.
 */
export function selectJourneys(journeys, only, { idsOnly = false } = {}) {
  if (only.length === 0) return { journeys };
  const matches = (journey, value) => journey.id === value || (!idsOnly && journey.area === value);
  const unknown = only.filter((value) => !journeys.some((j) => matches(j, value)));
  if (unknown.length > 0)
    return { error: `${idsOnly ? "--smoke" : "--only"}: no journey${idsOnly ? "" : " or area"} ${unknown.join(", ")}` };
  return { journeys: journeys.filter((j) => only.some((value) => matches(j, value))) };
}
