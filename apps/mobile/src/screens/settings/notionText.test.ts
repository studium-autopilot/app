import { describe, expect, it } from "vitest";
import type { IsoDate } from "@studium-autopilot/core";
import type { NotionPart, NotionSnapshot } from "../../state/notion";
import { educationHint, NOTION_CONSENT, notionStatus, notionTopicState, notionUrl, partDetail } from "./notionText";

const TODAY = "2026-11-11" as IsoDate;
/** 11 November 2026, 12:00 in Berlin. */
const NOON = Date.UTC(2026, 10, 11, 11, 0);
const part = (on: boolean, deleted = false): NotionPart => ({ on, url: null, deleted });
const PARTS = { files: part(true), entries: part(false), tasks: part(false) };
const NONE = { ...PARTS, files: part(false) };
const link = (over: Partial<NotionSnapshot> = {}): NotionSnapshot => ({
  available: true,
  connected: true,
  parts: PARTS,
  files: { sent: 0, linked: 0, tooLarge: 0, waiting: 0 },
  pageOf: () => null,
  workspace: "Mein Notion",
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
    const progress = { part: "files" as const, done: 40, total: 344 };
    expect(status({ running: true, syncedAt: null, progress }).text).toBe("Unterlagen: 40 von 344");
    expect(status({ running: true, syncedAt: null }).text).toBe("Richtet ein …");
    expect(status({ running: true, progress }).text).toBe("Gleicht ab …");
  });

  it("offers what mends each problem", () => {
    expect(status({ problem: "login" }).fix).toEqual({ kind: "connect", title: "Neu verbinden" });
    for (const problem of ["gone", "blocked", "refused", "app"] as const)
      expect(status({ problem })).toMatchObject({ warn: true, fix: { kind: "retry" } });
  });

  it("doesn't alarm where the app helps itself", () => {
    expect(status({ problem: "unreachable" })).toMatchObject({ warn: false, fix: null });
    expect(notionTopicState(link({ problem: "unreachable" }))?.tone).toBe("muted");
  });

  it("offers nothing while switched off or signed out", () => {
    expect(status({ parts: NONE, problem: "app" }).fix).toBeNull();
    expect(status({ paused: true, problem: "login" }).fix).toBeNull();
  });
});

describe("Notion in the list of Einstellungen", () => {
  it("says only what tells something at a glance", () => {
    expect(notionTopicState(link({ connected: false }))).toBeNull();
    expect(notionTopicState(link())?.text).toBe("Verbunden");
    expect(notionTopicState(link({ parts: NONE }))?.text).toBe("Aus");
    expect(notionTopicState(link({ problem: "gone" }))).toEqual({ text: "Problem", tone: "warn" });
    // Neither a problem from before the switches went off nor one the page itself doesn't show.
    expect(notionTopicState(link({ parts: NONE, problem: "app" }))?.text).toBe("Aus");
    expect(notionTopicState(link({ paused: true, problem: "login" }))?.text).toBe("Pausiert");
  });
});

it("opens the first database that is on, and one that is off only where no other is there", () => {
  const at = (on: boolean, url: string | null): NotionPart => ({ on, url, deleted: false });
  expect(notionUrl(link())).toBeNull();
  expect(notionUrl(link({ parts: { files: at(false, "f"), entries: at(true, "e"), tasks: at(true, "t") } }))).toBe("e");
  expect(notionUrl(link({ parts: { files: at(false, "f"), entries: at(true, null), tasks: at(false, null) } }))).toBe(
    "f",
  );
});

describe("a part's row", () => {
  const files = (over: Partial<NotionSnapshot>) => partDetail("files", "Alle Dateien", link(over));
  it("counts the documents once they are there, and those that are only linked", () => {
    expect(files({})).toBe("Alle Dateien");
    expect(files({ files: { sent: 1, linked: 0, tooLarge: 0, waiting: 0 } })).toBe("1 Datei");
    expect(files({ files: { sent: 211, linked: 25, tooLarge: 0, waiting: 0 } })).toMatch(
      /^211 Dateien .*25 nur als Link zu ILIAS$/,
    );
  });
  it("says which documents wait for a Wi-Fi, also while none is there yet", () => {
    expect(files({ files: { sent: 40, linked: 0, tooLarge: 0, waiting: 1 } })).toMatch(
      /^40 Dateien .*1 wartet auf WLAN$/,
    );
    expect(files({ files: { sent: 0, linked: 0, tooLarge: 0, waiting: 3 } })).toMatch(/3 warten auf WLAN$/);
  });
  it("says that it is off because its database was deleted", () => {
    expect(files({ parts: { ...PARTS, files: part(false, true) } })).toMatch(/^In Notion gelöscht/);
  });
});

it("points to the free plan for students only where a file doesn't fit", () => {
  const files = { sent: 3, linked: 2, tooLarge: 1, waiting: 0 };
  expect(educationHint(link())).toBeNull();
  expect(educationHint(link({ files }))).toMatch(/^1 Datei ist zu groß/);
  expect(educationHint(link({ files: { ...files, tooLarge: 2 } }))).toMatch(/^2 Dateien sind zu groß/);
  expect(educationHint(link({ files, parts: NONE }))).toBeNull();
});

it("names in the consent what goes and what never does", () => {
  const all = NOTION_CONSENT.flatMap((group) => group.rows.flatMap((row) => row.text)).join(" ");
  for (const word of ["Raum", "Gruppe", "Link", "erledigt", "Aufgaben", "Ordner", "Stand", "Anmerkungen"])
    expect(all).toContain(word);
  expect(all).toMatch(/Noten, Mails, Karteikarten, .* gehen nicht nach Notion/);
});
