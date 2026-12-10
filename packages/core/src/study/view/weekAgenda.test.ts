import { describe, expect, it } from "vitest";
import { adaptEvent } from "../../central/adaptV1/events";
import { registrations } from "../exams/registrations";
import { deadline, event, eventState, exam, state, studyData } from "../testFixtures";
import { agendaRowEvent, dueSoon, upcomingEvents, type AgendaRow } from "./agenda";
import { weekAgenda } from "./weekAgenda";

// Philip's path (18.11.): Heute on 18.11.2026, the week card paged ahead to KW 10 2027, Mon 08.03. to Sun 14.03.
const TODAY = "2026-11-18";
const KW10 = "2027-03-08";

const running = (row: AgendaRow) =>
  row.kind === "deadline" ? row.deadline.running : row.kind === "event" ? row.running : row.kind === "registration" ? row.registration.phase === "open" : false;
const line = (row: AgendaRow) => `${row.date} ${row.kind === "registration" ? "Anmeldung " : ""}${agendaRowEvent(row).title}${running(row) ? " (läuft)" : ""}`;
const week = (events: Parameters<typeof studyData>[0] = {}, today = TODAY, monday = KW10) => weekAgenda(studyData(events), today, monday).map(line);
/** What Anmeldungen lists on `today` with the semester's horizon, by title and phase. */
const listed = (data: ReturnType<typeof studyData>, today: string) => registrations(data, today, { horizon: "2027-09-30" }).map((r) => `${r.event.title} ${r.phase}`);

describe("what a week without sessions holds, seen from months before", () => {
  it("keeps a registration that opens before the week and closes in it, on its last day (lost on the lists' horizon)", () => {
    const rows = week({ events: [deadline("2027-03-01", "Prüfungsanmeldung Nachholtermin", { end: "2027-03-10", endMinute: 1440 - 1 })] });
    expect(rows).toEqual(["2027-03-10 Prüfungsanmeldung Nachholtermin (läuft)"]);
  });

  it("keeps the Fachschaft's and the university's events, which the lists show only today and tomorrow", () => {
    const rows = week({
      events: [
        event({ start: "2027-03-09", title: "Fachschaftsparty", category: "studentCouncil" }),
        event({ start: "2027-03-11", title: "Ringvorlesung", category: "event", startMinute: 18 * 60 }),
      ],
    });
    expect(rows).toEqual(["2027-03-09 Fachschaftsparty", "2027-03-11 Ringvorlesung"]);
  });

  it("keeps an event that began before the week, as running from its Monday", () => {
    const rows = week({ events: [event({ start: "2027-03-01", end: "2027-03-12", title: "Ausstellung", category: "event" })] });
    expect(rows).toEqual(["2027-03-08 Ausstellung (läuft)"]);
  });

  it("puts a deadline running past the week on its Monday, one opening in it on its first day", () => {
    const rows = week({
      events: [deadline("2027-03-01", "Rückmeldung", { end: "2027-03-31" }), deadline("2027-03-12", "Wahl der Seminare", { end: "2027-03-20" })],
    });
    expect(rows).toEqual(["2027-03-08 Rückmeldung (läuft)", "2027-03-12 Wahl der Seminare"]);
  });

  it("holds exams of the week in the chosen sitting, and nothing outside the week", () => {
    const rows = week({
      modules: [state("B180", { status: "recognised" })],
      events: [exam("2027-03-09", "B110"), exam("2027-03-10", "B180"), exam("2027-03-15", "S100"), deadline("2027-03-07", "Tag davor")],
    });
    expect(rows).toEqual(["2027-03-09 Klausur B110"]);
  });

  it("leaves out ticked deadlines, done events and a module's teaching, as the lists do", () => {
    const ticked = deadline("2027-03-09", "Abgegeben");
    const done = event({ start: "2027-03-09", title: "Erledigt", category: "introduction" });
    const rows = week({
      events: [ticked, done, event({ start: "2027-03-09", title: "Übungen starten", category: "teaching", moduleCode: "B110" })],
      eventStates: [eventState(ticked.id, { done: true }), eventState(done.id, { done: true })],
    });
    expect(rows).toEqual([]);
  });

  it("seen within the week, a deadline that opened before today runs as on the lists", () => {
    const rows = week({ events: [deadline("2027-03-08", "Anmeldung", { end: "2027-03-12" })] }, "2027-03-10");
    expect(rows).toEqual(["2027-03-12 Anmeldung (läuft)"]);
  });

  it("puts a day's own entries before what only runs through the week, those by their end (six windows closing later in October stood ahead of the Orientierungswochen by title)", () => {
    const rows = week({
      events: [
        deadline("2027-03-01", "Rückmeldung", { end: "2027-03-31" }),
        deadline("2026-10-15", "Tutorien-Anmeldung", { registration: { kind: "course", from: "2026-10-15" } }),
        event({ start: "2027-03-08", title: "Fachschaftsparty", category: "studentCouncil", startMinute: 18 * 60 }),
        event({ start: "2027-03-01", end: "2027-03-12", title: "Ausstellung" }),
        event({ start: "2027-03-01", end: "2027-03-16", title: "Orientierungswochen", category: "introduction" }),
        deadline("2027-03-08", "Abgabe", { startMinute: 12 * 60 }),
      ],
    });
    expect(rows).toEqual([
      "2027-03-08 Ausstellung (läuft)",
      "2027-03-08 Abgabe",
      "2027-03-08 Fachschaftsparty",
      "2027-03-08 Orientierungswochen (läuft)",
      "2027-03-08 Rückmeldung (läuft)",
      "2027-03-08 Anmeldung Tutorien-Anmeldung (läuft)",
    ]);
  });
});

