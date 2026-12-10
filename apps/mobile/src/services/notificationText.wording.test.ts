// What the lock screen says since the deep dive of 22.11. (findings 7 and 8): a to-do is no "Frist", "(freiwillig)" never rings,
// "Anmeldung" is said once, and ILIAS's end of the day reads "bis 24:00".
import { describe, expect, it } from "vitest";
import { berlinToUtc, readCentralFile, type StudyEvent } from "@studium-autopilot/core";
import { dateChanges } from "./dateChanges";
import { planNotifications, type Reminded } from "./notificationPlan";
import { dateChangesText, notificationText } from "./notificationText";
import { NOW, event, planData } from "./testing/planData";

/** Entries as `termine.json` v1 publishes them (the first two verbatim from the live file of 23.11.2026, `info` shortened). */
function central(entries: Record<string, string>[]): StudyEvent[] {
  const base = { uhrzeit: "", bis: "", ort: "", kategorie: "Frist", status: "offiziell", code: "", gruppe: "", thema: "pflicht", semester: "", quelle_url: "", quelle_text: "", info: "", geprueft: "2026-11-21" };
  const read = readCentralFile("termine.json", { schema: 1, termine: entries.map((entry) => ({ ...base, ...entry })) }, () => true);
  if (!read.ok) throw new Error("rejected");
  return read.data;
}

const LOOK_UP = { id: "2027-05-17-pruefungstermine-ss-2027-pruefen", titel: "Prüfungstermine SS 2027 prüfen", datum: "2027-05-17", ort: "Seite des Prüfungsamts", status: "geschätzt", info: "Klausurtermine der eigenen Module auf der Seite des Prüfungsamts heraussuchen." };
const TUTORIALS = { id: "2026-10-13-tutorien-anmeldung-b180-jahresabschluss-ilias", titel: "Tutorien-Anmeldung B180 Jahresabschluss (ILIAS)", datum: "2026-10-13", bis: "2026-10-25", ort: "ab 16:00 · bis 25.10., 23:59 · ILIAS-Kurs B180, Zuteilung zu den Tutorien, first come, first served", code: "B180", semester: "WS 2026/27" };

const texts = (events: StudyEvent[], today: string, now = berlinToUtc(today, 600)) =>
  planNotifications({ ...planData(events), modules: [{ code: "S100", status: "registered" }, { code: "B180", status: "registered" }] }, today, now).map((p) => [p.kind, p.at, notificationText(p)] as const);

describe("a to-do of looking something up (finding 7)", () => {
  it("rings once on its day as a reminder, never as \"Frist morgen\"", () => {
    const [todo] = central([LOOK_UP]);
    expect(todo).toMatchObject({ lookUp: true, category: "deadline" });
    expect(texts(central([LOOK_UP]), "2027-05-10")).toEqual([["look-up-day", berlinToUtc("2027-05-17", 9 * 60), { title: "Erinnerung", body: "Prüfungstermine SS 2027 prüfen" }]]);
  });

  // Review N1-1: an entry with its own end closes something, whatever its title's verb, and keeps a period's reminders.
  it("leaves an entry with a `bis` a deadline, with the reminders of its twin that hands something in", () => {
    const entry = { id: "2027-05-10-klausureinsicht", titel: "Klausureinsicht: Ergebnis in Alma prüfen", datum: "2027-05-10", bis: "2027-05-31", ort: "bis 31.05., 12:00 · Alma" };
    const [check] = central([entry]);
    expect(check?.lookUp).toBeUndefined();
    const kinds = (titel: string) => texts(central([{ ...entry, titel }]), "2027-05-01").map(([kind, at]) => [kind, at]);
    expect(kinds(entry.titel)).toEqual([
      ["deadline-open", berlinToUtc("2027-05-10", 9 * 60)],
      ["deadline-week", berlinToUtc("2027-05-24", 18 * 60)],
      ["deadline-eve", berlinToUtc("2027-05-30", 18 * 60)],
      ["deadline-day", berlinToUtc("2027-05-31", 8 * 60)],
    ]);
    expect(kinds(entry.titel)).toEqual(kinds("Klausureinsicht: Einsicht in Alma beantragen"));
  });

  // The live entry is an estimate, whose moves never ring (`dateChanges`); the same entry once its day is official.
  it("says a moved to-do is a moved reminder, not a moved deadline", () => {
    const [todo] = central([{ ...LOOK_UP, status: "offiziell" }]);
    if (!todo) throw new Error("not read");
    const item = (day: string): Reminded => ({ kind: "deadline", event: { ...todo, start: day }, from: day, until: day });
    const { marks } = dateChanges(null, [item("2027-05-17")], "2027-05-01");
    const { changes } = dateChanges(marks, [item("2027-05-24")], "2027-05-01");
    expect(dateChangesText(changes, "2027-05-01")).toEqual({ title: "Erinnerung verschoben", body: "Prüfungstermine SS 2027 prüfen: jetzt am Mo 24.05." });
  });
});

