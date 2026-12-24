import { describe, expect, it } from "vitest";
import type { AppSnapshot } from "../../state/store";
import { EVERY_PAGE } from "../../runtime/pages";
import { BARS, type BarVersion } from "../../runtime/bars";
import { barNews, navCounts, spokenModule, spokenPage } from "./navCounts";

const page = (tab: string) => EVERY_PAGE.find((p) => p.tab === tab)!;

/** What the counts read of the snapshot; `files` are the top folders of the new files. */
function snapshot({
  due = [0, 0, 0],
  mail = { kind: "unknown" },
  files = [],
  changes = 0,
}: {
  due?: [number, number, number];
  mail?: AppSnapshot["mail"]["unread"];
  files?: string[];
  changes?: number;
} = {}) {
  const [fresh, review, learning] = due;
  const folders: Record<string, string | null> = { b180: "B180", s100: "S100", club: null };
  return {
    learning: { due: { new: fresh, review, learning, heldBack: 40 } },
    mail: { unread: mail },
    documents: {
      newFiles: files.map((topFolderId) => ({ topFolderId })),
      changes: [],
      folder: (id: string) => ({ folder: { moduleCode: folders[id] ?? null } }),
    },
    timetableChanges: Array.from({ length: changes }, () => ({})),
  } as unknown as Parameters<typeof navCounts>[0];
}

describe("navCounts", () => {
  it("counts the cards of today without the ones held back, and the new files by module", () => {
    const counts = navCounts(snapshot({ due: [10, 2, 1], files: ["b180", "s100", "b180", "club"] }));
    expect(counts.pages.karteikarten).toBe(13);
    expect([...counts.modules]).toEqual([
      ["B180", 2],
      ["S100", 1],
    ]);
    expect(counts.today).toBe(true);
  });

  it("says nothing about mails while their number is unknown, nor about none", () => {
    for (const mail of [{ kind: "unknown" }, { kind: "known", count: 0 }] as const) {
      const counts = navCounts(snapshot({ mail }));
      expect(spokenPage(page("postfach"), counts)).toBe("Postfach");
      expect(counts.pages).toEqual({});
      expect(counts.today).toBe(false);
    }
    expect(spokenPage(page("postfach"), navCounts(snapshot({ mail: { kind: "known", count: 1 } })))).toBe(
      "Postfach, 1 ungelesene Mail",
    );
  });

  it("says what waits in words", () => {
    const counts = navCounts(snapshot({ due: [1, 0, 0], changes: 2 }));
    expect(spokenPage(page("karteikarten"), counts)).toBe("Karteikarten, 1 Karte fällig");
    expect(spokenPage(page("heute"), counts)).toBe("Heute, Neues");
    expect(spokenPage(page("mensa"), counts)).toBe("Mensa");
    expect(spokenModule("B180 Jahresabschluss", 2)).toBe("B180 Jahresabschluss, 2 neue Dateien");
    expect(spokenModule("B180 Jahresabschluss", 0)).toBe("B180 Jahresabschluss");
  });

  it("puts a number on the tab whose page counts, and a dot on Mehr for a page it lists", () => {
    const counts = navCounts(snapshot({ due: [13, 0, 0], mail: { kind: "known", count: 3 }, changes: 1 }));
    const news = (version: BarVersion, other = false) =>
      BARS[version].tabs.map((bar) => barNews(bar, { version, other, counts }));
    expect(news("a").map(({ mark }) => mark)).toEqual(["dot", null, null, 13, "dot"]);
    expect(news("b").map(({ mark }) => mark)).toEqual(["dot", null, null, 3, "dot"]);
    expect(news("c").map(({ mark }) => mark)).toEqual(["dot", null, null, 13, 3]);
    expect(news("a").map(({ spoken }) => spoken)).toEqual([
      "Heute, Neues",
      "Termine",
      "Studium",
      "Lernen, 13 Karten fällig",
      "Mehr, ungelesene Mails",
    ]);
    expect(news("b")[4]?.spoken).toBe("Mehr, Karten fällig");
  });
});
