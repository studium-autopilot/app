import { describe, expect, it } from "vitest";
import { clockAt, deadline, event, eventState, exam, series, session, state, studyData } from "../study/testFixtures";
import { agentKnown, agentSnapshot, type AgentSnapshotInput } from "./build";
import { parseAgentSnapshot } from "./parse";
import { AGENT_LADDER, fitSnapshot } from "./planRows";
import type { AgentDocuments, AgentSnapshot } from "./types";

const PASSWORD_TITLE = "Statistik (Passwort: Igel42)";

const documents: AgentDocuments = {
  files: [
    { title: PASSWORD_TITLE, module: "S110", folder: "Übung", kind: "new", date: "2026-11-13" },
    {
      title: "Folien Kapitel 3",
      module: "B110",
      folder: "Vorlesung (PW: Igel42)",
      kind: "new_version",
      changedPages: [[2, 3]],
      date: "2026-11-12",
    },
  ],
  items: [{ kind: "webr", title: PASSWORD_TITLE, date: "2026-11-12" }],
  coursePages: [
    {
      course: PASSWORD_TITLE,
      excerpt: "Zugang zum Kurs mit Passwort:\nIgel42\n\nNächster Termin: HS 21",
      date: "2026-11-12",
    },
  ],
};

function input(overrides: Partial<AgentSnapshotInput> = {}): AgentSnapshotInput {
  return {
    study: studyData({
      modules: [state("B110", { status: "passed", grade: 2.3, attempt: 1 }), state("S100", { status: "running" })],
      events: [
        deadline("2026-11-20", PASSWORD_TITLE, {
          source: "ilias",
          id: "ilias:exc/1",
          moduleCode: "S110",
          startMinute: 720,
        }),
        deadline("2026-11-16", "Abgabe Blatt 2", { id: "central:done", moduleCode: "B110" }),
        exam("2027-02-08", "S100", { startMinute: 540, info: "x".repeat(400) }),
        event({ start: "2026-11-25", title: "Infoabend Auslandssemester" }),
      ],
      eventStates: [eventState("central:done", { done: true })],
    }),
    timetable: {
      series: [series("b110", { moduleCode: "B110" })],
      sessions: [
        session("b110", "2026-11-10", "10:15", "11:45"),
        session("b110", "2026-11-17", "10:15", "11:45", { status: "cancelled", cancelledBy: "source" }),
      ],
    },
    changes: [],
    todos: [
      { id: "1", text: "Altklausur rechnen", moduleCode: "S100", due: "2026-11-27", done: false },
      { id: "2", text: "Längst erledigt", due: "2026-11-01", done: true },
    ],
    status: { lastRefreshAt: Date.parse("2026-11-17T13:01:00Z"), problem: null, uniLogin: "verified" },
    plan: null,
    cards: { due: { new: 5, review: 12, learning: 1 }, decks: [{ name: "Mathe", module: "S100", due: 18 }] },
    documents,
    ...overrides,
  };
}

const PRIVATE_KEY = /mail|user|feed|token|password|passwort|note|matrikel/i;
const keysOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.flatMap(keysOf)
    : typeof value === "object" && value !== null
      ? Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)])
      : [];

