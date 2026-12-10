import type { Registration, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { registrationLine } from "./eventText";

const TODAY = "2026-11-11";

const withWindow = (registration: StudyEvent["registration"], fields: Partial<StudyEvent> = {}): StudyEvent => ({
  id: "central:x",
  source: "central",
  title: "Prüfungsanmeldung",
  category: "deadline",
  start: "2026-12-07",
  optional: false,
  estimated: false,
  resit: false,
  interimTest: false,
  cancelled: false,
  ...(registration ? { registration } : {}),
  ...fields,
});

describe("registrationLine", () => {
  it("is amber while the window is open or coming", () => {
    expect(registrationLine(withWindow({ from: "2026-12-07", until: "2027-01-18" }), TODAY)).toEqual({ text: "Anmeldung ab 07.12.2026 bis 18.01.2027", tone: "warn" });
  });

  it("is green and says so for a group the student is in, and muted once the window closed", () => {
    expect(registrationLine(withWindow({ until: "2027-04-30", registered: true }), TODAY)?.tone).toBe("good");
    expect(registrationLine(withWindow({ until: "2027-04-30", registered: true }), TODAY)?.text.startsWith("angemeldet")).toBe(true);
    expect(registrationLine(withWindow({ until: "2026-11-01" }), TODAY)?.tone).toBe("muted");
  });

  // Review 21.11.: on 15.03. Anmeldungen said the talk's window was over, but its detail still said amber "Anmeldung ab
  // 01.03.2027" with no end: it read only the window's own `until`, which such a window lacks.
  it("ends a talk's window that names only its opening on the talk's day, amber until then and muted after", () => {
    const talk = withWindow({ from: "2027-03-01" }, { title: "Vortrag Stadtökonomie", category: "event", start: "2027-03-12", startMinute: 1095 });
    expect(registrationLine(talk, "2027-03-05")).toEqual({ text: "Anmeldung ab 01.03.2027 bis 12.03.2027", tone: "warn" });
    expect(registrationLine(talk, "2027-03-12")?.tone).toBe("warn");
    expect(registrationLine(talk, "2027-03-15")).toEqual({ text: "Anmeldung ab 01.03.2027 bis 12.03.2027", tone: "muted" });
    // A window that is its own entry names no other end and stays open.
    expect(registrationLine(withWindow({ kind: "course", from: "2026-10-01" }, { title: "Tutorien-Anmeldung", start: "2026-10-01" }), TODAY)).toEqual({ text: "Anmeldung ab 01.10.2026", tone: "warn" });
  });

  // Review 21.11. (F2-3): a talk's "Anmeldestart" entry, opened from Termine, stayed amber "Anmeldung ab …" with no end long
  // after Anmeldungen said its window closed with the talk.
  it("ends an entry's window as its row in Anmeldungen does, the talk's day for a talk's \"Anmeldestart\" entry", () => {
    const talk = withWindow({ from: "2027-03-01" }, { id: "central:talk", title: "Vortrag Stadtökonomie", category: "event", start: "2027-03-12" });
    const entry = withWindow({ from: "2027-03-01" }, { id: "central:start", title: "Anmeldestart Vortrag Stadtökonomie", start: "2027-03-01" });
    // As `registrationRow` gives it (core's tests): named by the talk, closing with it.
    const row: Registration = { event: talk, from: "2027-03-01", closes: "2027-03-12", phase: "closed", registered: false, eventIds: [entry.id, talk.id] };
    expect(registrationLine(entry, "2027-03-15", row)).toEqual({ text: "Anmeldung ab 01.03.2027 bis 12.03.2027", tone: "muted" });
    expect(registrationLine(entry, "2027-03-15")).toEqual({ text: "Anmeldung ab 01.03.2027", tone: "warn" });
  });

  it("says nothing without a window", () => {
    expect(registrationLine(withWindow(undefined), TODAY)).toBeNull();
    expect(registrationLine(withWindow({ kind: "exam" }), TODAY)).toBeNull();
  });
});
