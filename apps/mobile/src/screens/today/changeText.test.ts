import { describe, expect, it } from "vitest";
import type { SessionChange, SessionChangeGroup } from "@studium-autopilot/core";
import { iliasChangesText, timetableChangesText } from "../../services/notificationText";
import { changeMeta, changesLine, changeState } from "./changeText";

/** Monday 16 November 2026. */
const TODAY = "2026-11-16";
const slot = { startMinute: 600, endMinute: 720, room: "Hörsaal 9", cancelled: false };
const base = { seriesId: "alma:b180", moduleCode: "B180", courseKind: "lecture" as const, at: 0, told: false };

function group(change: Omit<SessionChange, "id" | "seriesId" | "courseKind" | "at" | "told"> & Partial<SessionChange>, dates = [change.date]): SessionChangeGroup {
  const first = { ...base, id: `x|${change.date}`, ...change } as SessionChange;
  return { first, dates, ids: dates.map((d) => `x|${d}`) };
}

const cancelled = group({ kind: "cancelled", date: "2026-11-17", before: slot, after: { ...slot, cancelled: true } });
const roomMoved = group({ kind: "moved", date: "2026-11-19", room: true, time: false, before: slot, after: { ...slot, room: "Hörsaal 21" } }, ["2026-11-19", "2026-11-26"]);
const timeMoved = group({ kind: "moved", date: "2026-11-16", moduleCode: "S100", courseKind: "exercise", room: false, time: true, before: slot, after: { ...slot, startMinute: 735, endMinute: 825 } });
const added = group({ kind: "added", date: "2026-11-20", moduleCode: undefined, courseKind: "tutorial", before: null, after: { ...slot, startMinute: 855, endMinute: 945 } });
const reinstated = group({ kind: "reinstated", date: "2026-11-24", before: { ...slot, cancelled: true }, after: slot });

describe("lock-screen texts of changes", () => {
  it("name only the module code and the kind, the day and what changed", () => {
    expect(timetableChangesText([cancelled], TODAY)).toEqual({ title: "Fällt aus", body: "B180 Vorlesung fällt morgen aus" });
    expect(timetableChangesText([timeMoved], TODAY)).toEqual({ title: "Zeit geändert", body: "S100 Übung heute: Zeit geändert, 12:15–13:45" });
    expect(timetableChangesText([roomMoved], TODAY)).toEqual({ title: "Raum geändert", body: "B180 Vorlesung ab Do 19.11.: Raum geändert" });
    expect(timetableChangesText([added], TODAY).body).toBe("Tutorium: neuer Termin am Fr 20.11., 14:15–15:45");
    expect(timetableChangesText([reinstated], TODAY).body).toBe("B180 Vorlesung findet am Di 24.11. doch statt, 10:00–12:00");
  });

  it("batch several changes, counting what doesn't fit", () => {
    const text = timetableChangesText([cancelled, roomMoved, timeMoved, added, reinstated], TODAY);
    expect(text.title).toBe("Stundenplan geändert");
    expect(text.body.split("\n")).toEqual([
      "B180 Vorlesung fällt morgen aus",
      "B180 Vorlesung ab Do 19.11.: Raum geändert",
      "S100 Übung heute: Zeit geändert, 12:15–13:45",
      "und 2 weitere",
    ]);
    expect(timetableChangesText([group({ ...cancelled.first }, ["2026-11-17", "2026-11-24"])], TODAY).body).toBe("B180 Vorlesung fällt 2-mal aus, ab morgen");
  });

  it("never show a room or an ILIAS title", () => {
    for (const g of [cancelled, roomMoved, timeMoved, added, reinstated]) expect(timetableChangesText([g], TODAY).body).not.toMatch(/Hörsaal|Beispiel/);
    expect(iliasChangesText([{ moduleCode: "S100", coursePage: 1, text: 0, fresh: 0 }])).toEqual({ title: "Änderung in ILIAS", body: "S100: Kursseite geändert" });
    expect(
      iliasChangesText([
        { moduleCode: "S100", coursePage: 1, text: 1, fresh: 1 },
        { moduleCode: "B180", coursePage: 0, text: 0, fresh: 2 },
        { moduleCode: null, coursePage: 0, text: 1, fresh: 0 },
      ]),
    ).toEqual({ title: "Änderungen in ILIAS", body: "S100: Kursseite und 2 weitere Änderungen\nB180: 2 neue Einträge\nText geändert" });
  });
});

describe("Änderungen on Heute and in the list", () => {
  it("counts a course's change on several days once and names a single one", () => {
    expect(changesLine([cancelled], 2, TODAY)).toEqual({ title: "3 Änderungen", meta: "B180 Vorlesung fällt morgen aus · 2 in ILIAS" });
    expect(changesLine([cancelled, roomMoved], 0, TODAY)).toEqual({ title: "2 Änderungen", meta: "2 im Stundenplan" });
    expect(changesLine([], 1, TODAY)).toEqual({ title: "1 Änderung", meta: "1 in ILIAS" });
  });

  it("says in a row what changed and what it was", () => {
    expect([changeState(cancelled), changeMeta(cancelled, TODAY)]).toEqual([{ label: "fällt aus", tone: "warn" }, "Vorlesung · 10:00–12:00 · Hörsaal 9"]);
    expect(changeMeta(roomMoved, TODAY)).toBe("Vorlesung · 2 Termine bis Do 26.11. · 10:00–12:00 · Hörsaal 21 statt Hörsaal 9");
    expect(changeMeta(timeMoved, TODAY)).toBe("Übung · 12:15–13:45 statt 10:00–12:00 · Hörsaal 9");
    expect(changeState(reinstated)).toEqual({ label: "findet statt", tone: "good" });
  });

  it("writes the rooms in the timetable's one form, as the week does (review o2)", () => {
    const moved = group({ kind: "moved", date: "2026-11-19", room: true, time: false, before: { ...slot, room: "Beispielbau HS 1" }, after: { ...slot, room: "Hörsaal 21 (Beispielbau)" } });
    expect(changeMeta(moved, TODAY)).toBe("Vorlesung · 10:00–12:00 · Beispielbau, Hörsaal 21 statt Beispielbau, Hörsaal 1");
  });
});
