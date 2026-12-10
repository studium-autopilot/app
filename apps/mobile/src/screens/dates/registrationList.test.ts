import type { Registration, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { axisWindows, closesSoon, registrationGroups, windowStates, windowWhen } from "./registrationList";

const TODAY = "2026-11-11";
const window = (id: string, patch: Partial<Registration> & { optional?: boolean; registered?: boolean; kind?: "exam" | "course"; title?: string }): Registration => {
  const { optional = false, registered = false, kind = "course", title = id, ...rest } = patch;
  return {
    event: { id, title, optional, registration: { kind, ...(registered ? { registered } : {}) } } as unknown as StudyEvent,
    phase: "open",
    registered,
    eventIds: [id],
    // As `registrations` gives it: a window with its own end closes then.
    ...(rest.until !== undefined ? { closes: rest.until } : {}),
    ...rest,
  };
};

/** A talk's window that names only its opening, as `registrations` gives it: no `until`, closing with the talk on Fr 12.03. */
const talk = (phase: Registration["phase"], patch: Partial<Registration> = {}) => window("vortrag", { phase, from: "2027-03-01", closes: "2027-03-12", optional: true, ...patch });

describe("registrationGroups", () => {
  it("puts every open window before every closed one, the programme's before the voluntary ones in each phase", () => {
    const list = [window("a", { phase: "closed" }), window("b", { optional: true }), window("c", {}), window("d", { phase: "upcoming", optional: true })];
    expect(registrationGroups(list).map((g) => [g.phase, g.optional, g.items.map((r) => r.event.id).join()])).toEqual([
      ["open", false, "c"],
      ["open", true, "b"],
      ["upcoming", true, "d"],
      ["closed", false, "a"],
    ]);
  });

  it("puts a window the student is in last in its group, keeping the order of the others", () => {
    const list = [window("gruppe", { registered: true }), window("x", {}), window("y", {})];
    expect(registrationGroups(list)[0]?.items.map((r) => r.event.id)).toEqual(["x", "y", "gruppe"]);
  });
});

describe("axisWindows", () => {
  it("leaves a window the student is in out of the axis, so it doesn't stretch it to April", () => {
    const list = [window("gruppe", { registered: true, until: "2027-04-30" }), window("x", { until: "2026-11-15" })];
    expect(axisWindows(list, TODAY).map((r) => r.event.id)).toEqual(["x"]);
    expect(axisWindows([list[0] as Registration], TODAY).map((r) => r.event.id)).toEqual(["gruppe"]);
  });

  it("leaves out windows closed more than a week ago: the semester's closed rows would push today to the right", () => {
    const list = [window("alt", { phase: "closed", from: "2026-10-12", until: "2026-10-19" }), window("neu", { phase: "closed", until: "2026-11-06" }), window("x", { until: "2026-11-15" })];
    expect(axisWindows(list, TODAY).map((r) => r.event.id)).toEqual(["neu", "x"]);
  });

  it("keeps a talk's window that closed with the talk this week, by the day it closed, not its opening a fortnight back", () => {
    expect(axisWindows([talk("closed"), window("x", { until: "2027-03-20" })], "2027-03-15").map((r) => r.event.id)).toEqual(["vortrag", "x"]);
  });
});

// Review 21.11.: Anmeldungen said "läuft seit Mo 01.03." for a talk's window, then "vorbei", while Heute said "bis Fr 12.03.".
describe("a talk's window that names only its opening", () => {
  it("says the day it closes, while open, still to open and once closed", () => {
    expect(windowWhen(talk("open"), "2027-03-05")).toBe("läuft seit Mo 01.03. · bis Fr 12.03. · in 7 Tagen");
    expect(windowWhen(talk("upcoming"), "2027-02-20")).toBe("ab Mo 01.03. · in 9 Tagen · bis Fr 12.03.");
    expect(windowWhen(talk("closed"), "2027-03-15")).toBe("Mo 01.03. – Fr 12.03. · vor 3 Tagen");
  });

  it("says in amber that it closes within a week, unless the student is in", () => {
    expect(closesSoon(talk("open"), "2027-03-05")).toBe(true);
    expect(closesSoon(talk("open"), "2027-03-02")).toBe(false);
    expect(closesSoon(talk("open", { registered: true }), "2027-03-05")).toBe(false);
    expect(closesSoon(talk("closed"), "2027-03-15")).toBe(false);
  });
});

describe("windowStates and windowWhen", () => {
  it("names the student's group and that they are in, never what the title says", () => {
    expect(windowStates(window("t", { registered: true, title: "Tutorium Gruppe 2" }), { mixed: false, group: "Gruppe 2" })).toEqual([{ label: "angemeldet", tone: "good" }]);
    expect(windowStates(window("p", { kind: "exam", title: "Prüfungsanmeldung" }), { mixed: true, group: undefined })).toEqual([]);
    expect(windowStates(window("p", { kind: "exam", title: "Klausur B110" }), { mixed: true, group: undefined })).toEqual([{ label: "Prüfung", tone: "neutral" }]);
  });

  it("says a window's days are a guess, as Obsidian's table did", () => {
    const guess = window("b", { title: "Buddy-Programm: Anmeldung" });
    const estimated = { ...guess, event: { ...guess.event, estimated: true } };
    expect(windowStates(estimated, { mixed: false, group: undefined })).toEqual([{ label: "geschätzt", tone: "warn" }]);
  });

  it("says how long an open window runs, and nothing when neither end is known", () => {
    expect(windowWhen(window("x", { until: "2026-11-15" }), TODAY)).toBe("läuft · bis So 15.11. · in 4 Tagen");
    expect(windowWhen(window("x", {}), TODAY)).toBeNull();
    expect(windowWhen(window("x", { phase: "upcoming", from: "2026-12-07" }), TODAY)).toBe("ab Mo 07.12. · in 26 Tagen");
  });

  // Review o1 (12.11.): a window's start stood only in its bar; Obsidian's "Wann" named both ends.
  it("names both ends where they are known, the distance to the end that matters next", () => {
    expect(windowWhen(window("x", { from: "2026-10-27", until: "2026-11-30" }), TODAY)).toBe("läuft seit Di 27.10. · bis Mo 30.11. · in 19 Tagen");
    expect(windowWhen(window("x", { from: "2026-10-15" }), TODAY)).toBe("läuft seit Do 15.10.");
    expect(windowWhen(window("x", { phase: "upcoming", from: "2026-12-07", until: "2027-01-18" }), TODAY)).toBe("ab Mo 07.12. · in 26 Tagen · bis Mo 18.01.");
    expect(windowWhen(window("x", { phase: "closed", from: "2026-10-13", fromMinute: 960, until: "2026-10-25", untilMinute: 1439 }), TODAY)).toBe(
      "Di 13.10., 16:00 – So 25.10., 23:59 · vor 17 Tagen",
    );
  });
});
