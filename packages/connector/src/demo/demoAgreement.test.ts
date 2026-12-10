/**
 * The tools say what the demo app shows on the same demo data: the cohort's unofficial word on lessons (Heute: "Kupferbau,
 * Hörsaal 25, inoffiziell: Kupferbau, Hörsaal 21"), the peer-feedback deadline apart from its submission ("Feedback: Abgabe
 * Übungsblatt 4"), and no study plan, flashcards or documents the app doesn't show. The app's answer comes from the demo app
 * state through the core functions its screens use, not typed in.
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  addDays,
  berlinToday,
  entriesBetween,
  formatClock,
  isPeerFeedback,
  LESSON_DAYS_AFTER,
  type AgentSnapshotInput,
  type TimetableEntry,
  type UnofficialHint,
} from "@studium-autopilot/core";
import { callTool, DEMO_CENTRAL, demoSnapshotAt, errorOf, fixedClock, testHandler, type ToolCall } from "../testing";
import { demoAppState } from "./demoSnapshot";

type Row = Record<string, unknown> & { date: string; start: string; module?: string; unofficial?: Record<string, unknown> };

const clock = fixedClock();
const today = berlinToday(clock);
let state: AgentSnapshotInput;
let call: (name: string, args?: unknown) => Promise<Record<string, unknown>>;

beforeAll(async () => {
  state = await demoAppState(clock, DEMO_CENTRAL);
  const { handle } = await testHandler({ clock });
  call = async (name, args) => {
    const result: ToolCall = await callTool(handle, name, args);
    return JSON.parse(result.content[0]?.text ?? "{}") as Record<string, unknown>;
  };
});

/** What the app shows of a session's hint: "Fällt aus" alone, else the time and room it gives (`unofficialWords`). */
const said = (hint: UnofficialHint) =>
  hint.cancelled
    ? { status: "cancelled" }
    : {
        status: "changed",
        ...(hint.startMinute !== undefined ? { start: formatClock(hint.startMinute) } : {}),
        ...(hint.endMinute !== undefined ? { end: formatClock(hint.endMinute) } : {}),
        ...(hint.room !== undefined ? { room: hint.room } : {}),
      };
const key = (date: string, start: string, module: string | undefined) => `${date} ${start} ${module ?? "-"}`;
const hinted = (from: string, to: string) =>
  entriesBetween(state.timetable, from, to)
    .filter((entry): entry is TimetableEntry & { session: { unofficial: UnofficialHint } } => entry.session.unofficial !== undefined)
    .map(({ session, series }) => [key(session.date, formatClock(session.startMinute), series.moduleCode), said(session.unofficial)]);
const unofficialOf = (rows: readonly Row[], date?: string) =>
  rows.filter((row) => row.unofficial).map((row) => [key(date ?? row.date, row.start, row.module), row.unofficial]);

describe("the tools agree with the demo app", () => {
  it("give every lesson the cohort's unofficial word on, beside the official fields, as the week and Heute show it", async () => {
    const last = addDays(today, LESSON_DAYS_AFTER);
    const expected = hinted(today, last);
    // docs/demo.md: S100 in Hörsaal 21 on 19.11., B180 at 14:30 from 24.11., E230 cancelled on 25.11.
    expect(expected.map(([at]) => String(at).slice(0, 10))).toEqual(expect.arrayContaining(["2026-11-19", "2026-11-24", "2026-11-25"]));
    const timetable = await call("timetable", { from: today, days: 28 });
    expect(unofficialOf(timetable.lessons as Row[])).toEqual(expected);
    const changes = await call("timetable", { changes_only: true });
    expect(unofficialOf(changes.unofficial as Row[])).toEqual(expected);

    const overview = await call("overview", { days: 14 });
    const days = overview.days as { date: string; lessons?: Row[] }[];
    expect(days.flatMap((day) => unofficialOf(day.lessons ?? [], day.date))).toEqual(hinted(today, addDays(today, 13)));
  });

  it("keep the official room next to the unofficial one: S100 on Thursday is in Hörsaal 25, the cohort says Hörsaal 21", async () => {
    const [entry] = entriesBetween(state.timetable, "2026-11-19", "2026-11-19").filter((e) => e.series.moduleCode === "S100" && e.session.unofficial);
    if (!entry?.session.unofficial) throw new Error("the demo's S100 hint is gone");
    const timetable = await call("timetable", { from: "2026-11-19", days: 1, module: "S100" });
    const row = (timetable.lessons as Row[]).find((lesson) => lesson.unofficial);
    expect(row).toMatchObject({ room: entry.session.room, status: entry.session.status, unofficial: { status: "changed", room: entry.session.unofficial.room } });
  });

  it("name a peer-feedback deadline as the app does, apart from the submission of the same title", async () => {
    const deadlines = state.study.events.filter((event) => event.source === "ilias" && event.category === "deadline" && event.start >= today);
    const feedback = deadlines.filter(isPeerFeedback);
    expect(feedback.length).toBeGreaterThan(0);
    const dates = (await call("dates", { kind: "deadline", days: 60 })).dates as { id: string; title: string }[];
    const titleOf = (id: string) => dates.find((row) => row.id === id)?.title;
    for (const event of deadlines) expect(titleOf(event.id), event.id).toBe(isPeerFeedback(event) ? `Feedback: ${event.title}` : event.title);
    // The 18.11. submission and the 25.11. feedback of "Abgabe Übungsblatt 4" no longer read alike.
    const shared = deadlines.filter((event) => feedback.some((f) => f.title === event.title));
    expect(new Set(shared.map((event) => titleOf(event.id))).size).toBe(shared.length);

    const overview = await call("overview", { days: 14 });
    const due = (overview.days as { date: string; due?: { title: string }[] }[]).flatMap((day) => (day.due ?? []).map((row) => `${day.date} ${row.title}`));
    for (const event of feedback.filter((f) => f.start <= addDays(today, 13))) expect(due).toContain(`${event.start} Feedback: ${event.title}`);
  });

  it("carry no study plan, flashcards or documents the demo app doesn't show, and say they are left out", async () => {
    const snapshot = await demoSnapshotAt();
    expect([snapshot.plan, snapshot.cards, snapshot.documents, snapshot.omitted]).toEqual([null, null, null, ["plan", "cards", "documents"]]);
    const { handle } = await testHandler({ clock });
    for (const tool of ["study_plan", "documents"]) {
      const error = errorOf(await callTool(handle, tool, {}));
      expect(error.code).toBe("not_available");
      expect(error.hint).toMatch(/Don't say there are none: the student sees them in the Studium Autopilot app/);
    }
    const overview = await call("overview");
    expect([overview.study_today, overview.cards_due, overview.new_documents]).toEqual([undefined, undefined, undefined]);
    expect(overview.note).toBe("The uploaded data leaves out today's study plan, flashcards and new documents; don't say there are none.");
  });
});
