import { publishedCalendar, weekGrid, type Session } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { session, timetable, TODAY } from "../world/fixtures";
import { weekFacts } from "./weekFacts";

const now = { date: TODAY, minute: 600 };
const facts = (more: readonly Session[] = [], due: { date: string; title: string } | null = null) => {
  const changed = new Set(more.map((one) => `${one.seriesId} ${one.date}`));
  const sessions = [...timetable.sessions.filter((one) => !changed.has(`${one.seriesId} ${one.date}`)), ...more];
  const grid = weekGrid({ ...timetable, sessions }, publishedCalendar(), "2026-11-09", now);
  return weekFacts({ grid, nameOf: (item) => item.title, now, due });
};

describe("what this week holds", () => {
  it("counts it, and a quiet week has no news", () => {
    expect(facts()).toEqual({ counted: "2 Vorlesungen und 2 Übungen.", news: null });
  });

  it("names the deadline of this week, unless it is over", () => {
    const due = { date: "2026-11-12", title: "Übungsblatt 3" };
    expect(facts([], due)).toEqual({
      counted: "2 Vorlesungen, 2 Übungen und 1 Abgabe.",
      news: { title: "Abgabe morgen.", text: "Übungsblatt 3", of: null },
    });
    expect(facts([], { ...due, date: "2026-11-10" }).news).toBeNull();
  });

  it("puts a lecture that is off first, and doesn't count it", () => {
    const off = session("probe", "2026-11-12", "10:15", "11:45", { status: "cancelled" });
    const { counted, news } = facts([off], { date: "2026-11-13", title: "Übungsblatt 3" });
    expect(counted).toBe("1 Vorlesung, 2 Übungen und 1 Abgabe.");
    expect(news).toEqual({ title: "Probenwesen fällt morgen aus.", text: null, of: "probe 2026-11-12" });
  });

  it("says nothing of what was off before today", () => {
    expect(facts([session("beispiel", "2026-11-09", "08:15", "09:45", { status: "cancelled" })]).news).toBeNull();
  });
});
