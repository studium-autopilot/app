import type { Registration, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { calendarDates } from "./calendarDates";
import { rowDay } from "./calendarModel";
import { examWindow, registrationStudy } from "./testing/registrationStudy";
import { closesSoon, windowLine, windowStates, windowWhen } from "./windowWords";

const TODAY = "2026-11-16";
function row(from: string, until?: string, patch: Partial<StudyEvent> = {}, minutes: Partial<Registration> = {}) {
  const event = examWindow("x", from, until, {
    title: "Tutorien-Anmeldung",
    ...patch,
    registration: { kind: "course", from, ...(until ? { until } : {}), ...minutes },
  });
  const date = calendarDates(registrationStudy([], [event]), TODAY)[0];
  if (!date?.window) throw new Error("expected a window");
  return { window: date.window, day: rowDay(date, true) };
}

describe("a registration's row", () => {
  it("leads with the days left, amber in the last week, and leaves the date block its day", () => {
    const { window, day } = row("2026-11-09", "2026-11-30", {}, { untilMinute: 1439 });
    expect(windowLine(window, TODAY, day)).toEqual({ lead: "noch 14 Tage", rest: "bis 23:59 · seit Mo 09.11." });
    expect(windowLine(window, "2026-11-30", null).lead).toBe("endet heute");
    expect(closesSoon(window, TODAY)).toBe(false);
    expect(closesSoon(window, "2026-11-24")).toBe(true);
    expect(windowWhen(window, TODAY)).toBe("läuft seit Mo 09.11. · bis Mo 30.11., 23:59 · in 14 Tagen");
  });

  it("says when a coming one opens and that one has no end", () => {
    const tomorrow = row("2026-11-17", "2026-11-30", {}, { fromMinute: 540 }).window;
    expect(windowLine(tomorrow, TODAY, "2026-11-17")).toEqual({
      lead: "öffnet morgen",
      rest: "ab 09:00 · bis Mo 30.11.",
    });
    expect(windowLine(row("2026-10-15").window, TODAY, null)).toEqual({
      lead: null,
      rest: "läuft seit Do 15.10. · ohne Enddatum",
    });
  });

  it("keeps the group, angemeldet, geschätzt and freiwillig as words", () => {
    const { window } = row("2026-11-09", "2026-11-30", { estimated: true, optional: true });
    expect(windowStates({ ...window, registered: true }, "Gruppe 2").map((state) => state.label)).toEqual([
      "Gruppe 2",
      "angemeldet",
      "geschätzt",
      "freiwillig",
    ]);
  });
});
