/**
 * Consistency of a programme catalog: track ids, references between modules, areas, blocks, sums, grade groups and the model
 * plan, and ECTS that add up. The tests run it on every bundled catalog, and the app once per catalog when it first loads it
 * (`catalog/registry.ts`), so a failure there is a programming error.
 */
import { besideSubject } from "../catalog/beside";
import { frameOf } from "../catalog/frames/index";
import { asGrade } from "./gradeScale";
import type { OrientationRule, ProgrammeCatalog, TrackRules } from "./types";

const EPSILON = 1e-9;

/** An Orientierungsprüfung's modules, groups and semesters, or those of a later exam with a deadline of its own. */
function orientationIssues(catalog: ProgrammeCatalog, rule: OrientationRule, where: string): string[] {
  const issues: string[] = [];
  const known = new Set(catalog.modules.map((m) => m.code));
  for (const code of rule.modules) if (!known.has(code)) issues.push(`${where}: unknown module ${code}`);
  // As `ectsSummary` counts them: each module once, and only one that counts toward the degree. Else a group is filled on
  // paper and never at run time.
  const ectsOf = (codes: readonly string[]) =>
    [...new Set(codes)].reduce((total, code) => {
      const facts = catalog.modules.find((m) => m.code === code);
      return total + (facts?.countsTowardDegree ? facts.ects : 0);
    }, 0);
  const total = ectsOf(rule.modules);
  if (total < rule.requiredEcts) issues.push(`${where}: its modules give ${total} of ${rule.requiredEcts} ECTS`);
  for (const group of rule.groups ?? []) {
    const outside = group.modules.filter((code) => !rule.modules.includes(code));
    if (outside.length > 0) issues.push(`${where} group: ${outside.join(", ")} not among its modules`);
    const ects = ectsOf(group.modules);
    if (ects < group.requiredEcts)
      issues.push(`${where} group: its modules give ${ects} of ${group.requiredEcts} ECTS`);
  }
  const grouped = (rule.groups ?? []).reduce((total, group) => total + group.requiredEcts, 0);
  if (grouped > rule.requiredEcts) issues.push(`${where} groups ask for ${grouped} ECTS, more than the total`);
  const due = rule.dueStudySemester;
  if (due !== undefined && !(due >= 1 && due < rule.deadlineStudySemester))
    issues.push(`${where}: due in study semester ${due}, not before the last one`);
  return issues;
}

