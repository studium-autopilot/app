import { describe, expect, it } from "vitest";
import { slotOfGroup } from "./groupSlot";

const TUESDAY = { weekday: 2, startMinute: 600, endMinute: 720 };
const WEDNESDAY = { weekday: 3, startMinute: 855, endMinute: 945 };
const WEDNESDAYS = ["2026-10-21", "2026-10-28", "2026-11-04"].map((date) => ({
  date,
  startMinute: 855,
  endMinute: 945,
}));
const read = (title: string, description = "") => slotOfGroup(title, description, []);

describe("a description", () => {
  it.each([
    "Dienstags 10 - 12 Uhr",
    "Termin: Di, 10–12 Uhr c.t.\nTutor: Jonas Beispiel",
    "Tutorin: Anna Beispiel. Termin: Dienstag 10 - 12 Uhr",
    "WS 2026/27, Zeit/Ort: Di 10-12, am Beispielplatz 4",
    "Gruppe 3: Dienstag, 10:00 bis 12:00 Uhr (erster Termin: 20.10.)",
    "Termine: Dienstag, 20.10., 27.10. und 3.11., je 10 - 12 Uhr",
    "Beginn: 20.10.2026, Dienstag 10 - 12 Uhr",
    "• Dienstag 10 - 12 Uhr • online",
    "Dienstag 10 - 12 Uhr\nAbgabe der Übungsblätter in der Übung",
    "Dienstag 10 - 12 Uhr. Anmeldung: 12.10. - 18.10.",
    "Wann? Dienstags, 10-12 Uhr.",
    "Tag: Dienstag\nZeit: 10-12 Uhr\nOrt: Alte Physik",
    "Di\n10:00 - 12:00 Uhr",
    "Dienstag | 10-12 Uhr | Lothar-Meyer-Bau",
    "Tutor/in: Jonas Beispiel\nDienstag, 10 - 12 Uhr, Nauklerstr. 47",
    "Zeit: Dienstag 10 - 12; Sprechstunde: Mittwoch 12 - 13",
    "Dienstag 10 - 12 Uhr, Neue Aula, 14-täglich\nMaximal 25 Plätze",
  ])("is sure where it opens with a line of nothing but the slot: %s", (description) => {
    expect(read("Gruppe 3", description)).toEqual({ slot: TUESDAY, sure: true });
  });

  it.each([
    "Wir treffen uns dienstags 10 - 12 Uhr.",
    "Die Anmeldung läuft über Alma. Die Gruppe trifft sich dienstags 10 - 12.",
    "Am Dienstag, 20.10., 10 - 12 Uhr treffen wir uns zum ersten Mal.",
    "Dienstag, 20.10., 10 - 12 Uhr",
    "Dienstag, 20.10, 10 - 12 Uhr",
    "Dienstag, 20. Oktober, 10 - 12 Uhr",
    "Bei Fragen könnt ihr gern vorbeikommen. Dienstag 10 - 12 Uhr, Raum 204.",
    "Ihr habt Fragen? Dienstag 10 - 12 Uhr",
    "Sprechstunde:\nDienstag 10 - 12 Uhr",
    "Sprechstunden: Mo 14 - 15 Uhr; Di 10 - 12 Uhr",
    "Vorlesung: Mo 8-10 Uhr | Di 10-12 Uhr",
    "Tutor: Jonas Beispiel Erreichbar: Dienstag 10 - 12 Uhr",
    "Dienstag 10 - 12 Uhr, Raum 204: S…",
    "Dienstag 10 - 12 Uhr muss die Hausaufgabe im Briefkasten liegen.",
    "On Tuesday 10 - 12 there is no tutorial because of the holiday.",
  ])("only guesses from a line that says more: %s", (description) => {
    expect(read("Gruppe 3", description)).toMatchObject({ slot: TUESDAY, sure: false });
  });

  it.each([
    "Abgabe der Übungsblätter bis Dienstag 12 Uhr",
    "Anmeldung bis Dienstag, 20.10., 12 Uhr",
    "Sprechstunde: Dienstag 10 Uhr",
    "Please hand in by Monday 10 am",
    "Dienstag 10 Uhr",
    "Dienstags Sprechstunde 10 - 12 Uhr, Büro 204",
    "Dienstag 10 - 12 Uhr, Raum 204: Sprechstunde",
    "Dienstag 10 - 12 Uhr Klausureinsicht, Raum 3",
    "Am Dienstag, 3.11., 10 - 12 Uhr findet einmalig ein Ersatztermin statt.",
    "Tuesdays I hold my office hour from 10 to 12.",
    "Die einen kommen dienstags 10 - 12. Die anderen kommen mittwochs 14 - 16.",
    "Gruppe 1: Mo 8 - 10; Gruppe 2: Di 10 - 12; Gruppe 3: Do 14 - 16",
  ])("says nothing with %s, and the group's sessions count", (description) => {
    expect(read("Gruppe 3", description)).toBeNull();
    expect(slotOfGroup("Gruppe 3", description, WEDNESDAYS)).toEqual({ slot: WEDNESDAY, sure: true });
  });

  it("takes the weekday from the title where it names only the time", () => {
    expect(read("Gruppe 3 Dienstag", "10 - 12 Uhr")).toEqual({ slot: TUESDAY, sure: true });
    expect(read("Gruppe 3 Dienstag", "Dienstags 10 - 12 Uhr")).toEqual({ slot: TUESDAY, sure: true });
    expect(read("Gruppe 3: Di/Do 10 Uhr", "Dienstags 10 - 12 Uhr")).toBeNull();
  });

  it("names the room in a line of its own, never in a line about something else", () => {
    expect(read("Gruppe 3: Dienstag 10 - 12", "Raum: SR 105")?.slot.room).toBe("105");
    expect(read("Gruppe 3", "Dienstag 10 - 12 Uhr\nHS 11")?.slot.room).toBe("11");
    expect(read("Gruppe 3: Dienstag 10 - 12", "Abgabe der Blätter vor Raum 1")?.slot.room).toBeUndefined();
    expect(read("Gruppe 3: Dienstag 10 - 12", "Ich sitze in Raum 1")?.slot.room).toBeUndefined();
    expect(read("Gruppe 3: Dienstag 10 - 12", "Tutor: Jonas Beispiel, Raum 1")?.slot.room).toBeUndefined();
    expect(read("Gruppe 3: Dienstag 10 - 12", "Sprechstunde: Mi 12 - 13 Uhr; Raum 1")?.slot.room).toBeUndefined();
    expect(read("Gruppe 3: Dienstag 10 - 12, HS 11", "Raum: SR 105")?.slot.room).toBe("11");
  });
});

