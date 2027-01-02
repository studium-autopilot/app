/** A Staatsexamen's state-exam dates stand among the student's dates whatever groups they follow, and stay the same list while nothing changed. */
import { bundledCatalog, profileInCatalog, publishedCalendar } from "@studium-autopilot/core";
import { expect, it } from "vitest";
import { createStudyView, type StudyInput } from "./studyView";

const NONE = { series: [], sessions: [] };
const input = (programme: string): StudyInput => {
  const catalog = bundledCatalog(programme);
  return {
    catalog,
    calendar: publishedCalendar(),
    profile: profileInCatalog(catalog, { programme, studyStart: "SS 2025", track: "open", leaveSemesters: [] }),
    modules: [],
    central: [],
    offers: [],
    interests: { followedGroups: new Set(), hiddenTopics: new Set(), inDepartment: false },
    ilias: [],
    own: [],
    eventStates: [],
    courses: [],
    memberships: [],
    timetables: { central: NONE, alma: NONE },
    hiddenSeries: new Set(),
    iliasGroups: [],
    groupChoices: new Map(),
    today: "2027-01-02",
  };
};

it("lists the M1's application and days for a student of medicine, and none for another programme", () => {
  const view = createStudyView();
  const given = input("stex-humanmedizin-po2016");
  const study = view.study(given);
  expect(study.events.map((event) => event.title)).toEqual(
    expect.arrayContaining(["Antrag auf Zulassung: M1", "M1 schriftlich, 1. Tag"]),
  );
  expect(view.study(given)).toBe(study);
  expect(createStudyView().study(input("ecoba-po2023")).events).toEqual([]);
});
