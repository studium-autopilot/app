import { iliasDeadlineEvents, type AgendaRow, type Deadline, type IliasDeadline, type Registration, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { agendaKind, agendaMeta, agendaTitle, deadlineWhen, eventDistance, eventPills, eventTitle, eventWhen, registrationWhen } from "./events";

const deadline = (patch: Partial<Deadline>): AgendaRow => ({
  kind: "deadline",
  date: patch.running ? (patch.end ?? "2026-11-30") : (patch.start ?? "2026-11-11"),
  deadline: { running: false, start: "2026-11-11", end: "2026-11-11", keyDate: "2026-11-11", keyMinute: 720, event: { moduleCode: "S100", title: "Abgabe Übungsblatt 4" }, ...patch } as Deadline,
});

describe("agendaMeta", () => {
  it("leaves the day to the date block in front", () => {
    expect(agendaMeta(deadline({}), "2026-11-09")).toBe("in 2 Tagen · 12:00 · S100");
  });

  it("names the module as it is told to: Heute's lists as the week's boxes do (\"Mathe\" on an iPhone, review 17.11.)", () => {
    expect(agendaMeta(deadline({}), "2026-11-09", (code) => (code === "S100" ? "Mathe" : code))).toBe("in 2 Tagen · 12:00 · Mathe");
    expect(agendaMeta(deadline({ event: {} as StudyEvent }), "2026-11-09", () => "Mathe")).toBe("in 2 Tagen · 12:00");
  });

  it("leaves the module out where the title names it (\"Zwischentest 2 S100 Mathe … · Mathe\", review 17.11.)", () => {
    const mathe = (code: string) => (code === "S100" ? "Mathe" : code);
    const titled = (title: string) => deadline({ event: { moduleCode: "S100", title } as StudyEvent });
    expect(agendaMeta(titled("Zwischentest 2 S100 Mathe"), "2026-11-09", mathe)).toBe("in 2 Tagen · 12:00");
    expect(agendaMeta(titled("Zwischentest 2 S100 Mathe"), "2026-11-09", (code) => `${code} Mathe`)).toBe("in 2 Tagen · 12:00");
    expect(agendaMeta(titled("Klausur Mathe"), "2026-11-09", mathe)).toBe("in 2 Tagen · 12:00");
    // An iPad's "S100 Mathe" says the code the title lacks; a word that only begins the name is no name ("Mathematik").
    expect(agendaMeta(titled("Klausur Mathe"), "2026-11-09", (code) => `${code} Mathe`)).toBe("in 2 Tagen · 12:00 · S100 Mathe");
    expect(agendaMeta(titled("Mathematik-Quiz"), "2026-11-09", mathe)).toBe("in 2 Tagen · 12:00 · Mathe");
  });

  it("says a window that opened today as Termine does: \"läuft · bis\" its end (Heute said \"heute\", 12.11.)", () => {
    const today = "2026-11-12";
    const row = deadline({ running: true, start: today, end: "2026-11-13", keyDate: "2026-11-13", keyMinute: undefined, event: {} as StudyEvent });
    const event = { start: today, end: "2026-11-13", category: "deadline" } as StudyEvent;
    expect(agendaMeta(row, today)).toBe(eventWhen(event, today));
    expect(agendaMeta(row, today)).toMatch(/^läuft · bis /);
  });

  it("keeps a running deadline's end, which says it runs", () => {
    expect(agendaMeta(deadline({ running: true, end: "2026-11-30", keyMinute: undefined }), "2026-11-09")).toBe("läuft · bis Mo 30.11. · S100");
  });
});

describe("eventWhen and eventDistance", () => {
  const window = { start: "2026-10-23", end: "2026-10-29", category: "deadline" } as StudyEvent;

  it("count a period that is over from its end, as Anmeldungen does (bug: from its start, \"vor 24 Tagen\" for one closed 18 days ago)", () => {
    expect(eventWhen(window, "2026-11-16")).toBe("Fr 23.10. – Do 29.10. · vor 18 Tagen");
    expect(eventDistance(window, "2026-11-16")).toBe("vor 18 Tagen");
    expect(eventDistance(window, "2026-10-30")).toBe("gestern");
  });

  it("count a period still ahead to its start, and a single day to that day", () => {
    expect(eventWhen(window, "2026-10-20")).toBe("Fr 23.10. – Do 29.10. · in 3 Tagen");
    expect(eventDistance(window, "2026-10-20")).toBe("in 3 Tagen");
    expect(eventDistance({ start: "2026-11-13", category: "event" } as StudyEvent, "2026-11-16")).toBe("vor 3 Tagen");
  });
});

describe("a week card's rows seen from another day (re-review 18.11.)", () => {
  // As `registrations` gives it: a window with its own end closes then.
  const window = (patch: Partial<Registration>, title = "Vortrag Versicherungen"): Registration => ({
    event: { title, optional: true, category: "event" } as StudyEvent,
    phase: "open",
    registered: false,
    eventIds: ["x"],
    ...(patch.until !== undefined ? { closes: patch.until } : {}),
    ...patch,
  });
  const row = (registration: Registration, date = registration.until ?? registration.from ?? "2027-03-08"): AgendaRow => ({ kind: "registration", date, registration });

  it("says a registration window in the deadline rows' words: running to its end, or since its opening where it has none", () => {
    expect(registrationWhen(window({ until: "2027-03-10", untilMinute: 1439 }), "2026-11-18")).toBe("läuft · bis Mi 10.03. · 23:59");
    expect(registrationWhen(window({ from: "2027-03-01", until: "2027-03-12" }), "2026-11-18")).toBe("läuft · bis Fr 12.03.");
    expect(registrationWhen(window({ from: "2026-10-15", fromMinute: 1080 }), "2026-11-18")).toBe("läuft · seit Do 15.10. · 18:00");
  });

  it("says one still to open by its first day, as a deadline's row does, and one closed by its last day, in the past", () => {
    expect(registrationWhen(window({ phase: "upcoming", from: "2027-03-10", fromMinute: 540, until: "2027-03-31" }), "2026-11-18")).toBe("Mi 10.03. · in 112 Tagen · 09:00");
    expect(registrationWhen(window({ phase: "closed", until: "2027-03-09" }), "2027-03-10")).toBe("Di 09.03. · gestern");
    expect(registrationWhen(window({ phase: "closed", from: "2027-03-01" }), "2027-03-20")).toBe("vorbei");
  });

  it("says a talk's window that names only its opening by the talk's day, where it closes (review 20.11.: \"läuft · seit Mo 01.03.\")", () => {
    const talk = (phase: Registration["phase"]) =>
      window({
        phase,
        from: "2027-03-01",
        closes: "2027-03-12",
        event: { title: "Vortrag Versicherungen", optional: true, category: "event", start: "2027-03-12", registration: { from: "2027-03-01" } } as StudyEvent,
      });
    expect(registrationWhen(talk("open"), "2026-11-18")).toBe("läuft · bis Fr 12.03.");
    expect(registrationWhen(talk("closed"), "2027-03-20")).toBe("Fr 12.03. · vor 8 Tagen");
  });

  // Review 21.11.: Heute found the closing day itself, Anmeldungen and the reminders read only `until`, and the two disagreed.
  it("reads the day a window closes from the list, as Anmeldungen and the reminders do, never a day of its own", () => {
    expect(registrationWhen(window({ from: "2027-03-01", closes: "2027-03-12" }), "2026-11-18")).toBe("läuft · bis Fr 12.03.");
    expect(registrationWhen(window({ phase: "closed", from: "2027-03-01", closes: "2027-03-12" }), "2027-03-15")).toBe("Fr 12.03. · vor 3 Tagen");
  });

  it("names a window's row as the registration, unless its title says so, and colours its day as a deadline's", () => {
    const talk = row(window({ until: "2027-03-10" }));
    expect(agendaTitle(talk)).toBe("Anmeldung: Vortrag Versicherungen");
    expect(agendaTitle(row(window({ from: "2026-10-15" }, "Tutorien-Anmeldung S100 Mathe (ILIAS)")))).toBe("Tutorien-Anmeldung S100 Mathe (ILIAS)");
    expect(agendaTitle(row(window({ until: "2027-03-10" }, "Belegfrist Kolloquium")))).toBe("Belegfrist Kolloquium");
    expect(agendaKind(talk)).toBe("deadline");
    expect(agendaMeta(talk, "2026-11-18")).toBe("läuft · bis Mi 10.03.");
  });

  // R4-1 (review 21.11.): "Mo 08.03. – Fr 12.03. · in 110 Tagen" beside the date block "Mo 08.03.".
  it("says a period standing on its first day by its last, as Termine does beside the same date block", () => {
    const week = { title: "Blockkurs", category: "event", start: "2027-03-08", end: "2027-03-12" } as StudyEvent;
    expect(agendaMeta({ kind: "event", date: "2027-03-08", event: week, running: false }, "2026-11-18")).toBe("bis Fr 12.03. · in 110 Tagen");
    // Over and on its last day, it keeps its range, as Termine's "Vergangen".
    expect(agendaMeta({ kind: "event", date: "2027-03-12", event: week, running: false }, "2027-03-20")).toBe("Mo 08.03. – Fr 12.03. · vor 8 Tagen");
  });

  it("says a deadline over by today in the past, as Termine does, never \"läuft\"", () => {
    const over = { running: false, start: "2027-03-01", end: "2027-03-09", keyDate: "2027-03-01", event: { start: "2027-03-01", end: "2027-03-09" } } as Deadline;
    expect(deadlineWhen(over, "2027-03-10")).toBe("Mo 01.03. – Di 09.03. · gestern");
    expect(deadlineWhen({ ...over, end: "2027-03-01", keyMinute: 720, event: { start: "2027-03-01" } } as Deadline, "2027-03-10")).toBe("Mo 01.03. · vor 9 Tagen · 12:00");
  });
});

describe("eventPills", () => {
  const test = (title: string) => ({ title, interimTest: true, category: "exam", source: "central", optional: false }) as StudyEvent;

  it("names an interim test", () => {
    expect(eventPills(test("S100 Mathe, Test 1")).map((p) => p.label)).toEqual(["Zwischentest"]);
  });

  it("leaves out a pill the title already says", () => {
    expect(eventPills(test("Zwischentest 1 S100 Mathe"))).toEqual([]);
  });

  it("says a date for one weekday's groups depends on the group while the student's isn't known, and only then", () => {
    const sheet = (unsure: boolean) =>
      ({ title: "B110 BWL: Abgabe Blatt 3 (Tutorium Di)", category: "deadline", source: "central", optional: false, estimated: true, forGroups: { kind: "tutorial", weekday: 2, ...(unsure ? { unsure: { week: "2026-11-24" } } : {}) } }) as StudyEvent;
    expect(eventPills(sheet(true))).toEqual([{ label: "geschätzt", tone: "warn" }, { label: "je nach Gruppe", tone: "neutral" }]);
    expect(eventPills(sheet(false)).map((p) => p.label)).toEqual(["geschätzt"]);
  });
});

describe("eventTitle", () => {
  it("tells an ILIAS peer-feedback deadline from the submission of the same assignment", () => {
    const sheet = (kind: IliasDeadline["kind"], date: string): IliasDeadline => ({
      ref: "5310130", kind, title: "Abgabe Übungsblatt 4", date, minute: 720, url: "https://ovidius.uni-tuebingen.de/goto.php/exc/5310130", cancelled: false,
    });
    const events = iliasDeadlineEvents([sheet("submission", "2026-11-18"), sheet("feedback", "2026-11-25")]);
    expect(events.map(eventTitle)).toEqual(["Abgabe Übungsblatt 4", "Feedback: Abgabe Übungsblatt 4"]);
  });
});
