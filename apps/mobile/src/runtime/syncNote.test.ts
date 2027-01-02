import { describe, expect, it } from "vitest";
import type { ConnectionsSnapshot } from "../state/connections";
import { refreshDoneText, refreshRunningText } from "./refreshLabels";
import { noteAfter, noteTells, refreshFiles, refreshShare, syncNoteOf, type SyncNote } from "./syncNote";

type Refresh = ConnectionsSnapshot["refresh"];

const IDLE: Refresh = {
  running: false,
  step: null,
  progress: null,
  connected: false,
  downloaded: 0,
  runs: 0,
  counted: false,
  watched: false,
  silent: false,
  reading: false,
  outcome: null,
  lastSuccessAt: null,
  feedsReadAt: { ilias: null, alma: null },
  documentsReadAt: null,
  problem: null,
  closed: null,
};
const running = (over: Partial<Refresh> = {}): Refresh => ({ ...IDLE, running: true, watched: true, ...over });
const documents = (listed: number, toList: number, downloaded: number, queued: number): Partial<Refresh> => ({
  connected: true,
  step: "documents",
  progress: { listed, toList, downloaded, queued },
});

/** Feeds the snapshots through `noteAfter` one after another, as the note's hook does, and returns every note shown. */
function shownFor(refreshes: readonly Refresh[]): (SyncNote | null)[] {
  const shown: (SyncNote | null)[] = [];
  let was: Refresh | null = null;
  let note: SyncNote | null = null;
  for (const now of refreshes) {
    note = noteAfter(was, now, note);
    shown.push(note);
    was = now;
  }
  return shown;
}

describe("sync note", () => {
  it("is up from the start of a refresh the student asked for, waiting until ILIAS or Alma answered", () => {
    expect(syncNoteOf(running())).toEqual({ kind: "loading", share: null, files: null, count: null });
    expect(syncNoteOf(running({ step: "central" }))).toEqual({
      kind: "loading",
      share: null,
      files: null,
      count: null,
    });
    expect(syncNoteOf(running({ watched: false, step: "central" }))).toBeNull();
    expect(refreshRunningText(null)).toBe("Suche nach Neuem …");
  });

  it("fills by how far the whole refresh is: the steps first, then the documents' pages and files", () => {
    const feeds = refreshShare(running({ connected: true, step: "timetable" }));
    const start = refreshShare(running(documents(1, 9, 0, 0)));
    const half = refreshShare(running(documents(5, 0, 0, 5)));
    const end = refreshShare(running(documents(5, 0, 5, 0)));
    expect(feeds).toBeLessThan(start);
    expect(start).toBeLessThan(half);
    expect(half).toBeCloseTo(0.6);
    expect(end).toBe(1);
  });

  it("counts the downloads only once the listing ended, so their total can't grow", () => {
    expect(refreshFiles(running(documents(3, 4, 2, 5)))).toBeNull();
    expect(refreshFiles(running(documents(7, 0, 2, 5)))).toEqual({ done: 2, total: 7 });
    expect(refreshFiles(running(documents(7, 0, 0, 0)))).toBeNull();
    expect(refreshRunningText({ done: 2, total: 7 })).toBe("Lade 2 von 7 …");
  });

  it("never goes back: a listing that finds more, a skipped file and the calendar read after the documents", () => {
    const notes = shownFor([
      running(),
      running(documents(5, 3, 0, 0)),
      // A listing found more folders: the share would drop.
      running(documents(6, 4, 0, 0)),
      running(documents(10, 0, 2, 3)),
      // A file skipped: the total would shrink.
      running(documents(10, 0, 4, 0)),
      // The calendar read again after the documents: its step starts lower and has no count.
      running({ connected: true, step: "calendar" }),
    ]);
    const shares = notes.map((note) => (note?.kind === "loading" ? note.share : undefined));
    expect(shares[0]).toBeNull();
    for (let i = 2; i < shares.length; i++) expect(shares[i]).toBeGreaterThanOrEqual(shares[i - 1] as number);
    expect(notes.at(-1)).toMatchObject({ kind: "loading", share: 1, files: { done: 4, total: 5 } });
  });

  it("keeps a count once shown in step with the downloads while a folder that came due is read", () => {
    const notes = shownFor([
      running(),
      running(documents(10, 0, 5, 3)),
      running(documents(11, 1, 6, 2)),
      running(documents(12, 0, 7, 3)),
    ]);
    expect(notes.slice(1).map((note) => (note?.kind === "loading" ? note.files : undefined))).toEqual([
      { done: 5, total: 8 },
      { done: 6, total: 8 },
      { done: 7, total: 10 },
    ]);
  });

  it("ends with a run it never saw running (started and ended between two renders), but never brings back an old one", () => {
    const before: Refresh = { ...IDLE, runs: 3, watched: true, outcome: "done" };
    const threw: Refresh = { ...IDLE, runs: 4, watched: true, outcome: "threw", problem: "offline" };
    expect(noteAfter(before, threw, null)).toEqual({ kind: "problem", failed: true, problem: null, closed: null });
    // The app's start, or a change that ended no run (a tap download's problem): no ending.
    expect(noteAfter(null, threw, null)).toBeNull();
    expect(noteAfter(threw, { ...threw, problem: "server" }, null)).toBeNull();
  });

  it("tells a pull's ending once, the note or the pull's cross, never both", () => {
    // Its own run, also one that started and ended before a render (a storage error at its start): the note.
    expect(noteTells({ runs: 3, running: false }, { runs: 4, watched: true })).toBe(true);
    // Joined a running refresh and made it watched: the note.
    expect(noteTells({ runs: 3, running: true }, { runs: 3, watched: true })).toBe(true);
    // Waited for a background round that threw (unwatched, its own run never started): the pull's cross.
    expect(noteTells({ runs: 3, running: true }, { runs: 3, watched: false })).toBe(false);
    // Joined a refresh that had already ended: the pull's cross.
    expect(noteTells({ runs: 3, running: false }, { runs: 3, watched: true })).toBe(false);
  });

  it("starts afresh with the next refresh", () => {
    const notes = shownFor([
      running(documents(5, 0, 5, 0)),
      { ...IDLE, watched: true, outcome: "done", downloaded: 5 },
      running(),
    ]);
    expect(notes[1]).toEqual({ kind: "done", downloaded: 5 });
    expect(notes[2]).toEqual({ kind: "loading", share: null, files: null, count: null });
  });

  it("ends with what it loaded, or a problem in words", () => {
    const notes = shownFor([running(), { ...IDLE, watched: true, outcome: "failed", problem: "offline" }]);
    expect(notes[1]).toEqual({ kind: "problem", failed: true, problem: "offline", closed: null });
    // A refresh that threw before it asked anything names no cause, though the run before it was outside eduVPN; the state
    // the next refreshes read (`problem`, `closed`) stays as that run left it.
    const threw: Refresh = { ...IDLE, watched: true, outcome: "threw", problem: "vpn-required", closed: "alma" };
    expect(shownFor([running(), threw])[1]).toEqual({ kind: "problem", failed: true, problem: null, closed: null });
    expect(refreshDoneText(0)).toBe("Aktualisiert");
    expect(refreshDoneText(1)).toBe("Aktualisiert · 1 Unterlage geladen");
    expect(refreshDoneText(12)).toBe("Aktualisiert · 12 Unterlagen geladen");
  });
});
