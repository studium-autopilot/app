import { describe, expect, it } from "vitest";
import type { StudyEvent } from "../../events/types";
import { deadline, eventState, profile, state, studyData } from "../testFixtures";
import { deadlines, deadlinesBetween } from "./deadlines";
import { registrationRow, registrations } from "./registrations";

const today = "2026-10-18";

describe("deadlines", () => {
  const events = [
    deadline("2026-10-12", "Belegung läuft", { end: "2026-10-25", endMinute: 1020 }),
    deadline("2026-10-18", "Heute"),
    deadline("2026-12-07", "Prüfungsanmeldung", { end: "2026-12-21" }),
    deadline("2026-10-19", "Morgen", { estimated: true }),
    deadline("2026-10-16", "Abgehakt", { id: "central:done" }),
    deadline("2026-10-10", "Vorbei"),
    deadline("2026-10-20", "Ausgeblendet", { id: "central:hidden" }),
  ];
  const data = studyData({ events, eventStates: [eventState("central:done", { done: true }), eventState("central:hidden", { hidden: true })] });

  it("are open, running or coming, ordered by the next date that matters (running: the end)", () => {
    const list = deadlines(data, today);
    expect(list.map((d) => d.event.title)).toEqual(["Heute", "Morgen", "Belegung läuft", "Prüfungsanmeldung"]);
    expect(list[2]).toMatchObject({ running: true, keyDate: "2026-10-25", keyMinute: 1020 });
    expect(list[1]?.estimated).toBe(true);
  });

  it("count a window as running from its first day: its end decides the order and the date (Heute said \"heute\" for it, 12.11.)", () => {
    const window = deadline(today, "Abholung", { end: "2026-10-19" });
    const due = deadline(today, "Heute fällig");
    const list = deadlines(studyData({ events: [window, due] }), today);
    expect(list.map((d) => d.event.title)).toEqual(["Heute fällig", "Abholung"]);
    expect(list[1]).toMatchObject({ running: true, keyDate: "2026-10-19" });
  });

  it("within N days keep what starts by then, and every running period", () => {
    expect(deadlines(data, today, 30).map((d) => d.event.title)).toEqual(["Heute", "Morgen", "Belegung läuft"]);
  });

  it("of a week run only up to their last day as of the day they are seen from: after it they are over, never \"läuft\" (re-review 18.11.)", () => {
    const window = studyData({ events: [deadline("2027-03-01", "Rückmeldung", { end: "2027-03-09", endMinute: 720 })] });
    const seen = (asOf: string) => deadlinesBetween(window, "2026-11-18", "2027-03-08", "2027-03-14", asOf)[0];
    expect(seen("2027-03-09")).toMatchObject({ running: true, keyDate: "2027-03-09", keyMinute: 720 });
    expect(seen("2027-03-10")).toMatchObject({ running: false, keyDate: "2027-03-01" });
  });

  it("keep the Orientierungsprüfung deadline only for its cohort", () => {
    const cohort = deadline("2028-09-30", "Orientierungsprüfung", { orientationCohort: "WS 2026/27" });
    expect(deadlines(studyData({ events: [cohort] }), today)).toHaveLength(1);
    expect(deadlines(studyData({ events: [cohort], profile: profile({ studyStart: "SS 2027" }) }), today)).toHaveLength(0);
    expect(deadlines(studyData({ events: [cohort], profile: profile({ studyStart: null }) }), today)).toHaveLength(1);
  });

  it("of a module outside the plan stay away, those of planned modules come", () => {
    const events = [deadline("2026-11-02", "Anmeldung E313", { moduleCode: "E313" })];
    expect(deadlines(studyData({ events }), today)).toHaveLength(0);
    expect(deadlines(studyData({ events, modules: [state("E313", { status: "planned" })] }), today)).toHaveLength(1);
  });
});

