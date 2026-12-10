import { describe, expect, it } from "vitest";
import { literatureOf } from "./adaptV1/literature";
import { readCentralFile } from "./read";
import { parseLiteratureFile } from "./schemas/literature";
import { SNAPSHOT } from "./testing";

const work = { id: "muster", rolle: "Lehrbuch", spalte: "Muster", katalog: "123456789X", angabe: "Muster, A.: Grundlagen. 3. Auflage, 2025" };
const entry = (overrides: Record<string, unknown> = {}) => ({
  code: "B110",
  semester: "WS 2026/27",
  quelle: "Folien 00, S. 4",
  werke: [work],
  lesen: [{ zu: "1 Grundlagen", stellen: { muster: "Kap. 1" } }],
  ...overrides,
});
const parse = (module: unknown[]) => {
  const parsed = parseLiteratureFile({ schema: 1, module });
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.list;
};

describe("literatur.json: the literature list per module", () => {
  it("reads the published lists of five modules", () => {
    const file = readCentralFile("literatur.json", JSON.parse(SNAPSHOT["literatur.json"] ?? ""), () => true);
    if (!file.ok) throw new Error(file.reason);
    expect(file.data.map((m) => m.moduleCode)).toEqual(["B110", "B180", "E101", "S100", "S110"]);
    const e101 = literatureOf(file.data, "E101");
    expect(e101).toMatchObject({ readingHeader: "Sitzung", reading: { length: 8 } });
    expect(e101?.works[0]).toMatchObject({
      role: "Lehrbuch",
      column: "CORE",
      further: false,
      catalogueUrl: "https://rds-tue.ibs-bw.de/opac/RDSIndexrecord/1872041566",
      // The two links to the module's own PDFs keep their text only.
      links: [
        { text: "Online lesen", url: "https://books.core-econ.org/the-economy-v1/book/de/text/0-3-contents.html" },
        { text: "Kapitel 1 und 2 als PDF" },
        { text: "Ergänzend 2.11 als PDF" },
      ],
    });
    expect(e101?.reading[0]).toEqual({ topic: "Vorlesung 01", places: [{ workId: "core", text: "Einheiten 1.1–1.9, 2.2" }] });
    const noise = literatureOf(file.data, "S110")?.works.find((w) => w.id === "noise");
    expect(noise).toMatchObject({ further: true, catalogueUrl: "https://rds-tue.ibs-bw.de/opac/RDSIndexrecord/173850106X" });
  });

  it("searches the catalogue when there is no record number", () => {
    const list = readCentralFile("literatur.json", { schema: 1, module: [entry({ werke: [{ ...work, katalog: undefined, suche: "Muster Grundlagen" }] })] }, () => true);
    expect(list.ok && list.data[0]?.works[0]?.catalogueUrl).toBe("https://rds-tue.ibs-bw.de/opac/RDSIndex/Search?lookfor=Muster+Grundlagen");
  });

  it("drops a whole module for a bad link, a reading place without a column, or a second list of the same semester", () => {
    const list = parse([
      entry(),
      entry({ code: "S100", werke: [{ ...work, links: [{ text: "Shop", url: "https://example.com/book" }] }] }),
      entry({ code: "S110", werke: [{ ...work, links: [{ text: "Verlag", url: "https://link.springer.com/book/1?token=abc" }] }] }),
      entry({ code: "E101", werke: [{ ...work, spalte: undefined }] }),
      entry({ quelle: "doppelt" }),
    ]);
    expect(list.entries.map((m) => m.code)).toEqual(["B110"]);
    expect(list.rejected.map((r) => r.code)).toEqual(["link", "link", "places", "duplicate-id"]);
  });

  it("picks a module's newest list", () => {
    const file = readCentralFile("literatur.json", { schema: 1, module: [entry({ semester: "SS 2027" }), entry()] }, () => true);
    if (!file.ok) throw new Error(file.reason);
    expect(literatureOf(file.data, "B110")?.semester).toBe("SS 2027");
    expect(literatureOf(file.data, "S100")).toBeNull();
  });
});