function trackIssues(catalog: ProgrammeCatalog, track: string, rules: TrackRules): string[] {
  const issues: string[] = [];
  const at = (text: string) => issues.push(`${track}: ${text}`);
  const codes = new Set(catalog.modules.map((m) => m.code));
  const ids = rules.blocks.map((block) => block.id);
  if (new Set(ids).size !== ids.length) at("duplicate block id");
  const known = (id: string, where: string) => ids.includes(id) || at(`${where}: unknown block ${id}`);
  const module = (code: string, where: string) => codes.has(code) || at(`${where}: unknown module ${code}`);
  let min = 0;
  let max = 0;
  for (const block of rules.blocks) {
    if (block.ects.min > block.ects.max) at(`${block.id}: min above max`);
    min += block.ects.min;
    max += block.ects.max;
    const pool = block.pool;
    if (pool.kind === "modules" || pool.kind === "choose") pool.codes.forEach((code) => module(code, block.id));
    if (pool.kind === "own" && pool.module) module(pool.module, block.id);
    if (pool.kind === "modules") {
      const ects = pool.codes.reduce(
        (total, code) => total + (catalog.modules.find((m) => m.code === code)?.ects ?? 0),
        0,
      );
      if (ects < block.ects.min || ects > block.ects.max) at(`${block.id}: compulsory modules give ${ects} ECTS`);
    }
    if (pool.kind === "areas") {
      const area = (id: string) => catalog.areas.some((a) => a.id === id) || at(`${block.id}: unknown area ${id}`);
      (pool.required ?? []).forEach(area);
      for (const [id, range] of Object.entries(pool.ranges ?? {})) {
        area(id);
        if (range.min > range.max) at(`${block.id}: ${id} min above max`);
      }
    }
  }
  if (rules.blocks.filter((block) => block.pool.kind === "areas").length > 1) at("more than one areas block");
  if (min > rules.totalEcts || max < rules.totalEcts) at(`blocks give ${min}–${max} ECTS, not ${rules.totalEcts}`);
  for (const sum of rules.sums) {
    if (sum.min > sum.max) at("sum: min above max");
    if (new Set(sum.blocks).size !== sum.blocks.length) at("sum: duplicate block id");
    sum.blocks.forEach((id) => known(id, "sum"));
  }
  rules.grade.groups.forEach((group) => group.blocks.forEach((id) => known(id, "grade")));
  // A block in two groups would get its grade in the first and its ECTS in both (`groupTotals`).
  const graded = rules.grade.groups.flatMap((group) => group.blocks);
  graded
    .filter((id, index) => graded.indexOf(id) !== index)
    .forEach((id) => at(`grade: block ${id} in more than one group`));
  // A degree made of parts weighs each part's groups within the part (`GradePart`).
  const sets = rules.grade.parts?.map((part) => ({
    groups: part.groups.map((i) => rules.grade.groups[i]),
    weighting: part.weighting,
  })) ?? [rules.grade];
  for (const { groups, weighting } of sets) {
    const weights = groups.reduce((total, group) => total + (group?.weight ?? 0), 0);
    if (weighting === "factor") {
      // Ordinances multiply CP by a half or a double; anything outside (0, 10] is a typo, not a rule.
      if (groups.length === 0) at("grade: no groups");
      if (groups.some((group) => !group || !(group.weight > 0 && group.weight <= 10)))
        at("grade factors must lie in (0, 10]");
    } else if (Math.abs(weights - 1) > EPSILON) at(`grade weights add up to ${weights}`);
  }
  if (rules.orientation) orientationIssues(catalog, rules.orientation, "orientation").forEach(at);
  // Each module takes the mark of one deadline (`orientationRuleOf`), so none may stand in two.
  const due = new Set(rules.orientation?.modules);
  for (const rule of rules.furtherDeadlines ?? []) {
    orientationIssues(catalog, rule, "deadline").forEach(at);
    for (const code of rule.modules) if (due.has(code)) at(`deadline: ${code} already in an earlier one`);
    rule.modules.forEach((code) => due.add(code));
  }
  if (rules.thesis) module(rules.thesis, "thesis");
  // Without a last study semester in the ordinance, the regular ones bound what the plan dates.
  const last = rules.maxStudySemesters ?? rules.regularStudySemesters;
  const semester = (n: number, where: string) =>
    (Number.isInteger(n) && n >= 1 && n <= last) || at(`${where}: study semester ${n}`);
  if (rules.orientation) semester(rules.orientation.deadlineStudySemester, "orientation");
  for (const rule of rules.furtherDeadlines ?? []) semester(rule.deadlineStudySemester, "deadline");
  (rules.milestones ?? []).forEach((milestone) => semester(milestone.studySemester, milestone.kind));
  if (catalog.trackChoiceStudySemester !== undefined) semester(catalog.trackChoiceStudySemester, "track choice");
  let planned = 0;
  for (const entry of rules.modelPlan) {
    planned += entry.ects;
    if (entry.kind === "module") module(entry.code, "model plan");
    else entry.blocks.forEach((id) => known(id, "model plan"));
  }
  if (rules.modelPlan.length > 0 && planned !== rules.totalEcts) at(`model plan gives ${planned} ECTS`);
  return issues;
}

/**
 * A part catalog's place in its frame, and what composing it with other parts needs (`composedCatalog`): ids free of the `:` and
 * `+` composed ids use, and areas only in a Hauptfach, a degree's one part with Schwerpunkte, since a track has one areas block.
 */
function partIssues(catalog: ProgrammeCatalog): string[] {
  const part = catalog.part;
  if (!part) return [];
  const issues: string[] = [];
  const frame = frameOf(part.frame);
  if (!frame) issues.push(`part: unknown frame ${part.frame}`);
  else if (!frame.slots.roles.some((slot) => slot.role === part.role))
    issues.push(`part: ${part.frame} has no ${part.role}`);
  if (part.excludes?.includes(part.subject)) issues.push("part: excludes its own Fachgebiet");
  const ids = [
    catalog.id,
    ...catalog.tracks.map((t) => t.id),
    ...catalog.sources.map((s) => s.id),
    ...catalog.gaps.map((g) => g.id),
    ...catalog.areas.map((a) => a.id),
    ...Object.values(catalog.rules).flatMap((rules) => rules.blocks.map((b) => b.id)),
  ];
  for (const id of ids) if (/[:+]/.test(id)) issues.push(`part: id ${id} holds : or +`);
  const areas = Object.values(catalog.rules).some((rules) => rules.blocks.some((block) => block.pool.kind === "areas"));
  if ((areas || catalog.areas.length > 0) && part.role !== "major") issues.push(`part: areas in a ${part.role}`);
  if (catalog.areas.some((area) => area.anyModule))
    issues.push("part: an area taking any module would take the other parts' too");
  return issues;
}

const GERMAN_BEST = 1;
const GERMAN_PASS = 4;
const GERMAN_FAILED = 5;

/**
 * A points scale's table turns every points grade into one German grade: `from` falling to 0, the grades rising, the pass limit
 * on the scale; a degree grades on its first part's scale, so a part on points never heads one (`compose.ts`); own courses keep
 * the degree's scale, so a catalog on points has none.
 */