// The re-review's probe (18.11.): windows Anmeldungen lists that the week card lost while it said "Keine Fristen …". Each case:
// the row is in the week, and Anmeldungen lists the window, so the card never says less than Anmeldungen does.
describe("registration windows of the week, as Anmeldungen lists them (Philip's path, 18.11. → KW 10)", () => {
  it("keeps a talk's `anmeldung.bis` closing in the week, on that day, the talk itself later", () => {
    const talk = event({ start: "2027-03-20", title: "Vortrag Versicherungen", optional: true, registration: { until: "2027-03-10", untilMinute: 720 } });
    const data = studyData({ events: [talk] });
    expect(weekAgenda(data, TODAY, KW10).map(line)).toEqual(["2027-03-10 Anmeldung Vortrag Versicherungen (läuft)"]);
    expect(listed(data, TODAY)).toEqual(["Vortrag Versicherungen open"]);
  });

  it("keeps a central event's \"Anmeldung bis …\" from its `ort`, as the adapter reads it", () => {
    const trip = adaptEvent({
      id: "2027-03-25-exkursion",
      titel: "Exkursion Bundesbank",
      datum: "2027-03-25",
      kategorie: "Veranstaltung",
      status: "offiziell",
      inoffiziell: false,
      bereich: undefined,
      gruppe: undefined,
      thema: undefined,
      fuer: undefined,
      ort: "09:00–17:00 · Frankfurt · Anmeldung bis 11.03.",
    });
    expect(trip.registration).toEqual({ until: "2027-03-11" });
    const data = studyData({ events: [trip] });
    expect(weekAgenda(data, TODAY, KW10).map(line)).toEqual(["2027-03-11 Anmeldung Exkursion Bundesbank (läuft)"]);
    expect(listed(data, TODAY)).toEqual(["Exkursion Bundesbank open"]);
  });

  it("keeps Alma's window of a course closing in the week (`courseWindows`), which only Anmeldungen showed", () => {
    const window = event({
      id: "alma:1",
      start: "2027-03-01",
      end: "2027-03-12",
      title: "Mikroökonomik II",
      category: "deadline",
      moduleCode: "B110",
      registration: { kind: "course", from: "2027-03-01", until: "2027-03-12", untilMinute: 1439 },
      course: { semester: "SS 2027", kind: "lecture" },
    });
    const data = { ...studyData(), courseWindows: [window] };
    expect(weekAgenda(data, TODAY, KW10).map(line)).toEqual(["2027-03-12 Anmeldung Mikroökonomik II (läuft)"]);
    expect(listed(data, TODAY)).toEqual(["Mikroökonomik II upcoming"]);
  });

  it("keeps a window open from its first day with no end, on the week's Monday, as Anmeldungen keeps it open", () => {
    const open = deadline("2026-10-15", "Tutorien-Anmeldung S100 Mathe (ILIAS)", { registration: { kind: "course", from: "2026-10-15", fromMinute: 1080 } });
    const data = studyData({ events: [open] });
    expect(weekAgenda(data, TODAY, KW10).map(line)).toEqual(["2027-03-08 Anmeldung Tutorien-Anmeldung S100 Mathe (ILIAS) (läuft)"]);
    expect(listed(data, "2027-03-09")).toEqual(["Tutorien-Anmeldung S100 Mathe (ILIAS) open"]);
  });

  it("puts a window opening in the week on its first day, and leaves out one opening after it", () => {
    const opening = event({ start: "2027-04-20", title: "Exkursion", registration: { from: "2027-03-10", fromMinute: 540, until: "2027-03-31" } });
    const later = event({ start: "2027-04-20", title: "Workshop", registration: { from: "2027-03-15", until: "2027-03-31" } });
    const rows = weekAgenda(studyData({ events: [opening, later] }), TODAY, KW10);
    expect(rows.map(line)).toEqual(["2027-03-10 Anmeldung Exkursion"]);
    expect(rows[0]).toMatchObject({ kind: "registration", minute: 540, registration: { phase: "upcoming" } });
  });

  it("shows a window once: the deadline row of the entry it is merged with stands for it", () => {
    const entry = deadline("2027-03-08", "Anmeldefrist Meet the Big Players", { end: "2027-03-10", registration: { from: "2027-03-08", until: "2027-03-10" } });
    const talk = event({ start: "2027-03-20", title: "Meet the Big Players: 8 Unternehmen", registration: { from: "2027-03-08", until: "2027-03-10" } });
    expect(week({ events: [entry, talk] })).toEqual(["2027-03-10 Anmeldefrist Meet the Big Players (läuft)"]);
  });

  it("leaves out a window the student is in, as a ticked deadline", () => {
    const talk = event({ start: "2027-03-20", title: "Vortrag X", registration: { until: "2027-03-10", registered: true } });
    expect(week({ events: [talk] })).toEqual([]);
  });
});

