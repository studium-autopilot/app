import { describe, expect, it } from "vitest";
import type { ConnectionsSnapshot } from "../state/connections";
import { noteAfter, noteShare, syncNoteOf, withFolderLost } from "./syncNote";

type Refresh = ConnectionsSnapshot["refresh"];

const IDLE: Refresh = {
  running: false, step: null, progress: null, connected: false, watched: false, outcome: null, lastSuccessAt: null, problem: null, closed: null,
};
const refresh = (change: Partial<Refresh>): Refresh => ({ ...IDLE, ...change });

describe("syncNoteOf", () => {
  it("shows nothing for a refresh the student didn't ask for: app start, sign-in and the background load silently", () => {
    expect(syncNoteOf(refresh({ running: true, connected: true, step: "documents", progress: { done: 3, total: 12 } }))).toBeNull();
    expect(syncNoteOf(refresh({ outcome: "failed", problem: "vpn-required", closed: "both" }))).toBeNull();
  });

  it("shows a watched refresh only once it reached ILIAS or Alma: until then the spinner is the sign", () => {
    expect(syncNoteOf(refresh({ running: true, watched: true, step: "central" }))).toBeNull();
    expect(syncNoteOf(refresh({ running: true, watched: true, connected: true, step: "documents" })))
      .toEqual({ kind: "loading", step: "documents", progress: null });
    expect(syncNoteOf(refresh({ running: true, watched: true, connected: true, step: "documents", progress: { done: 3, total: 12 } })))
      .toEqual({ kind: "loading", step: "documents", progress: { done: 3, total: 12 } });
  });

  it("ends as done, partial or failed, with the problem and the closed services for the words", () => {
    expect(syncNoteOf(refresh({ watched: true, outcome: "done" }))).toEqual({ kind: "done" });
    expect(syncNoteOf(refresh({ watched: true, outcome: "partial", problem: "vpn-required", closed: "alma" })))
      .toEqual({ kind: "problem", failed: false, problem: "vpn-required", closed: "alma" });
    expect(syncNoteOf(refresh({ watched: true, outcome: "failed", problem: "login-rejected" })))
      .toEqual({ kind: "problem", failed: true, problem: "login-rejected", closed: null });
    // A refresh that threw has no outcome: the note just goes.
    expect(syncNoteOf(refresh({ watched: true }))).toBeNull();
  });
});

describe("noteAfter", () => {
  const loading = refresh({ running: true, watched: true, connected: true, step: "documents" });
  const ended = refresh({ watched: true, outcome: "done" });

  it("shows the ending only when this change ended the run", () => {
    expect(noteAfter(loading, ended, { kind: "loading", step: "documents", progress: null })).toEqual({ kind: "done" });
    // The app opened with the last run's state, or a page mounted later: no ending from the past.
    expect(noteAfter(null, ended, null)).toBeNull();
    expect(noteAfter(ended, ended, null)).toBeNull();
  });

  it("a failure before ILIAS or Alma answered ends in words too, after the pull's spinner", () => {
    const waiting = refresh({ running: true, watched: true, step: "calendar" });
    expect(noteAfter(null, waiting, null)).toBeNull();
    expect(noteAfter(waiting, refresh({ watched: true, outcome: "failed", problem: "vpn-required", closed: "both" }), null))
      .toEqual({ kind: "problem", failed: true, problem: "vpn-required", closed: "both" });
  });

  it("keeps an ending shown till its time is up, through later changes (a tap download's problem), and drops it for a new run", () => {
    const shown = { kind: "done" } as const;
    const later = refresh({ watched: true, outcome: "done", problem: "server" });
    expect(noteAfter(ended, later, shown)).toBe(shown);
    expect(noteAfter(later, refresh({ running: true, watched: true }), shown)).toBeNull();
  });
});

describe("noteShare", () => {
  it("fills the bar by the downloads done, and leaves it open without a count", () => {
    expect(noteShare({ kind: "loading", step: "documents", progress: { done: 3, total: 12 } })).toBe(0.25);
    expect(noteShare({ kind: "loading", step: "documents", progress: null })).toBeNull();
    expect(noteShare({ kind: "loading", step: "documents", progress: { done: 0, total: 0 } })).toBeNull();
    expect(noteShare({ kind: "done" })).toBeNull();
  });
});

// A3-3, A205: on Android a folder whose grant went while signed in ended its refresh as "Aktualisiert", with no word of it.
describe("withFolderLost", () => {
  it("makes a run's ending the lost folder, also one that says it is done", () => {
    expect(withFolderLost({ kind: "done" }, true)).toEqual({ kind: "problem", failed: false, problem: null, closed: null, folderLost: true });
    expect(withFolderLost({ kind: "problem", failed: true, problem: "server", closed: null }, true)).toEqual({ kind: "problem", failed: true, problem: null, closed: null, folderLost: true });
  });

  it("leaves a loading note, no note and every note while the folder is there (and on iOS, the web and Windows, which have none to lose)", () => {
    const loading = { kind: "loading", step: "documents", progress: null } as const;
    expect(withFolderLost(loading, true)).toBe(loading);
    expect(withFolderLost(null, true)).toBeNull();
    const done = { kind: "done" } as const;
    expect(withFolderLost(done, false)).toBe(done);
  });
});
