import { describe, expect, it } from "vitest";
import { adaptEvent, planExamId } from "./adaptV1/events";
import { dayNear, parsePlace } from "./adaptV1/placeText";
import type { V1Event } from "./schemas/events";

const BASE: V1Event = {
  id: "2026-10-13-x",
  titel: "Termin",
  datum: "2026-10-13",
  kategorie: "Veranstaltung",
  status: "offiziell",
  inoffiziell: false,
  bereich: undefined,
  gruppe: undefined,
  thema: undefined,
  fuer: undefined,
};
const deadline = (titel: string, ort: string, bis?: string) =>
  adaptEvent({ ...BASE, titel, kategorie: "Frist", ort, ...(bis ? { bis } : {}) });

describe("parsePlace and dayNear", () => {
  it("extracts times, closing windows, registration deadlines, and nearest year", () => {
    expect(parsePlace("10:00–12:00 · Audimax", "2026-10-13")).toEqual({
      opens: false,
      startMinute: 600,
      endMinute: 720,
      place: "Audimax",
    });
    expect(parsePlace("ab 16:00 · bis 25.10., 23:59 · ILIAS", "2026-10-13")).toEqual({
      opens: true,
      startMinute: 960,
      until: { date: "2026-10-25", minute: 1439 },
      place: "ILIAS",
    });
    expect(parsePlace("15:30–19:00 · Ort · Anmeldung bis 15.11.", "2026-10-13")).toMatchObject({
      startMinute: 930,
      endMinute: 1140,
      registrationUntil: { date: "2026-11-15" },
    });
    expect(dayNear("22", "01", undefined, "2026-12-24")).toBe("2027-01-22");
    expect(dayNear("29", "02", undefined, "2027-10-13")).toBe("2028-02-29");
    expect(dayNear("29", "02", undefined, "2026-10-13")).toBeNull();
  });
});

describe("adaptEvent", () => {
  it("maps exams, interim tests, resits, unofficial estimates, look-ups, and Orientierungsprüfung cohorts", () => {
    expect(
      adaptEvent({
        ...BASE,
        titel: "Klausur S100",
        datum: "2027-02-08",
        ort: "12:00–13:30 · Raum",
        kategorie: "Prüfung",
        status: "geschätzt",
        code: "S100",
      }),
    ).toMatchObject({
      id: "central:2026-10-13-x",
      category: "exam",
      startMinute: 720,
      endMinute: 810,
      estimated: true,
      moduleCode: "S100",
    });
    expect(adaptEvent({ ...BASE, titel: "Zwischentest 1 S100", kategorie: "Prüfung" })).toMatchObject({
      interimTest: true,
      resit: false,
    });
    expect(adaptEvent({ ...BASE, titel: "Nachholtermin WS 2026/27", kategorie: "Prüfung" })).toMatchObject({
      resit: true,
    });
    expect(adaptEvent({ ...BASE, inoffiziell: true })).toMatchObject({ estimated: true, unofficial: true });
    expect(adaptEvent({ ...BASE, titel: "Prüfungstermine SS 2027 prüfen", kategorie: "Frist" }).lookUp).toBe(true);
    expect(adaptEvent({ ...BASE, titel: "Exposé einreichen", kategorie: "Frist" }).lookUp).toBeUndefined();
    expect(
      adaptEvent({ ...BASE, titel: "Orientierungsprüfung: Frist", kategorie: "Frist", datum: "2028-09-30" })
        .orientationCohort,
    ).toBe("WS 2026/27");
    expect(adaptEvent({ ...BASE, titel: "Infoabend Orientierungsprüfung" }).orientationCohort).toBeUndefined();
  });

  it("reads registration windows, multi-day closing times, course semester enrollment, and planExamId", () => {
    expect(
      deadline("Tutorien-Anmeldung B180 (ILIAS)", "ab 16:00 · bis 25.10., 23:59 · ILIAS", "2026-10-25").registration,
    ).toEqual({ kind: "course", from: "2026-10-13", fromMinute: 960, until: "2026-10-25", untilMinute: 1439 });
    expect(deadline("Anmeldung Führung", "ab 10:00 · bis 16:00 · Online").registration).toEqual({
      kind: "course",
      from: "2026-10-13",
      fromMinute: 600,
      until: "2026-10-13",
      untilMinute: 960,
    });
    const sheet = deadline("Abgabe Blatt 3", "bis 12:00 · ILIAS", "2026-10-15");
    expect([sheet.start, sheet.startMinute, sheet.end, sheet.endMinute]).toEqual([
      "2026-10-13",
      undefined,
      "2026-10-15",
      720,
    ]);
    expect(
      adaptEvent({
        ...BASE,
        titel: "Belegfrist X100 Kurs",
        kategorie: "Frist",
        ort: "Alma",
        datum: "2027-02-01",
        bis: "2027-03-20",
        code: "X100",
        semester: "SS 2027",
      }).enrollsIn,
    ).toEqual({ semester: "SS 2027", title: "Kurs" });
    expect(planExamId({ id: "central:pruefungsplan-ws-2026-27-b321b-ht-anmeldung" })).toBe(
      "central:pruefungsplan-ws-2026-27-b321b-ht",
    );
    expect(planExamId({ id: "own:pruefungsplan-ws-2026-27-b321b-ht-anmeldung" })).toBeUndefined();
  });
});
