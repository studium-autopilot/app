import { describe, expect, it } from "vitest";
import type { AppSnapshot } from "../../state/store";
import { navCounts, newsFolded, pageCount, spokenModule, spokenModules, spokenPage } from "./navCounts";

const POSTFACH = { href: "/postfach", label: "Postfach" };
const CARDS = { href: "/karteikarten", label: "Karteikarten" };
const NO_MAIL = { kind: "unknown" } as const;

/** What the counts read of the snapshot; `files` are the top folders of the new files. */
function snapshot(mail: AppSnapshot["mail"]["unread"], files: string[] = [], due = { new: 0, review: 0, learning: 0 }) {
  const folders: Record<string, string | null> = { b180: "B180", s100: "S100", club: null };
  return {
    learning: { due },
    mail: { unread: mail },
    documents: {
      newFiles: files.map((topFolderId) => ({ topFolderId })),
      folder: (id: string) => ({ folder: { moduleCode: folders[id] ?? null } }),
    },
  } as unknown as Parameters<typeof navCounts>[0];
}

describe("navCounts", () => {
  it("counts the new files by module, those of a course without one nowhere", () => {
    const counts = navCounts(snapshot(NO_MAIL, ["b180", "s100", "b180", "club"]));
    expect([...counts.modules]).toEqual([
      ["B180", 2],
      ["S100", 1],
    ]);
    expect(spokenModule("B180 Jahresabschluss", 2)).toBe("B180 Jahresabschluss, 2 neue Dateien");
    expect(spokenModule("B180 Jahresabschluss", 0)).toBe("B180 Jahresabschluss");
  });

  it("says that new files are folded away with the modules, and nothing once they are unfolded or there are none", () => {
    const news = navCounts(snapshot(NO_MAIL, ["b180"]));
    expect(newsFolded(["S100", "B180"], news, false)).toBe(true);
    expect(newsFolded(["S100", "B180"], news, true)).toBe(false);
    // A module of another semester isn't in the list.
    expect(newsFolded(["S100"], news, false)).toBe(false);
    expect(spokenModules(6, true)).toBe("Module 6, neue Dateien");
    expect(spokenModules(6, false)).toBe("Module 6");
  });

  it("says how many mails are unread at Postfach only, and nothing while their number is unknown or none", () => {
    for (const mail of [{ kind: "unknown" }, { kind: "known", count: 0 }] as const)
      expect(spokenPage(POSTFACH, navCounts(snapshot(mail)))).toBe("Postfach");
    const one = navCounts(snapshot({ kind: "known", count: 1 }));
    expect(spokenPage(POSTFACH, one)).toBe("Postfach, 1 ungelesene Mail");
    expect(spokenPage({ href: "/mensa", label: "Mensa" }, one)).toBe("Mensa");
    expect(spokenPage(CARDS, one)).toBe("Karteikarten");
  });

  it("says how many cards are due at Karteikarten, new, repeated and being learned, and nothing for none", () => {
    const due = navCounts(snapshot(NO_MAIL, [], { new: 4, review: 7, learning: 2 }));
    expect(pageCount(CARDS.href, due)).toBe(13);
    expect(spokenPage(CARDS, due)).toBe("Karteikarten, 13 Karten fällig");
    expect(spokenPage(POSTFACH, due)).toBe("Postfach");
    const one = navCounts(snapshot(NO_MAIL, [], { new: 0, review: 1, learning: 0 }));
    expect(spokenPage(CARDS, one)).toBe("Karteikarten, 1 Karte fällig");
    expect(spokenPage(CARDS, navCounts(snapshot(NO_MAIL)))).toBe("Karteikarten");
  });
});
