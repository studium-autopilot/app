/**
 * The verification map as the journey suite sees it: the areas of `features/README.md`'s feature table and the sub-feature ids
 * of each area's file. `check-feature-map.mjs` checks the manifest (`journeys.mjs`) against it before `npm run lint`. Tests:
 * `journey-map.test.mjs`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JOURNEYS, UNCOVERED } from "./journeys.mjs";
import { coverageProblems, duplicateIds, planJourney } from "./journey-plan.mjs";

/** The areas of the feature table, in its order: `[name](./heute.md)` in a table row gives `heute`. */
export const tableAreas = (readme) => {
  const section = readme.split(/^## Features\s*$/m)[1] ?? "";
  return [...section.matchAll(/^\|.*\]\(\.\/([\w-]+)\.md\)/gm)].map((m) => m[1]);
};

/**
 * A feature file's sub-feature ids: in its `## Sub-features` section, the code spans a top-level list item starts with
 * (`- \`heute-glance\`, \`heute-tiles\` (web) …`), those that are an id (lower case words joined by dashes), not a command.
 */
export const featureIds = (markdown) => {
  const ids = new Set();
  const section = (markdown.split(/^## Sub-features\s*$/m)[1] ?? "").split(/^## /m)[0];
  for (const line of section.split("\n")) {
    const lead = /^- (`[^`]+`(?:, `[^`]+`)*)/.exec(line);
    if (!lead) continue;
    for (const [, span] of lead[1].matchAll(/`([^`]+)`/g)) if (/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/.test(span)) ids.add(span);
  }
  return ids;
};

/** The manifest's problems against the map in `skillDir` (`.claude/skills/verify-app`): malformed journeys, ids, coverage. */
export function journeyMapProblems(skillDir, journeys = JOURNEYS, uncovered = UNCOVERED) {
  const features = join(skillDir, "features");
  const areas = new Map(tableAreas(readFileSync(join(features, "README.md"), "utf8")).map((area) => [area, featureIds(readFileSync(join(features, `${area}.md`), "utf8"))]));
  const problems = journeys.map(planJourney).filter((plan) => plan.error).map((plan) => plan.error);
  for (const id of new Set(duplicateIds(journeys))) problems.push(`journey ${id}: the id is used more than once`);
  return [...problems, ...coverageProblems(journeys, uncovered, areas)];
}
