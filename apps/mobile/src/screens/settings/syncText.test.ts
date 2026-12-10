import { describe, expect, it } from "vitest";
import type { SyncStatus } from "../../state/store";
import { syncDetail } from "./syncText";

const status = (patch: Partial<SyncStatus>): SyncStatus => ({ supported: true, on: true, running: false, lastSyncAt: null, problem: null, ...patch });
// 24.11.2026, 14:05 in Berlin.
const AT = Date.UTC(2026, 10, 24, 13, 5);

describe("sync row text", () => {
  it("says when it last ran, today and yesterday", () => {
    expect(syncDetail(status({ lastSyncAt: AT }), false, "iPad", "2026-11-24")).toEqual({ text: "Über iCloud · zuletzt 14:05", warn: false });
    expect(syncDetail(status({ lastSyncAt: AT }), false, "iPad", "2026-11-25")).toEqual({ text: "Über iCloud · zuletzt gestern, 14:05", warn: false });
  });

  it("before the first sync, says it runs while it does", () => {
    expect(syncDetail(status({ running: true }), false, "iPhone", "2026-11-24").text).toBe("Gleicht über iCloud ab …");
    expect(syncDetail(status({}), false, "iPhone", "2026-11-24").text).toBe("Über iCloud");
  });

  it("switched off, says that iCloud keeps what it holds, whatever the last problem was", () => {
    expect(syncDetail(status({ on: false, problem: "full", lastSyncAt: AT }), false, "iPad", "2026-11-24")).toEqual({ text: "Was schon in iCloud liegt, bleibt dort", warn: false });
  });

  it("warns why it can't sync, before the last time", () => {
    expect(syncDetail(status({ problem: "unavailable", lastSyncAt: AT }), false, "iPhone", "2026-11-24")).toEqual({ text: "iCloud Drive ist aus, deine Änderungen bleiben vorerst auf diesem iPhone.", warn: true });
    expect(syncDetail(status({ problem: "full" }), false, "iPad", "2026-11-24")).toEqual({ text: "iCloud-Speicher voll, deine Änderungen warten auf diesem iPad.", warn: true });
    expect(syncDetail(status({ problem: "newer-app" }), false, "iPad", "2026-11-24").warn).toBe(true);
  });

  it("never claims to sync in demo mode", () => {
    expect(syncDetail(status({ lastSyncAt: AT }), true, "iPad", "2026-11-24")).toEqual({ text: "Nicht im Demo-Modus", warn: false });
  });
});
