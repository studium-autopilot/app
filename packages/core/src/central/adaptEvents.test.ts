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

describe("parsePlace (times and windows hidden in `ort`)", () => {
  it.each([
    ["10:00–12:00 · Audimax, Neue Aula", { startMinute: 600, endMinute: 720, place: "Audimax, Neue Aula" }],
    ["18:00 · Festsaal Neue Aula", { startMinute: 1080, place: "Festsaal Neue Aula" }],
    ["ab 17:00 (Einlass) · Neckawa, Wöhrdstr. 25", { startMinute: 1020, opens: true, place: "ab 17:00 (Einlass) · Neckawa, Wöhrdstr. 25" }],
    ["16:15–17:45 (Mo) und 12:15–13:45 (Di) · Tutorien S110", { startMinute: 975, endMinute: 1065, place: "16:15–17:45 (Mo) und 12:15–13:45 (Di) · Tutorien S110" }],
    ["12:00 (s.t.) · online (Zoom)", { startMinute: 720, place: "online (Zoom)" }],
    ["16:15–18:00 (16 c.t.) · Ort folgt", { startMinute: 975, endMinute: 1080, place: "Ort folgt" }],
    ["17:00, danach Markt der Möglichkeiten · Hörsaalzentrum", { startMinute: 1020, place: "danach Markt der Möglichkeiten · Hörsaalzentrum" }],
    ["14:00–19:00, Fr 20.11. 14:00–18:00 · Ort folgt", { startMinute: 840, endMinute: 1140, place: "Fr 20.11. 14:00–18:00 · Ort folgt" }],
    ["09:15 - 11:45 Uhr · Raum 3", { startMinute: 555, endMinute: 705, place: "Raum 3" }],
    ["bis 12:00 · Alma → Außerfakultäre Veranstaltungen", { startMinute: 720, closesMinute: 720, place: "Alma → Außerfakultäre Veranstaltungen" }],
    ["ab 16:00 · bis 25.10., 23:59 · ILIAS-Kurs B180", { startMinute: 960, opens: true, until: { date: "2026-10-25", minute: 1439 }, place: "ILIAS-Kurs B180" }],
    ["ab 15:00 · bis 30.10. 15:00 · ILIAS-Kurs E101", { startMinute: 900, opens: true, until: { date: "2026-10-30", minute: 900 }, place: "ILIAS-Kurs E101" }],
    ["bis 18.10. · Alma", { until: { date: "2026-10-18" }, place: "Alma" }],
    ["15:30–19:00 · Ort folgt · Anmeldung bis 15.11.", { startMinute: 930, endMinute: 1140, registrationUntil: { date: "2026-11-15" }, place: "Ort folgt · Anmeldung bis 15.11." }],
    ["Alma · für Kurse ab 06.11.", { place: "Alma · für Kurse ab 06.11." }],
    ["bis 8 Tage vor Kursbeginn (erste Kurse ab 06.11.) · Mail", { place: "bis 8 Tage vor Kursbeginn (erste Kurse ab 06.11.) · Mail" }],
    ["22:00–02:00 · Club", { startMinute: 1320, place: "Club" }],
    ["", {}],
  ])("%j", (text, expected) => {
    expect(parsePlace(text, "2026-10-13")).toEqual({ opens: false, ...expected });
  });

  it("puts a day without year into the year nearest to the event", () => {
    expect(dayNear("22", "01", undefined, "2026-12-24")).toBe("2027-01-22");
    expect(dayNear("30", "12", undefined, "2027-01-05")).toBe("2026-12-30");
    expect(dayNear("25", "10", undefined, "2026-10-13")).toBe("2026-10-25");
    expect(dayNear("29", "02", undefined, "2027-10-13")).toBe("2028-02-29");
    expect(dayNear("29", "02", undefined, "2026-10-13")).toBeNull();
    expect(dayNear("05", "10", undefined, "2026-10-13", true)).toBe("2027-10-05");
    expect(dayNear("01", "03", "27", "2026-10-13")).toBe("2027-03-01");
    expect(dayNear("31", "02", "2027", "2026-10-13")).toBeNull();
  });
});

