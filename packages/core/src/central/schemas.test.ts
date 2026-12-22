import { describe, expect, it } from "vitest";
import { examPeriodsFor } from "../study/semester/calendar";
import { adaptSourceGroups } from "./adaptV1/sources";
import { parseEventsFile } from "./schemas/events";
import { parseExamPeriods } from "./schemas/semester";
import { parseSourcesFile } from "./schemas/sources";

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

describe("semester.json exam periods per department", () => {
  const period = (extra: Record<string, unknown> = {}) => ({
    art: "Haupttermin",
    semester: "WS 2026/27",
    von: "2027-02-01",
    bis: "2027-02-14",
    status: "offiziell",
    ...extra,
  });

  it("reads optional fachbereich, rejects invalid values (including 'alle'), and filters/merges by department", () => {
    const parsed = parseExamPeriods({
      schema: 1,
      pruefungsphasen: [
        period(),
        period({ fachbereich: "informatik", von: "2027-02-08", bis: "2027-02-26" }),
        period({ fachbereich: "soziologie", von: "2027-02-10", bis: "2027-02-20" }),
        period({ fachbereich: "BAD ID", von: "2027-02-02", bis: "2027-02-12" }),
        period({ fachbereich: "Informatik", von: "2027-02-03", bis: "2027-02-12" }),
        period({ fachbereich: 123, von: "2027-02-04", bis: "2027-02-12" }),
        period({ fachbereich: "alle", von: "2027-02-05", bis: "2027-02-12" }),
      ],
    });
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(parsed.list.rejected.map((r) => [r.index, r.field, r.code])).toEqual([
      [3, "fachbereich", "department"],
      [4, "fachbereich", "department"],
      [5, "fachbereich", "type"],
      [6, "fachbereich", "department"],
    ]);
    expect(parsed.list.entries.map((p) => p.department)).toEqual([undefined, "informatik", "soziologie"]);

    expect(examPeriodsFor(parsed.list.entries, new Set(["informatik"])).map((p) => p.start)).toEqual(["2027-02-08"]);
    expect(examPeriodsFor(parsed.list.entries, new Set(["wiwi"])).map((p) => p.start)).toEqual(["2027-02-01"]);
    expect(examPeriodsFor(parsed.list.entries, new Set(["soziologie", "wiwi"]))).toEqual([
      {
        semester: "WS 2026/27",
        sitting: "main",
        start: "2027-02-01",
        end: "2027-02-20",
        estimated: false,
      },
    ]);
    expect(examPeriodsFor(parsed.list.entries, new Set())).toEqual([]);
  });
});

describe("quellen.json source groups per department", () => {
  const group = (id: string, art: string, fachbereich?: unknown) => ({
    id,
    name: id,
    art,
    ...(fachbereich !== undefined ? { fachbereich } : {}),
    kanaele: [],
  });

  it("maps fachbereich, treats 'alle' as university-wide, falls back to legacy WiWi groups when omitted, and rejects invalid fachbereich", () => {
    const parsed = parseSourcesFile({
      schema: 1,
      gruppen: [
        group("fachbereich", "fachbereich"),
        group("universitaet", "uni"),
        group("fachbereich-informatik", "fachbereich", "informatik"),
        group("pruefungsamt", "uni", "alle"),
        group("fachschaft-psychologie", "fachschaft", "INVALID!"),
        group("fachschaft-jura", "fachschaft", "Jura"),
        group("fachschaft-physik", "fachschaft", 42),
      ],
    });
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(parsed.list.rejected.map((r) => [r.id, r.field, r.code])).toEqual([
      ["fachschaft-psychologie", "fachbereich", "department"],
      ["fachschaft-jura", "fachbereich", "department"],
      ["fachschaft-physik", "fachbereich", "type"],
    ]);
    const adapted = adaptSourceGroups(parsed.list.entries);
    expect(adapted.map((g) => [g.id, g.department])).toEqual([
      ["fachbereich", "wiwi"],
      ["universitaet", undefined],
      ["fachbereich-informatik", "informatik"],
      ["pruefungsamt", undefined],
    ]);
  });
});