describe("registrations", () => {
  const window = (title: string, from: string | undefined, until: string | undefined, moduleCode?: string) =>
    deadline(from ?? until ?? today, title, {
      registration: { ...(from ? { from } : {}), ...(until ? { until, untilMinute: 720 } : {}) },
      ...(moduleCode ? { moduleCode } : {}),
    });
  const events = [
    window("Prüfungsanmeldung", "2026-12-07", "2026-12-21"),
    window("Tutorien B110", "2026-10-12", "2026-10-20", "B110"),
    window("Belegung vorbei", "2026-10-01", "2026-10-14"),
    window("Längst vorbei", "2026-09-01", "2026-10-05"),
    window("Nächstes Semester", "2027-04-01", "2027-04-10"),
    window("Nur Schluss", undefined, "2026-11-30"),
  ];

  it("show open and coming windows of this semester first, then those closed for up to a week", () => {
    const list = registrations(studyData({ events }), today, { horizon: "2027-03-31" });
    expect(list.map((r) => `${r.event.title}:${r.phase}`)).toEqual([
      "Tutorien B110:open", "Nur Schluss:open", "Prüfungsanmeldung:upcoming", "Belegung vorbei:closed",
    ]);
    expect(list[0]).toMatchObject({ until: "2026-10-20", untilMinute: 720 });
  });

  it("keep every window closed since a given day, for a list of the semester's (Obsidian's table greyed them)", () => {
    const list = registrations(studyData({ events }), today, { horizon: "2027-03-31", closedSince: "2026-10-01" });
    expect(list.filter((r) => r.phase === "closed").map((r) => r.event.title)).toEqual(["Längst vorbei", "Belegung vorbei"]);
  });

  it("count one window under two titles once, the first in order", () => {
    const twice = [
      window("Meet the Big Players: 8 Unternehmen (freiwillig)", undefined, "2026-11-15"),
      window("Anmeldefrist Meet the Big Players", undefined, "2026-11-15"),
      window("Meet the Big Players", undefined, "2026-11-16"),
      window("Big Players Abend", undefined, "2026-11-15"),
    ];
    const list = registrations(studyData({ events: twice }), today, { horizon: "2027-03-31" });
    expect(list.map((r) => r.event.title)).toEqual(["Anmeldefrist Meet the Big Players", "Big Players Abend", "Meet the Big Players"]);
  });

  // Regression (Philip, 11.11.: "Same twice"): an "Anmeldefrist …" entry and the event itself, whose place says "Anmeldung bis".
  const pair = (deadlineTitle: string, eventTitle: string, groups: [string, string] = ["fachbereich", "fachbereich"]) => [
    deadline("2026-11-23", deadlineTitle, { id: `central:d-${deadlineTitle}`, groupId: groups[0], place: "Online-Formular", registration: { kind: "course", until: "2026-11-23" } }),
    deadline("2026-12-01", eventTitle, { id: `central:e-${eventTitle}`, category: "event", groupId: groups[1], place: "Mensa Morgenstelle", registration: { until: "2026-11-23" } }),
  ];

  it("count a deadline entry and the event it names once, under the event's title", () => {
    const list = registrations(studyData({ events: pair("Anmeldefrist Kochkurs (Mensa)", "Kochkurs – günstig kochen fürs Studium mit der Mensa") }), today, { horizon: "2027-03-31" });
    expect(list.map((r) => [r.event.title, r.until])).toEqual([["Kochkurs – günstig kochen fürs Studium mit der Mensa", "2026-11-23"]]);
    // The deadline entry's closing hour stays with the row, the event names none.
    const timed = pair("Anmeldefrist Kochkurs (Mensa)", "Kochkurs – günstig kochen fürs Studium mit der Mensa");
    timed[0] = { ...(timed[0] as StudyEvent), registration: { kind: "course", until: "2026-11-23", untilMinute: 720 } };
    expect(registrations(studyData({ events: timed }), today, { horizon: "2027-03-31" })[0]).toMatchObject({ until: "2026-11-23", untilMinute: 720 });
    // Where to register is the deadline's place (Obsidian's "Wo"), not the event's venue.
    expect(list[0]?.place).toBe("Online-Formular");
  });

  it("keep two different windows closing the same day, and the same words from two different groups", () => {
    const different = pair("Anmeldung Sprachkurs Englisch", "Sprachkurs Französisch: Einstufung");
    expect(registrations(studyData({ events: different }), today, { horizon: "2027-03-31" })).toHaveLength(2);
    const groups = pair("Anmeldefrist Kochkurs (Mensa)", "Kochkurs – günstig kochen mit der Mensa", ["fachbereich", "studierendenwerk"]);
    expect(registrations(studyData({ events: groups }), today, { horizon: "2027-03-31" })).toHaveLength(2);
  });

  // Alma's enrollment window of a course (`courseRegistrationEvents`, `courseWindows`) beside a window the app knows from elsewhere.
  const alma = (title: string, id: string, moduleCode = "B110") =>
    deadline("2026-10-12", title, {
      id: `central:enrollment/${id}`, moduleCode, end: "2026-10-25", endMinute: 1439, place: "Alma",
      registration: { kind: "course", from: "2026-10-12", until: "2026-10-25", untilMinute: 1439 },
      course: { semester: "WS 2026/27", kind: "exercise" },
    });
  const other = (title: string, extra: Partial<StudyEvent> = {}) =>
    deadline("2026-10-12", title, { id: `central:${title}`, moduleCode: "B110", end: "2026-10-25", place: "Alma", registration: { kind: "course", from: "2026-10-12", until: "2026-10-25" }, ...extra });
  const rows = (events: StudyEvent[], courseWindows: StudyEvent[], eventStates = studyData().eventStates) =>
    registrations(studyData({ events, courseWindows, eventStates }), today, { horizon: "2027-03-31" });

  it("list Alma's windows of the student's courses, and count one with an entry for registering in Alma of its days once", () => {
    expect(rows([], [alma("Übung zur Beispielökonomik", "a")]).map((r) => [r.event.id, r.place])).toEqual([["central:enrollment/a", "Alma"]]);
    const list = rows([other("Tutorien-Anmeldung")], [alma("Übung zur Beispielökonomik", "a")]);
    expect(list.map((r) => [r.event.id, r.untilMinute, r.place, r.eventIds])).toEqual([
      ["central:Tutorien-Anmeldung", 1439, "Alma", ["central:Tutorien-Anmeldung", "central:enrollment/a"]],
    ]);
  });

  it("keep Alma's window apart from an ILIAS sign-up, an exam registration, another module and another of Alma's courses", () => {
    const ilias = other("Gruppe 3", { id: "ilias:grp/1/registration", source: "ilias", category: "ilias", place: "ILIAS-Kurs B110",
      registration: { kind: "course", from: "2026-10-12", until: "2026-10-25", registered: true } });
    const exam = other("Prüfungsanmeldung", { registration: { kind: "exam", from: "2026-10-12", until: "2026-10-25" } });
    // Another module of the student's plan: a code outside the catalog would be left out before any merging (`isRelevantEvent`).
    const elsewhere = other("Tutorien-Anmeldung", { moduleCode: "B130" });
    const tutor = other("Gruppenwahl im ILIAS-Kurs", { place: "ILIAS-Kurs B110" });
    expect(rows([ilias, exam, elsewhere, tutor], [alma("Markenführung", "a"), alma("Internationales Marketing", "b")])).toHaveLength(6);
  });

  it("count a window as registered when the student ticked it off or is in its ILIAS group, in either entry of a row", () => {
    const ticked = [{ eventId: "central:enrollment/a", done: true, hidden: false, updatedAt: 0 }];
    expect(rows([], [alma("Übung zur Beispielökonomik", "a")], ticked).map((r) => r.registered)).toEqual([true]);
    expect(rows([other("Tutorien-Anmeldung")], [alma("Übung zur Beispielökonomik", "a")], ticked).map((r) => [r.event.id, r.registered])).toEqual([
      ["central:Tutorien-Anmeldung", true],
    ]);
    const group = other("Übung zur Beispielökonomik", { id: "ilias:grp/1/registration", source: "ilias", category: "ilias", place: "ILIAS-Kurs B110",
      registration: { kind: "course", from: "2026-10-12", until: "2026-10-25", registered: true } });
    expect(rows([group], [alma("Übung zur Beispielökonomik", "a")]).map((r) => [r.event.id, r.registered])).toEqual([["ilias:grp/1/registration", true]]);
    const hidden = [{ eventId: "central:enrollment/a", done: false, hidden: true, updatedAt: 0 }];
    expect(rows([], [alma("Übung zur Beispielökonomik", "a")], hidden)).toEqual([]);
  });

  // Philip, 17.11.: a tick counts as "angemeldet" for every registration window of the course, so no other window of it rings.
  const enrolls = (title: string, id: string, from: string, until: string, extra: Partial<StudyEvent> = {}) =>
    deadline(from, title, {
      id, moduleCode: "B321", end: until, place: "Alma", registration: { kind: "course", from, until },
      enrollsIn: { semester: "WS 2026/27", title: "Brand Management" }, ...extra,
    });
  const phase1 = enrolls("Brand Management", "central:enrollment/p1", "2026-08-01", "2026-10-11", { course: { semester: "WS 2026/27", kind: "lecture" } });
  const phase4 = enrolls("Brand Management", "central:enrollment/p4", "2026-09-01", "2026-10-25", { course: { semester: "WS 2026/27", kind: "lecture", group: "2" } });
  const dated = enrolls("Belegfrist B321 Brand Management", "central:belegfrist-55533-237-20261020", "2026-10-20", "2026-10-30");
  const tick = (id: string) => [eventState(id, { done: true })];
  const registered = (events: StudyEvent[], courseWindows: StudyEvent[], eventStates: ReturnType<typeof tick>) =>
    registrations(studyData({ events, courseWindows, eventStates, modules: [state("B321", { status: "planned" })] }), today, { horizon: "2027-03-31", closedSince: "2026-08-01" }).map((r) => [
      r.event.id,
      r.registered,
    ]);

  it("count a tick on one window of a course for every window of it: its phases, a group's own, the export's date", () => {
    expect(registered([dated], [phase1, phase4], tick("central:enrollment/p1"))).toEqual([
      ["central:enrollment/p4", true],
      ["central:belegfrist-55533-237-20261020", true],
      ["central:enrollment/p1", true],
    ]);
    expect(registered([dated], [phase1, phase4], tick("central:belegfrist-55533-237-20261020")).every(([, r]) => r)).toBe(true);
    expect(registered([dated], [phase1, phase4], []).some(([, r]) => r)).toBe(false);
  });

  it("keep another course of the module, another semester, an ILIAS sign-up and an exam registration apart from the tick", () => {
    const other = enrolls("International Marketing", "central:enrollment/im", "2026-09-01", "2026-10-25", { enrollsIn: { semester: "WS 2026/27", title: "International Marketing" } });
    const summer = enrolls("Brand Management", "central:enrollment/ss", "2027-02-01", "2027-03-31", { enrollsIn: { semester: "SS 2027", title: "Brand Management" } });
    const ilias = deadline("2026-10-12", "Tutorien-Anmeldung B321 (ILIAS)", { id: "central:ilias", moduleCode: "B321", end: "2026-10-25", place: "ILIAS-Kurs B321", registration: { kind: "course", from: "2026-10-12", until: "2026-10-25" } });
    const exam = deadline("2026-10-12", "Prüfungsanmeldung", { id: "central:exam", moduleCode: "B321", end: "2026-10-26", place: "Alma", registration: { kind: "exam", from: "2026-10-12", until: "2026-10-26" } });
    expect(registered([ilias, exam], [phase1, other, summer], tick("central:enrollment/p1")).filter(([, r]) => r)).toEqual([["central:enrollment/p1", true]]);
  });

  it("take a window whose course was ticked off the deadlines too, as a ticked deadline (Heute, widgets)", () => {
    const data = studyData({ events: [dated], courseWindows: [phase4], eventStates: tick("central:enrollment/p4"), modules: [state("B321", { status: "planned" })] });
    expect(deadlines(data, today)).toEqual([]);
    expect(deadlines({ ...data, eventStates: [] }, today).map((d) => d.event.id)).toEqual(["central:belegfrist-55533-237-20261020"]);
  });

  // Mapping, 17.11.: a talk whose registration names only an opening day stayed "offen" in Anmeldungen after the talk, while
  // Termine counts it past after its day. A window that is its own entry ("ab 18:00 · ILIAS-Kurs S100") has no other end.
  it("close a window that names only its opening day when its event is over, and keep one that is its own entry open", () => {
    const talk = (start: string, title: string) => deadline(start, title, { category: "event", registration: { from: "2026-10-01" } });
    const ownEntry = deadline("2026-10-01", "Tutorien-Anmeldung", { registration: { kind: "course", from: "2026-10-01" } });
    // Verification r5: a talk whose registration opens on its own day (`anmeldung.ab` on it) stayed "open" after the talk.
    const sameDay = deadline("2026-10-16", "Vortrag Karriere", { category: "event", registration: { from: "2026-10-16" } });
    const list = registrations(studyData({ events: [talk("2026-10-17", "Gastvortrag Steuerrecht"), talk("2026-10-18", "Firmenabend Bosch"), ownEntry, sameDay] }), today, { horizon: "2027-03-31", closedSince: "2026-10-01" });
    expect(list.map((r) => `${r.event.title}:${r.phase}`)).toEqual(["Firmenabend Bosch:open", "Tutorien-Anmeldung:open", "Gastvortrag Steuerrecht:closed", "Vortrag Karriere:closed"]);
    // Gone from the default list a week after the talk, as any closed window.
    const later = registrations(studyData({ events: [talk("2026-10-17", "Gastvortrag Steuerrecht")] }), "2026-10-25", { horizon: "2027-03-31" });
    expect(later).toEqual([]);
  });

  // Review 21.11.: Heute said "läuft · bis Fr 12.03." for a talk's window that names only its opening, while Anmeldungen said
  // "läuft seit Mo 01.03." and drew it to the axis' end, and no reminder rang: they read `until`, which such a window lacks.
  it("carry the day a window closes, which every screen and reminder reads: its own end, else its talk's day; none for its own entry", () => {
    const own = deadline("2026-10-12", "Belegung Seminar", { registration: { kind: "course", from: "2026-10-12", until: "2026-10-25" } });
    const talk = deadline("2026-10-23", "Gastvortrag Steuerrecht", { category: "event", registration: { from: "2026-10-12" } });
    const entry = deadline("2026-10-12", "Anmeldefrist Gastvortrag Steuerrecht", { registration: { from: "2026-10-12" } });
    const ownEntry = deadline("2026-10-01", "Tutorien-Anmeldung", { registration: { kind: "course", from: "2026-10-01" } });
    const list = registrations(studyData({ events: [own, talk, entry, ownEntry] }), today, { horizon: "2027-03-31" });
    // The talk and its "Anmeldefrist" entry are one row, named by the talk, closing with it.
    expect(list.map((r) => [r.event.title, r.phase, r.closes])).toEqual([
      ["Tutorien-Anmeldung", "open", undefined],
      ["Gastvortrag Steuerrecht", "open", "2026-10-23"],
      ["Belegung Seminar", "open", "2026-10-25"],
    ]);
    expect(list[1]?.until).toBeUndefined();
  });

  // Review 21.11. (round 2): two talks of one title opening on the same day shared a row; the later one's window was hidden.
  it("keep two talks of one title opening on the same day apart, each closing on its own day", () => {
    const first = deadline("2027-03-12", "Erfundener Vortrag Hafenökonomik", { category: "event", registration: { from: "2027-03-01" } });
    const second = deadline("2027-03-19", "Erfundener Vortrag Hafenökonomik", { category: "event", registration: { from: "2027-03-01" } });
    const data = studyData({ events: [second, first] });
    expect(registrations(data, "2027-03-05", { horizon: "2027-03-31" }).map((r) => [r.event.id, r.phase, r.closes, r.eventIds.length])).toEqual([
      [first.id, "open", "2027-03-12", 1],
      [second.id, "open", "2027-03-19", 1],
    ]);
    // Each leaves a week after its own talk: the later one isn't taken along with the earlier.
    expect(registrations(data, "2027-03-19", { horizon: "2027-03-31" }).map((r) => [r.event.id, r.phase])).toEqual([
      [second.id, "open"],
      [first.id, "closed"],
    ]);
    expect(registrations(data, "2027-03-26", { horizon: "2027-03-31" }).map((r) => [r.event.id, r.phase])).toEqual([[second.id, "closed"]]);
    expect(registrations(data, "2027-03-27", { horizon: "2027-03-31" })).toEqual([]);
  });

  it("still count a talk and its own \"Anmeldestart\" or \"Anmeldefrist\" entry, which know no end, as one row closing with the talk", () => {
    const talk = deadline("2027-03-12", "Erfundener Vortrag Hafenökonomik", { category: "event", registration: { from: "2027-03-01" } });
    for (const title of ["Anmeldestart Erfundener Vortrag Hafenökonomik", "Anmeldefrist Erfundener Vortrag Hafenökonomik"]) {
      const entry = deadline("2027-03-01", title, { registration: { from: "2027-03-01" } });
      expect(registrations(studyData({ events: [entry, talk] }), "2027-03-05", { horizon: "2027-03-31" }).map((r) => [r.event.id, r.closes, r.eventIds.length])).toEqual([
        [talk.id, "2027-03-12", 2],
      ]);
    }
  });

  // Review 21.11. (round 2, F2-3): the "Anmeldestart" entry's detail stayed open with no end after Anmeldungen closed its row.
  it("give an event's own row whenever its window opens or closed, for the detail of a talk's \"Anmeldestart\" entry", () => {
    const talk = deadline("2027-03-12", "Erfundener Vortrag Hafenökonomik", { category: "event", registration: { from: "2027-03-01" } });
    const entry = deadline("2027-03-01", "Anmeldestart Erfundener Vortrag Hafenökonomik", { registration: { from: "2027-03-01" } });
    const data = studyData({ events: [entry, talk] });
    for (const today of ["2027-03-15", "2027-06-30"]) {
      expect(registrationRow(data, today, entry.id)).toMatchObject({ event: { id: talk.id }, closes: "2027-03-12", phase: "closed" });
    }
    expect(registrationRow(data, "2027-02-01", entry.id)?.phase).toBe("upcoming");
    expect(registrationRow({ ...data, eventStates: [eventState(entry.id, { hidden: true })] }, "2027-03-15", entry.id)).toBeUndefined();
  });

  // Review 21.11. (round 3, F3-2): a talk naming only its opening and its "Anmeldefrist" entry ending before the talk were two
  // rows, the talk's saying registration ran until its own day.
  it("count a talk and its \"Anmeldefrist\" entry with an earlier end of its own as one row closing on the entry's end", () => {
    const talk = deadline("2027-03-12", "Erfundener Vortrag Hafenökonomik", { category: "event", registration: { from: "2027-03-01" } });
    const entry = deadline("2027-03-01", "Anmeldefrist Erfundener Vortrag Hafenökonomik", { registration: { from: "2027-03-01", until: "2027-03-10", untilMinute: 720 } });
    const data = studyData({ events: [talk, entry] });
    const row = (today: string) => registrations(data, today, { horizon: "2027-03-31" }).map((r) => [r.event.id, r.phase, r.until, r.closes, r.untilMinute, r.eventIds.length]);
    expect(row("2027-03-05")).toEqual([[talk.id, "open", "2027-03-10", "2027-03-10", 720, 2]]);
    expect(row("2027-03-11")).toEqual([[talk.id, "closed", "2027-03-10", "2027-03-10", 720, 2]]);
    // An end after the talk's day is no end of the talk's window, and two talks don't merge by an end either.
    const late = { ...entry, registration: { from: "2027-03-01", until: "2027-03-20" } };
    expect(registrations(studyData({ events: [talk, late] }), "2027-03-05", { horizon: "2027-03-31" })).toHaveLength(2);
    const talkWithEnd = { ...entry, category: "event" as const, title: talk.title };
    expect(registrations(studyData({ events: [talk, talkWithEnd] }), "2027-03-05", { horizon: "2027-03-31" })).toHaveLength(2);
  });

  // Review 22.11. (N1-1): one "Anmeldefrist" entry for a series of talks opening together joined the first talk only: its row was
  // gone, that talk closed on its end, the other kept running, and with one title for both the ids chose the talk.
  it("keep an \"Anmeldefrist\" entry a row of its own when it may end several talks or a talk has two, whatever the ids", () => {
    const talk = (id: string, day: string, title: string) => deadline(day, title, { id, category: "event", registration: { from: "2027-03-01" } });
    const entry = (id: string, title: string, until: string) => deadline("2027-03-01", title, { id, registration: { from: "2027-03-01", until } });
    const rows = (events: StudyEvent[]) => registrations(studyData({ events }), "2027-03-05", { horizon: "2027-03-31" }).map((r) => [r.event.id, r.closes, r.eventIds.length]);
    const series = [talk("teil-1", "2027-03-12", "Erfundene Reihe Seehandel: Teil 1"), talk("teil-2", "2027-03-19", "Erfundene Reihe Seehandel: Teil 2")];
    expect(rows([...series, entry("frist", "Anmeldefrist Erfundene Reihe Seehandel", "2027-03-10")])).toEqual([
      ["frist", "2027-03-10", 1],
      ["teil-1", "2027-03-12", 1],
      ["teil-2", "2027-03-19", 1],
    ]);
    const frist = entry("frist", "Anmeldefrist Erfundener Vortrag Seehandel", "2027-03-10");
    for (const first of ["a", "z"]) {
      expect(rows([talk(first, "2027-03-12", "Erfundener Vortrag Seehandel"), talk("b", "2027-03-19", "Erfundener Vortrag Seehandel"), frist])).toEqual([
        ["frist", "2027-03-10", 1],
        ...(first === "a" ? [["a", "2027-03-12", 1], ["b", "2027-03-19", 1]] : [["b", "2027-03-19", 1], ["z", "2027-03-12", 1]]),
      ]);
    }
    const early = entry("frueh", "Anmeldefrist Erfundener Vortrag Seehandel", "2027-03-08");
    expect(rows([talk("a", "2027-03-12", "Erfundener Vortrag Seehandel"), frist, early]).map(([, closes]) => closes)).toEqual(["2027-03-10", "2027-03-08", "2027-03-12"]);
  });

  // Review 22.11. (N1-2): with both entries, the "Anmeldefrist" took the talk and the "Anmeldestart" stood alone, open with no end.
  it("count a talk, its \"Anmeldestart\" and its earlier-ending \"Anmeldefrist\" entry as one row closing on the entry's end", () => {
    const talk = deadline("2027-03-19", "Erfundener Vortrag Hafenökonomik", { category: "event", registration: { from: "2027-03-01" } });
    const start = deadline("2027-03-01", "Anmeldestart Erfundener Vortrag Hafenökonomik", { registration: { from: "2027-03-01", fromMinute: 720 } });
    const entry = deadline("2027-03-01", "Anmeldefrist Erfundener Vortrag Hafenökonomik", { registration: { from: "2027-03-01", until: "2027-03-10" } });
    const data = studyData({ events: [talk, start, entry] });
    for (const [today, phase] of [["2027-02-26", "upcoming"], ["2027-03-05", "open"], ["2027-03-11", "closed"]] as const) {
      const list = registrations(data, today, { horizon: "2027-03-31" }).map((r) => [r.event.id, r.phase, r.fromMinute, r.closes, r.eventIds.length]);
      expect(list).toEqual([[talk.id, phase, 720, "2027-03-10", 3]]);
      expect(registrationRow(data, today, start.id)?.closes).toBe("2027-03-10");
    }
  });

  // Review 21.11.: from the week after the talk, Heute still said "Anmeldefrist … · läuft · seit Mo 12.10." while Anmeldungen
  // said the window was over: the week's cutoff dropped the talk before it was merged with its "Anmeldefrist" entry.
  it("drop a talk's window with its \"Anmeldefrist\" entry once the talk is a week past", () => {
    const talk = deadline("2026-10-23", "Gastvortrag Steuerrecht", { category: "event", registration: { from: "2026-10-12" } });
    const entry = deadline("2026-10-12", "Anmeldefrist Gastvortrag Steuerrecht", { registration: { from: "2026-10-12" } });
    const data = studyData({ events: [talk, entry] });
    expect(registrations(data, "2026-10-30", { horizon: "2027-03-31" }).map((r) => [r.event.title, r.phase, r.eventIds.length])).toEqual([
      ["Gastvortrag Steuerrecht", "closed", 2],
    ]);
    expect(registrations(data, "2026-10-31", { horizon: "2027-03-31" })).toEqual([]);
  });
});
