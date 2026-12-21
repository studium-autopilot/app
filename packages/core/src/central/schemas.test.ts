import { describe, expect, it } from "vitest";
import { parseEventsFile } from "./schemas/events";

const EVENT = {
  id: "2026-10-12-vorlesungsbeginn-ws-2026-27",
  titel: "Vorlesungsbeginn WS 2026/27",
  datum: "2026-10-12",
  bis: "",
  uhrzeit: "",
  ort: "",
  kategorie: "Semester",
  status: "offiziell",
  code: "",
  quelle_url: "https://uni-tuebingen.de/studium/",
  quelle_text: "",
  info: "",
  geprueft: "2026-10-14",
};

function events(...entries: unknown[]) {
  const result = parseEventsFile({ schema: 1, termine: entries });
  if (!result.ok) throw new Error(result.reason);
  return result.list;
}

describe("termine.json schema", () => {
  it("accepts valid entries, cleans invisible text, and preserves first-seen id ownership", () => {
    const list = events(
      { ...EVENT, id: "a-1", ort: "Raum\u2060 1\u202E", uhrzeit: "10:00 - 11:30", bis: "2026-10-12", neu_feld: "x" },
      { ...EVENT, id: "a-1", titel: "Duplikat" },
      { ...EVENT, id: "b-1", datum: "kaputt" },
      { ...EVENT, id: "b-1" },
    );
    expect(list.entries).toHaveLength(1);
    expect(list.entries[0]).toMatchObject({
      id: "a-1",
      ort: "Raum 1",
      uhrzeit: { start: 600, end: 690 },
      bis: undefined,
    });
    expect(list.rejected.map((r) => r.code)).toEqual(["duplicate-id", "date", "duplicate-id"]);
  });

  it("drops entries with invalid dates, disallowed links, or bad fields, and rejects bad file frames", () => {
    for (const [change, code] of [
      [{ datum: "2027-02-30" }, "date"],
      [{ bis: "2026-10-01" }, "end-before-start"],
      [{ quelle_url: "https://example.org/" }, "link"],
      [{ quelle_url: "http://uni-tuebingen.de/" }, "link"],
      [{ uhrzeit: "12:00–11:00" }, "clock"],
    ] as const) {
      expect(events({ ...EVENT, ...change }).rejected[0]?.code).toBe(code);
    }
    expect(parseEventsFile({ schema: 2, termine: [] })).toEqual({ ok: false, reason: "schema-version" });
    expect(parseEventsFile({ schema: 1, termine: Array.from({ length: 2001 }, () => EVENT) })).toEqual({
      ok: false,
      reason: "too-many-entries",
    });
  });
});
