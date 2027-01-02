import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshFact } from "../screens/documents/refreshFact";
import type { ConnectionsSnapshot } from "../state/connections";
import { refreshRunningText } from "../runtime/refreshLabels";
import { noteAfter, refreshFiles, type SyncNote } from "../runtime/syncNote";
import { chainedCounts, heldProgress, showProgress, step } from "./refreshStatus";
import type { Runtime } from "./runtime";

type Refresh = ConnectionsSnapshot["refresh"];

const running = (progress: Refresh["progress"]): Refresh => ({
  running: true,
  step: "documents",
  progress,
  connected: true,
  downloaded: 0,
  runs: 1,
  counted: false,
  watched: true,
  silent: false,
  reading: false,
  outcome: null,
  lastSuccessAt: null,
  feedsReadAt: { ilias: null, alma: null },
  documentsReadAt: null,
  problem: null,
  closed: null,
});

afterEach(() => void vi.useRealTimers());

describe("the downloads' progress", () => {
  it("reaches the screens a few times, not once per file, and with its last count", () => {
    vi.useFakeTimers();
    const shown: (number | undefined)[] = [];
    const rt = { uni: { refresh: running(null) }, changed: () => undefined } as unknown as Runtime;
    rt.changed = () => void shown.push(rt.uni.refresh.progress?.downloaded);
    // A server in memory: every file in the same moment, which React answered with "Maximum update depth exceeded".
    for (let done = 1; done <= 200; done++)
      showProgress(rt, { listed: 9, toList: 0, downloaded: done, queued: 200 - done });
    expect(shown.length).toBeLessThan(3);
    vi.runAllTimers();
    expect(shown.at(-1)).toBe(200);
    showProgress(rt, { listed: 9, toList: 0, downloaded: 201, queued: 0 });
    vi.runAllTimers();
    expect(shown.at(-1)).toBe(201);
  });
});

describe("the downloads' total", () => {
  it("holds once the listing ended, so a failed file never shrinks it, and every place shows the same count", () => {
    const first = heldProgress(null, { listed: 4, toList: 0, downloaded: 0, queued: 2 });
    // The first of the two failed: it left the queue without being loaded.
    const after = heldProgress(first, { listed: 4, toList: 0, downloaded: 0, queued: 1 });
    expect(after).toEqual({ listed: 4, toList: 0, downloaded: 0, queued: 2 });
    const refresh = running(after);
    let note: SyncNote | null = noteAfter(null, running(first), null);
    note = noteAfter(running(first), refresh, note);
    const noteText = note?.kind === "loading" ? refreshRunningText(note.files) : null;
    const line = refreshFact(
      { refresh, uniLogin: { state: "verified", stored: true, userName: null, pausedUntil: null, interactive: null } },
      "2026-12-14",
    );
    expect([noteText, line, refreshRunningText(refreshFiles(refresh))]).toEqual([
      "Lade 0 von 2 …",
      "Lade 0 von 2 …",
      "Lade 0 von 2 …",
    ]);
  });

  it("keeps the count through the calendar read after the documents, the same in the note, the documents line and the menu", () => {
    // Only what `step` and `showProgress` touch: the refresh and its change signal.
    const rt = { uni: { refresh: running(null) }, changed: () => undefined } as unknown as Runtime;
    step(rt, "documents");
    showProgress(rt, { listed: 4, toList: 0, downloaded: 0, queued: 2 });
    let note = noteAfter(null, rt.uni.refresh, null);
    showProgress(rt, { listed: 4, toList: 0, downloaded: 0, queued: 1 });
    note = noteAfter(null, rt.uni.refresh, note);
    // New modules found: the calendar is read again.
    step(rt, "calendar");
    note = noteAfter(null, rt.uni.refresh, note);
    const uniLogin = { state: "verified" as const, stored: true, userName: null, pausedUntil: null, interactive: null };
    const noteText = note?.kind === "loading" ? refreshRunningText(note.files) : null;
    expect([noteText, refreshFact({ refresh: rt.uni.refresh, uniLogin }, "2026-12-14")]).toEqual([
      "Lade 0 von 2 …",
      "Lade 0 von 2 …",
    ]);
  });

  it("keeps the count through a listing after it showed, the same in the note, the documents line and the menu", () => {
    const rt = { uni: { refresh: running(null) }, changed: () => undefined } as unknown as Runtime;
    step(rt, "documents");
    showProgress(rt, { listed: 4, toList: 0, downloaded: 1, queued: 2 });
    let note = noteAfter(null, rt.uni.refresh, null);
    // A folder to read again after the count showed (the demo's second sync): the count stays, its total too.
    showProgress(rt, { listed: 5, toList: 2, downloaded: 1, queued: 1 });
    note = noteAfter(null, rt.uni.refresh, note);
    const uniLogin = { state: "verified" as const, stored: true, userName: null, pausedUntil: null, interactive: null };
    const noteText = note?.kind === "loading" ? refreshRunningText(note.files) : null;
    expect([noteText, refreshFact({ refresh: rt.uni.refresh, uniLogin }, "2026-12-14")]).toEqual([
      "Lade 1 von 3 …",
      "Lade 1 von 3 …",
    ]);
  });

  it("counts the demo's second sync on from the first, once", () => {
    const counts = chainedCounts();
    expect(counts.of({ listed: 3, toList: 0, downloaded: 2, queued: 0 })).toEqual({
      listed: 3,
      toList: 0,
      downloaded: 2,
      queued: 0,
    });
    counts.ended({ listed: 3, downloaded: 2 });
    expect(counts.of({ listed: 1, toList: 2, downloaded: 1, queued: 1 })).toEqual({
      listed: 4,
      toList: 2,
      downloaded: 3,
      queued: 1,
    });
    counts.ended({ listed: 2, downloaded: 2 });
    expect(counts.of({ listed: 0, toList: 0, downloaded: 0, queued: 0 })).toMatchObject({ listed: 5, downloaded: 4 });
  });

  it("counts afresh while the listing still runs", () => {
    const listing = heldProgress(
      { listed: 2, toList: 3, downloaded: 1, queued: 4 },
      { listed: 3, toList: 2, downloaded: 1, queued: 2 },
    );
    expect(listing).toEqual({ listed: 3, toList: 2, downloaded: 1, queued: 2 });
  });
});
