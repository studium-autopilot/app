import { describe, expect, it, vi } from "vitest";

// Node has no native module; the document-files module's sync functions are stubbed with a listing as iCloud gives it.
vi.mock("expo", () => ({
  requireOptionalNativeModule: () => ({
    syncAccount: async () => "account",
    syncList: async () => ({
      files: [
        { device: "dPad", name: "state.json", size: 120, modifiedAt: 1_790_000_000_000 },
        // Evicted: the folder's listing knows neither its size nor its time.
        { device: "dPad", name: "learning-2026-11.jsonl" },
        { device: "dMac", name: "state.json", size: 80 },
        { device: "dMac", name: "learning-2026-11.jsonl", modifiedAt: 1_790_000_000_000 },
      ],
      complete: false,
    }),
    syncRead: async () => ({ kind: "missing" }),
    syncWrite: async () => "ok",
    syncFull: async () => false,
    addListener: () => ({ remove: () => undefined }),
  }),
}));

const { iCloudSync } = await import("./iCloudSync");

describe("the iCloud backend's listing", () => {
  it("gives a file its size and time as its version, and none where either is unknown, so such a file is read every time", async () => {
    expect(await iCloudSync?.list(7)).toEqual({
      kind: "listing",
      files: [
        { device: "dPad", name: "state.json", version: "120:1790000000000" },
        { device: "dPad", name: "learning-2026-11.jsonl", version: null },
        { device: "dMac", name: "state.json", version: null },
        { device: "dMac", name: "learning-2026-11.jsonl", version: null },
      ],
      complete: false,
      seq: null,
    });
  });
});

describe("the iCloud backend's write", () => {
  it("says the write went through and leaves the version to iCloud's next listing", async () => {
    expect(await iCloudSync?.write("dPad", "state.json", "{}")).toEqual({ kind: "ok", version: null, seq: null });
  });
});

describe("the iCloud backend after a merge", () => {
  it("writes the state file as before the relay: it never skips an echo write (docs/sync.md › Files)", () => {
    expect(iCloudSync?.skipEchoWrites).toBe(false);
  });

  it("reads in the listing's order, as before the relay (`SyncBackend.newsFirst`, docs/sync.md › Files)", () => {
    expect(iCloudSync?.newsFirst ?? false).toBe(false);
  });
});
