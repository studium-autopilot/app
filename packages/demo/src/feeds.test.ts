import { describe, expect, it } from "vitest";
import { iliasDeadlineEvents } from "@studium-autopilot/core";
import { almaTimetable, iliasCalendar } from "@studium-autopilot/uni";
import { almaFeedUrl } from "./alma/pages";
import { almaTimetableFeed } from "./alma/timetable";
import { demoDay } from "./dates";
import { demoSetup } from "./testing";

/** Feeds the way the app gets them: links discovered through the logged-in sessions, then fetched. */
async function feeds() {
  const setup = demoSetup();
  await setup.verify();
  const iliasLink = await setup.client.calendarFeedUrl();
  const almaLink = await setup.alma.timetableFeedUrl();
  if (iliasLink.kind !== "ok" || almaLink.kind !== "ok") throw new Error("no feed links");
  const ilias = (await setup.ilias.fetchPage({ url: iliasLink.value })).body;
  const alma = (await setup.almaSession.fetchPage({ url: almaLink.value })).body;
  return { ilias, alma };
}

describe("demo feeds through the real ICS readers", () => {
  it("ILIAS calendar: deadlines in 2, 5 and 12 days, a group's sign-up window, sessions and course dates", async () => {
    const result = iliasCalendar((await feeds()).ilias, { until: "2027-03-31" });
    if (result.kind !== "calendar") throw new Error(result.kind);
    expect(result.deadlines.map((d) => [d.title, d.kind, d.date, d.minute])).toEqual([
      ["Abgabe Übungsblatt 3", "submission", "2026-11-04", 720],
      ["Abgabe Übungsblatt 4", "submission", "2026-11-11", 720],
      ["Hausaufgabe 2: Buchungssätze", "submission", "2026-11-14", 1435],
      ["Abgabe Übungsblatt 4", "feedback", "2026-11-18", 720],
      ["Problem Set 3", "submission", "2026-11-21", 1440],
    ]);
    expect(result.counts).toEqual({ deadlines: 5, unknownKind: 0, allDay: 0, cancelled: 0, windows: 1, entries: 3 });
    expect(result.warnings).toEqual([]);
    const modules: Record<string, string> = { "5310130": "S100", "5310131": "S100", "5310230": "B180", "5310530": "S220" };
    const events = iliasDeadlineEvents(result.deadlines, { moduleCodeOf: (ref) => modules[ref] ?? null });
    expect(events.map((e) => e.moduleCode)).toEqual(["S100", "S100", "B180", "S100", "S220"]);
  });

  it("Alma timetable: ten series this semester (the tutorial comes from ILIAS; a lecture of no module), one cancellation and one room change in the shown week", async () => {
    const result = almaTimetable((await feeds()).alma, { until: "2027-03-31" });
    if (result.kind !== "timetable") throw new Error(result.kind);
    const { series, sessions } = result.timetable;
    expect(series).toHaveLength(10);
    expect(new Set(series.map((s) => s.kind))).toEqual(new Set(["lecture", "exercise", "seminar"]));
    expect(series.filter((s) => s.moduleCode === undefined).map((s) => s.title)).toEqual(["Ringvorlesung Nachhaltigkeit"]);
    const week = sessions.filter((s) => s.date >= "2026-11-09" && s.date <= "2026-11-13");
    expect(week).toHaveLength(10);
    expect(week.filter((s) => s.status !== "normal").map((s) => [s.date, s.status, s.room])).toEqual([
      ["2026-11-10", "cancelled", "Neue Aula, Audimax"],
      ["2026-11-11", "changed", "Kupferbau, Hörsaal 25"],
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("Alma timetable: only within the lecture period, so the week after the last lectures is empty (Heute in the exam season)", () => {
    const at = (iso: string) => {
      const result = almaTimetable(almaTimetableFeed(demoDay({ now: () => Date.parse(iso) })), { until: "2027-09-30" });
      if (result.kind !== "timetable") throw new Error(result.kind);
      return result.timetable.sessions.filter((s) => s.status !== "cancelled").map((s) => s.date).sort();
    };
    // WS 2026/27: lectures 12.10.2026 to 06.02.2027.
    const february = at("2027-02-08T09:00:00Z");
    expect(february.at(-1)! <= "2027-02-06").toBe(true);
    expect(february.filter((date) => date >= "2027-02-01")).toHaveLength(10);
    expect(at("2026-10-20T09:00:00Z")[0]).toBe("2026-10-12");
  });

  // Alma's real feed (packages/uni/fixtures/ics/alma-timetable.ics, 03.11.2026) lists every date from 23.12. to 06.01. as an EXDATE.
  it("Alma timetable: the Christmas break left out as Alma's export does, so no session is held in it", () => {
    // The shown week before, in and after the break. A rule starts and ends on a teaching day, so on 25.01. (first date four
    // weeks before: 28.12.) every rule starts after the break and lists none of it.
    for (const [iso, listed] of [["2026-11-16T09:00:00Z", true], ["2026-12-28T09:00:00Z", true], ["2027-01-25T09:00:00Z", false]] as const) {
      const result = almaTimetable(almaTimetableFeed(demoDay({ now: () => Date.parse(iso) })), { until: "2027-09-30" });
      if (result.kind !== "timetable") throw new Error(result.kind);
      const inBreak = result.timetable.sessions.filter((s) => s.date >= "2026-12-23" && s.date <= "2027-01-06");
      expect(inBreak.filter((s) => s.status !== "cancelled"), iso).toEqual([]);
      expect(inBreak.length > 0, iso).toBe(listed);
      expect(result.warnings, iso).toEqual([]);
    }
  });

  it("answers dead links like the real servers: ILIAS with an empty page, Alma with an empty calendar", async () => {
    const setup = demoSetup();
    await setup.verify();
    const ilias = await setup.ilias.fetchPage({ url: "https://ovidius.uni-tuebingen.de/calendar.php?client_id=pr02&token=dead&limited=1" });
    expect([ilias.status, ilias.body]).toEqual([200, ""]);
    expect(iliasCalendar(ilias.body, { until: "2027-03-31" })).toEqual({ kind: "not-calendar" });
    const alma = await setup.almaSession.fetchPage({ url: almaFeedUrl().replace(/hash=[^&]+/, "hash=dead") });
    expect(almaTimetable(alma.body, { until: "2027-03-31" })).toMatchObject({ kind: "timetable", timetable: { series: [], sessions: [] } });
  });
});
