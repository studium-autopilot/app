import { berlinToUtc, toBerlin, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { WidgetLearning } from "../src/services/widgetLearning";
import { widgetColours } from "./colours";
import { learnAt, learnProps } from "./learn";
import { classProps } from "./nextClass";
import { widgetTimelines } from "./timeline";

const colours = widgetColours();
const at = (date: string, clock: string) => {
  const [h, m] = clock.split(":").map(Number);
  return { date, minute: (h ?? 0) * 60 + (m ?? 0) };
};
const ms = (date: string, clock: string) => berlinToUtc(date, at(date, clock).minute);

function session(date: string, start: string, end: string, extra: Partial<WidgetSession> = {}): WidgetSession {
  return {
    date,
    startMinute: at(date, start).minute,
    endMinute: at(date, end).minute,
    moduleCode: "B110",
    moduleName: "BWL",
    kind: "lecture",
    room: "Kupferbau HS 25",
    colour: 1,
    online: false,
    cancelReason: null,
    exception: false,
    placeholder: false,
    ...extra,
  };
}

// Monday 9 November 2026.
const snapshot: WidgetSnapshot = {
  generatedAt: ms("2026-11-09", "09:30"),
  today: "2026-11-09",
  weeks: [
    {
      monday: "2026-11-09",
      isoWeek: 46,
      empty: null,
      sessions: [
        session("2026-11-09", "10:15", "11:45"),
        session("2026-11-09", "14:15", "15:45", { moduleCode: "S100", kind: "exercise", room: "Hörsaal 9", exception: true }),
        session("2026-11-10", "08:15", "09:45", { cancelReason: "cancelled", exception: true }),
        session("2026-11-10", "16:15", "17:45", { moduleCode: undefined, kind: "seminar", room: undefined, online: true }),
        session("2026-11-12", "10:15", "11:45", { placeholder: true }),
      ],
    },
    { monday: "2026-11-16", isoWeek: 47, empty: null, sessions: [session("2026-11-18", "10:15", "11:45")] },
    { monday: "2026-11-23", isoWeek: 48, empty: { kind: "lectureFree" }, sessions: [] },
  ],
  due: [],
};

describe("next class", () => {
  it("names the next session by code and kind with its room, never the course title", () => {
    expect(classProps(snapshot, at("2026-11-09", "09:30")).items).toEqual([
      {
        title: "B110 · Vorlesung",
        code: "B110",
        when: "heute 10:15–11:45",
        start: "10:15",
        day: "heute",
        room: "Kupferbau HS 25",
        changed: false,
        inline: "10:15 B110 · Kupferbau HS 25",
      },
    ]);
  });

  it("keeps a running session until it ends, and marks a changed one", () => {
    expect(classProps(snapshot, at("2026-11-09", "11:00")).items[0]).toMatchObject({ when: "jetzt bis 11:45", day: "jetzt", inline: "jetzt B110 · Kupferbau HS 25" });
    expect(classProps(snapshot, at("2026-11-09", "11:45")).items[0]).toMatchObject({ title: "S100 · Übung", room: "Hörsaal 9", changed: true });
  });

  it("skips cancelled sessions and placeholders, names a session without a module by its kind, an online one as such", () => {
    const tuesday = classProps(snapshot, at("2026-11-09", "18:00")).items[0];
    expect(tuesday).toMatchObject({ title: "Seminar", code: "Seminar", when: "morgen 16:15–17:45", day: "morgen", room: "online", inline: "morgen 16:15 Seminar · online" });
    const later = classProps(snapshot, at("2026-11-10", "18:00")).items[0];
    expect(later).toMatchObject({ when: "Mi 18.11. 10:15–11:45", day: "Mi", inline: "Mi 10:15 B110 · Kupferbau HS 25" });
  });

  it("says why there is nothing once the snapshot's weeks hold no more sessions", () => {
    expect(classProps(snapshot, at("2026-11-23", "08:00"))).toEqual({ items: [], empty: "vorlesungsfrei" });
  });
});

describe("Lernen", () => {
  const plan = (open: number[], spent = 0) => ({ today: open.map((minutes) => ({ minutes })), spent });

  it("says the open time and the cards due, the way Heute's tile does", () => {
    expect(learnProps(plan([15, 10]), 16, colours)).toMatchObject({
      value: "25 Min.",
      cards: "16 Karten",
      progress: "noch nichts abgehakt",
      line: "25 Min. · 16 Karten",
      count: "16",
    });
    expect(learnProps(plan([45], 30), 0, colours)).toMatchObject({ value: "45 Min.", cards: "", progress: "30 Min. geschafft", line: "45 Min." });
  });

  it("names the cards when no time is open, and a done or empty day", () => {
    expect(learnProps(plan([]), 1, colours)).toMatchObject({ value: "1 Karte", cards: "", progress: "", line: "1 Karte", count: "1" });
    expect(learnProps(plan([], 40), 3, colours)).toMatchObject({ value: "3 Karten", progress: "Für heute geschafft" });
    expect(learnProps(plan([], 40), 0, colours)).toMatchObject({ value: "geschafft", progress: "40 Min. abgehakt", line: "Für heute geschafft" });
    expect(learnProps(plan([]), 0, colours)).toMatchObject({ value: "nichts eingeplant", progress: "", line: "nichts eingeplant", count: "0" });
  });

  const learning: WidgetLearning = {
    plan: [
      { date: "2026-11-09", today: [{ minutes: 25 }], spent: 10 },
      { date: "2026-11-10", today: [{ minutes: 60 }], spent: 0 },
    ],
    cards: [
      { from: ms("2026-11-09", "09:30"), count: 16 },
      { from: ms("2026-11-10", "04:00"), count: 30 },
    ],
  };

  it("turns the plan over at midnight and the cards at the learning day's start", () => {
    expect(learnAt(learning, ms("2026-11-09", "23:00"), colours)).toMatchObject({ value: "25 Min.", cards: "16 Karten" });
    expect(learnAt(learning, ms("2026-11-10", "01:00"), colours)).toMatchObject({ value: "1 Std.", cards: "16 Karten", progress: "noch nichts abgehakt" });
    expect(learnAt(learning, ms("2026-11-10", "04:00"), colours)).toMatchObject({ value: "1 Std.", cards: "30 Karten" });
    // Past the days the app computed: no plan, the last count of cards.
    expect(learnAt(learning, ms("2026-11-12", "10:00"), colours)).toMatchObject({ value: "30 Karten" });
  });

  it("has a timeline entry at each change, and the next-class timeline one at each session start and end", () => {
    const { learn, nextClass } = widgetTimelines(snapshot, learning);
    expect(learn.slice(0, 3).map((entry) => toBerlin(entry.date.getTime()))).toEqual([
      at("2026-11-09", "09:30"),
      at("2026-11-10", "00:00"),
      at("2026-11-10", "04:00"),
    ]);
    expect(nextClass.slice(0, 4).map((entry) => toBerlin(entry.date.getTime()))).toEqual([
      at("2026-11-09", "09:30"),
      at("2026-11-09", "10:15"),
      at("2026-11-09", "11:45"),
      at("2026-11-09", "14:15"),
    ]);
  });
});
