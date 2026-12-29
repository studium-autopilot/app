import { describe, expect, it } from "vitest";
import type { AppSnapshot } from "../../state/store";
import { navCounts, spokenModule, spokenPage } from "./navCounts";

const POSTFACH = { href: "/postfach", label: "Postfach" };

/** What the counts read of the snapshot; `files` are the top folders of the new files. */
function snapshot(mail: AppSnapshot["mail"]["unread"], files: string[] = []) {
  const folders: Record<string, string | null> = { b180: "B180", s100: "S100", club: null };
  return {
    mail: { unread: mail },
    documents: {
      newFiles: files.map((topFolderId) => ({ topFolderId })),
      folder: (id: string) => ({ folder: { moduleCode: folders[id] ?? null } }),
    },
  } as unknown as Parameters<typeof navCounts>[0];
}

describe("navCounts", () => {
  it("counts the new files by module, those of a course without one nowhere", () => {
    const counts = navCounts(snapshot({ kind: "unknown" }, ["b180", "s100", "b180", "club"]));
    expect([...counts.modules]).toEqual([
      ["B180", 2],
      ["S100", 1],
    ]);
    expect(spokenModule("B180 Jahresabschluss", 2)).toBe("B180 Jahresabschluss, 2 neue Dateien");
    expect(spokenModule("B180 Jahresabschluss", 0)).toBe("B180 Jahresabschluss");
  });

  it("says how many mails are unread at Postfach only, and nothing while their number is unknown or none", () => {
    for (const mail of [{ kind: "unknown" }, { kind: "known", count: 0 }] as const)
      expect(spokenPage(POSTFACH, navCounts(snapshot(mail)))).toBe("Postfach");
    const one = navCounts(snapshot({ kind: "known", count: 1 }));
    expect(spokenPage(POSTFACH, one)).toBe("Postfach, 1 ungelesene Mail");
    expect(spokenPage({ href: "/mensa", label: "Mensa" }, one)).toBe("Mensa");
  });
});
