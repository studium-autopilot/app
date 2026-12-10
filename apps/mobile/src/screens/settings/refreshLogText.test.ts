import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { RefreshRun } from "../../state/connections";
import { emptyLogText, expiredWord, refreshRowText } from "./refreshLogText";

const run: RefreshRun = { kind: "user", startedAt: 1_700_000_000_000, ms: 4200, problem: null, expired: false, downloads: 3, failure: null };

describe("refresh log", () => {
  it("says nothing was refreshed yet while the log is empty", () => {
    expect(emptyLogText([])).toBe("Noch keine Aktualisierung.");
  });

  it("lists the runs once one is logged, even one that failed", () => {
    expect(emptyLogText([run])).toBeNull();
    expect(emptyLogText([{ ...run, problem: "offline" }])).toBeNull();
  });

  it("says the system ended a run on Android, never iOS, and keeps iOS's and the web's words (A11)", () => {
    expect(expiredWord("android")).toBe("vom System beendet");
    for (const os of ["ios", "web"]) expect(expiredWord(os)).toBe("von iOS beendet");
  });

  it("lets the sheet take that word from the platform and write no iOS itself", () => {
    const sheet = readFileSync(new URL("./RefreshLogSheet.tsx", import.meta.url), "utf8");
    expect(sheet).toContain("if (run.expired) parts.push(expiredWord(Platform.OS));");
    expect(sheet).not.toMatch(/\biOS\b/);
  });
});

describe("the row that opens the log", () => {
  const background: RefreshRun = { ...run, kind: "background", startedAt: 1_699_000_000_000 };

  it("on iOS names the background refresh and states the last one, never a refresh by the student", () => {
    expect(refreshRowText([run, background], false)).toEqual({ title: "Im Hintergrund", detail: "Wann die App von selbst aktualisiert hat", last: background });
    expect(refreshRowText([run], false).last).toBeNull();
  });

  it("in the Windows app, which never refreshes in the background, names the log and states the last refresh of any kind", () => {
    expect(refreshRowText([run, background], true)).toEqual({ title: "Aktualisierungen", detail: "Wann und wie die App aktualisiert hat", last: run });
    expect(refreshRowText([], true).last).toBeNull();
    const words = refreshRowText([run], true);
    expect(`${words.title} ${words.detail}`).not.toMatch(/Hintergrund|von selbst/);
  });
});