describe("a title", () => {
  it.each([
    "Gruppe 3: Dienstag 10 - 12, Anmeldung bis 20.10.",
    "Gruppe 4 - Anmeldung geschlossen - Di 10-12",
    "Tutorium Abgabenordnung, Gruppe 2: Dienstag 10 - 12",
    "Tutorium zur Klausur: Dienstag 10 - 12",
    "Consulting, Übung Dienstag 10 - 12",
  ])("is sure with a span: %s", (title) => {
    expect(read(title, "Abgabe bis Montag 10 Uhr. Sprechstunde: Mittwoch 14 - 15 Uhr")).toEqual({
      slot: TUESDAY,
      sure: true,
    });
  });

  it("is sure with a start alone, and takes its end from the sessions", () => {
    const start = { weekday: 3, startMinute: 840 };
    expect(read("Gruppe 3: Mittwoch 14 Uhr")).toEqual({ slot: start, sure: true });
    expect(slotOfGroup("Gruppe 3: Mittwoch 14 Uhr", "", WEDNESDAYS)).toEqual({ slot: WEDNESDAY, sure: true });
    expect(read("Gruppe 3: Mittwoch 14 Uhr", "Wir treffen uns freitags 8 - 10 Uhr.")).toEqual({
      slot: start,
      sure: false,
    });
  });

  it("stays sure beside another group's waiting list in the description", () => {
    expect(read("Gruppe 3: Di 10-12", "Warteliste für Gruppe 4: Do 14-16 Uhr")).toEqual({ slot: TUESDAY, sure: true });
  });

  it.each([
    "Gruppe 3 Dienstag, Abgabe 12 Uhr",
    "Gruppe 3: Abgabe Dienstag 10:00",
    "Gruppe 3 bis Dienstag 12 Uhr",
    "Dienstag: Sprechstunde 10 - 12 Uhr",
    "Vorbesprechung Dienstag 10 - 12",
    "Warteliste Gruppe 3: Dienstag 10 - 12",
    "Gruppe 3: Di 10-12 (Warteliste)",
    "Gruppe 3: Di 10-12 [waiting list]",
    "Klausur Dienstag 10 - 12 Uhr",
  ])("says nothing of the class with %s", (title) => {
    expect(read(title)).toBeNull();
  });

  it.each([
    "Achtung: Die Gruppe ist ab sofort auf Donnerstag 14 - 16 Uhr verlegt!",
    "Ab der dritten Woche treffen wir uns erst 14 - 16 Uhr.",
    "Neuer Termin: Freitag 8 - 10 Uhr, Raum 9",
    "Die Gruppe entfällt, bitte geht in Gruppe 4 (Do 10-12).",
    "Ab sofort donnerstags!",
    "Die Gruppe ist auf Donnerstag 14 - 16 Uhr verlegt, Abgabe der Blätter weiterhin montags.",
    "Die Gruppe wird zum 3.11. aufgelöst.",
    "Die Übung geht bis 13 Uhr, also 10:00 - 13:00 Uhr.",
  ])("is a guess once the description says otherwise: %s", (description) => {
    expect(read("Gruppe 3: Dienstag 10 - 12", description)).toEqual({ slot: TUESDAY, sure: false });
  });

  it("is a guess where the sessions are at another time, and for a single date", () => {
    expect(slotOfGroup("Gruppe 3: Dienstag 10 - 12", "", WEDNESDAYS)).toEqual({ slot: TUESDAY, sure: false });
    expect(slotOfGroup("Gruppe 3: Dienstag 10 Uhr", "", WEDNESDAYS)?.sure).toBe(false);
    expect(slotOfGroup("Gruppe 3", "Dienstag 10 - 12 Uhr", WEDNESDAYS)).toEqual({ slot: TUESDAY, sure: false });
    expect(read("Gruppe 3: Di 10-12 (jetzt Do 14-16)")?.sure).toBe(false);
    expect(read("Gruppe 3: Dienstag, 9.2., 10 - 12")?.sure).toBe(false);
    expect(read("Gruppe 3: Dienstag 10 - 12", "Am 10.11. entfällt die Übung.")?.sure).toBe(true);
  });
});

it.each(["Di/", "Di, ", "Raum 1 ", "[", "-", "20.10., ", "Tutor: A "])("reads a long run of %s at once", (piece) => {
  const long = piece.repeat(200_000 / piece.length);
  const start = Date.now();
  read(`Gruppe 3: Dienstag 10 Uhr ${long}`, `Dienstag 10 - 12 ${long}`);
  expect(Date.now() - start).toBeLessThan(1000);
});