describe("no \"(freiwillig)\" on the lock screen (finding 8a)", () => {
  const talk = event({ id: "central:big-players", source: "central", title: "Meet the Big Players (freiwillig)", category: "event", start: "2026-11-26", topic: "engagement", optional: true, registration: { until: "2026-11-15" } });
  const entry = event({ id: "central:anmeldefrist", source: "central", title: "Anmeldefrist Meet the Big Players", category: "deadline", start: "2026-11-15", registration: { kind: "course", until: "2026-11-15", untilMinute: 720 } });
  const seminar = event({ id: "central:enrollment/abc", source: "central", title: "Beispielseminar zur Datenanalyse", category: "deadline", start: "2026-11-16", end: "2026-11-27", place: "Alma", moduleCode: "S100",
    registration: { kind: "course", from: "2026-11-16", until: "2026-11-27", untilMinute: 1439 }, course: { semester: "WS 2026/27", kind: "seminar" } });
  const almaEntry = event({ id: "central:anmeldung-s100", source: "central", title: "Anmeldung Seminar S100 (freiwillig)", category: "deadline", start: "2026-11-16", end: "2026-11-27", place: "Alma", moduleCode: "S100", optional: true,
    registration: { kind: "course", from: "2026-11-16", until: "2026-11-27" } });

  it("rings a voluntary title only where its mandatory twin rings, and then without the word, on every path", () => {
    const voluntary = [
      event({ id: "central:workshop", source: "central", title: "Erfundener Workshop (freiwillig)", category: "deadline", start: "2026-11-20", optional: true }),
      event({ id: "central:probeklausur", source: "central", title: "Probeklausur S100 (freiwillig)", category: "exam", start: "2026-11-30", startMinute: 600, moduleCode: "S100", optional: true }),
    ];
    const own = event({ id: "own:lerngruppe", source: "own", title: "Lerngruppe (freiwillig)", category: "deadline", start: "2026-11-20", startMinute: 900 });
    const planned = planNotifications({ ...planData([...voluntary, talk, entry, almaEntry, own]), courseWindows: [seminar] }, "2026-11-09", NOW);
    expect(planned.map((p) => [p.kind, p.event.id, notificationText(p).body])).toEqual([
      ["registration-eve", talk.id, "Meet the Big Players: bis morgen, 12:00"],
      ["registration-day", talk.id, "Meet the Big Players: bis heute, 12:00"],
      ["registration-open", almaEntry.id, "Anmeldung Seminar S100: ab heute"],
      ["deadline-eve", own.id, "Lerngruppe morgen, 15:00"],
      ["deadline-day", own.id, "Lerngruppe heute, 15:00"],
      ["registration-eve", almaEntry.id, "Anmeldung Seminar S100: bis morgen, 23:59"],
      ["registration-day", almaEntry.id, "Anmeldung Seminar S100: bis heute, 23:59"],
    ]);
    expect(JSON.stringify(planned.map(notificationText))).not.toMatch(/freiwillig/i);
  });

  it("leaves it out of a moved date's line too", () => {
    const window = (until: string): Reminded => ({ kind: "registration", event: { ...talk, registration: { until } }, until, ownEnd: true });
    const { marks } = dateChanges(null, [window("2026-11-15")], "2026-11-09");
    const { changes } = dateChanges(marks, [window("2026-11-18")], "2026-11-09");
    expect(dateChangesText(changes, "2026-11-09")).toEqual({ title: "Anmeldung verschoben", body: "Meet the Big Players: jetzt bis Mi 18.11." });
  });
});

