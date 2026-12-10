import { describe, expect, it } from "vitest";
import { readCentralFile } from "./read";
import { parseChaptersFile } from "./schemas/chapters";

const module = (extra: Record<string, unknown> = {}) => ({
  code: "X100",
  semester: "WS 2026/27",
  quelle: "Folien 00, S. 3",
  stand: "2026-10-18",
  kapitel: [
    { nr: "1", titel: "Grundbegriffe", seiten: 40, folien: 1, teile: [{ nr: "1.1", titel: "Erster Teil" }, { nr: "1.2", titel: "Zweiter Teil" }] },
    { nr: "2", titel: "Märkte", folien: 2 },
  ],
  ...extra,
});

const read = (modules: unknown[]) => {
  const file = readCentralFile("kapitel.json", { schema: 1, stand: "2026-10-19T06:30:00Z", module: modules }, () => true);
  if (!file.ok) throw new Error(file.reason);
  return file.data;
};

const rejected = (modules: unknown[]) => {
  const file = parseChaptersFile({ schema: 1, module: modules });
  if (!file.ok) throw new Error(file.reason);
  return file.list.rejected.map(({ id, field, code }) => ({ id, field, code }));
};

describe("kapitel.json: chapter lists for the study plan", () => {
  it("reads a list with typed fields and keys on code, semester and number, ignoring unknown fields", () => {
    const [list] = read([module({ id: "egal", extra: "egal" })]);
    expect(list).toMatchObject({ moduleCode: "X100", semester: "WS 2026/27", source: "Folien 00, S. 3", provisional: false, pastExams: null });
    expect(list!.chapters[0]).toEqual({
      key: "X100:WS 2026/27:1",
      number: "1",
      title: "Grundbegriffe",
      pages: 40,
      slides: 1,
      url: null,
      lectureDate: null,
      interimTestDate: null,
      inPastExams: null,
      parts: [
        { key: "X100:WS 2026/27:1/1.1", number: "1.1", title: "Erster Teil" },
        { key: "X100:WS 2026/27:1/1.2", number: "1.2", title: "Zweiter Teil" },
      ],
    });
    expect(list!.chapters[1]!.pages).toBeNull();
    expect(Object.keys(list!)).not.toContain("extra");
  });

  it("keeps a key when a title is corrected; another semester has other keys", () => {
    const [before] = read([module()]);
    const [after] = read([module({ kapitel: [{ nr: "1", titel: "Grundbegriffe und Methoden" }] })]);
    expect(after!.chapters[0]!.key).toBe(before!.chapters[0]!.key);
    const [next] = read([module({ semester: "WS 2027/28" })]);
    expect(next!.chapters[0]!.key).toBe("X100:WS 2027/28:1");
  });

  it("drops a whole module for one bad chapter and keeps the others; a module and semester only once", () => {
    const bad = (chapter: Record<string, unknown>, code: string) => module({ code, kapitel: [chapter] });
    const modules = [
      module(),
      bad({ nr: "1", titel: "[[Link]] im Titel" }, "X200"),
      bad({ nr: "1", titel: "Gut", url: "http://lehrbuch.example/1" }, "X300"),
      module({ code: "X400", kapitel: [{ nr: "1", titel: "A" }, { nr: "1", titel: "B" }] }),
      module({ code: "X500", semester: "Winter 26" }),
      bad({ nr: "1", titel: "A", seiten: 12.5 }, "X600"),
      bad({ nr: "1", titel: "A", teile: [{ nr: "x", titel: "B" }] }, "X700"),
      bad({ nr: "1", titel: "A", teile: [{ nr: "1", titel: "B" }, { nr: "1", titel: "C" }] }, "X710"),
      bad({ nr: "1", titel: "A", vorlesung: "2026-02-30" }, "X800"),
      module({ code: "X900", kapitel: [] }),
      module(),
    ];
    expect(read(modules).map((l) => l.moduleCode)).toEqual(["X100"]);
    expect(rejected(modules)).toEqual([
      { id: "X200 WS 2026/27", field: "kapitel.0.titel", code: "title-chars" },
      { id: "X300 WS 2026/27", field: "kapitel.0.url", code: "link" },
      { id: "X400 WS 2026/27", field: "kapitel", code: "duplicate-number" },
      { id: "X500 Winter 26", field: "semester", code: "semester" },
      { id: "X600 WS 2026/27", field: "kapitel.0.seiten", code: "integer" },
      { id: "X700 WS 2026/27", field: "kapitel.0.teile.0.nr", code: "number" },
      { id: "X710 WS 2026/27", field: "kapitel.0.teile", code: "duplicate-number" },
      { id: "X800 WS 2026/27", field: "kapitel.0.vorlesung", code: "date" },
      { id: "X900 WS 2026/27", field: "kapitel", code: "empty" },
      { id: "X100 WS 2026/27", field: "id", code: "duplicate-id" },
    ]);
  });

  it("takes textbook links only on the allowed hosts, without userinfo, port or backslash", () => {
    const url = (u: string) => read([module({ kapitel: [{ nr: "3", titel: "Knappheit", url: u }] })]);
    expect(url("https://books.core-econ.org/the-economy-v1/book/de/text/03.html")[0]!.chapters[0]!.url).toBe(
      "https://books.core-econ.org/the-economy-v1/book/de/text/03.html",
    );
    for (const bad of [
      "https://evilcore-econ.org/x",
      "https://user@uni-tuebingen.de/x",
      "https://uni-tuebingen.de:8443/x",
      "https://uni-tuebingen.de\\@evil.example/x",
      "https://uni-tuebingen.de.evil.example/x",
    ]) {
      expect(url(bad), bad).toEqual([]);
    }
    expect(url("")[0]!.chapters[0]!.url).toBeNull();
  });

  it("checks past-exam counts against the module's count", () => {
    const withCounts = (inPast: number, pastExams?: number) =>
      module({ altklausuren: pastExams, kapitel: [{ nr: "1", titel: "A", in_altklausuren: inPast }] });
    const [list] = read([withCounts(9, 12)]);
    expect([list!.pastExams, list!.chapters[0]!.inPastExams]).toEqual([12, 9]);
    expect(rejected([withCounts(13, 12), { ...withCounts(3), code: "X200" }]).map((r) => r.code)).toEqual(["past-exams", "past-exams"]);
  });

  it("cleans titles, keeps lecture and test dates, cuts an over-long source", () => {
    const [list] = read([
      module({ quelle: "x".repeat(200), vorlaeufig: true, kapitel: [{ nr: "E", titel: "  Ein​   Titel ", vorlesung: "2026-10-19", zwischentest: "2026-11-13" }] }),
    ]);
    expect(list!.source.length).toBeLessThanOrEqual(120);
    expect(list!.provisional).toBe(true);
    expect(list!.chapters[0]).toMatchObject({ title: "Ein Titel", lectureDate: "2026-10-19", interimTestDate: "2026-11-13" });
  });

  it("rejects the whole file only for a wrong frame", () => {
    expect(readCentralFile("kapitel.json", { schema: 2, module: [] }, () => true)).toEqual({ ok: false, reason: "schema-version" });
    expect(readCentralFile("kapitel.json", { schema: 1 }, () => true)).toEqual({ ok: false, reason: "no-list" });
    expect(readCentralFile("kapitel.json", { schema: 1, module: Array.from({ length: 61 }, () => module()) }, () => true)).toEqual({
      ok: false,
      reason: "too-many-entries",
    });
  });
});
