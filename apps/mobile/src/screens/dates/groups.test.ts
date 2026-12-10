import { describe, expect, it } from "vitest";
import { courseGroups, type CourseGroups, type CourseSeries, type MyGroup, type Session } from "@studium-autopilot/core";
import { courseOfSeries, groupFixed, groupIntro, groupLabel, groupPills, missingGroups, myGroupLabels, myGroupOf } from "./groups";

const offer = (seriesId: string) => ({ seriesId, moduleCode: "S100", kind: "tutorial" as const, semester: "WS 2026/27", weekday: 2, startMinute: 615, endMinute: 705 });
const course = (key: string, extra: Partial<CourseGroups> = {}): CourseGroups => ({
  key,
  semester: "WS 2026/27",
  moduleCode: "S100",
  kind: "tutorial",
  offers: [offer(`central:${key}-1`), offer(`central:${key}-2`)],
  mine: null,
  candidates: [],
  declined: false,
  parallel: true,
  ...extra,
});

describe("groups on the date pages", () => {
  it("ask only for this semester's groups that nobody named and the student didn't decline", () => {
    const courses = [
      course("open"),
      course("ilias", { mine: { seriesId: "central:ilias-1", via: "ilias" } }),
      course("alma", { mine: { seriesId: "alma:tut", via: "alma" } }),
      course("declined", { declined: true }),
      course("summer", { semester: "SS 2027" }),
    ];
    expect(missingGroups(courses, "WS 2026/27").map((c) => c.key)).toEqual(["open"]);
  });

  it("ask again when Alma cancelled the student's group, chosen or named by ILIAS, while two groups or more still run", () => {
    const cancelledSecond = [offer("central:x-1"), offer("central:x-3"), { ...offer("central:x-2"), cancelled: true as const }];
    const courses = [
      course("chose-cancelled", { offers: cancelledSecond, mine: { seriesId: "central:x-2", via: "choice", cancelled: true } }),
      course("chose-running", { offers: cancelledSecond, mine: { seriesId: "central:x-1", via: "choice" } }),
      course("ilias-cancelled", { offers: cancelledSecond, mine: { seriesId: "central:x-2", via: "ilias", cancelled: true } }),
      course("ilias-running", { offers: cancelledSecond, mine: { seriesId: "central:x-1", via: "ilias" } }),
      course("one-running", { offers: cancelledSecond.slice(1), parallel: false, mine: { seriesId: "central:x-2", via: "choice", cancelled: true } }),
    ];
    expect(missingGroups(courses, "WS 2026/27").map((c) => c.key)).toEqual(["chose-cancelled", "ilias-cancelled"]);
    // The picker: Alma's group, and a running one ILIAS names, can't be changed there; a cancelled one ILIAS names can.
    expect([...courses, course("alma", { mine: { seriesId: "alma:tut", via: "alma" } })].map(groupFixed)).toEqual([false, false, false, true, false, true]);
  });

  it("find a series' course by its central groups or by Alma's group", () => {
    const courses = [course("a"), course("b", { mine: { seriesId: "alma:tut", via: "alma" } })];
    expect(courseOfSeries(courses, "central:a-2")?.key).toBe("a");
    expect(courseOfSeries(courses, "alma:tut")?.key).toBe("b");
    expect(courseOfSeries(courses, "central:lecture")).toBeUndefined();
  });

  it("pill a registration with the student's group of its module: Alma's or the one the timetable kept as theirs", () => {
    const series = (id: string, extra: Partial<CourseSeries>): CourseSeries => ({ id, source: "central", kind: "tutorial", title: "Tutorium", semester: "WS 2026/27", ...extra });
    const labels = myGroupLabels(
      [
        series("central:b110-u", { moduleCode: "B110", kind: "exercise", group: "1" }),
        series("central:s100-t4", { moduleCode: "S100", group: "Gruppe 4", myGroup: "ilias" }),
        series("alma:e101-u", { source: "alma", moduleCode: "E101", kind: "exercise", group: "5" }),
        series("alma:b180-t", { source: "alma", moduleCode: "B180", group: "2", semester: "SS 2026" }),
      ],
      "WS 2026/27",
    );
    expect(Object.fromEntries(labels)).toEqual({ S100: "Gruppe 4", E101: "Gruppe 5" });
  });

  it("say when the student's ILIAS group is one Alma cancelled, whatever counts instead, and mark it \"laut ILIAS\"", () => {
    const offers = [offer("central:x-1"), { ...offer("central:x-2"), cancelled: true as const }, offer("central:x-3")];
    const ilias: MyGroup = { seriesId: "central:x-2", via: "ilias", label: "Gruppe 2", cancelled: true };
    const named = course("x", { offers, mine: ilias });
    const chosen = course("x", { offers, mine: { seriesId: "central:x-3", via: "choice" }, iliasCancelled: ilias });
    const declined = course("x", { offers, declined: true, iliasCancelled: ilias });
    const series = (id: string, extra: Partial<CourseSeries>): CourseSeries => ({ id, source: "central", moduleCode: "S100", kind: "tutorial", title: "Tutorium", semester: "WS 2026/27", ...extra });
    const week = [series("central:x-2", { group: "Gruppe 2", myGroup: "ilias", cancelled: true }), series("central:x-3", { group: "3", myGroup: "choice" })];
    expect({
      intro: [named, chosen, declined].map(groupIntro),
      pills: offers.map((o) => groupPills(chosen, o).map((pill) => pill.label)),
      // Its session sheet says whose group it is; both sheets lead to the picker.
      sheets: [myGroupOf(chosen, "central:x-2"), myGroupOf(chosen, "central:x-3")?.via, groupFixed(chosen)],
      // The registration's pill names the group that runs.
      registration: myGroupLabels(week, "WS 2026/27").get("S100"),
    }).toEqual({
      intro: [
        "Deine Gruppe laut ILIAS fällt laut Alma aus. Wähle eine andere.",
        "Deine Gruppe laut ILIAS fällt laut Alma aus. Bis ILIAS eine andere nennt, gilt deine Wahl.",
        "Deine Gruppe laut ILIAS fällt laut Alma aus. Du hast angegeben, keine dieser Gruppen zu besuchen.",
      ],
      pills: [[], ["fällt aus", "laut ILIAS"], []],
      sheets: [ilias, "choice", false],
      registration: "Gruppe 3",
    });
  });

  it("mark only groups to pick as ILIAS's candidates; where its text fits only cancelled ones, say ILIAS's group is cancelled", () => {
    // The probe: X100's groups 1 and 2 run, Alma cancelled groups 3 and 4 on Thursday 10–12; ILIAS names neither room.
    const semester = "WS 2026/27";
    const groups = [["1", "2026-10-20", false], ["2", "2026-10-21", false], ["3", "2026-10-22", true], ["4", "2026-10-22", true]] as const;
    const central = {
      series: groups.map(([group, , cancelled]): CourseSeries => ({
        id: `central:x-${group}`, source: "central", moduleCode: "X100", kind: "tutorial", title: "Tutorium", semester, group, ...(cancelled ? { cancelled } : {}),
      })),
      sessions: groups.map(([group, date, cancelled]): Session => ({
        seriesId: `central:x-${group}`, date, startMinute: 615, endMinute: 705, room: `Raum ${group}`, online: false,
        ...(cancelled ? { status: "cancelled", cancelledBy: "source" } : { status: "normal" }),
      })),
    };
    const ilias = [{ title: "Gruppe 3: Donnerstag 10 - 12", description: "", moduleCode: "X100", semester: null }];
    const [x100] = courseGroups(central, { series: [], sessions: [] }, ilias, new Map(), semester);
    if (!x100) throw new Error("X100 offers no choice");
    expect({
      candidates: x100.candidates,
      missing: missingGroups([x100], semester).length,
      intro: groupIntro(x100),
      pills: x100.offers.map((o) => groupPills(x100, o).map((pill) => pill.label)),
    }).toEqual({
      candidates: ["central:x-3", "central:x-4"],
      missing: 1,
      intro: "Deine Gruppe laut ILIAS fällt laut Alma aus. Wähle eine andere.",
      pills: [[], [], ["fällt aus"], ["fällt aus"]],
    });
    // Running ones among them: the markers stay on those.
    const mixed = course("x", { offers: x100.offers, candidates: ["central:x-1", "central:x-2", "central:x-3"] });
    expect(groupIntro(mixed)).toBe("Laut ILIAS ist es eine der markierten Gruppen. Wähle deine, dann zeigt deine Woche nur sie.");
    expect(mixed.offers.map((o) => groupPills(mixed, o).map((pill) => pill.label))).toEqual([["eine von diesen"], ["eine von diesen"], ["fällt aus"], ["fällt aus"]]);
  });

  it("name a bare group number as a group and keep a name", () => {
    expect([groupLabel("4"), groupLabel("Gruppe 4"), groupLabel("Tutorium A"), groupLabel(undefined)]).toEqual(["Gruppe 4", "Gruppe 4", "Tutorium A", null]);
  });
});
