import { describe, expect, it } from "vitest";
import type { StudyEvent } from "../events/types";
import { iliasDeadlineEvents, type IliasDeadline } from "../sources/iliasDeadlines";
import type { SessionChange } from "../sources/timetableChanges";
import type { Timetable } from "../study/timetable/sessions";
import { clockAt, deadline, event, eventState, exam, series, session, state, studyData } from "../study/testFixtures";
import { agentSnapshot, type AgentSnapshotInput } from "./build";
import { agentDates } from "./dates";
import { parseAgentSnapshot } from "./parse";
import type { AgentDocuments, AgentSnapshot } from "./types";

const PASSWORD_TITLE = "Statistik (Passwort: Igel42)";

const timetable: Timetable = {
  series: [series("b110", { moduleCode: "B110", sourceUrl: "https://alma.uni-tuebingen.de/b110" }), series("s100", { moduleCode: "S100", kind: "exercise" })],
  sessions: [
    session("b110", "2026-11-03", "10:15", "11:45"),
    session("b110", "2026-11-10", "10:15", "11:45"),
    session("b110", "2026-11-17", "10:15", "11:45", { status: "cancelled", cancelledBy: "source" }),
    session("s100", "2026-11-18", "14:15", "15:45", { status: "changed", room: "HS 9", usual: { room: "HS 1", startMinute: 855, endMinute: 945 } }),
    session("b110", "2026-11-19", "10:15", "11:45", { room: "Kupferbau, Hörsaal 25", unofficial: { room: "Kupferbau, Hörsaal 21", startMinute: 630 } }),
    session("b110", "2026-11-26", "10:15", "11:45", { room: "Kupferbau, Hörsaal 25", unofficial: { cancelled: true, room: "Kupferbau, Hörsaal 21" } }),
    session("b110", "2026-12-14", "10:15", "11:45"),
    session("b110", "2026-12-15", "10:15", "11:45"),
  ],
};

/** An exercise's submission and its peer-feedback deadline, as the ILIAS calendar gives them: the same assignment title. */
const sheet = (kind: IliasDeadline["kind"], date: string): IliasDeadline => ({
  ref: "5310130", kind, title: "Abgabe Übungsblatt 4", date, minute: 720, url: "https://ovidius.uni-tuebingen.de/goto.php/exc/5310130", cancelled: false,
});
const sheets = iliasDeadlineEvents([sheet("submission", "2026-11-18"), sheet("feedback", "2026-11-25")]);

const cancelled: SessionChange = {
  id: "b110|2026-11-17|615",
  seriesId: "b110",
  date: "2026-11-17",
  moduleCode: "B110",
  courseKind: "lecture",
  at: 0,
  told: false,
  kind: "cancelled",
  before: { startMinute: 615, endMinute: 705, cancelled: false },
  after: { startMinute: 615, endMinute: 705, cancelled: true },
};

const documents: AgentDocuments = {
  files: [
    { title: PASSWORD_TITLE, module: "S110", folder: "Übung", kind: "new", date: "2026-11-13" },
    { title: "Folien Kapitel 3", module: "B110", folder: "Vorlesung (PW: Igel42)", kind: "new_version", changedPages: [[2, 3]], date: "2026-11-12" },
  ],
  items: [{ kind: "webr", title: PASSWORD_TITLE, date: "2026-11-12" }],
  coursePages: [{ course: PASSWORD_TITLE, excerpt: "Raum ab sofort HS 21.\nPasswort: Igel42", date: "2026-11-12" }],
};

function input(overrides: Partial<AgentSnapshotInput> = {}): AgentSnapshotInput {
  return {
    study: studyData({
      modules: [state("B110", { status: "passed", grade: 2.3, attempt: 1 }), state("S100", { status: "running" })],
      events: [
        deadline("2026-11-20", PASSWORD_TITLE, { source: "ilias", id: "ilias:exc/1", moduleCode: "S110", startMinute: 720 }),
        deadline("2026-11-16", "Abgabe Blatt 2", { id: "central:done", moduleCode: "B110" }),
        exam("2027-02-08", "S100", { startMinute: 540, info: "x".repeat(400) }),
        event({ start: "2026-11-25", title: "Infoabend Auslandssemester" }),
        deadline("2026-11-02", "Prüfungsanmeldung", { end: "2026-11-30", registration: { kind: "exam", from: "2026-11-02", until: "2026-11-30" } }),
        event({ start: "2027-06-01", title: "Zu spät für das Fenster" }),
        event({ id: "central:fragestunde", start: "2026-11-26", title: "Fragestunde S100", unofficial: true, estimated: true }),
        ...sheets,
      ],
      eventStates: [eventState("central:done", { done: true })],
    }),
    timetable,
    changes: [cancelled],
    todos: [
      { id: "1", text: "Altklausur rechnen", moduleCode: "S100", due: "2026-11-27", done: false },
      { id: "2", text: "Längst erledigt", due: "2026-11-01", done: true },
      { id: "3", text: "Gerade erledigt", due: "2026-11-15", done: true },
    ],
    status: { lastRefreshAt: Date.parse("2026-11-17T13:01:00Z"), problem: null, uniLogin: "verified" },
    plan: null,
    cards: { due: { new: 5, review: 12, learning: 1 }, decks: [{ name: "Mathe", module: "S100", due: 18 }] },
    documents,
    ...overrides,
  };
}

