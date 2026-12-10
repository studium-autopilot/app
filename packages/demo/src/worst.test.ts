import { bundledCatalog, catalogModule, publishedCalendar, semesterDates, type Clock } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { almaFeedUrl } from "./alma/pages";
import { createDemoTransport, type DemoTransportOptions } from "./transport";
import { demoUserData } from "./student/userData";
import { demoVariantOf, NORMAL_DEMO } from "./variant";
import { WORST_COURSE, WORST_EXAM_MODULE, WORST_FIRST_NAMES, WORST_ROOM, worstCalendar, worstCentralFile } from "./worst";

// Monday, 16.11.2026, 14:00 in Berlin.
const clock: Clock = { now: () => Date.UTC(2026, 10, 16, 13, 0) };

describe("the worst case", () => {
  it("is asked for as worst or worst-<name>; 1 is the normal demo, anything else none", () => {
    expect(demoVariantOf("1")).toEqual(NORMAL_DEMO);
    expect(demoVariantOf("worst")).toEqual({ data: "worst", firstName: WORST_FIRST_NAMES.three });
    expect(demoVariantOf("worst-hebrew")).toEqual({ data: "worst", firstName: WORST_FIRST_NAMES.hebrew });
    for (const value of ["worst-nobody", "0", "", null, undefined, "worst-"]) expect(demoVariantOf(value)).toBeNull();
  });

  it("gives the demo student its first name, a long to-do and three long dates, and keeps the rest", () => {
    const normal = demoUserData(clock);
    const worst = demoUserData(clock, { data: "worst", firstName: WORST_FIRST_NAMES.arabic });
    expect(normal.profile.firstName).toBeUndefined();
    expect(worst.profile.firstName).toBe(WORST_FIRST_NAMES.arabic);
    expect(worst.todos.length).toBe(normal.todos.length + 1);
    expect(worst.todos[0]?.text.length).toBeGreaterThanOrEqual(110);
    expect(worst.events.slice(normal.events.length).map((event) => [event.category, event.start])).toEqual([
      ["deadline", "2026-11-17"],
      ["exam", "2027-02-14"],
      ["event", "2026-11-19"],
    ]);
    expect(worst.events.at(-1)?.place).toBe(WORST_ROOM);
    expect(worst.moduleStates).toEqual(normal.moduleStates);
  });

  it("has an exam of the catalog's longest module title, after the normal demo's exams", () => {
    const longest = Math.max(...bundledCatalog().modules.map((module) => module.title.length));
    expect(catalogModule(bundledCatalog(), WORST_EXAM_MODULE.code)?.title).toBe(WORST_EXAM_MODULE.title);
    expect(WORST_EXAM_MODULE.title.length).toBe(longest);
    const worst = demoUserData(clock, { data: "worst", firstName: WORST_FIRST_NAMES.three });
    const exam = worst.events.find((event) => event.category === "exam" && event.moduleCode === WORST_EXAM_MODULE.code);
    expect(exam?.title).toBe(`Klausur ${WORST_EXAM_MODULE.code} ${WORST_EXAM_MODULE.title}`);
    // After the central data's S100 exam on Mo 08.02., the normal demo's last.
    expect(exam!.start > "2027-02-08").toBe(true);
  });

  it("frees days of the longest names in the coming fortnight of today's semester", () => {
    const calendar = worstCalendar(publishedCalendar(), "2026-11-16");
    const winter = semesterDates(calendar, "WS 2026/27");
    expect(winter.daysOff.slice(-4).map((day) => [day.kind, day.date])).toEqual([
      ["ascension", "2026-11-18"],
      ["easterMonday", "2026-11-20"],
      ["corpusChristi", "2026-11-25"],
      ["labourDay", "2026-11-27"],
    ]);
    expect(semesterDates(calendar, "SS 2027")).toEqual(semesterDates(publishedCalendar(), "SS 2027"));
  });

  it("moves copies of the longest central deadline and events to the coming days, and leaves other files alone", () => {
    const termine = {
      schema: 1,
      termine: [
        { id: "a", titel: "Kurze Frist", datum: "2026-12-01", kategorie: "Frist" },
        { id: "b", titel: "Eine sehr viel längere Frist", datum: "2026-12-02", bis: "2026-12-04", kategorie: "Frist" },
        { id: "c", titel: "Veranstaltung", datum: "2027-01-10", kategorie: "Veranstaltung" },
      ],
    };
    const worst = worstCentralFile("termine.json", termine, "2026-11-16") as typeof termine;
    expect(worst.termine.slice(3)).toEqual([
      { id: "worst-b", titel: "Eine sehr viel längere Frist", datum: "2026-11-17", bis: "2026-11-19", kategorie: "Frist" },
      { id: "worst-c", titel: "Veranstaltung", datum: "2026-11-19", kategorie: "Veranstaltung" },
    ]);
    expect(worstCentralFile("semester.json", termine, "2026-11-16")).toBe(termine);
    expect(worstCentralFile("termine.json", { schema: 1 }, "2026-11-16")).toEqual({ schema: 1 });
  });

  it("adds the longest course title and room to the Alma timetable", async () => {
    const feed = async (variant?: DemoTransportOptions["variant"]) => {
      const transport = createDemoTransport({ clock, ...(variant ? { variant } : {}) });
      const request = { url: almaFeedUrl(), method: "GET", headers: {}, body: null, redirect: "follow", timeoutMs: 1000, maxBytes: 1_000_000, signal: null } as const;
      return (await transport.text(request)).body;
    };
    expect(await feed()).not.toContain("UID:worst-t");
    const worst = await feed({ data: "worst", firstName: WORST_FIRST_NAMES.three });
    expect(worst).toContain("UID:worst-t@alma.demo");
    expect(worst.replace(/\r\n /g, "")).toContain(`SUMMARY:${WORST_COURSE}`);
  });
});