describe("agent snapshot", () => {
  const snapshot = agentSnapshot(input(), clockAt("2026-11-17", "14:02"));

  it("strips course passwords from ILIAS text and carries no private keys", () => {
    expect(JSON.stringify(snapshot)).not.toMatch(/Igel42/);
    expect(snapshot.documents?.coursePages[0]?.excerpt).toBe("Zugang zum Kurs mit\nNächster Termin: HS 21");
    const keys = [...new Set(keysOf(snapshot))].filter((k) => k !== "peerFeedback" && PRIVATE_KEY.test(k));
    expect(keys).toEqual([]);
  });

  it("round-trips through parseAgentSnapshot and flags unsupported versions or invalid paths", () => {
    const json: unknown = JSON.parse(JSON.stringify(snapshot));
    expect(parseAgentSnapshot(json)).toEqual({ kind: "ok", snapshot: json as AgentSnapshot });
    expect(parseAgentSnapshot({ ...(json as object), v: 2 })).toEqual({ kind: "unsupported-version", version: 2 });
    expect(parseAgentSnapshot({ ...(json as object), lessons: [{ date: "17.11.2026" }] })).toMatchObject({
      kind: "invalid",
      path: "lessons.0.date",
    });
    expect(parseAgentSnapshot("text")).toEqual({ kind: "invalid", path: "" });
  });

  it("sends an exam from Alma as an own date with Alma's link: the connector refuses a source it doesn't know", () => {
    const registered = exam("2027-02-08", "S100", {
      id: "alma:WS 2026/27/s100/2027-02-08",
      source: "alma",
      sourceUrl: "https://alma.uni-tuebingen.de/",
    });
    const snapshot = agentSnapshot(
      input({ study: studyData({ events: [registered] }) }),
      clockAt("2026-11-13", "08:00"),
    );
    const [sent] = snapshot.dates.filter((date) => date.kind === "exam");
    expect(sent).toMatchObject({ module: "S100", source: "own", link: "https://alma.uni-tuebingen.de/" });
    expect(parseAgentSnapshot(JSON.parse(JSON.stringify(snapshot))).kind).toBe("ok");
  });

  it("includes programme progress, lessons, dates, open todos and marks omitted optional parts", () => {
    expect(snapshot.progress.grade.current).toBe(2.3);
    expect(snapshot.lessons.map((l) => `${l.date} ${l.status}`)).toEqual(["2026-11-10 normal", "2026-11-17 cancelled"]);
    expect(snapshot.todos.map((t) => t.text)).toEqual(["Altklausur rechnen"]);
    expect(snapshot.dates.find((d) => d.kind === "exam")?.info?.length).toBeLessThanOrEqual(300);
    const { plan: _p, cards: _c, documents: _d, ...core } = input();
    const partial = agentSnapshot(core, clockAt("2026-11-17", "14:02"));
    expect(partial.omitted).toEqual(["plan", "cards", "documents"]);
  });

  it("carries every subject's text of an exam registration they share, uncut", () => {
    const text = "Geschichte: Es gilt der allgemeine Zeitraum. ".repeat(9);
    const shared = deadline("2026-12-07", "Prüfungsanmeldung Geschichte und Sport WS 2026/27", {
      registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" },
      info: text,
      sharedBy: [],
    });
    const { dates } = agentSnapshot(input({ study: studyData({ events: [shared] }) }), clockAt("2026-11-17", "14:02"));
    expect(dates.map((date) => [date.kind, date.info])).toEqual([["registration", text]]);
  });

  it("says which days its lessons and dates cover, and reads an older app's snapshot as the narrow ones", () => {
    const clock = clockAt("2026-11-17", "14:02");
    expect(snapshot.known).toEqual({
      lessons: { from: "2026-11-03", to: "2027-01-18" },
      dates: { from: "2026-10-18", to: "2027-06-05" },
    });
    const narrow = agentSnapshot(input(), clock, "narrow");
    const { known: _known, ...older } = narrow;
    expect(agentKnown(older)).toEqual(narrow.known);
    expect(narrow.known?.lessons).toEqual({ from: "2026-11-10", to: "2026-12-14" });
    expect(parseAgentSnapshot({ ...narrow, known: { lessons: { from: "bald" } } })).toMatchObject({
      kind: "invalid",
      path: "known.lessons.from",
    });
  });

  it("goes down the ladder to the first rung that fits: far days before the last chapter rows, the last whatever it takes", async () => {
    const tried: string[] = [];
    const sizes: Record<string, number> = { "200 narrow": 40_000 };
    const fit = (limit: Record<string, number>) =>
      fitSnapshot(
        (rung) => `${rung.rows} ${rung.reach}`,
        async (built) => (tried.push(built), new Uint8Array(limit[built] ?? 70_000)),
        AGENT_LADDER,
      );
    expect((await fit(sizes)).rung).toEqual({ rows: 200, reach: "narrow" });
    expect(tried).toEqual(["800 wide", "400 wide", "200 wide", "200 narrow"]);
    expect((await fit({})).built).toBe("0 narrow");
  });

  it("names the parts of a degree the Gesamtnote leaves out, once each, and nothing for a whole programme", () => {
    expect(snapshot.progress.grade.partsMissing).toBeUndefined();
    const study = input().study;
    const composition = {
      frame: "krpo2021",
      parts: [{ id: study.catalog.id, role: "major" as const, name: "Hauptfach", department: null }],
      missing: ["minor", "minor"] as const,
    };
    const composed = agentSnapshot(
      input({ study: { ...study, catalog: { ...study.catalog, composition } } }),
      clockAt("2026-11-17", "14:02"),
    );
    expect(composed.progress.grade.partsMissing).toEqual(["minor"]);
    const json: unknown = JSON.parse(JSON.stringify(composed));
    expect(parseAgentSnapshot(json)).toEqual({ kind: "ok", snapshot: json as AgentSnapshot });
    const progress = (json as AgentSnapshot).progress;
    expect(
      parseAgentSnapshot({
        ...(json as object),
        progress: { ...progress, grade: { ...progress.grade, partsMissing: ["thesis"] } },
      }),
    ).toMatchObject({
      kind: "invalid",
      path: "progress.grade.partsMissing.0",
    });
  });
});
