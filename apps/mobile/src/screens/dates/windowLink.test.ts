import { examOverview, registrationRow, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { ALMA_ORIGIN, ILIAS_ORIGIN } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { ALMA_START } from "./almaLinks";
import { registrationChecklist } from "./registrationChecklist";
import { examOn, examWindow, GENERAL, registrationStudy, running } from "./testing/registrationStudy";
import { calendarDates } from "./calendarDates";
import { rowLink, windowLink } from "./windowLink";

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

  it("one several subjects share to the checklist too, whichever of them that lists", () => {
    const first = { ...GENERAL, id: "central:geschichte" };
    const shared = { ...first, sharedBy: [first, GENERAL].map((event) => ({ subject: event.id, event })) };
    const row = registrationRow(study, "2027-01-14", GENERAL.id);
    const checklist = registrationChecklist(study, examOverview(study, "2027-01-14"), "2027-01-14", null);
    expect(windowLink(shared, row, checklist)).toEqual({ kind: "checklist" });
  });

  it("one the checklist doesn't list to Alma", () => {
    expect(windowLink(GENERAL, registrationRow(study, "2027-01-14", GENERAL.id), null)).toEqual({
      kind: "alma",
      url: ALMA_START,
    });
  });

  it("a course registration to Alma, at the course's page where the window names it; one in ILIAS to its course", () => {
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
    const there = { ...ilias, sourceUrl: `${ILIAS_ORIGIN}/goto.php/crs/1` };
    expect(link(registrationStudy([], [there]), there, "2027-01-14")).toEqual({ kind: "ilias", url: there.sourceUrl });
  });

  it("on its row in Termine only while it is open; a form's to its source's page", () => {
    const sourceUrl = "https://uni-tuebingen.de/formular";
    const form = examWindow("formular", "2027-01-04", "2027-01-31", {
      title: "Anmeldung Vortrag",
      place: "Online-Formular",
      registration: { kind: "course", from: "2027-01-04", until: "2027-01-31" },
      sourceUrl,
    });
    const on = (today: string) => {
      const [date] = calendarDates(registrationStudy([], [form]), today);
      return date?.window ? rowLink(date, date.window, null) : undefined;
    };
    expect(on("2027-01-14")).toEqual({ kind: "source", url: sourceUrl });
    expect(on("2027-01-03")).toBeNull();
    expect(on("2027-02-01")).toBeNull();
  });
});