describe("adaptEvent", () => {
  it("maps the fields of a central entry", () => {
    expect(
      adaptEvent({
        ...BASE,
        id: "2027-02-08-klausur-s100-mathe",
        titel: "Klausur S100 Mathe",
        datum: "2027-02-08",
        ort: "12:00–13:30 · Raum folgt",
        kategorie: "Prüfung",
        status: "geschätzt",
        code: "S100",
        quelle_url: "https://uni-tuebingen.de/pruefungen",
        quelle_text: "Prüfungsamt, PDF",
        info: "Für alle",
        geprueft: "2026-10-14",
      }),
    ).toEqual({
      id: "central:2027-02-08-klausur-s100-mathe",
      source: "central",
      title: "Klausur S100 Mathe",
      category: "exam",
      start: "2027-02-08",
      startMinute: 720,
      endMinute: 810,
      place: "Raum folgt",
      info: "Für alle",
      moduleCode: "S100",
      optional: false,
      estimated: true,
      resit: false,
      interimTest: false,
      sourceUrl: "https://uni-tuebingen.de/pruefungen",
      sourceText: "Prüfungsamt, PDF",
      checkedOn: "2026-10-14",
      cancelled: false,
    });
  });

  it("marks a date from the cohort's chat unofficial, and never more than an estimate", () => {
    expect(adaptEvent({ ...BASE, status: "geschätzt", inoffiziell: true })).toMatchObject({ estimated: true, unofficial: true });
    expect(adaptEvent({ ...BASE, inoffiziell: true })).toMatchObject({ estimated: true, unofficial: true });
    expect(adaptEvent(BASE)).not.toHaveProperty("unofficial");
  });

  it("prefers the `uhrzeit` field over a time in `ort`", () => {
    const event = adaptEvent({ ...BASE, uhrzeit: { start: 600, end: 690 }, ort: "12:00 · Raum 1" });
    expect([event.startMinute, event.endMinute, event.place]).toEqual([600, 690, "Raum 1"]);
  });

  // Deep dive 22.11.: "Abgabe Tutoriumsblatt III" (22.–24.11., "bis 12:00") rang "morgen" without its time.
  it("reads a lone closing time on a multi-day entry as the time of its last day, on a one-day entry as its time", () => {
    const sheet = adaptEvent({ ...BASE, kategorie: "Frist", titel: "Abgabe Blatt 3", bis: "2026-10-15", ort: "bis 12:00 · ILIAS-Kurs B110" });
    expect([sheet.start, sheet.startMinute, sheet.end, sheet.endMinute, sheet.place]).toEqual(["2026-10-13", undefined, "2026-10-15", 720, "ILIAS-Kurs B110"]);
    const day = adaptEvent({ ...BASE, kategorie: "Frist", titel: "Abgabe Blatt 3", ort: "bis 12:00 · ILIAS-Kurs B110" });
    expect([day.startMinute, day.endMinute]).toEqual([720, undefined]);
    const span = adaptEvent({ ...BASE, bis: "2026-10-15", ort: "10:00–12:00 · Raum 1" });
    expect([span.startMinute, span.endMinute]).toEqual([600, 720]);
  });

  it.each([
    ["Zwischentest 1 S100 Mathe", "Prüfung", { interimTest: true, resit: false }],
    ["Zwischen-Test B110", "Prüfung", { interimTest: true }],
    ["Zwischentest-Anmeldung", "Frist", { interimTest: false }],
    ["Nachholtermin WS 2026/27", "Prüfung", { resit: true }],
    ["Prüfungsanmeldung Nachholtermin WS 2026/27", "Frist", { resit: true }],
    ["Workshop (freiwillig)", "Veranstaltung", { optional: true }],
    ["Data Science Lab 2 S110: Donnerstagstermin (abgesagt)", "Lehre", { cancelled: true }],
    ["Fachschaftssitzung", "Fachschaft", { category: "studentCouncil" }],
    ["Weihnachtspause", "Vorlesungsfrei", { category: "lectureFree" }],
  ] as const)("reads %s from the title", (titel, kategorie, expected) => {
    expect(adaptEvent({ ...BASE, titel, kategorie })).toMatchObject(expected);
  });

  // Deep dive 22.11. (finding 7): "Prüfungstermine SS 2027 prüfen" rang "Frist morgen", but it asks to look up a page.
  it("marks a deadline entry whose title ends in a verb of looking something up as a to-do, never one of handing in", () => {
    const lookUp = (titel: string, kategorie: V1Event["kategorie"] = "Frist", ort?: string) => adaptEvent({ ...BASE, titel, kategorie, ...(ort ? { ort } : {}) }).lookUp;
    expect(lookUp("Prüfungstermine SS 2027 prüfen", "Frist", "Seite des Prüfungsamts")).toBe(true);
    expect(lookUp("Prüfungstermine WS 2026/27 prüfen")).toBe(true);
    expect(lookUp("Notenaushang nachsehen (geschätzt)")).toBe(true);
    expect(lookUp("Notenverbuchung in Alma überprüfen")).toBe(true);
    for (const titel of ["Exposé einreichen (freiwillig)", "Restplatz per Mail anmelden (freiwillig)", "Rückmeldung für das SS 2027", "Prüfen der Unterlagen", "Bachelorarbeit: Präferenzen ans Prüfungsamt"]) {
      expect(lookUp(titel)).toBeUndefined();
    }
    // Only a deadline entry, and never a registration window ("Anmeldung prüfen" opens one).
    expect(lookUp("Prüfungstermine prüfen", "Lehre")).toBeUndefined();
    expect(lookUp("Gruppenanmeldung prüfen")).toBeUndefined();
    // Nor an entry with its own end (review N1-1): "bis 31.05." closes something, so it stays a deadline.
    expect(adaptEvent({ ...BASE, titel: "Klausureinsicht: Ergebnis in Alma prüfen", kategorie: "Frist", bis: "2026-10-31" }).lookUp).toBeUndefined();
  });

  it("marks key-skill entries as voluntary", () => {
    expect(adaptEvent({ ...BASE, bereich: "schluesselqualifikation" })).toMatchObject({ optional: true });
  });

  it("carries the organising group and the topic", () => {
    expect(adaptEvent({ ...BASE, gruppe: "fachschaft", thema: "stipendien-ausland" })).toMatchObject({
      groupId: "fachschaft",
      topic: "scholarshipsAbroad",
    });
    expect(adaptEvent(BASE)).not.toHaveProperty("topic");
  });

  it("reads a date for one weekday's parallel groups (`fuer`), only with a module", () => {
    const sheet = { ...BASE, titel: "X100 Beispiel: Abgabe Blatt 3 (Tutorium Mi)", kategorie: "Frist" as const, datum: "2026-11-23", code: "X100", ort: "bis 12:00 · ILIAS-Kurs X100" };
    expect(adaptEvent({ ...sheet, fuer: { art: "Tutorium", tag: "Mi" } })).toMatchObject({ forGroups: { kind: "tutorial", weekday: 3 }, startMinute: 720 });
    expect(adaptEvent({ ...sheet, fuer: { art: "Übung", tag: "So" } }).forGroups).toEqual({ kind: "exercise", weekday: 7 });
    expect(adaptEvent({ ...sheet, code: undefined, fuer: { art: "Tutorium", tag: "Mi" } })).not.toHaveProperty("forGroups");
    expect(adaptEvent(sheet)).not.toHaveProperty("forGroups");
  });

  it.each([
    ["2028-09-30", "WS 2026/27"],
    ["2029-03-31", "SS 2027"],
    ["2029-09-30", "WS 2027/28"],
  ])("binds the Orientierungsprüfung deadline on %s to the cohort that started in %s", (datum, cohort) => {
    expect(adaptEvent({ ...BASE, titel: "Orientierungsprüfung: Frist", kategorie: "Frist", datum }).orientationCohort).toBe(cohort);
  });

  it("an Orientierungsprüfung event that is no deadline binds no cohort", () => {
    expect(adaptEvent({ ...BASE, titel: "Infoabend Orientierungsprüfung" }).orientationCohort).toBeUndefined();
  });

  const deadline = (titel: string, ort: string, bis?: string) =>
    adaptEvent({ ...BASE, titel, kategorie: "Frist", ort, ...(bis ? { bis } : {}) });

  it.each([
    ["Tutorien-Anmeldung B180 (ILIAS)", "ab 16:00 · bis 25.10., 23:59 · ILIAS-Kurs B180", "2026-10-25", { kind: "course", from: "2026-10-13", fromMinute: 960, until: "2026-10-25", untilMinute: 1439 }],
    ["Tutorien-Anmeldung S100 (ILIAS)", "ab 18:00 · ILIAS-Kurs S100", undefined, { kind: "course", from: "2026-10-13", fromMinute: 1080 }],
    ["Hochschulsport: Anmeldestart", "17:00 · online", undefined, { kind: "course", from: "2026-10-13", fromMinute: 1020 }],
    ["Anmeldeschluss Sprachkurse", "bis 12:00 · Alma", undefined, { kind: "course", until: "2026-10-13", untilMinute: 720 }],
    ["Belegfrist Kolloquium", "bis 13.10. · Alma", undefined, { kind: "course", until: "2026-10-13" }],
    ["TCP-Kurse: 2. Belegungszeitraum", "Alma · für Kurse ab 06.11.", "2026-10-19", { kind: "course", from: "2026-10-13", until: "2026-10-19" }],
    ["Prüfungsanmeldung Haupttermin WS 2026/27", "Alma", "2027-01-18", { kind: "exam", from: "2026-10-13", until: "2027-01-18" }],
    ["Anmeldefrist Unternehmensbesichtigung", "Online-Formular", undefined, { kind: "course", until: "2026-10-13" }],
  ])("reads the registration window of %s", (titel, ort, bis, registration) => {
    expect(deadline(titel, ort, bis).registration).toEqual(registration);
  });

  // Review 22.11. (N1-5): a one-day window written without `bis` kept only its end ("läuft" days before it opened, "endet
  // morgen" the evening before) or only its opening (open for ever).
  it("reads a one-day window without `bis` from its opening to its end, however `ort` writes the end", () => {
    const window = { kind: "course", from: "2026-10-13", fromMinute: 600, until: "2026-10-13", untilMinute: 960 };
    expect(deadline("Anmeldung Erfundene Wanderung", "ab 10:00 · bis 13.10., 16:00 · Online-Formular").registration).toEqual(window);
    expect(deadline("Anmeldung Erfundene Führung", "ab 10:00 · bis 16:00 · Online-Formular").registration).toEqual(window);
    expect(deadline("Anmeldung Erfundene Exkursion", "ab 10:00 · bis 16:00 · Online-Formular", "2026-10-13").registration).toEqual(window);
    // Without "ab" it is the day's deadline; an end before the opening is none.
    expect(deadline("Anmeldung Erfundene Wanderung", "bis 13.10., 16:00 · Online-Formular").registration).toEqual({ kind: "course", until: "2026-10-13", untilMinute: 960 });
    expect(deadline("Anmeldung Erfundene Führung", "ab 18:00 · bis 16:00").registration).toEqual({ kind: "course", from: "2026-10-13", fromMinute: 1080 });
  });

  it("gives other entries a window only when `ort` names one", () => {
    expect(deadline("TCP-Kurse: Abmeldezeitraum", "Alma", "2026-10-25").registration).toBeUndefined();
    expect(deadline("Bewerbung Studienstipendium", "bis 02.03., 13:00 · online").registration).toBeUndefined();
    expect(adaptEvent({ ...BASE, ort: "16:00–18:00 · Werk · Anmeldung bis 25.10." }).registration).toEqual({ until: "2026-10-25" });
  });

  // Philip, 17.11.: one tick counts for every window of the course, so the export's date names the course it enrolls in.
  const fromExport = (titel: string, code: string, datum: string, bis: string, semester: string) =>
    adaptEvent({ ...BASE, titel, kategorie: "Frist", ort: "Alma", datum, bis, code, semester });

  it("takes the course's semester from the export, so a summer window open in winter is not the winter course", () => {
    // Its dates say WS 2026/27: a tick on that winter course would have silenced the summer window.
    const summer = fromExport("Belegfrist X100 Beispielkurs", "X100", "2027-02-01", "2027-03-20", "SS 2027");
    expect(summer.enrollsIn).toEqual({ semester: "SS 2027", title: "Beispielkurs" });
  });

  it("keeps a window that runs past its course's semester with that course", () => {
    const late = fromExport("Belegfrist E364 Applied Research in Economic History", "E364", "2027-03-01", "2027-04-15", "WS 2026/27");
    expect(late.enrollsIn).toEqual({ semester: "WS 2026/27", title: "Applied Research in Economic History" });
  });

  it("names the course of an older export's date (no `semester`) by the semester its window closes in", () => {
    const belegfrist = (titel: string, code: string | undefined, datum: string, bis: string) =>
      adaptEvent({ ...BASE, titel, kategorie: "Frist", ort: "Alma", datum, bis, ...(code ? { code } : {}) });
    expect(belegfrist("Belegfrist E364 Applied Research in Economic History", "E364", "2026-10-01", "2027-03-31").enrollsIn).toEqual({
      semester: "WS 2026/27",
      title: "Applied Research in Economic History",
    });
    expect(belegfrist("Belegfrist B321 Brand Management (Gruppe 2)", "B321", "2026-08-01", "2026-10-18").enrollsIn).toEqual({
      semester: "WS 2026/27",
      title: "Brand Management",
    });
    expect(belegfrist("Belegfrist X100 Beispielkurs", "X100", "2027-03-01", "2027-04-15").enrollsIn?.semester).toBe("SS 2027");
    // None without a code (a UB course), in words other than the export's, or for an exam registration.
    expect(belegfrist("Belegfrist Zotero", undefined, "2026-09-01", "2027-01-29").enrollsIn).toBeUndefined();
    expect(belegfrist("Anmeldung Seminar B260", "B260", "2026-08-01", "2026-10-18").enrollsIn).toBeUndefined();
    expect(belegfrist("Belegfrist B260 Prüfungsanmeldung", "B260", "2026-12-07", "2027-01-18").enrollsIn).toBeUndefined();
  });

  it("reads the closing day and time of a window that has no `bis`", () => {
    const event = deadline("Bewerbung Studienstipendium", "bis 02.03., 13:00 · online");
    expect([event.start, event.end, event.endMinute, event.place]).toEqual(["2026-10-13", "2027-03-02", 780, "online"]);
  });
});

describe("planExamId", () => {
  it("names the exam of a plan window by the window's id, for the Haupttermin and the Nachholtermin", () => {
    expect(planExamId({ id: "central:pruefungsplan-ws-2026-27-b321b-ht-anmeldung" })).toBe("central:pruefungsplan-ws-2026-27-b321b-ht");
    expect(planExamId({ id: "central:pruefungsplan-ws-2026-27-e360-nt-anmeldung" })).toBe("central:pruefungsplan-ws-2026-27-e360-nt");
  });

  it("names none for the general window, another entry's registration or an exam", () => {
    for (const id of [
      "central:2026-12-07-pruefungsanmeldung-haupttermin-ws-2026-27",
      "central:2026-11-01-seminar-anmeldung",
      "central:pruefungsplan-ws-2026-27-b321b-ht",
      "own:pruefungsplan-ws-2026-27-b321b-ht-anmeldung",
    ]) expect(planExamId({ id })).toBeUndefined();
  });
});