describe("\"Anmeldung\" once (finding 8b)", () => {
  it("leaves the word to the title when a window opens, also when the entry's own title says it", () => {
    const trip = event({ id: "central:exkursion", source: "central", title: "Anmeldung Erfundene Exkursion", category: "deadline", start: "2026-11-24", registration: { kind: "course", from: "2026-11-24", until: "2026-11-26" } });
    expect(texts([trip], "2026-11-09")[0]).toEqual(["registration-open", berlinToUtc("2026-11-24", 9 * 60), { title: "Anmeldung offen", body: "Anmeldung Erfundene Exkursion: ab heute" }]);
    expect(texts(central([TUTORIALS]), "2026-10-01")[0]).toEqual([
      "registration-open", berlinToUtc("2026-10-13", 16 * 60), { title: "Anmeldung offen", body: "Tutorien-Anmeldung B180 Jahresabschluss (ILIAS): ab heute" },
    ]);
  });

  it("says it in a moved window's line only when neither the notification's title nor the entry's does", () => {
    const window = (title: string, id: string, from: string): Reminded => ({ kind: "registration", event: event({ id, source: "central", title, category: "deadline", start: from }), from, until: "2027-01-18" });
    const before = [window("Prüfungsanmeldung", "central:pa", "2026-12-07"), window("Erfundener Vortrag", "central:vortrag", "2026-12-07")];
    const { marks } = dateChanges(null, before, "2026-11-22");
    const one = dateChanges(marks, [window("Prüfungsanmeldung", "central:pa", "2026-12-09"), before[1] as Reminded], "2026-11-22").changes;
    expect(dateChangesText(one, "2026-11-22")).toEqual({ title: "Anmeldung verschoben", body: "Prüfungsanmeldung: jetzt ab Mi 09.12." });
    const both = dateChanges(marks, [window("Prüfungsanmeldung", "central:pa", "2026-12-09"), window("Erfundener Vortrag", "central:vortrag", "2026-12-09")], "2026-11-22").changes;
    expect(dateChangesText(both, "2026-11-22").body).toBe("Prüfungsanmeldung: jetzt ab Mi 09.12.\nErfundener Vortrag: Anmeldung jetzt ab Mi 09.12.");
  });
});

describe("ILIAS's end of the day (finding 8c)", () => {
  const sheet = event({ id: "ilias:exc/9001/submission/abc/2026-11-11", source: "ilias", title: "Übungsblatt 4", category: "deadline", start: "2026-11-11", startMinute: 1440, moduleCode: "S100" });

  it("reads \"bis 24:00\", at the same times and with the deadline kept at the end of the day", () => {
    const planned = planNotifications(planData([sheet]), "2026-11-09", NOW);
    expect(planned.map((p) => [p.kind, p.at, p.minute, notificationText(p)])).toEqual([
      ["deadline-eve", berlinToUtc("2026-11-10", 18 * 60), 1440, { title: "Frist morgen", body: "Abgabe 4 in S100 morgen bis 24:00" }],
      ["deadline-day", berlinToUtc("2026-11-11", 8 * 60), 1440, { title: "Frist heute", body: "Abgabe 4 in S100 heute bis 24:00" }],
    ]);
    expect(JSON.stringify(planned.map(notificationText))).not.toMatch(/23:59|, 24:00/);
  });

  it("says so when it moves, and keeps other times as they were", () => {
    const item = (day: string, minute: number): Reminded => ({ kind: "deadline", event: { ...sheet, id: `ilias:exc/9001/submission/abc/${day}`, start: day }, from: day, until: day, minute });
    const { marks } = dateChanges(null, [item("2026-11-11", 1440)], "2026-11-09");
    expect(dateChangesText(dateChanges(marks, [item("2026-11-10", 1440)], "2026-11-09").changes, "2026-11-09").body).toBe("Abgabe 4 in S100: jetzt morgen bis 24:00");
    expect(dateChangesText(dateChanges(marks, [item("2026-11-10", 720)], "2026-11-09").changes, "2026-11-09").body).toBe("Abgabe 4 in S100: jetzt morgen, 12:00");
  });
});
