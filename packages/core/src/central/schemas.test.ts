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

describe("termine.json", () => {
  it("keeps a valid entry, without unknown fields and blank values", () => {
    const [entry] = events({ ...EVENT, neu_in_v1_1: "x" }).entries;
    expect(entry).toEqual({
      id: EVENT.id,
      titel: EVENT.titel,
      datum: "2026-10-12",
      kategorie: "Semester",
      status: "offiziell",
      inoffiziell: false,
      quelle_url: EVENT.quelle_url,
      geprueft: "2026-10-14",
    });
  });

  it("reads `inoffiziell`: only `true` counts, anything else keeps the entry as not unofficial", () => {
    const list = events(
      { ...EVENT, id: "a", status: "geschätzt", inoffiziell: true },
      { ...EVENT, id: "b", inoffiziell: "ja" },
      { ...EVENT, id: "c", inoffiziell: 1 },
      { ...EVENT, id: "d" },
    );
    expect(list.rejected).toEqual([]);
    expect(list.entries.map((e) => e.inoffiziell)).toEqual([true, false, false, false]);
  });

  it.each([
    ["id", { id: "Gross Und Leer" }, "id"],
    ["datum", { datum: "2027-02-30" }, "date"],
    ["datum", { datum: "2041-01-01" }, "date"],
    ["", { bis: "2026-10-01" }, "end-before-start"],
    ["", { bis: "2027-12-01" }, "range-too-long"],
    ["kategorie", { kategorie: "Party" }, "category"],
    ["status", { status: "vielleicht" }, "status"],
    ["code", { code: "b110" }, "module-code"],
    ["quelle_url", { quelle_url: "http://uni-tuebingen.de/" }, "link"],
    ["quelle_url", { quelle_url: "https://example.org/" }, "link"],
    ["uhrzeit", { uhrzeit: "25:00" }, "clock"],
    ["uhrzeit", { uhrzeit: "12:00–11:00" }, "clock"],
    ["titel", { titel: "   " }, "empty"],
    ["titel", { titel: "x".repeat(121) }, "too-long"],
    ["geprueft", { geprueft: "gestern" }, "iso-time"],
    ["semester", { semester: "SoSe 2027" }, "semester"],
  ])("drops an entry with a bad %s (%j)", (field, change, code) => {
    const list = events({ ...EVENT, ...change });
    expect(list.entries).toEqual([]);
    expect(list.rejected).toEqual([expect.objectContaining({ index: 0, field, code })]);
  });

  it("reads the `semester` of the export's enrollment dates", () => {
    expect(events({ ...EVENT, semester: "SS 2027" }).entries[0]?.semester).toBe("SS 2027");
  });

  it("keeps the first of two entries with the same id; ignores an unknown area", () => {
    const list = events(
      { ...EVENT, id: "a-1" },
      { ...EVENT, id: "a-1", titel: "Zweiter" },
      { ...EVENT, id: "b-1", bereich: "schluesselqualifikation" },
      { ...EVENT, id: "c-1", bereich: "unbekannt" },
    );
    expect(list.rejected).toEqual([{ index: 1, id: "a-1", field: "id", code: "duplicate-id" }]);
    expect(list.entries.map((e) => [e.id, e.bereich])).toEqual([["a-1", undefined], ["b-1", "schluesselqualifikation"], ["c-1", undefined]]);
  });

  it("ignores a group that isn't an id and an unknown topic; the entry stays", () => {
    const list = events(
      { ...EVENT, id: "a-1", gruppe: "fachschaft", thema: "freizeit" },
      { ...EVENT, id: "b-1", gruppe: "Nicht Klein", thema: "party" },
      { ...EVENT, id: "c-1", gruppe: 7, thema: "" },
    );
    expect(list.rejected).toEqual([]);
    expect(list.entries.map((e) => [e.id, e.gruppe, e.thema])).toEqual([
      ["a-1", "fachschaft", "freizeit"],
      ["b-1", undefined, undefined],
      ["c-1", undefined, undefined],
    ]);
  });

  it("reads `fuer` as the export writes it; any other shape leaves it unset and the entry stays, for everyone", () => {
    const list = events(
      { ...EVENT, id: "a-1", fuer: { art: "Tutorium", tag: "Di" } },
      { ...EVENT, id: "b-1", fuer: { tag: "Mi", art: "Übung" } },
      { ...EVENT, id: "c-1", fuer: { art: "Vorlesung", tag: "Di" } },
      { ...EVENT, id: "d-1", fuer: { art: "Tutorium", tag: "Dienstag" } },
      { ...EVENT, id: "e-1", fuer: { art: "Tutorium", tag: "Di", gruppen: ["1"] } },
      { ...EVENT, id: "f-1", fuer: "Tutorium Di" },
      { ...EVENT, id: "g-1", fuer: null },
    );
    expect(list.rejected).toEqual([]);
    expect(list.entries.map((e) => [e.id, e.fuer])).toEqual([
      ["a-1", { art: "Tutorium", tag: "Di" }],
      ["b-1", { art: "Übung", tag: "Mi" }],
      ...["c-1", "d-1", "e-1", "f-1", "g-1"].map((id) => [id, undefined]),
    ]);
  });

  it("an invalid first entry still owns its id", () => {
    const list = events({ ...EVENT, id: "a-1", datum: "kaputt" }, { ...EVENT, id: "a-1" });
    expect(list.entries).toEqual([]);
    expect(list.rejected.map((r) => r.code)).toEqual(["date", "duplicate-id"]);
  });

  it("cleans text: invisible characters out, whitespace folded, over-long optional text cut", () => {
    const [entry] = events({
      ...EVENT,
      ort: "Raum\u2060 1\u2028 \u202Eneu",
      info: `Anmeldung über Alma\u{E0041}\u{E0042}. ${"x".repeat(300)}`,
      quelle_text: "Mail\tdes  Prüfungsamts, 17.10.2026",
    }).entries;
    expect(entry?.ort).toBe("Raum 1 neu");
    expect(entry?.info).toHaveLength(200);
    expect(entry?.info?.startsWith("Anmeldung über Alma.")).toBe(true);
    expect(entry?.quelle_text).toBe("Mail des Prüfungsamts, 17.10.2026");
  });

  it("keeps markup-like titles as plain text: the app never renders HTML or Markdown", () => {
    const [entry] = events({ ...EVENT, titel: "Klausur <b>B110</b> [Raum] {neu} a|b" }).entries;
    expect(entry?.titel).toBe("Klausur <b>B110</b> [Raum] {neu} a|b");
  });

  it("reads `uhrzeit` and treats `bis` equal to `datum` as a one-day entry", () => {
    const [entry] = events({ ...EVENT, uhrzeit: "10:00 - 11:30", bis: "2026-10-12" }).entries;
    expect(entry?.uhrzeit).toEqual({ start: 600, end: 690 });
    expect(entry?.bis).toBeUndefined();
  });

  it.each([
    [{ schema: 2, termine: [] }, "schema-version"],
    [{ schema: 1 }, "no-list"],
    [{ schema: 1, termine: Array.from({ length: 2001 }, () => EVENT) }, "too-many-entries"],
    [[], "not-object"],
  ])("rejects the whole file %#", (json, reason) => {
    expect(parseEventsFile(json)).toEqual({ ok: false, reason });
  });
});