function scaleIssues(catalog: ProgrammeCatalog): string[] {
  const scale = catalog.grades;
  if (scale.kind !== "points") return [];
  const issues: string[] = [];
  const table = scale.toGrade;
  if (!(scale.passedFrom > 0 && scale.passedFrom <= scale.max)) issues.push("points: passedFrom off the scale");
  if (table.length === 0 || table[table.length - 1]?.from !== 0 || (table[0]?.from ?? 0) > scale.max)
    issues.push("points: toGrade must run from max down to 0");
  table.forEach((entry, index) => {
    // The Lernplan reads the converted Zielnote as a German grade (`targetAsGrade`), so each must be one: 1,0 to 5,0.
    if (!(entry.grade >= GERMAN_BEST && entry.grade <= GERMAN_FAILED))
      issues.push(`points: toGrade entry ${index} is no German grade`);
    const before = table[index - 1];
    if (before && !(entry.from < before.from && entry.grade > before.grade))
      issues.push(`points: toGrade entry ${index} out of order`);
  });
  if (
    issues.length === 0 &&
    (asGrade(scale, scale.passedFrom) > GERMAN_PASS + EPSILON ||
      (scale.passedFrom > 0 && asGrade(scale, scale.passedFrom - 0.01) <= GERMAN_PASS + EPSILON))
  ) {
    issues.push("points: toGrade doesn't match passedFrom");
  }
  const frame = catalog.part ? frameOf(catalog.part.frame) : undefined;
  if (frame && frame.slots.roles[0]?.role === catalog.part?.role)
    issues.push("points: a part on points can't head a degree");
  const own = Object.values(catalog.rules).some((rules) => rules.blocks.some((block) => block.pool.kind === "own"));
  if (own) issues.push("points: own courses are graded on German grades only");
  return issues;
}

export function catalogIssues(catalog: ProgrammeCatalog): string[] {
  const issues: string[] = [...partIssues(catalog), ...scaleIssues(catalog)];
  const trackIds = catalog.tracks.map((t) => t.id);
  if (trackIds.length === 0) issues.push("no tracks");
  if (new Set(trackIds).size !== trackIds.length) issues.push("duplicate track id");
  if (trackIds.includes("open")) issues.push("`open` is not a track id");
  // The study start picks such a track, so it must find exactly one, whichever term it is.
  const starts = catalog.tracks.flatMap((t) => t.start ?? []);
  if (starts.length > 0 && (starts.length !== 2 || trackIds.length !== 2 || new Set(starts).size !== 2))
    issues.push("tracks by study start: one for winter and one for summer");
  if (!trackIds.includes(catalog.undecidedTrack))
    issues.push(`undecidedTrack ${catalog.undecidedTrack} is not a track`);
  if (Object.keys(catalog.rules).sort().join() !== [...trackIds].sort().join())
    issues.push("rules don't match the tracks");
  const codes = catalog.modules.map((m) => m.code);
  if (new Set(codes).size !== codes.length) issues.push("duplicate module code");
  const areas = new Set(catalog.areas.map((a) => a.id));
  for (const module of catalog.modules) {
    for (const area of module.areas) if (!areas.has(area)) issues.push(`${module.code}: unknown area ${area}`);
  }
  for (const gap of catalog.gaps)
    for (const code of gap.modules) if (!codes.includes(code)) issues.push(`gap ${gap.id}: unknown module ${code}`);
  const { focus } = catalog;
  for (const code of focus
    ? [focus.module, focus.exam, ...focus.areas.flatMap((a) => a.courses.map((c) => c.code))]
    : [])
    if (code !== undefined && !codes.includes(code)) issues.push(`focus: unknown module ${code}`);
  for (const course of focus?.areas.flatMap((a) => a.courses) ?? [])
    if ((course.code === undefined) === (course.title === undefined))
      issues.push("focus: a course needs a code or a title");
  if (new Set(focus?.areas.map((a) => a.id)).size !== (focus?.areas.length ?? 0))
    issues.push("focus: duplicate area id");
  // "Zählt in" stores a block or an area id in one field, so the two must not collide.
  const blocks = new Set(Object.values(catalog.rules).flatMap((rules) => rules.blocks.map((block) => block.id)));
  for (const area of areas) if (blocks.has(area)) issues.push(`area ${area} is also a block id`);
  for (const track of trackIds) {
    const rules = catalog.rules[track];
    if (!rules) continue;
    issues.push(...trackIssues(catalog, track, rules));
    // Each variant a second subject brings must add up as well; "" is any subject no variant names.
    const variants = rules.blocks.flatMap((block) => block.beside ?? []);
    for (const subject of new Set(variants.flatMap(({ subjects }) => subjects ?? [""]))) {
      const own = besideSubject(catalog, subject).rules[track] as TrackRules;
      issues.push(...trackIssues(catalog, track, own).map((issue) => `beside ${subject || "another"}: ${issue}`));
    }
  }
  return issues;
}
