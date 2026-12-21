import { describe, expect, it } from "vitest";
import { readCentralFile } from "./read";
import { parseChaptersFile } from "./schemas/chapters";

const mod = (extra: Record<string, unknown> = {}) => ({
  code: "X100",
  semester: "WS 2026/27",
  quelle: "Folien 00",
  stand: "2026-10-18",
  kapitel: [{ nr: "1", titel: "Grundbegriffe", seiten: 40, teile: [{ nr: "1.1", titel: "Erster Teil" }] }],
  ...extra,
});
const read = (modules: unknown[]) => {
  const file = readCentralFile("kapitel.json", { schema: 1, module: modules }, () => true);
  if (!file.ok) throw new Error(file.reason);
  return file.data;
};

describe("kapitel.json", () => {
  it("keys chapters by code, semester and number, and enforces allowed textbook link hosts", () => {
    const [list] = read([
      mod({
        kapitel: [
          {
            nr: "1",
            titel: "Grundbegriffe",
            url: "https://books.core-econ.org/book/03.html",
            teile: [{ nr: "1.1", titel: "Teil" }],
          },
        ],
      }),
    ]);
    expect(list?.chapters[0]).toMatchObject({
      key: "X100:WS 2026/27:1",
      url: "https://books.core-econ.org/book/03.html",
    });
    expect(list?.chapters[0]?.parts[0]?.key).toBe("X100:WS 2026/27:1/1.1");
    for (const bad of [
      "http://lehrbuch.example/1",
      "https://user@uni-tuebingen.de/x",
      "https://uni-tuebingen.de:8443/x",
      "https://uni-tuebingen.de\\@evil.example/x",
    ]) {
      expect(read([mod({ kapitel: [{ nr: "1", titel: "A", url: bad }] })]), bad).toEqual([]);
    }
  });

  it("drops invalid modules individually and rejects invalid file frames", () => {
    const parsed = parseChaptersFile({ schema: 1, module: [mod(), mod({ code: "X200", kapitel: [] }), mod()] });
    expect(parsed.ok && parsed.list.entries.map((e) => e.code)).toEqual(["X100"]);
    expect(parsed.ok && parsed.list.rejected.map((r) => r.code)).toEqual(["empty", "duplicate-id"]);
    expect(readCentralFile("kapitel.json", { schema: 2, module: [] }, () => true)).toEqual({
      ok: false,
      reason: "schema-version",
    });
  });
});
