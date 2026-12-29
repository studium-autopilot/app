import {
  dashboardTiles,
  dueSoon,
  followedGroups,
  groupDepartmentsOf,
  registrations,
  weekAgenda,
  widgetSnapshot,
  type EventState,
  type IsoDate,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { calendarDates } from "../screens/dates/calendarDates";
import { eventTick } from "../screens/dates/eventTick";
import { dateChanges } from "./dateChanges";
import { planNotifications, remindedDates } from "./notificationPlan";
import { notificationText } from "./notificationText";
import { entryIds } from "./sharedWindows";
import { createStudyView } from "./studyView";
import { event, NOW, planData } from "./testing/planData";

const TODAY = "2026-11-09";
const GROUPS = [
  { id: "pruefungsamt", kind: "university" as const, department: "wiwi" },
  ...["geschichte", "politik", "sport", "anglistik"].map((department) => ({
    id: `pruefungsamt-${department}`,
    kind: "university" as const,
    department,
  })),
];

const window = (group: string, name: string, fields: Partial<StudyEvent> & { until?: IsoDate } = {}): StudyEvent => {
  const { until = "2027-01-18", ...rest } = fields;
  return event({
    id: `central:${name}`,
    source: "central",
    title: `Prüfungsanmeldung ${name} WS 2026/27`,
    category: "deadline",
    start: "2026-12-07",
    end: until,
    place: "Alma",
    groupId: group,
    info: `Text für ${name}.`,
    sourceUrl: `https://uni-tuebingen.de/${encodeURIComponent(name)}/`,
    registration: { kind: "exam", from: "2026-12-07", until },
    ...rest,
  });
};
const history = window("pruefungsamt-geschichte", "Geschichte");
const politics = window("pruefungsamt-politik", "Politikwissenschaft");
const sport = window("pruefungsamt-sport", "Sport");
const english = window("pruefungsamt-anglistik", "Anglistik und Amerikanistik");
const economics = window("pruefungsamt", "Haupttermin");

const ticked = (one: StudyEvent, state: Partial<EventState> = { done: true }): EventState => ({
  eventId: one.id,
  done: false,
  hidden: false,
  updatedAt: 0,
  ...state,
});

/** What the app hands its screens for a student of `departments`. */
function study(central: StudyEvent[], departments: string[], eventStates: EventState[] = []): StudyData {
  const { catalog, calendar, profile } = planData([]);
  const empty = { series: [], sessions: [] };
  const mine = new Set(departments);
  return createStudyView().study({
    ...{ catalog, calendar, profile, modules: [], central, offers: [], ilias: [], own: [], eventStates, courses: [] },
    interests: {
      followedGroups: followedGroups(new Map(), mine, GROUPS),
      hiddenTopics: new Set(),
      inDepartment: mine.has("wiwi"),
      departments: mine,
      groupDepartments: groupDepartmentsOf(GROUPS),
    },
    ...{ memberships: [], timetables: { central: empty, alma: empty }, hiddenSeries: new Set<string>() },
    ...{ iliasGroups: [], groupChoices: new Map<string, string>(), today: TODAY },
  });
}

const rows = (data: StudyData) =>
  registrations(data, TODAY, { horizon: "2027-03-31" }).map((row) => [row.event.title, row.closes, row.registered]);
const rings = (data: StudyData) => planNotifications(data, TODAY, NOW).map((one) => notificationText(one).body);
const both = "Prüfungsanmeldung Geschichte und Politikwissenschaft WS 2026/27";

describe("the exam registration of two subjects on the same days", () => {
  const pair = study([history, politics], ["geschichte", "politik"]);

  it("is one row and one reminder per moment, naming both", () => {
    expect(rows(pair)).toEqual([[both, "2027-01-18", false]]);
    expect(rings(pair)).toEqual([`${both}: ab heute`, `${both}: bis Mo 18.01.`, `${both}: bis morgen`]);
  });

  it("is one date on every screen, in the widgets and for the assistant", () => {
    const open = "2027-01-14";
    expect(calendarDates(pair, open).map((date) => date.title)).toEqual([both]);
    expect(dueSoon(pair, open)).toHaveLength(1);
    expect(weekAgenda(pair, open, "2027-01-11")).toHaveLength(1);
    expect(dashboardTiles(pair, open).nextDeadline?.event.title).toBe(both);
    const clock = { now: () => NOW };
    expect(widgetSnapshot(pair, { series: [], sessions: [] }, clock).due.map((due) => due.title)).toEqual([both]);
  });

  it("joins Wirtschaft's own window, which names no subject, and three subjects", () => {
    expect(rows(study([economics, sport], ["wiwi", "sport"]))).toEqual([
      ["Prüfungsanmeldung Sport und Wirtschaftswissenschaft WS 2026/27", "2027-01-18", false],
    ]);
    const three = [history, politics, sport];
    expect(rows(study(three, ["geschichte", "politik", "sport"]))).toEqual([
      ["Prüfungsanmeldung Geschichte, Politikwissenschaft und Sport WS 2026/27", "2027-01-18", false],
    ]);
    expect(rows(study([english, history], ["anglistik", "geschichte"]))[0]?.[0]).toBe(
      "Prüfungsanmeldung Anglistik und Amerikanistik, Geschichte WS 2026/27",
    );
  });

  it("keeps every entry with its text and source, and gives the assistant each subject's text", () => {
    const [one] = pair.events;
    expect(one?.sharedBy).toEqual([
      { subject: "Geschichte", event: history },
      { subject: "Politikwissenschaft", event: politics },
    ]);
    // In full for the assistant, a rule at a text's end included, and the second subject's page beside the row's link.
    const rule = `${"Ein Satz davor. ".repeat(12)}Für den 11.01. endet sie am 10.01.`;
    const [other] = study([history, { ...sport, info: rule }], ["geschichte", "sport"]).events;
    expect(other?.sourceUrl).toBe(history.sourceUrl);
    expect(other?.info).toBe(`Geschichte: Text für Geschichte.\nSport: ${rule} ${sport.sourceUrl}`);
  });

  it("ticks and clears both entries, and a tick on one from before leaves the other open", () => {
    const [one] = pair.events;
    const ids = [history.id, politics.id];
    expect(one && entryIds(one)).toEqual(ids);
    expect(one && eventTick(one, pair.events, [])).toMatchObject({ done: false, ticks: ids });

    const done = study([history, politics], ["geschichte", "politik"], [ticked(history), ticked(politics)]);
    expect(rows(done)).toEqual([[both, "2027-01-18", true]]);
    expect(rings(done)).toEqual([]);
    const [struck] = done.events;
    expect(struck && eventTick(struck, done.events, done.eventStates)).toMatchObject({ done: true, clears: ids });

    const before = study([history, politics], ["geschichte", "politik"], [ticked(history)]);
    expect(rows(before)).toEqual([
      [history.title, "2027-01-18", true],
      [politics.title, "2027-01-18", false],
    ]);
    expect(rings(before)).toHaveLength(3);
  });

  it("stays two rows where anything tells the windows apart, and one subject's is untouched", () => {
    const apart = (other: StudyEvent, departments = ["geschichte", "politik"], states: EventState[] = []) =>
      study([history, other], departments, states).events.every((each) => each.sharedBy === undefined);
    expect(apart(window("pruefungsamt-politik", "Politikwissenschaft", { until: "2027-01-10" }))).toBe(true);
    expect(apart({ ...politics, moduleCode: "POL1" })).toBe(true);
    expect(apart({ ...politics, place: "Online-Formular" })).toBe(true);
    expect(apart({ ...politics, estimated: true })).toBe(true);
    expect(apart({ ...politics, groupId: history.groupId as string })).toBe(true);
    expect(apart({ ...politics, title: `${politics.title}: alles außer Klausuren` })).toBe(true);
    expect(apart(politics, undefined, [ticked(politics, { hidden: true })])).toBe(true);
    expect(apart(politics)).toBe(false);
    expect(study([history, politics], ["geschichte"]).events).toEqual([history]);
    expect(study([economics], ["wiwi"]).events).toEqual([economics]);
  });

  it("tells a move once, also of one subject that then stands alone", () => {
    const marks = dateChanges(null, remindedDates(pair, TODAY), TODAY).marks;
    const told = (events: StudyEvent[]) =>
      dateChanges(marks, remindedDates(study(events, ["geschichte", "politik"]), TODAY), TODAY).changes.map(
        (change) => change.item.event.title,
      );
    const [later, laterToo] = [
      window("pruefungsamt-geschichte", "Geschichte", { until: "2027-01-25" }),
      window("pruefungsamt-politik", "Politikwissenschaft", { until: "2027-01-25" }),
    ];
    expect(told([history, politics])).toEqual([]);
    expect(told([later, laterToo])).toEqual([both]);
    expect(told([history, laterToo])).toEqual([politics.title]);
  });
});
