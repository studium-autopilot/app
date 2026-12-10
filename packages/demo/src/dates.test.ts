import { describe, expect, it } from "vitest";
import { addDays, type Clock } from "@studium-autopilot/core";
import { demoDay, iliasDay, lectureWeek, shortSemester } from "./dates";
import { MONDAY, demoSetup } from "./testing";
import { createDemoTransport } from "./transport";

const later = (clock: Clock, days: number): Clock => ({ now: () => clock.now() + days * 86_400_000 });
const SATURDAY = later(MONDAY, 5);

const get = (url: string) => ({ url, method: "GET" as const, headers: {}, body: null, redirect: "follow" as const, timeoutMs: 1, maxBytes: 1e7, signal: null });
const ILIAS_FEED = "https://ovidius.uni-tuebingen.de/calendar.php?client_id=pr02&token=Demo0Kalender0Schluessel0000001x&limited=1";
const starts = (feed: string, summary: string) =>
  feed.split("BEGIN:VEVENT").filter((event) => event.includes(`SUMMARY:${summary}`)).map((event) => /DTSTART;TZID=Europe\/Berlin:(\d{8})/.exec(event)?.[1]);

describe("demoDay", () => {
  it("reads Berlin wall time and shows next week from Saturday on", () => {
    expect(demoDay(MONDAY)).toEqual({ today: "2026-11-09", minute: 600, week: "2026-11-09", semester: "WS 2026/27", winter: "WS 2026/27" });
    expect(demoDay(SATURDAY)).toMatchObject({ today: "2026-11-14", week: "2026-11-16" });
    expect(demoDay({ now: () => Date.UTC(2027, 5, 1, 12) })).toMatchObject({ semester: "SS 2027", winter: "WS 2026/27" });
  });

  it("formats like ILIAS and Ovidius", () => {
    expect([iliasDay("2026-11-09", "2026-11-09"), iliasDay("2026-11-08", "2026-11-09"), iliasDay("2026-11-10", "2026-11-09")]).toEqual(["Heute", "Gestern", "Morgen"]);
    expect(iliasDay("2026-03-02", "2026-11-09")).toBe("2. Mär 2026");
    expect([shortSemester("WS 2026/27"), shortSemester("SS 2027")]).toEqual(["WS26/27", "SS27"]);
    expect([lectureWeek("2026-11-09"), lectureWeek("2026-08-10")]).toEqual([5, null]);
  });
});

describe("dates move with the clock", () => {
  it("keeps deadlines 2, 5 and 12 days ahead", async () => {
    for (const clock of [MONDAY, later(MONDAY, 30), later(MONDAY, 200)]) {
      const today = demoDay(clock).today;
      const feed = (await createDemoTransport({ clock }).text(get(ILIAS_FEED))).body;
      const compact = (days: number) => addDays(today, days).replace(/-/g, "");
      expect(starts(feed, "Abgabe Übungsblatt 4 (Abgabetermin)")).toEqual([compact(2)]);
      expect(starts(feed, "Hausaufgabe 2: Buchungssätze (Abgabetermin)")).toEqual([compact(5)]);
      // ILIAS writes the end of a day as 00:00 of the next one.
      expect(starts(feed, "Problem Set 3 (Abgabetermin)")).toEqual([compact(13)]);
    }
  });

  it("lists sessions in the shown week, also on a weekend and outside the lecture period", async () => {
    for (const clock of [MONDAY, SATURDAY, later(MONDAY, 270)]) {
      const { week } = demoDay(clock);
      const course = await demoSetup(clock).client.container({ refId: "5310100", type: "crs" });
      if (course.kind !== "ok") throw new Error(course.kind);
      const dates = course.value.items.flatMap((item) => (item.session ? [item.session.date] : []));
      expect(dates).toContain(week);
      expect(dates).toHaveLength(6);
    }
  });

  it("starts the Alma series four weeks before the shown week", async () => {
    const setup = demoSetup(later(MONDAY, 30));
    await setup.verify();
    const link = await setup.alma.timetableFeedUrl();
    if (link.kind !== "ok") throw new Error(link.kind);
    const feed = (await setup.almaSession.fetchPage({ url: link.value })).body;
    expect(feed).toContain("DTSTART;TZID=Europe/Berlin:20261110T080000"); // 2026-12-08 minus four weeks, Tuesday 08:00
    expect(feed).toContain("EXDATE;TZID=Europe/Berlin:20261208T080000");
  });
});
