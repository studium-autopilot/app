import { describe, expect, it } from "vitest";
import { bundledCatalog, PROGRAMMES, publishedCalendar, studyTimeline, type ProgrammeCatalog, type StudyData } from "@studium-autopilot/core";
import { modelPlanView } from "./modelPlanView";

const study = (catalog: ProgrammeCatalog, track: string | null = null): StudyData => ({
  catalog,
  calendar: publishedCalendar(),
  profile: { studyStart: "WS 2026/27", track: track ?? "open", leaveSemesters: [] },
  modules: [],
  events: [],
  eventStates: [],
  courses: [],
});
const view = (data: StudyData, chosen: string | null = null) => modelPlanView(data, chosen, studyTimeline(data.profile, data.calendar, "2027-05-03", 6));

/** An invented programme: EcoBA's Varianten with their plans taken out, or only some of them. */
function withoutPlans(keep: readonly string[] = []): ProgrammeCatalog {
  const catalog = bundledCatalog();
  const rules = Object.fromEntries(Object.entries(catalog.rules).map(([id, r]) => [id, keep.includes(id) ? r : { ...r, modelPlan: [] }]));
  return { ...catalog, rules: rules as ProgrammeCatalog["rules"] };
}

describe("Musterstudienplan", () => {
  it("says there is no plan when no Variante of the programme has one", () => {
    expect(view(study(withoutPlans()))).toEqual({ kind: "none", text: "Für diesen Studiengang gibt es keinen Musterstudienplan." });
    expect(view(study({ ...bundledCatalog(), tracks: [] }))).toMatchObject({ kind: "none" });
  });

  it("shows only the Varianten with a plan, the chosen one first", () => {
    const some = view(study(withoutPlans(["ba", "economics"])), "economics");
    expect(some.kind === "plan" && some.tracks.map((t) => t.id)).toEqual(["economics", "ba"]);
    const all = view(study(bundledCatalog()), "ba");
    expect(all.kind === "plan" && all.tracks[0].id).toBe("ba");
    expect(all.kind === "plan" && all.tracks.every((t) => t.columns.length > 0)).toBe(true);
  });

  // The sentence is for a programme whose catalog has no Musterstudienplan; the catalog is always a bundled one
  // (`openRuntime`), and every bundled programme has a plan in some Variante, so no student sees it today.
  it("has a plan for every bundled programme", () => {
    const none = PROGRAMMES.filter((programme) => view(study(bundledCatalog(programme.id))).kind === "none").map((p) => p.id);
    expect(none).toEqual([]);
    expect(PROGRAMMES.length).toBeGreaterThan(1);
  });
});
