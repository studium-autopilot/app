import { describe, expect, it } from "vitest";
import { refreshFact } from "../screens/documents/refreshFact";
import type { ConnectionsSnapshot } from "../state/connections";
import { refreshRunningText } from "../ui/labels";
import { noteAfter, refreshFiles, type SyncNote } from "../ui/syncNote";
import { heldProgress } from "./refreshStatus";

type Refresh = ConnectionsSnapshot["refresh"];

const running = (progress: Refresh["progress"]): Refresh => ({
  running: true, step: "documents", progress, connected: true, downloaded: 0, watched: true, outcome: null, lastSuccessAt: null,
  problem: null, closed: null,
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
    const line = refreshFact({ refresh, uniLogin: { state: "verified", stored: true, userName: null, pausedUntil: null, interactive: null } }, "2026-12-14");
    expect([noteText, line, refreshRunningText(refreshFiles(refresh))]).toEqual(["Lade 0 von 2 …", "Lade 0 von 2 …", "Lade 0 von 2 …"]);
  });

  it("counts afresh while the listing still runs", () => {
    const listing = heldProgress({ listed: 2, toList: 3, downloaded: 1, queued: 4 }, { listed: 3, toList: 2, downloaded: 1, queued: 2 });
    expect(listing).toEqual({ listed: 3, toList: 2, downloaded: 1, queued: 2 });
  });
});
