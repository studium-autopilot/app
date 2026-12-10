import { bundledCatalog, publishedCalendar, studyProgress, type ModuleState, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { degreeShort, forecastMilestones, journeyView, semesterShort } from "./journeyModel";
import { planColumns } from "./semesterPlan";
import { moduleItems, semesterGroups } from "./studyModel";

const study = (modules: ModuleState[], studyStart = "WS 2026/27", track = "economics"): StudyData => ({
  catalog: bundledCatalog(),
  calendar: publishedCalendar(),
  profile: { studyStart, track, leaveSemesters: [] },
  modules,
  events: [],
  eventStates: [],
  courses: [],
});
const NAMES: Record<string, string> = { chooseTrack: "Variante wählen", orientation: "Orientierungsprüfung", studyAbroad: "Auslandssemester", thesis: "Bachelorarbeit" };
const view = (data: StudyData, today: string) => journeyView(data, studyProgress(data, today), today, (kind) => NAMES[kind] ?? kind);

describe("the Studienreise's words", () => {
  it("names each station by its short semester and one figure: ECTS up to today, then what is planned", () => {
    const v = view(study([{ code: "B110", status: "passed", grade: 1.7 }]), "2026-11-11");
    expect(v.stations.map((s) => s.lines.join(" "))).toEqual([
      "WS 26/27 6 / 30 ECTS", "SS 27 30 geplant", "WS 27/28 18 geplant", "SS 28 9 geplant", "WS 28/29 6 geplant", "SS 29 12 geplant",
    ]);
    expect(v.stations[0]).toMatchObject({ number: "1", when: "current", done: 0.2, planned: 1, extra: false });
    expect(v.head).toEqual({ day: "Tag 42", rest: "von 1096 · noch 1054 Tage", late: false });
    expect(v.goal.lines).toEqual(["B.Sc.", "30.09.29"]);
    // The Erasmus application is for those who want it; the thesis topic round in June of the 4th study semester comes first.
    expect(v.next).toBe("thesisAllocation in 568 Tagen");
    expect(v.forecast).toBeNull();
  });

  it("names the milestones short on the path and in full with their date in the bubble", () => {
    const v = view(study([], "WS 2026/27", "open"), "2026-11-11");
    expect(v.milestones.map((m) => `${m.label}|${m.title}|${m.detail}|${m.state}|${m.semester}`)).toEqual([
      "Variante|Variante wählen|bis 01.10.2027 · laut Musterplan|open|WS 2027/28",
      "Bewerbung|abroadApplication|im November 2027 · laut Website des Fachbereichs|option|WS 2027/28",
      "Themenwahl|thesisAllocation|im Juni/Juli 2028 · laut FAQ der Studienfachberatung|open|SS 2028",
      "Orientierung|Orientierungsprüfung|bis 30.09.2028 · 0 / 24 ECTS|open|SS 2028",
      "Ausland|Auslandssemester|empfohlen in diesem Semester|option|WS 2028/29",
      "Bachelorarbeit|Bachelorarbeit|ab 16.04.2029|open|SS 2029",
    ]);
  });

  it("runs on past the regular study time where the forecast needs it, the goal and its line moving with it", () => {
    const v = view(study([{ code: "E130", status: "planned", plannedSemester: "WS 2029/30" }]), "2026-11-11");
    expect(v.stations).toHaveLength(7);
    expect(v.stations[6]).toMatchObject({ number: "7", lines: ["WS 29/30", "6 geplant"], extra: true });
    expect(v.goal).toMatchObject({ lines: ["B.Sc.", "ca. 31.03.30"], late: true });
    expect(v.head).toEqual({ day: "Tag 42", rest: "Prognose: 7 Semester", late: true });
    expect(v.forecast).toBeNull();
  });

  it("names how many semesters the path shows where the forecast needs more, not a date decades away", () => {
    const v = view(study([{ code: "B110", status: "passed" }]), "2027-10-18");
    expect(v.stations).toHaveLength(10);
    expect(v.goal.lines).toEqual(["B.Sc.", "über 10 Sem."]);
    expect(v.head.rest).toBe("Prognose: über 10 Semester");
    expect(v.stations[0]).toMatchObject({ done: 0.2, planned: 0 });
    expect(v.stations[2]?.accessibilityLabel).toContain("du bist hier");
  });

  it("says the forecast when the pace keeps to the regular study time", () => {
    const passed = ["B110", "S100", "S110", "E101", "B180", "S111", "B200", "E130", "E170", "B130"].map((code): ModuleState => ({ code, status: "passed" }));
    expect(view(study(passed), "2027-10-18").forecast).toEqual({ text: "Prognose: in der Regelstudienzeit", late: false });
  });

  it("speaks of the start before it and of the end after it", () => {
    expect(view(study([], "WS 2027/28"), "2027-09-20").head).toEqual({ day: null, rest: "Noch 11 Tage bis zum Studienbeginn", late: false });
    expect(view(study([], "WS 2020/21"), "2026-11-11").head).toEqual({ day: null, rest: "Prognose: 13 Semester", late: true });
  });

  it("counts one day as one: \"noch 1 Tag\", \"Noch 1 Tag bis zum Studienbeginn\" (hand-built plurals said \"1 Tage\")", () => {
    expect(view(study([], "WS 2027/28"), "2027-09-30").head.rest).toBe("Noch 1 Tag bis zum Studienbeginn");
    const data = study([{ code: "B110", status: "passed", grade: 1.7 }]);
    const progress = studyProgress(data, "2026-11-11");
    const lastDay = { ...progress, journey: { ...progress.journey, daysLeft: 1 } };
    expect(journeyView(data, lastDay, "2026-11-11", (kind) => NAMES[kind] ?? kind).head.rest).toBe("von 1096 · noch 1 Tag");
  });

  it("draws a done milestone where it was reached, behind today, and a running span still ahead (review o2, 6)", () => {
    const passed = (code: string, plannedSemester: string): ModuleState => ({ code, status: "passed", plannedSemester });
    const firstYear = [passed("B110", "WS 2026/27"), passed("S110", "WS 2026/27"), passed("E101", "WS 2026/27"), passed("B200", "SS 2027")];
    const at = (v: ReturnType<typeof view>, kind: string) => v.milestones.find((m) => m.kind === kind);
    const third = view(study(firstYear), "2027-11-12");
    // The Orientierungsprüfung, passed in SS 2027 with a deadline a year later: drawn at the end of SS 2027.
    expect(at(third, "orientation")).toMatchObject({ date: "2028-09-30", at: "2027-09-30", behind: true, state: "done", semester: "SS 2027" });
    // The Erasmus application's November is running: ahead of today, though it began on the 1st.
    expect(at(third, "abroadApplication")).toMatchObject({ at: "2027-11-01", behind: false });
    // The track, chosen in the first semester, comes before its date: drawn today.
    expect(at(view(study([]), "2026-11-12"), "chooseTrack")).toMatchObject({ date: "2027-10-01", at: "2026-11-12", behind: true });
    expect(at(view(study([], "WS 2026/27", "open"), "2026-11-12"), "chooseTrack")).toMatchObject({ at: "2027-10-01", behind: false });
  });

  it("selects with a diamond a semester that lists it, in the rows and in the columns (review b3: the passed OP drawn in 2. FS, listed in 4. FS)", () => {
    const passed = (code: string, plannedSemester: string): ModuleState => ({ code, status: "passed", plannedSemester });
    const firstYear = [passed("B110", "WS 2026/27"), passed("S110", "WS 2026/27"), passed("E101", "WS 2026/27"), passed("B200", "SS 2027")];
    // The Orientierungsprüfung passed a year early; the track chosen before its date, so drawn today.
    for (const [data, today] of [[study(firstYear), "2027-11-12"], [study([]), "2026-11-12"]] as const) {
      const progress = studyProgress(data, today);
      const v = journeyView(data, progress, today, (kind) => NAMES[kind] ?? kind);
      const groups = semesterGroups(data, progress, moduleItems(data, progress.timeline));
      const columns = planColumns(data, progress, (kind) => kind);
      for (const m of v.milestones.filter((x) => x.semester && groups.some((g) => g.key === x.semester))) {
        expect(groups.find((g) => g.key === m.semester)?.milestones.map((x) => x.kind), `${m.kind} ${today}`).toContain(m.kind);
        // The thesis stands in its column as its module's cell, not as a diamond.
        const column = columns.find((c) => c.key === m.semester);
        expect([...(column?.markers.map((x) => x.key) ?? []), ...(column?.cells.some((c) => c.code === "BA302") ? ["thesis"] : [])], `${m.kind} ${today}`).toContain(m.kind);
        expect(groups.filter((g) => g.milestones.some((x) => x.kind === m.kind)).map((g) => g.key), `${m.kind} ${today}`).toEqual([m.semester]);
      }
    }
    const progress = studyProgress(study(firstYear), "2027-11-12");
    const listedIn = semesterGroups(study(firstYear), progress, moduleItems(study(firstYear), progress.timeline))
      .filter((g) => g.milestones.some((m) => m.kind === "orientation"))
      .map((g) => g.key);
    expect(listedIn).toEqual(["SS 2027"]);
  });

  it("lists under a station the forecast added the milestones drawn there (all exams in the 9th semester, forecast past it)", () => {
    // B110 planned in the 10th study semester: the forecast runs past the 9th, whose station has no modules and no column.
    const data = study([{ code: "B110", status: "planned", plannedSemester: "SS 2031" }]);
    const today = "2026-11-12";
    const progress = studyProgress(data, today);
    expect(progress.journey.forecast).toMatchObject({ kind: "behind", semestersNeeded: 10 });
    const added = progress.journey.stations
      .map((s) => s.entry.semester.name)
      .filter((name) => !progress.semesters.some((s) => s.entry.semester.name === name));
    expect(added).toEqual(["WS 2029/30", "SS 2030", "WS 2030/31"]);
    const v = journeyView(data, progress, today, (kind) => NAMES[kind] ?? kind);
    expect(v.milestones.find((m) => m.kind === "allExams")?.semester).toBe("WS 2030/31");
    // Every diamond on an added station is listed by that station, and by no other.
    for (const m of v.milestones.filter((x) => x.semester && added.includes(x.semester))) {
      expect(added.filter((name) => forecastMilestones(progress, name).some((x) => x.kind === m.kind)), m.kind).toEqual([m.semester]);
    }
    expect(forecastMilestones(progress, "WS 2030/31").map((m) => m.kind)).toEqual(["allExams"]);
  });

  it("shortens semester and degree names", () => {
    expect(semesterShort("WS 2026/27")).toBe("WS 26/27");
    expect(semesterShort("SS 2027")).toBe("SS 27");
    expect(degreeShort("M.Ed. Lehramt Gymnasium, Fach Wirtschaftswissenschaft")).toBe("M.Ed.");
    expect(degreeShort("Nebenfach Volkswirtschaftslehre (Bachelor)")).toBe("Abschluss");
  });
});