// Review 20.11.: an event beginning on the day the week is seen from and ending in it went on its last day, as a deadline does.
describe("an event of several days stands where Termine puts it: its first day, or the day it is seen from once begun", () => {
  it("seen from 18.11., an Orientierungswoche Monday to Friday of KW 10 stands on its Monday at its hour, not running, not on Friday", () => {
    const rows = weekAgenda(studyData({ events: [event({ start: KW10, end: "2027-03-12", title: "Orientierungswoche", category: "introduction", startMinute: 540 })] }), TODAY, KW10);
    expect(rows.map(line)).toEqual(["2027-03-08 Orientierungswoche"]);
    expect(rows[0]).toMatchObject({ kind: "event", minute: 540, running: false });
  });

  it("seen on Wed 10.03., an event Wednesday to Friday stands on Wednesday, ahead of Thursday's entries", () => {
    const block = event({ start: "2027-03-10", end: "2027-03-12", title: "Blockseminar" });
    const talk = event({ start: "2027-03-11", title: "Ringvorlesung", category: "event", startMinute: 18 * 60 });
    expect(week({ events: [block, talk] }, "2027-03-10")).toEqual(["2027-03-10 Blockseminar", "2027-03-11 Ringvorlesung"]);
  });

  it("seen on Wed 10.03., an event begun on Monday runs on Wednesday, not on Monday or Friday", () => {
    expect(week({ events: [event({ start: KW10, end: "2027-03-12", title: "Orientierungswoche", category: "introduction" })] }, "2027-03-10")).toEqual([
      "2027-03-10 Orientierungswoche (läuft)",
    ]);
  });

  it("an event beginning later in the week stands on its first day, seen from months before and from the week's Monday", () => {
    const block = event({ start: "2027-03-10", end: "2027-03-12", title: "Blockseminar" });
    expect(week({ events: [block] })).toEqual(["2027-03-10 Blockseminar"]);
    expect(week({ events: [block] }, KW10)).toEqual(["2027-03-10 Blockseminar"]);
  });
});

