import { describe, expect, it } from "vitest";
import { bundledCatalog, publishedCalendar, studyProgress, studyTimeline, type ModuleState, type StudyData } from "@studium-autopilot/core";
import { inRows, modelPlanGrid, planColumns, planLooks } from "./semesterPlan";

const study = (modules: ModuleState[], track = "economics"): StudyData => ({
  catalog: bundledCatalog(),
  calendar: publishedCalendar(),
  profile: { studyStart: "WS 2026/27", track, leaveSemesters: [] },
  modules,
  events: [],
  eventStates: [],
  courses: [],
});
const columns = (data: StudyData, today = "2027-05-03") => planColumns(data, studyProgress(data, today), (kind) => kind);

describe("Studienverlauf grid", () => {
  it("gives each semester its modules by state, the earned and planned ECTS, and rings the current one", () => {
    const data = study([
      { code: "B110", status: "passed", grade: 1.7 },
      { code: "S100", status: "failed", grade: 5.0 },
      { code: "S111", status: "running" },
    ]);
    const [first, second] = columns(data);
    expect(first).toMatchObject({ title: "1. FS", sub: "WS 2026/27", meta: "6 / 30 ECTS", metaShort: "6/30", now: false });
    expect(first?.cells.find((c) => c.code === "B110")).toMatchObject({ look: "done", value: "1,7", detail: "BWL" });
    expect(first?.cells.find((c) => c.code === "S100")?.look).toBe("failed");
    expect(second).toMatchObject({ now: true });
    expect(second?.cells.find((c) => c.code === "S111")?.look).toBe("running");
  });

  it("shows the model plan's gaps dashed with their block and a spread module's share", () => {
    const third = columns(study([])).find((c) => c.title === "3. FS");
    expect(third?.cells.at(-1)).toMatchObject({ code: null, label: "Schwerpunktbereiche", value: "12 ECTS", ects: 12, look: "open" });
    const fourth = columns(study([])).find((c) => c.title === "4. FS");
    expect(fourth?.cells.find((c) => c.code === "SQ100")).toMatchObject({ ects: 3, accessibilityLabel: "SQ100 Schlüsselqualifikation, 3 ECTS, offen" });
    expect(planLooks(columns(study([])))).toEqual(["planned", "open"]);
  });

  it("marks milestones in their semester, without the thesis where its module stands", () => {
    const all = columns(study([], "open"));
    expect(all.find((c) => c.title === "3. FS")?.markers).toEqual([
      { key: "chooseTrack", label: "chooseTrack", state: "open" },
      { key: "abroadApplication", label: "abroadApplication", state: "open" },
    ]);
    expect(all.find((c) => c.title === "6. FS")?.markers.map((m) => m.key)).toEqual(["degree"]);
    expect(all.find((c) => c.title === "6. FS")?.cells.some((c) => c.code === "BA302")).toBe(true);
  });

  it("names a module the plan suggests but the student hasn't chosen, and a Zusatzleistung, quietly", () => {
    const master = { ...study([]), catalog: bundledCatalog("msc-accounting-and-finance-po2023"), profile: { studyStart: "WS 2026/27", track: "standard", leaveSemesters: [] } };
    expect(columns(master)[0]?.cells.find((c) => c.code === "B404")?.look).toBe("suggested");
    const extra = columns(study([{ code: "B321", status: "passed", grade: 2.0, additional: true, plannedSemester: "WS 2027/28" }]));
    expect(extra.find((c) => c.title === "3. FS")?.cells.find((c) => c.code === "B321")).toMatchObject({ look: "extra", value: "2,0" });
  });

  it("lays out any track's Musterstudienplan with the student's states, OP marks and the student's semesters", () => {
    const data = study([{ code: "B110", status: "passed", grade: 1.3 }]);
    const timeline = studyTimeline(data.profile, data.calendar, "2027-05-03", 6);
    const grid = modelPlanGrid(data, "ba", timeline);
    expect(grid.map((c) => c.meta)).toEqual(["30 ECTS", "30 ECTS", "30 ECTS", "30 ECTS", "30 ECTS", "30 ECTS"]);
    expect(grid[0]?.cells[0]).toMatchObject({ code: "B110", look: "done", value: "1,3" });
    expect(grid[0]?.cells.find((c) => c.code === "S100")?.value).toBe("OP");
    expect(grid[1]).toMatchObject({ sub: "SS 2027", now: true });
    expect(grid[2]?.cells.find((c) => c.look === "open")).toMatchObject({ label: "Profilbildungsbereich", value: "12 ECTS" });
  });
});

describe("Musterstudienplan rows", () => {
  it("lays a Variante's own semesters out two to a row on a phone, an odd last one alone", () => {
    const data = study([]);
    const own = modelPlanGrid(data, "economics", studyTimeline(data.profile, data.calendar, "2026-11-12", 6)).filter((column) => !["1. FS", "2. FS"].includes(column.title));
    expect(inRows(own, 2).map((row) => row.map((column) => column.title))).toEqual([
      ["3. FS", "4. FS"],
      ["5. FS", "6. FS"],
    ]);
    expect(inRows(["3", "4", "5"], 2)).toEqual([["3", "4"], ["5"]]);
    expect(inRows(["3", "4"], 0)).toEqual([["3"], ["4"]]);
  });
});
