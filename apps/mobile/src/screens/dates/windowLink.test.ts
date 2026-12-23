import { examOverview, registrationRow, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { ALMA_ORIGIN } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { ALMA_START } from "./almaLinks";
import { registrationChecklist } from "./registrationChecklist";
import { examOn, examWindow, GENERAL, registrationStudy, running } from "./testing/registrationStudy";
import { windowLink } from "./windowLink";

const link = (study: StudyData, event: StudyEvent, today: string) =>
  windowLink(
    event,
    registrationRow(study, today, event.id),
    registrationChecklist(study, examOverview(study, today), today, null),
  );

describe("a registration window's page leads to where one registers", () => {
  const study = registrationStudy([running("B180")], [GENERAL, examOn("B180", "2027-01-30")]);

  it("an exam registration to Prüfungen's checklist, before and while it is open, not once it closed", () => {
    expect(link(study, GENERAL, "2026-11-16")).toEqual({ kind: "checklist" });
    expect(link(study, GENERAL, "2027-01-18")).toEqual({ kind: "checklist" });
    expect(link(study, GENERAL, "2027-01-19")).toBeNull();
  });

  it("one the checklist doesn't list to Alma", () => {
    expect(windowLink(GENERAL, registrationRow(study, "2027-01-14", GENERAL.id), null)).toEqual({
      kind: "alma",
      url: ALMA_START,
    });
  });

  it("a course registration to Alma, at the course's page where the window names it, never for one in ILIAS", () => {
    const course = examWindow("kurs", "2027-01-04", "2027-01-31", {
      title: "Belegfrist Seminar",
      registration: { kind: "course", from: "2027-01-04", until: "2027-01-31" },
    });
    const url = `${ALMA_ORIGIN}/alma/pages/kurs`;
    const paged = { ...course, id: "central:kurs-seite", title: "Belegfrist Kolloquium", sourceUrl: url };
    const ilias = { ...course, id: "central:ilias", title: "Tutorien-Anmeldung", place: "ILIAS-Kurs S100" };
    const courses = registrationStudy([], [course, paged, ilias]);
    expect(link(courses, course, "2027-01-14")).toEqual({ kind: "alma", url: ALMA_START });
    expect(link(courses, paged, "2027-01-14")).toEqual({ kind: "alma", url });
    expect(link(courses, ilias, "2027-01-14")).toBeNull();
  });
});
