import { describe, expect, it } from "vitest";
import { isModuleCode } from "../moduleCode";
import {
  chapterText,
  draftChapters,
  normalizeOwnList,
  ownChapterList,
  parseChapterText,
  planLists,
  type OwnList,
} from "./ownList";

const ids = () => {
  let n = 0;
  return () => `k${String(++n).padStart(3, "0")}`;
};

describe("own chapter lists", () => {
  it("parses and round-trips chapters, sub-chapters, pages, minutes, and TOC page numbers", () => {
    const drafts = parseChapterText("1 Einführung · 28 S.\n  1.1 Motivation\nWettbewerb · 12 S. · 60 Min.");
    expect(chapterText(drafts)).toBe("1 Einführung · 28 S.\n  1.1 Motivation\nWettbewerb · 12 S. · 60 Min.");
    expect(parseChapterText(chapterText(drafts))).toEqual(drafts);
    expect(parseChapterText("1 Einleitung ........ 3\n2026 im Rückblick").map((c) => [c.number, c.title])).toEqual([
      ["1", "Einleitung"],
      [null, "2026 im Rückblick"],
    ]);
  });

  it("reads a unit with or without its dot, in any case or written out, and leaves a title's own number in it", () => {
    const read = (line: string) => parseChapterText(line).map((c) => [c.number, c.title, c.pages, c.minutes]);
    for (const pages of ["28 S.", "28 S", "28 s.", "28 s", "28 Seiten", "28 SEITEN"])
      for (const mark of [", ", " - ", " "])
        expect(read(`1 Märkte${mark}${pages}`)).toEqual([["1", "Märkte", 28, null]]);
    for (const time of ["90 Min.", "90 min", "90 MIN", "90 Minuten", "1,5 Std", "1,5 h"])
      expect(read(`1 Märkte, ${time}`)).toEqual([["1", "Märkte", null, 90]]);
    expect(read("1 Märkte, 1 Std")).toEqual([["1", "Märkte", null, 60]]);
    expect(read("1 Märkte, 28 S, 60 min")).toEqual([["1", "Märkte", 28, 60]]);
    expect(read("2 Kosten")).toEqual([["2", "Kosten", null, null]]);
    expect(read("Kapitel 28 S-Kurven")).toEqual([["28", "S-Kurven", null, null]]);
    expect(read("3 Phase 2")).toEqual([["3", "Phase 2", null, null]]);
  });

  it("keeps the id, so the tick, of a chapter once saved with its pages in the title", () => {
    const saved = [{ id: "k001", number: "1", title: "Märkte, 28 S", pages: null, minutes: null, parts: [] }];
    expect(draftChapters(saved, parseChapterText(chapterText(saved)), ids())).toEqual([
      { ...saved[0], title: "Märkte", pages: 28 },
    ]);
  });

  it("preserves chapter ids across renumbering/reordering and never reuses a removed id", () => {
    const first = draftChapters(
      [],
      parseChapterText("1 Einführung\n  1.1 Motivation\n  1.2 Ziele\n2 Märkte\n3 Kosten"),
      ids(),
    );
    const moved = draftChapters(
      first,
      parseChapterText("1 Kosten\n2 Einführung\n  Motivation\n  Ziele neu\n3 Märkte"),
      ids(),
    );
    expect(moved.map((c) => c.id)).toEqual(["k005", "k001", "k004"]);
    expect(moved[1]?.parts.map((p) => p.id)).toEqual(["k002", "k003"]);
    let i = 0;
    const reused = ["k004", "k005", "z001"];
    const next = draftChapters(
      first,
      parseChapterText("Einführung\nStaat\nSteuern\nSchulden"),
      () => reused[i++] ?? `y${i}`,
    );
    expect(next.map((c) => c.id)).toEqual(["k001", "k004", "k005", "z001"]);
  });

  it("prefers an active own list over central and drops invalid stored own lists", () => {
    const mine: OwnList = {
      moduleCode: "X200",
      semester: "WS 2026/27",
      source: "",
      since: "2026-11-09",
      active: true,
      kept: false,
      chapters: [
        {
          id: "k001",
          number: null,
          title: "Eigenes",
          pages: null,
          minutes: null,
          parts: [{ id: "k002", number: null, title: "Teil" }],
        },
      ],
    };
    const lists = planLists([ownChapterList({ ...mine, active: false })], [mine]);
    expect(lists).toHaveLength(1);
    expect(lists[0]?.chapters[0]).toMatchObject({ key: "X200:WS 2026/27:k001" });
    expect(
      normalizeOwnList({ moduleCode: "X200", semester: "Winter", chapters: [{ id: "k001", title: "A" }] }),
    ).toBeNull();
    expect(
      normalizeOwnList({
        moduleCode: "X200",
        semester: "WS 2026/27",
        chapters: [
          { id: "k001", title: "Ok" },
          { id: "bad!", title: "X" },
        ],
      })?.chapters,
    ).toHaveLength(1);
  });

  it("keeps a stored list whose module code is of a form this build doesn't know (written by a newer build)", () => {
    const code = "NEU-B 7.IIa";
    expect(isModuleCode(code)).toBe(false);
    const stored: OwnList = {
      moduleCode: code,
      semester: "WS 2026/27",
      source: "Skript",
      since: "2026-11-09",
      active: true,
      kept: true,
      chapters: [
        {
          id: "k001",
          number: "1",
          title: "Eigenes",
          pages: 12,
          minutes: 45,
          parts: [{ id: "k002", number: "1.1", title: "Teil" }],
        },
      ],
    };
    const read = normalizeOwnList(JSON.parse(JSON.stringify(stored)));
    expect(read).toEqual(stored);
    expect(normalizeOwnList(JSON.parse(JSON.stringify(read)))).toEqual(stored);
    expect(normalizeOwnList({ ...stored, moduleCode: `${code}\n` })).toBeNull();
  });
});