/** A key that could carry mail, the user name, a feed link, a note or a password; `peerFeedback` is the one flag "feed" may name. */
const PRIVATE_KEY = /mail|user|feed|token|password|passwort|note|matrikel/i;
const isPrivateKey = (key: string) => key !== "peerFeedback" && PRIVATE_KEY.test(key);

const keysOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.flatMap(keysOf)
    : typeof value === "object" && value !== null
      ? Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)])
      : [];

describe("agent snapshot", () => {
  const snapshot = agentSnapshot(input(), clockAt("2026-11-17", "14:02"));

  it("holds the timetable a week back and four weeks ahead, cancellations and room changes included", () => {
    expect(snapshot.today).toBe("2026-11-17");
    expect(snapshot.lessons.map((l) => `${l.date} ${l.module} ${l.status}`)).toEqual([
      "2026-11-10 B110 normal",
      "2026-11-17 B110 cancelled",
      "2026-11-18 S100 changed",
      "2026-11-19 B110 normal",
      "2026-11-26 B110 normal",
      "2026-12-14 B110 normal",
    ]);
    expect(snapshot.lessons[0]).toMatchObject({ start: 615, end: 705, kind: "lecture", source: "alma", link: "https://alma.uni-tuebingen.de/b110" });
    expect(snapshot.lessons[2]).toMatchObject({ room: "HS 9", usual: { room: "HS 1", start: 855, end: 945 } });
    expect(snapshot.changes).toEqual([
      { kind: "cancelled", date: "2026-11-17", module: "B110", title: "Kurs b110", courseKind: "lecture", before: { start: 615, end: 705, cancelled: false }, after: { start: 615, end: 705, cancelled: true } },
    ]);
  });

  it("lists deadlines, exams, registration windows and events in the window, done ones flagged, central texts cut", () => {
    expect(snapshot.dates.map((d) => `${d.kind} ${d.date} ${d.title} ${d.done ? "done" : "open"}`)).toEqual([
      "registration 2026-11-02 Prüfungsanmeldung open",
      "deadline 2026-11-16 Abgabe Blatt 2 done",
      "deadline 2026-11-18 Abgabe Übungsblatt 4 open",
      "deadline 2026-11-20 Statistik open",
      "event 2026-11-25 Infoabend Auslandssemester open",
      "deadline 2026-11-25 Abgabe Übungsblatt 4 open",
      "event 2026-11-26 Fragestunde S100 open",
      "exam 2027-02-08 Klausur S100 open",
    ]);
    expect(snapshot.dates.find((d) => d.kind === "registration")?.registration).toEqual({ opens: "2026-11-02", closes: "2026-11-30", phase: "open", registered: false });
    expect(snapshot.dates.find((d) => d.kind === "exam")).toMatchObject({ start: 540, exam: { sitting: "main", interimTest: false } });
    expect(snapshot.dates.find((d) => d.kind === "exam")?.info?.length).toBeLessThanOrEqual(300);
  });

  // Review 21.11.: a talk's window that names only its opening had no `closes` here, while its `phase` said "closed": an agent
  // asking for 08.–14.03. found neither the talk nor its window, and the overview called it due on the day it opened.
  it("closes a talk's window that names only its opening on the talk's day, as the app's screens do", () => {
    const talk = deadline("2027-03-12", "Vortrag Stadtökonomie", { id: "central:vortrag", category: "event", startMinute: 1095, registration: { from: "2027-03-01" } });
    const study = studyData({ events: [talk] });
    const windows = (day: string) => agentDates(study, day).filter((d) => d.kind === "registration");
    expect(windows("2027-03-05").map((d) => [d.kind, d.date, d.registration])).toEqual([
      ["registration", "2027-03-01", { opens: "2027-03-01", closes: "2027-03-12", phase: "open", registered: false }],
    ]);
    expect(windows("2027-03-15").map((d) => d.registration)).toEqual([{ opens: "2027-03-01", closes: "2027-03-12", phase: "closed", registered: false }]);
  });

  // 22.11.: a talk with a window was its registration row alone, dated by the window and carrying the talk's hours ("01.03.,
  // 18:15"), so its own day, which Termine lists, reached no agent. Termine shows the talk on its day, Anmeldungen its window.
  describe("a talk with a window, as Termine and Anmeldungen show it", () => {
    const talk = event({ id: "central:hafen", start: "2027-03-19", startMinute: 1095, endMinute: 1185, title: "Erfundener Vortrag Hafenökonomik", place: "Erfundener Hörsaal 3", registration: { from: "2027-03-01" } });
    const entry = deadline("2027-03-10", "Anmeldefrist Erfundener Vortrag Hafenökonomik", { id: "central:hafen-frist", place: "Erfundenes Online-Formular", registration: { from: "2027-03-01", until: "2027-03-10", untilMinute: 720 } });
    const rows = (events: StudyEvent[], day: string) => agentDates(studyData({ events }), day).map(({ id, kind, date, start, end, place, registration }) => ({ id, kind, date, start, end, place, closes: registration?.closes }));

    it("is an event row on the talk's day with its hours and venue, and its window's row beside it without them", () => {
      expect(rows([talk, entry], "2027-03-05")).toEqual([
        { id: "central:hafen", kind: "registration", date: "2027-03-01", start: undefined, end: undefined, place: "Erfundenes Online-Formular", closes: "2027-03-10" },
        { id: "central:hafen", kind: "event", date: "2027-03-19", start: 1095, end: 1185, place: "Erfundener Hörsaal 3", closes: undefined },
      ]);
    });

    it("keeps the day of a date whose window closes before it (\"Anmeldung bis …\"), also once the window is past", () => {
      const fair = event({ id: "central:messe", start: "2027-03-19", startMinute: 930, title: "Erfundene Karrieremesse", place: "Erfundene Halle", registration: { until: "2027-03-10" } });
      expect(rows([fair], "2027-03-12").map(({ kind, date, start }) => [kind, date, start])).toEqual([
        ["registration", "2027-03-10", undefined],
        ["event", "2027-03-19", 930],
      ]);
      expect(rows([fair], "2027-04-01").map(({ kind, date }) => [kind, date])).toEqual([["event", "2027-03-19"]]);
    });

    // Verification of 22.11.2026 (C1-6): the window's row repeated the talk's info and link, which its event row has, and the
    // "Anmeldefrist" entry's own (how to register), which Termine shows with that entry, reached no agent.
    it("gives the window's row the info and link of the Anmeldefrist entry merged into it, the talk's where the entry has none", () => {
      const talkText = { info: "Erfundener Vortrag mit Fragerunde.", sourceUrl: "https://example.invalid/vortrag" };
      const entryText = { info: "Anmeldung per erfundenem Formular mit Lebenslauf.", sourceUrl: "https://example.invalid/formular" };
      const text = (events: StudyEvent[]) => agentDates(studyData({ events }), "2027-03-05").map(({ kind, info, link }) => [kind, info, link]);
      expect(text([{ ...talk, ...talkText }, { ...entry, ...entryText }])).toEqual([
        ["registration", entryText.info, entryText.sourceUrl],
        ["event", talkText.info, talkText.sourceUrl],
      ]);
      expect(text([{ ...talk, ...talkText }, entry])).toEqual([
        ["registration", talkText.info, talkText.sourceUrl],
        ["event", talkText.info, talkText.sourceUrl],
      ]);
    });

    it("leaves a deadline that is its window and an ILIAS group the student is in one registration row each", () => {
      const group = event({ id: "ilias:grp/1/registration", source: "ilias", category: "ilias", start: "2027-03-02", title: "Erfundene Gruppe 4", registration: { kind: "course", from: "2027-03-02", until: "2027-03-09", registered: true } });
      expect(rows([entry, group], "2027-03-05").map(({ id, kind }) => [id, kind])).toEqual([
        ["central:hafen-frist", "registration"],
        ["ilias:grp/1/registration", "registration"],
      ]);
    });
  });

  it("puts the cohort's unofficial word beside a lesson's official fields: a cancellation alone, else the time and room it gives", () => {
    const hinted = snapshot.lessons.filter((l) => l.unofficial);
    expect(hinted.map((l) => [l.date, l.room, l.start, l.unofficial])).toEqual([
      ["2026-11-19", "Kupferbau, Hörsaal 25", 615, { status: "changed", start: 630, room: "Kupferbau, Hörsaal 21" }],
      ["2026-11-26", "Kupferbau, Hörsaal 25", 615, { status: "cancelled" }],
    ]);
    expect(snapshot.dates.find((d) => d.title === "Fragestunde S100")).toMatchObject({ unofficial: true, estimated: true });
    expect(snapshot.dates.filter((d) => d.unofficial).map((d) => d.title)).toEqual(["Fragestunde S100"]);
  });

  it("marks the peer-feedback deadline, whose title is its submission's, by the rule the app names it with", () => {
    const rows = snapshot.dates.filter((d) => d.title === "Abgabe Übungsblatt 4");
    expect(rows.map((d) => [d.date, d.peerFeedback ?? false])).toEqual([
      ["2026-11-18", false],
      ["2026-11-25", true],
    ]);
  });

  it("leaves out the parts the app builds when its builder can't make them, and says so", () => {
    const { plan: _plan, cards: _cards, documents: _documents, ...core } = input();
    const partial = agentSnapshot(core, clockAt("2026-11-17", "14:02"));
    expect([partial.plan, partial.cards, partial.documents, partial.omitted]).toEqual([null, null, null, ["plan", "cards", "documents"]]);
    expect(snapshot.omitted).toBeUndefined();
    const json: unknown = JSON.parse(JSON.stringify(partial));
    expect(parseAgentSnapshot(json)).toEqual({ kind: "ok", snapshot: json as AgentSnapshot });
  });

  it("takes a course password out of every ILIAS text, whoever shaped it", () => {
    expect(snapshot.dates.map((d) => d.title)).not.toContain(PASSWORD_TITLE);
    expect(snapshot.documents?.files.map((f) => [f.title, f.folder])).toEqual([
      ["Statistik", "Übung"],
      ["Folien Kapitel 3", "Vorlesung"],
    ]);
    expect(snapshot.documents?.items[0]?.title).toBe("Statistik");
    expect(snapshot.documents?.coursePages[0]).toMatchObject({ course: "Statistik", excerpt: "Raum ab sofort HS 21." });
    expect(JSON.stringify(snapshot)).not.toMatch(/Igel42/);
  });

  it("drops a password on the line after its marker, with the rest of that paragraph only", () => {
    const pages = [{ course: "Statistik", excerpt: "Zugang zum Kurs mit Passwort:\nIgel42\n\nNächster Termin: HS 21", date: "2026-11-12" }];
    const shaped = agentSnapshot(input({ documents: { ...documents, coursePages: pages } }), clockAt("2026-11-17", "14:02"));
    expect(shaped.documents?.coursePages[0]?.excerpt).toBe("Zugang zum Kurs mit\nNächster Termin: HS 21");
  });

  it("carries no mail, user name, feed link, note or password field", () => {
    const keys = new Set(keysOf(snapshot));
    expect([...keys].filter(isPrivateKey)).toEqual([]);
    expect(keys.has("peerFeedback")).toBe(true);
    const mustReject = ["feedbackUrl", "feedUrl", "iliasFeed", "userName", "mailSubject", "token", "passwort", "noteText", "matrikelnummer"];
    expect(mustReject.filter((key) => !isPrivateKey(key))).toEqual([]);
  });

  it("keeps open to-dos and those done in the last week", () => {
    expect(snapshot.todos.map((t) => t.text)).toEqual(["Altklausur rechnen", "Gerade erledigt"]);
  });

  it("names the programme and every module that counts, with the student's state", () => {
    expect(snapshot.profile).toMatchObject({ programme: { id: "ecoba-po2023" }, studySemester: 1 });
    expect(snapshot.modules.find((m) => m.code === "B110")).toMatchObject({ status: "passed", grade: 2.3, attempt: 1, inPlan: true });
    expect(snapshot.modules.find((m) => m.code === "E101")).toMatchObject({ status: "open" });
    expect(snapshot.progress.grade.current).toBe(2.3);
  });

  it("reads back what it wrote, and says so for another version or a broken one", () => {
    const json: unknown = JSON.parse(JSON.stringify(snapshot));
    expect(parseAgentSnapshot(json)).toEqual({ kind: "ok", snapshot: json as AgentSnapshot });
    expect(parseAgentSnapshot({ ...(json as object), v: 2 })).toEqual({ kind: "unsupported-version", version: 2 });
    expect(parseAgentSnapshot({ ...(json as object), lessons: [{ date: "17.11.2026" }] })).toMatchObject({ kind: "invalid", path: "lessons.0.date" });
    const lessons = (json as AgentSnapshot).lessons.map((l) => (l.unofficial ? { ...l, unofficial: { status: "rumour" } } : l));
    expect(parseAgentSnapshot({ ...(json as object), lessons })).toMatchObject({ kind: "invalid", path: "lessons.3.unofficial.status" });
    expect(parseAgentSnapshot("text")).toEqual({ kind: "invalid", path: "" });
  });
});
