import { describe, expect, it } from "vitest";
import type { IsoDate } from "@studium-autopilot/core";
import type { NotionSnapshot } from "../../state/notion";
import { NOTION_CONSENT, notionStatus, notionTopicState } from "./notionText";

const TODAY = "2026-11-11" as IsoDate;
/** 11 November 2026, 12:00 in Berlin. */
const NOON = Date.UTC(2026, 10, 11, 11, 0);
const link = (over: Partial<NotionSnapshot> = {}): NotionSnapshot => ({
  available: true,
  connected: true,
  on: true,
  workspace: "Mein Notion",
  pageUrl: "https://app.notion.com/p/a",
  syncedAt: NOON,
  problem: null,
  running: false,
  progress: null,
  paused: false,
  ...over,
});
const status = (over: Partial<NotionSnapshot>) => notionStatus(link(over), TODAY);

describe("Notion's status", () => {
  it("says when both were last the same", () => {
    expect(status({})).toMatchObject({ warn: false, fix: null });
    expect(status({}).text).toMatch(/^Zuletzt .*12:00/);
  });

  it("counts the first sync only", () => {
    const progress = { done: 40, total: 344 };
    expect(status({ running: true, syncedAt: null, progress }).text).toBe("Richtet ein: 40 von 344");
    expect(status({ running: true, syncedAt: null }).text).toBe("Legt die Seite an …");
    expect(status({ running: true, progress }).text).toBe("Gleicht ab …");
  });

  it("offers what mends each problem", () => {
    expect(status({ problem: "login" }).fix).toEqual({ kind: "connect", title: "Neu verbinden" });
    expect(status({ problem: "gone" }).fix).toEqual({ kind: "again", title: "Seite neu anlegen" });
    for (const problem of ["blocked", "refused", "app"] as const)
      expect(status({ problem })).toMatchObject({ warn: true, fix: { kind: "retry" } });
  });

  it("doesn't alarm where the app helps itself", () => {
    expect(status({ problem: "unreachable" })).toMatchObject({ warn: false, fix: null });
    expect(notionTopicState(link({ problem: "unreachable" }))?.tone).toBe("muted");
  });

  it("offers nothing while switched off or signed out", () => {
    expect(status({ on: false, problem: "gone" }).fix).toBeNull();
    expect(status({ paused: true, problem: "login" }).fix).toBeNull();
  });
});

describe("Notion in the list of Einstellungen", () => {
  it("says only what tells something at a glance", () => {
    expect(notionTopicState(link({ connected: false }))).toBeNull();
    expect(notionTopicState(link())?.text).toBe("Verbunden");
    expect(notionTopicState(link({ on: false }))?.text).toBe("Angehalten");
    expect(notionTopicState(link({ problem: "gone" }))).toEqual({ text: "Problem", tone: "warn" });
    // Neither a problem from before the switch went off nor one the page itself doesn't show.
    expect(notionTopicState(link({ on: false, problem: "gone" }))?.text).toBe("Angehalten");
    expect(notionTopicState(link({ paused: true, problem: "login" }))?.text).toBe("Pausiert");
  });
});

it("names in the consent what goes and what never does", () => {
  const all = NOTION_CONSENT.flatMap((group) => group.rows.flatMap((row) => row.text)).join(" ");
  for (const word of ["Raum", "Gruppe", "Link", "erledigt", "Aufgaben", "Kürzel", "Semester", "ECTS", "Status"])
    expect(all).toContain(word);
  expect(all).toMatch(/Noten, Unterlagen, Mails, Karteikarten, .* gehen nicht nach Notion/);
});
