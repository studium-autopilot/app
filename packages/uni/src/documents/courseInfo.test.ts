import { describe, expect, it } from "vitest";
import { iliasMemberships, myIliasGroups, objectModules, semesterOfHeading } from "./courseInfo";
import { createHarness, membershipsPage, serve } from "./testing";

describe("objectModules", () => {
  it("maps every object a listing showed to the module of its course", async () => {
    const h = createHarness();
    h.ilias.pages.set("memberships", membershipsPage([
      { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" }, { ref: "2000", type: "crs", title: "Ringvorlesung" },
    ]));
    serve(h, "1000", "crs", [{ ref: "1100", type: "fold", title: "Übungen" }, { ref: "1001", type: "exc", title: "Abgabe 0" }]);
    serve(h, "1100", "fold", [{ ref: "1101", type: "exc", title: "Abgabe 1" }]);
    serve(h, "2000", "crs", [{ ref: "2001", type: "exc", title: "Essay" }]);
    await h.sync();
    const exercises = h.store.dump().items.filter((row) => row.type === "exc");
    expect(exercises.map((row) => [row.id, row.courseId]).sort()).toEqual([["1001", "1000"], ["1101", "1000"], ["2001", "2000"]]);
    expect([...(await objectModules(h.store))].sort()).toEqual([["1000", "B110"], ["1001", "B110"], ["1100", "B110"], ["1101", "B110"]]);
  });
});

describe("myIliasGroups", () => {
  it("lists the memberships groups with the module of their course, else of their title, and the semester", async () => {
    const h = createHarness();
    h.ilias.pages.set("memberships", membershipsPage([
      { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" },
      { ref: "3000", type: "grp", title: "Tutorium 1", description: "Dienstag, 16:15 - 17:45 Uhr, Raum 0.12" },
      { ref: "4000", type: "grp", title: "S100 Übungsgruppe 2" },
      { ref: "5000", type: "grp", title: "Lerngruppe" },
    ], "Wintersemester 2026/27"));
    serve(h, "1000", "crs", [{ ref: "3000", type: "grp", title: "Tutorium 1" }]);
    for (const ref of ["3000", "4000", "5000"]) serve(h, ref, "grp", []);
    await h.sync();
    expect(await myIliasGroups(h.store)).toEqual([
      { refId: "3000", title: "Tutorium 1", description: "Dienstag, 16:15 - 17:45 Uhr, Raum 0.12", moduleCode: "B110", semester: "WS 2026/27", period: null },
      { refId: "4000", title: "S100 Übungsgruppe 2", description: "", moduleCode: "S100", semester: "WS 2026/27", period: null },
      { refId: "5000", title: "Lerngruppe", description: "", moduleCode: null, semester: "WS 2026/27", period: null },
    ]);
  });

  it("keeps the last groups when the memberships page isn't recognised", async () => {
    const h = createHarness();
    h.ilias.pages.set("memberships", membershipsPage([{ ref: "3000", type: "grp", title: "Tutorium 1" }]));
    serve(h, "3000", "grp", []);
    await h.sync();
    h.ilias.pages.set("memberships", "<html><body>Wartungsarbeiten</body></html>");
    h.clock.advance(60_000);
    await h.sync();
    expect((await myIliasGroups(h.store)).map((group) => group.refId)).toEqual(["3000"]);
  });
});

describe("iliasMemberships", () => {
  it("lists current courses and groups with a module, the semester the title names and the course period; not courses left", async () => {
    const h = createHarness();
    const courses = [
      { ref: "1000", type: "crs" as const, title: "B110 Einführung in die BWL", period: "12. Okt 2026 - 5. Feb 2027" },
      { ref: "2000", type: "crs" as const, title: "E101 Einführung in die VWL - WS26/27" },
      { ref: "6000", type: "crs" as const, title: "S100 Mathematik (SoSe 2026)", period: "13. Apr 2026 - 24. Jul 2026" },
      { ref: "7000", type: "crs" as const, title: "Ringvorlesung", period: "12. Okt 2026 - 5. Feb 2027" },
    ];
    h.ilias.pages.set("memberships", membershipsPage([...courses, { ref: "4000", type: "grp", title: "S110 Übungsgruppe 2", period: "4. Nov 2026 - 3. Feb 2027" }], "Bachelor Hauptfach"));
    for (const course of courses) serve(h, course.ref, "crs", []);
    serve(h, "4000", "grp", []);
    await h.sync();
    expect(await iliasMemberships(h.store)).toEqual([
      { moduleCode: "B110", semester: null, period: { start: "2026-10-12", end: "2027-02-05" } },
      { moduleCode: "E101", semester: "WS 2026/27", period: null },
      { moduleCode: "S100", semester: "SS 2026", period: { start: "2026-04-13", end: "2026-07-24" } },
      { moduleCode: "S110", semester: null, period: { start: "2026-11-04", end: "2027-02-03" } },
    ]);
    h.ilias.pages.set("memberships", membershipsPage(courses.slice(1), "Bachelor Hauptfach"));
    h.clock.advance(60_000);
    await h.sync();
    expect((await iliasMemberships(h.store)).map((m) => m.moduleCode)).toEqual(["E101", "S100"]);
  });
});

describe("semesterOfHeading", () => {
  it("reads the semester a heading or title names", () => {
    expect(semesterOfHeading("Wintersemester 2026/27")).toBe("WS 2026/27");
    expect(semesterOfHeading("WiSe 26/27")).toBe("WS 2026/27");
    expect(semesterOfHeading("E101 Einführung in die Volkswirtschaftslehre - WS26/27")).toBe("WS 2026/27");
    expect(semesterOfHeading("Sommersemester 2027")).toBe("SS 2027");
    expect(semesterOfHeading("Economics and Business Administration – Bachelor Hauptfach")).toBeNull();
  });
});