describe("what has ended doesn't run (re-review 18.11.: an exhibition over since yesterday said \"läuft\")", () => {
  it("seen on 10.03., an exhibition and a window that ended the day before are over, on their last day, as the lists drop them", () => {
    const show = event({ start: "2027-03-01", end: "2027-03-09", title: "Ausstellung" });
    const back = deadline("2027-03-01", "Rückmeldung", { end: "2027-03-09" });
    const party = event({ start: "2027-03-08", title: "Fachschaftsparty", category: "studentCouncil" });
    expect(week({ events: [show, back, party] }, "2027-03-10")).toEqual(["2027-03-08 Fachschaftsparty", "2027-03-09 Ausstellung", "2027-03-09 Rückmeldung"]);
    expect(upcomingEvents(studyData({ events: [show] }), "2027-03-10")).toEqual([]);
    expect(dueSoon(studyData({ events: [back] }), "2027-03-10")).toEqual([]);
  });

  it("seen on 10.03., what runs on beyond the week still runs, and a talk's window that closed on Monday is over", () => {
    const back = deadline("2027-03-01", "Rückmeldung", { end: "2027-03-31" });
    const talk = event({ start: "2027-03-20", title: "Vortrag X", registration: { until: "2027-03-08" } });
    expect(week({ events: [back, talk] }, "2027-03-10")).toEqual(["2027-03-08 Anmeldung Vortrag X", "2027-03-10 Rückmeldung (läuft)"]);
  });

  // A talk and its "Anmeldefrist" entry ending before the talk are one row closing on the entry's end (review F3-2); the entry's
  // end from its place ("bis 10.03.") gives it no day in the week, so the row stands there, and it ran on as the talk's window.
  it("seen on 11.03., a talk's window that closed with its \"Anmeldefrist\" entry on Wednesday is over, not running to the talk", () => {
    const talk = event({ start: "2027-03-19", title: "Erfundener Vortrag Seehandel", registration: { from: "2027-03-01" } });
    const entry = deadline("2027-03-01", "Anmeldefrist Erfundener Vortrag Seehandel", { registration: { from: "2027-03-01", until: "2027-03-10" } });
    expect(week({ events: [talk, entry] }, "2027-03-11")).toEqual(["2027-03-10 Anmeldung Erfundener Vortrag Seehandel"]);
    expect(week({ events: [talk, entry] }, "2027-03-09")).toEqual(["2027-03-10 Anmeldung Erfundener Vortrag Seehandel (läuft)"]);
  });

  it("a week gone by runs nothing that ended in it: KW 10 seen on 20.03.", () => {
    const back = deadline("2027-03-01", "Rückmeldung", { end: "2027-03-10" });
    const show = event({ start: "2027-03-05", end: "2027-03-12", title: "Ausstellung" });
    const talk = event({ start: "2027-03-20", title: "Vortrag X", registration: { until: "2027-03-11" } });
    expect(week({ events: [back, show, talk] }, "2027-03-20")).toEqual(["2027-03-10 Rückmeldung", "2027-03-11 Anmeldung Vortrag X", "2027-03-12 Ausstellung"]);
  });

  it("a deadline over after the week but before the day it is seen from stands on the week's Sunday; an open window still runs", () => {
    const back = deadline("2027-03-01", "Rückmeldung", { end: "2027-03-17" });
    const open = deadline("2026-10-15", "Tutorien-Anmeldung", { registration: { kind: "course", from: "2026-10-15" } });
    expect(week({ events: [back, open] }, "2027-03-20")).toEqual(["2027-03-14 Rückmeldung", "2027-03-14 Anmeldung Tutorien-Anmeldung (läuft)"]);
  });
});
