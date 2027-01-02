import { dashboardTiles, dueSoon, registrations, weekAgenda, widgetSnapshot } from "@studium-autopilot/core";
import type { EventState, StudyData, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { calendarDates } from "../screens/dates/calendarDates";
import { monthEntries } from "../screens/dates/calendarModel";
import { chipText, linesHold } from "../ui/charts/pure";
import { dateChanges } from "./dateChanges";
import { planNotifications, remindedDates } from "./notificationPlan";
import { notificationText } from "./notificationText";
import { widgetColours } from "../../widgets/colours";
import { widgetSizes } from "../../widgets/size";
import { nextProps, todayProps } from "../../widgets/today";
import { DAY, entry, page } from "./testing/almaStudy";
import { NOW } from "./testing/planData";
import { study, ticked, TODAY, window } from "./testing/sharedWindows";

const history = window("pruefungsamt-geschichte", "Geschichte");
const politics = window("pruefungsamt-politik", "Politikwissenschaft");
const sport = window("pruefungsamt-sport", "Sport");
const english = window("pruefungsamt-anglistik", "Anglistik und Amerikanistik");
const economics = window("pruefungsamt", "Haupttermin");

const rows = (data: StudyData) =>
  registrations(data, TODAY, { horizon: "2027-03-31" }).map((row) => [row.event.title, row.closes, row.registered]);
const rings = (data: StudyData) => planNotifications(data, TODAY, NOW).map((one) => notificationText(one).body);
const AT = { date: TODAY, minute: 600 };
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

  it("keeps a ticked subject and an open one apart, each under its own name, on every screen", () => {
    const one = study([history, politics], ["geschichte", "politik"], [ticked(history)]);
    expect(rows(one)).toEqual([
      [history.title, "2027-01-18", true],
      [politics.title, "2027-01-18", false],
    ]);
    expect(rings(one)).toEqual(["ab heute", "bis Mo 18.01.", "bis morgen"].map((when) => `${politics.title}: ${when}`));
    const open = "2027-01-14";
    expect(dueSoon(one, open).map((due) => due.kind === "deadline" && due.deadline.event.title)).toEqual([
      politics.title,
    ]);
    expect(dashboardTiles(one, open).nextDeadline?.event.title).toBe(politics.title);
    const widgets = widgetSnapshot(one, { series: [], sessions: [] }, { now: () => NOW });
    expect(widgets.due.map((due) => due.title)).toEqual([politics.title]);
    expect(calendarDates(one, open).map((date) => date.title)).toContain(politics.title);

    const all = study([history, politics], ["geschichte", "politik"], [ticked(history), ticked(politics)]);
    expect(rows(all)).toEqual([[both, "2027-01-18", true]]);
    expect(rings(all)).toEqual([]);
  });

  describe("where its title has no room", () => {
    const pairOf = (first: string, second: string) =>
      study(
        [window("pruefungsamt-geschichte", first), window("pruefungsamt-politik", second)],
        ["geschichte", "politik"],
      );
    /** Without the line breaks and the hyphens set at them. */
    const plain = (text: string) => text.replace(/\u00ad|-\n/g, "").replace(/\s/g, " ");
    const short = "Prüfungsanmeldung für 2 Fächer";

    /** What the month's cell says, from the narrowest to one with room for everything. */
    const chips = (data: StudyData) => {
      const [entry] = monthEntries(calendarDates(data, TODAY), data, TODAY);
      if (!entry) throw new Error("expected a chip");
      const widths = Array.from({ length: 69 }, (_, i) => 60 + 5 * i);
      const texts = widths.map((width) => chipText(entry, null, (text) => linesHold(text, { width, size: 12 }, 2)));
      return [...new Set(texts.map((text) => plain(text)))];
    };

    it("says for how many subjects it is in the month's cells, or none of them", () => {
      expect(chips(pairOf("Geschichte", "Politikwissenschaft"))).toEqual(["Prüfungsanmeldung", short, both]);
    });

    it("leaves one subject's cells as they were", () => {
      expect(chips(study([history], ["geschichte"]))).toEqual([
        "Prüfungsanmeldung",
        "Prüfungsanmeldung Geschichte",
        history.title,
      ]);
    });

    it("never reads as one subject's in the widgets", () => {
      const seen = new Set<string>();
      for (const data of [pairOf("Medienwissenschaft", "Philosophie"), pairOf("Sport", "Sprachwissenschaft")])
        for (const width of [320, 375, 393, 430, 744, 1024]) {
          const snapshot = widgetSnapshot(data, { series: [], sessions: [] }, { now: () => NOW });
          const sizes = widgetSizes({ width, height: 2 * width });
          for (const item of [
            nextProps(snapshot, AT, widgetColours(), sizes).items[0],
            todayProps(snapshot, AT, widgetColours(), sizes).deadline[0],
          ])
            for (const text of [item?.head, item?.title]) seen.add(plain(text ?? ""));
        }
      expect(seen).toEqual(new Set(["Prüfungs…", "Prüfungsanmeldung", short]));
    });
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

  it("stands beside an exam Alma names the day of, each as it is alone", () => {
    const check = page([entry({ title: "S100 Statistik" })]);
    const departments = ["geschichte", "politik"];
    const exams = study([], departments, [], check).events;
    expect(exams.map((exam) => [exam.source, exam.start, exam.alma?.day])).toEqual([["alma", DAY, DAY]]);
    const { events } = study([history, politics], departments, [], check);
    expect(events).toHaveLength(2);
    expect(events).toEqual(expect.arrayContaining([...pair.events, ...exams]));
  });

  it("tells a move once, also of one subject that then stands alone", () => {
    const marks = dateChanges(null, remindedDates(pair, TODAY), TODAY).marks;
    const told = (events: StudyEvent[], states: EventState[] = []) =>
      dateChanges(marks, remindedDates(study(events, ["geschichte", "politik"], states), TODAY), TODAY).changes.map(
        (change) => change.item.event.title,
      );
    const [later, laterToo] = [
      window("pruefungsamt-geschichte", "Geschichte", { until: "2027-01-25" }),
      window("pruefungsamt-politik", "Politikwissenschaft", { until: "2027-01-25" }),
    ];
    expect(told([history, politics])).toEqual([]);
    expect(told([later, laterToo])).toEqual([both]);
    expect(told([history, laterToo])).toEqual([politics.title]);
    // Ticking one off moves nothing, and the open one's later move is still told.
    const states = [ticked(history)];
    expect(told([history, politics], states)).toEqual([]);
    expect(told([history, laterToo], states)).toEqual([politics.title]);
  });
});
