import { lastDay, publishedCalendar, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { calendarEvents, chipLabel, dayLabel, eventsAfter, eventsBefore, eventsOn, monthEntries, newDay, shortTitle, whenBesideDay, whenUnderDay } from "./calendarModel";

const event = (id: string, patch: Partial<StudyEvent>): StudyEvent =>
  ({ id, source: "central", title: id, category: "event", start: "2026-12-07", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false, ...patch }) as StudyEvent;
const study = (done: string[] = []) => ({ eventStates: done.map((eventId) => ({ eventId, done: true, hidden: false, updatedAt: 0 })) }) as unknown as StudyData;

describe("monthEntries", () => {
  it("draws a period as one bar and a deadline's window as its opening and closing day", () => {
    const period = event("Poetik-Dozentur", { start: "2026-11-16", end: "2026-11-19" });
    const window = event("Prüfungsanmeldung", { category: "deadline", start: "2026-12-07", end: "2027-01-18", endMinute: 1439 });
    const entries = monthEntries([period, window], study());
    expect(entries.map((e) => [e.label, e.first, e.last, e.minute])).toEqual([
      ["Poetik-Dozentur", "2026-11-16", "2026-11-19", undefined],
      ["Prüfungsanmeldung", "2026-12-07", "2026-12-07", undefined],
      ["Prüfungsanmeldung", "2027-01-18", "2027-01-18", 1439],
    ]);
  });

  // Philip, 22.11.: "Klausuren und Semesterferien eindeutig". The Klausurphase was a solid red bar like an exam's chip (on a
  // phone an exam's dot on each of its days), the Weihnachtspause a teaching bar; both now lie under the days (`dayPhases`).
  it("leaves the exam period and a lecture-free entry to the bands under the days, and keeps a module's exam over two days", () => {
    const period = event("Klausurphase Haupttermin WS 2026/27", { category: "exam", start: "2027-01-29", end: "2027-02-13" });
    const pause = event("Weihnachtspause", { category: "lectureFree", start: "2026-12-23", end: "2027-01-06" });
    const holiday = event("Christi Himmelfahrt", { category: "lectureFree", start: "2027-05-06" });
    const exam = event("Klausur S100 Mathe", { category: "exam", start: "2027-02-08", startMinute: 720, moduleCode: "S100" });
    const longExam = event("Hausarbeit B999", { category: "exam", start: "2027-03-01", end: "2027-03-02", moduleCode: "B999" });
    expect(monthEntries([period, pause, holiday, exam, longExam], study()).map((e) => [e.kind, e.label])).toEqual([
      ["exam", "Klausur S100 Mathe"],
      ["exam", "Hausarbeit B999"],
    ]);
  });

  it("names a date by its title, with the module's code where the title lacks it, and leaves out a done deadline", () => {
    const entries = monthEntries([event("a", { title: "Abgabe Übungsblatt 4", moduleCode: "S100", startMinute: 600 }), event("b", { category: "deadline" })], study(["b"]));
    expect(entries).toEqual([{ id: "a@2026-12-07", kind: "event", label: "S100 Abgabe Übungsblatt 4", first: "2026-12-07", last: "2026-12-07", minute: 600 }]);
    expect(chipLabel(event("c", { title: "Zwischentest 1 S100 Mathe (freiwillig)", moduleCode: "S100" }))).toBe("Zwischentest 1 S100 Mathe");
  });

  it("gives a chip the title's name as a shorter form where it has a subtitle, with the module's code", () => {
    const [entry] = monthEntries([event("a", { title: "Hausaufgabe 2: Bilanzierung von Rückstellungen", moduleCode: "B180" })], study());
    expect(entry).toMatchObject({ label: "B180 Hausaufgabe 2: Bilanzierung von Rückstellungen", short: "B180 Hausaufgabe 2" });
  });
});

// Review s1 (12.11.): about 30 iPad month chips ended in "…". A cell that can't hold a title whole in two lines takes its name.
describe("shortTitle", () => {
  it.each([
    ["Steuern verstehen – clever fürs Studium sparen mit RWT", "Steuern verstehen"],
    ["Meet the Big Players: 8 Unternehmen, 8 Chancen", "Meet the Big Players"],
    ["Vortrag des College of Fellows „The Lorelei's Call“: Zugehörigkeit im geteilten Deutschland (englisch)", "Vortrag des College of Fellows „The Lorelei's Call“"],
    ["Vortrag „Erfolgreiches und effizientes Prüfungsmanagement“ (Reihe Studieren mit Plan der Studienberatung)", "Vortrag „Erfolgreiches und effizientes Prüfungsmanagement“"],
    ["Tutorien-Anmeldung B110 BWL (ILIAS)", "Tutorien-Anmeldung B110 BWL"],
    ["UB-Kurs: Datenanalyse leicht(er) gemacht – Datenaufbereitung mit OpenRefine", "UB-Kurs: Datenanalyse leicht(er) gemacht"],
    // Nested brackets go whole (review r2: one pass left "Ringvorlesung Klima (Reihe im Studium Generale)").
    ["Ringvorlesung Klima (Reihe (Teil 2) im Studium Generale)", "Ringvorlesung Klima"],
    ["Infoabend Ausland (Erasmus (Europa) und (Übersee))", "Infoabend Ausland"],
    ["Infoabend Ausland (Erasmus", "Infoabend Ausland (Erasmus"],
  ])("%s → %s", (title, short) => expect(shortTitle(title)).toBe(short));

  it("keeps a one-word name with what follows, a dash inside quotes, and a title without a subtitle", () => {
    expect(shortTitle("UB-Kurs: Einführung in das Universitätsarchiv")).toBe("UB-Kurs: Einführung in das Universitätsarchiv");
    expect(shortTitle("Vortrag „Prüfungsperformance – Gut sein, wenn's drauf ankommt“")).toBe("Vortrag „Prüfungsperformance – Gut sein, wenn's drauf ankommt“");
    expect(shortTitle("Orientierungswochen der Universität")).toBe("Orientierungswochen der Universität");
    expect(shortTitle("Klausur (B290)")).toBe("Klausur (B290)");
  });
});

// Review s1 (12.11.): Obsidian ended with "Später · 87 Termine" and "Vergangen · 55 Termine"; the app stopped after eight.
describe("eventsAfter and eventsBefore", () => {
  const list = [
    event("früh", { start: "2026-09-20" }),
    event("okt", { start: "2026-10-12", startMinute: 600 }),
    event("woche", { start: "2026-11-02", end: "2026-11-13" }),
    event("nov", { start: "2026-11-09" }),
    event("dez", { start: "2026-12-07" }),
    event("jan", { start: "2027-01-11" }),
  ];

  it("lists everything after the day, or the first few", () => {
    expect(eventsAfter(list, "2026-11-12").map((e) => e.id)).toEqual(["dez", "jan"]);
    expect(eventsAfter(list, "2026-11-12", 1).map((e) => e.id)).toEqual(["dez"]);
  });

  it("lists what ended before the day since the semester began, the latest first; a running period isn't past", () => {
    expect(eventsBefore(list, "2026-11-12", "2026-10-01").map((e) => e.id)).toEqual(["nov", "okt"]);
  });

  // Mapping, 17.11.: "Tutorien-Anmeldung S100 Mathe (ILIAS)" stood under Vergangen as "vor 32 Tagen · 18:00" while Anmeldungen
  // said "läuft seit Do 15.10., 18:00".
  it("keeps a registration window that opened without a closing day out of the past, as Anmeldungen lists it open", () => {
    const open = event("offen", { category: "deadline", start: "2026-10-15", startMinute: 1080, registration: { kind: "course", from: "2026-10-15", fromMinute: 1080 } });
    const closed = event("zu", { category: "deadline", start: "2026-10-16", registration: { kind: "course", until: "2026-10-16" } });
    const talk = event("vortrag", { start: "2026-10-20", registration: { from: "2026-10-01" } });
    // Verification r5: a talk whose registration opens on its own day is still over after it.
    const sameDay = event("am Tag", { start: "2026-10-22", registration: { from: "2026-10-22" } });
    expect(eventsBefore([open, closed, talk, sameDay], "2026-11-16", "2026-10-01").map((e) => e.id)).toEqual(["am Tag", "vortrag", "zu"]);
  });

  it("orders by the end, as a period over counts from it, so the distances read in order (review r2: \"vor 22, 18, 25 Tagen\")", () => {
    const past = [
      event("fenster", { category: "deadline", start: "2026-10-23", end: "2026-10-29" }),
      event("am 29.", { start: "2026-10-29", startMinute: 600 }),
      event("am 28.", { start: "2026-10-28" }),
      event("am 25.", { start: "2026-10-25" }),
      event("am 23.", { start: "2026-10-23" }),
    ];
    const today = "2026-11-16";
    const before = eventsBefore(past, today, "2026-10-01");
    expect(before.map((e) => e.id)).toEqual(["am 29.", "fenster", "am 28.", "am 25.", "am 23."]);
    // Orchestrator, 17.11.: "ab Fr 23.10. · vor 18 Tagen" read as if 23.10. were 18 days ago; the whole range says from where.
    expect(before.map((e) => whenBesideDay(e, today, true))).toEqual([
      "vor 18 Tagen · 10:00", "Fr 23.10. – Do 29.10. · vor 18 Tagen", "vor 19 Tagen", "vor 22 Tagen", "vor 24 Tagen",
    ]);
  });

  // Philip, 16.11.: under its first day's block a period put "Mi 14.10." between "02.11." and "29.10.", and that day twice.
  it("files a period under the day it ended, so each date block stands once and in order", () => {
    const past = [
      event("fenster", { category: "deadline", start: "2026-10-14", end: "2026-10-30" }),
      event("am 2.", { start: "2026-11-02" }),
      event("am 30.", { start: "2026-10-30" }),
      event("am 29.", { start: "2026-10-29" }),
      event("am 14.", { start: "2026-10-14" }),
    ];
    const before = eventsBefore(past, "2026-11-16", "2026-10-01");
    const blocks = before.flatMap((e, i) => (newDay(before, i, true) ? [lastDay(e)] : []));
    expect(blocks).toEqual(["2026-11-02", "2026-10-30", "2026-10-29", "2026-10-14"]);
  });
});

// Review o1 (12.11.), gap 25: Obsidian's agenda hung a day's dates under its big day number.
describe("newDay and whenBesideDay", () => {
  it("starts a day at the first event and wherever the date changes", () => {
    const list = [event("a", { start: "2026-11-13" }), event("b", { start: "2026-11-13" }), event("c", { start: "2026-11-14" })];
    expect(list.map((_, i) => newDay(list, i))).toEqual([true, false, true]);
  });

  it("leaves the date to the block: the distance and the time stay, a period keeps its end", () => {
    const today = "2026-11-12";
    expect(whenBesideDay(event("a", { start: "2026-11-13", startMinute: 1020, endMinute: 1080 }), today)).toBe("morgen · 17:00–18:00");
    expect(whenBesideDay(event("b", { start: "2026-11-16", end: "2026-11-19" }), today)).toBe("bis Do 19.11. · in 4 Tagen");
  });

  // Review o2 (12.11.): "Heute · Donnerstag, 12. November" over "Do 12.11. · heute · 18:00".
  it("leaves the date and today's \"heute\" to a day's head, and keeps the distance to a later day", () => {
    const today = "2026-11-12";
    expect(whenUnderDay(event("a", { start: today, startMinute: 1080 }), today, today)).toBe("18:00");
    expect(whenUnderDay(event("b", { start: today }), today, today)).toBe("");
    expect(whenUnderDay(event("c", { start: "2026-11-14", startMinute: 720 }), "2026-11-14", today)).toBe("in 2 Tagen · 12:00");
  });

  // Reviewer, 12.11.: a period from 16.11. said "bis Do 19.11. · in 4 Tagen" under 18.11.: its start gone, the distance not the day's.
  it("keeps the own dates of a period or window that began before the head's day", () => {
    const period = event("a", { start: "2026-11-16", end: "2026-11-19" });
    expect(whenUnderDay(period, "2026-11-18", "2026-11-12")).toBe("Mo 16.11. – Do 19.11. · in 4 Tagen");
    expect(whenUnderDay(period, "2026-11-16", "2026-11-12")).toBe("bis Do 19.11. · in 4 Tagen");
    expect(whenUnderDay(event("d", { start: "2026-11-10", end: "2026-11-13" }), "2026-11-12", "2026-11-12")).toBe("läuft · bis Fr 13.11.");
  });
});

describe("eventsOn", () => {
  it("lists a long period on every day its bar crosses, a long deadline window only on its first and last day", () => {
    const pause = event("Weihnachtspause", { category: "lectureFree", start: "2026-12-23", end: "2027-01-06" });
    const window = event("Anmeldung", { category: "deadline", start: "2026-12-07", end: "2027-01-18" });
    expect(eventsOn([pause, window], "2026-12-30").map((e) => e.id)).toEqual(["Weihnachtspause"]);
    expect(eventsOn([pause, window], "2027-01-18").map((e) => e.id)).toEqual(["Anmeldung"]);
  });
});

describe("dayLabel", () => {
  it("counts what the day's list names, not what the month draws: a short window's middle day, a ticked deadline (bug: \"Mi 28., 0\")", () => {
    const window = event("Tutorien-Anmeldung", { category: "deadline", start: "2026-10-23", end: "2026-10-29" });
    const ticked = event("Abgabe", { category: "deadline", start: "2026-11-18", startMinute: 720 });
    const talk = event("Vortrag", { start: "2026-11-18", startMinute: 1080 });
    expect(monthEntries([window], study()).map((e) => e.first)).not.toContain("2026-10-28");
    expect(dayLabel([window], "2026-10-28")).toMatch(/^Mi 28\., 1 /);
    expect(monthEntries([ticked, talk], study(["Abgabe"]))).toHaveLength(1);
    expect(dayLabel([ticked, talk], "2026-11-18")).toMatch(/^Mi 18\., 2 /);
  });

  it("says one date in the singular (bug: \"Di 27., 1 Termine\")", () => {
    const talk = event("Vortrag", { start: "2026-10-27" });
    expect(dayLabel([talk], "2026-10-27")).toBe("Di 27., 1 Termin");
    expect(dayLabel([talk, event("Party", { start: "2026-10-27" })], "2026-10-27")).toBe("Di 27., 2 Termine");
    expect(dayLabel([talk], "2026-10-28")).toBe("Mi 28., 0 Termine");
  });

  it("names the phase the day's band shows after the count, which VoiceOver can't see", () => {
    expect(dayLabel([], "2027-02-14", { kind: "lectureFree", label: "Vorlesungsfrei", estimated: false })).toBe("So 14., 0 Termine, vorlesungsfrei");
    expect(dayLabel([], "2027-03-30", { kind: "examPeriod", label: "Nachholtermin WS 2026/27", estimated: true })).toBe("Di 30., 0 Termine, Prüfungsphase, geschätzt");
  });
});

// Orchestrator, 16.11.: the day list of Sa 06.02.27 named "Klausur B110 BWL", a module passed in WS 2025/26: another cohort's.
describe("exams that are no exam for the student", () => {
  const module = (code: string, status: string, plannedSemester?: string, attempt?: number) => ({
    code, status, ...(plannedSemester ? { plannedSemester } : {}), ...(attempt ? { attempt } : {}),
  });
  const studyWith = (events: StudyEvent[], modules: unknown[], ticked: string[] = []) =>
    ({
      events,
      eventStates: ticked.map((eventId) => ({ eventId, done: true, hidden: false, updatedAt: 0 })),
      modules,
      catalog: { modules: [] },
      profile: {},
      calendar: publishedCalendar(),
    }) as unknown as StudyData;

  it("leaves out the exam of a module done in an earlier semester, as Prüfungen does; keeps an own, a ticked, a retake's", () => {
    const events = [
      event("central:x100", { category: "exam", moduleCode: "X100", start: "2027-02-06", startMinute: 600 }),
      event("central:x100-zt", { category: "exam", moduleCode: "X100", start: "2026-12-04", interimTest: true }),
      event("central:x100-einsicht", { category: "event", moduleCode: "X100", start: "2027-03-01" }),
      event("own:x100", { source: "own", category: "exam", moduleCode: "X100", start: "2027-02-08" }),
      event("central:x101", { category: "exam", moduleCode: "X101", start: "2027-02-09" }),
      event("central:x102", { category: "exam", moduleCode: "X102", start: "2027-02-10" }),
    ];
    const data = studyWith(events, [module("X100", "passed", "WS 2025/26"), module("X101", "passed", "WS 2025/26"), module("X102", "passed", "WS 2025/26", 2)], ["central:x101"]);
    // Once written: ahead, Prüfungen leaves out every exam of a passed module, an own and a ticked one too (next test).
    expect(calendarEvents(data, "2027-03-02").map((e) => e.id)).toEqual([
      "central:x100-zt", "central:x100-einsicht", "own:x100", "central:x101", "central:x102",
    ]);
  });

  // Orchestrator, 17.11.: Prüfungen left out the exam ahead of a module passed this semester, Termine still listed it.
  it("leaves out an exam still ahead of a module passed or recognised, whatever its semester, as Prüfungen does", () => {
    const events = [
      event("central:x103", { category: "exam", moduleCode: "X103", start: "2027-02-06" }),
      event("central:x103-zt", { category: "exam", moduleCode: "X103", start: "2026-12-04", interimTest: true }),
      event("central:x103-frueher", { category: "exam", moduleCode: "X103", start: "2026-11-10" }),
      event("own:x104", { source: "own", category: "exam", moduleCode: "X104", start: "2027-02-08" }),
      event("central:x105", { category: "exam", moduleCode: "X105", start: "2027-02-09" }),
    ];
    const data = studyWith(events, [module("X103", "passed", "WS 2026/27"), module("X104", "recognised"), module("X105", "running", "WS 2026/27")]);
    expect(calendarEvents(data, "2026-11-16").map((e) => e.id)).toEqual(["central:x103-zt", "central:x103-frueher", "central:x105"]);
  });

  // Orchestrator, 17.11.: judged by the exam `allExams` keeps per module and day, a second one that day and a multi-day one stayed.
  it("judges every exam event on its own: a second one the same day and one over several days go too", () => {
    const events = [
      event("central:x100-a", { category: "exam", moduleCode: "X100", start: "2027-02-06", startMinute: 600 }),
      event("central:x100-b", { category: "exam", moduleCode: "X100", start: "2027-02-06", startMinute: 840 }),
      event("central:x100-tage", { category: "exam", moduleCode: "X100", start: "2027-02-08", end: "2027-02-09" }),
      event("central:x103-a", { category: "exam", moduleCode: "X103", start: "2027-02-10" }),
      event("ilias:x103-b", { source: "ilias", category: "exam", moduleCode: "X103", start: "2027-02-10" }),
    ];
    const data = studyWith(events, [module("X100", "passed", "WS 2025/26"), module("X103", "passed", "WS 2026/27")]);
    expect(calendarEvents(data, "2026-11-16").map((e) => e.id)).toEqual([]);
    expect(calendarEvents(data, "2027-03-02").map((e) => e.id)).toEqual(["central:x103-a", "ilias:x103-b"]);
  });
});

describe("ILIAS group windows", () => {
  const group = event("ilias:grp/1/registration", {
    source: "ilias",
    category: "ilias",
    start: "2026-10-20",
    end: "2027-04-30",
    registration: { kind: "course", from: "2026-10-20", until: "2027-04-30", registered: true },
  });

  it("leaves out the window of a group the student is in: it lay across every week and stood in every day's list", () => {
    const data = { events: [group], eventStates: [], modules: [], catalog: { modules: [] }, profile: {} } as unknown as StudyData;
    expect(calendarEvents(data, "2026-11-11")).toEqual([]);
  });

  it("draws any other registration window as its opening and closing day, not as a bar", () => {
    const window = { ...group, registration: { ...group.registration, registered: false } };
    expect(monthEntries([window], study()).map((e) => [e.first, e.last])).toEqual([
      ["2026-10-20", "2026-10-20"],
      ["2027-04-30", "2027-04-30"],
    ]);
    expect(eventsOn([window], "2026-11-11")).toEqual([]);
  });
});
