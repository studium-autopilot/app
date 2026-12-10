import { describe, expect, it } from "vitest";
import type { AssistantChange } from "../../state/assistantChanges";
import { assistantLine, undoToast } from "./assistantLine";

const NOW = Date.UTC(2026, 10, 16, 9, 0);
const DAY = 86_400_000;

const change = (patch: Partial<AssistantChange> = {}): AssistantChange => ({
  id: "c1",
  from: { client: "claude.ai", kind: "web" },
  sent: NOW - 3_600_000,
  appliedAt: NOW - 60_000,
  module: "S100",
  rows: [
    ["S100:WS 2026/27:3", 0, 1],
    ["S100:WS 2026/27:4", 0, 1],
    ["S100:WS 2026/27:5", 0, 1],
  ],
  share: [null, 60],
  missing: 0,
  kept: 0,
  shareKept: false,
  broken: false,
  ...patch,
});

describe("assistantLine", () => {
  it("names the sender of one change and what it did", () => {
    expect(assistantLine([change()], NOW)).toEqual({ title: "Von deinem Assistenten (claude.ai)", meta: "3 Kapitel abgehakt · Alles verstanden nach 60 %", undoable: true });
    expect(assistantLine([change({ rows: [["k", 1, 0]], share: undefined, missing: 1, kept: 2 })], NOW)?.meta).toBe(
      "1 Haken entfernt · 1 Kapitel nicht mehr in deiner Liste · 2 Kapitel hattest du selbst geändert",
    );
  });

  it("names every sending connection of several changes, the newest share and the counts summed", () => {
    const older = change({ id: "c0", appliedAt: NOW - DAY, share: [null, 80] });
    const newer = change({ from: { client: "chatgpt.com", kind: "web" }, rows: [["k", 1, 0]], share: [80, 70] });
    expect(assistantLine([older, newer], NOW)).toEqual({
      title: "Von chatgpt.com und claude.ai",
      meta: "2 Änderungen · 3 Kapitel abgehakt · 1 Haken entfernt · Alles verstanden nach 70 %",
      undoable: true,
    });
    expect(assistantLine([older, change({ id: "c2" })], NOW)?.title).toBe("Von deinem Assistenten (claude.ai)");
    expect(assistantLine([change({ from: { client: "localhost", kind: "local" } })], NOW)?.title).toBe("Von deinem Assistenten (Programm auf deinem Rechner)");
  });

  it("counts only what a change moved: a row or share that already held isn't news, and leaves nothing to undo", () => {
    const asserted = change({ rows: [["S100:WS 2026/27:3", 1, 1], ["S100:WS 2026/27:4", 0, 0], ["S100:WS 2026/27:5", 0, 1]], share: [60, 60] });
    expect(assistantLine([asserted], NOW)).toMatchObject({ meta: "1 Kapitel abgehakt", undoable: true });
    const said = change({ rows: [["S100:WS 2026/27:3", 1, 1]], share: [60, 60], kept: 1 });
    expect(assistantLine([said], NOW)).toMatchObject({ meta: "1 Kapitel hattest du selbst geändert", undoable: false });
  });

  it("says a change didn't open, alone and among others", () => {
    const broken = change({ id: "b", module: null, rows: [], share: undefined, broken: true });
    expect(assistantLine([broken], NOW)).toEqual({ title: "Eine Änderung deines Assistenten ließ sich nicht öffnen.", meta: "", undoable: false });
    expect(assistantLine([broken, change()], NOW)?.meta).toBe("2 Änderungen · 3 Kapitel abgehakt · Alles verstanden nach 60 % · 1 Änderung ließ sich nicht öffnen");
  });

  it("shows nothing after 7 days", () => {
    expect(assistantLine([change({ appliedAt: NOW - 7 * DAY })], NOW)).toBeNull();
    expect(assistantLine([], NOW)).toBeNull();
  });

  it("toasts what stays after Rückgängig", () => {
    expect(undoToast({ undone: 3, kept: 0, shareKept: false })).toBe("Rückgängig gemacht.");
    expect(undoToast({ undone: 1, kept: 2, shareKept: false })).toBe("Rückgängig gemacht. 2 Kapitel hast du seitdem selbst geändert, die bleiben.");
    expect(undoToast({ undone: 1, kept: 1, shareKept: false })).toBe("Rückgängig gemacht. 1 Kapitel hast du seitdem selbst geändert, das bleibt.");
    expect(undoToast({ undone: 2, kept: 0, shareKept: true })).toBe("Rückgängig gemacht. „Alles verstanden nach“ hast du seitdem selbst geändert, das bleibt.");
    expect(undoToast({ undone: 2, kept: 1, shareKept: true })).toBe(
      "Rückgängig gemacht. 1 Kapitel und „Alles verstanden nach“ hast du seitdem selbst geändert, die bleiben.",
    );
    // Everything changed since: nothing was undone, and the toast doesn't claim it.
    expect(undoToast({ undone: 0, kept: 3, shareKept: true })).toBe("Nichts rückgängig gemacht. Das alles hast du seitdem selbst geändert.");
    expect(undoToast({ undone: 0, kept: 1, shareKept: false })).toBe("Nichts rückgängig gemacht. Das hast du seitdem selbst geändert.");
    expect(undoToast({ undone: 0, kept: 0, shareKept: true })).toBe("Nichts rückgängig gemacht. Das hast du seitdem selbst geändert.");
  });
});
