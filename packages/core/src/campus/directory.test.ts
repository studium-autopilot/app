import { describe, expect, it } from "vitest";
import { campusDirectory } from "./directory";

const ids = (entries: readonly { id: string }[]) => entries.map((entry) => entry.id);

describe("campusDirectory", () => {
  it("gives a Wirtschaftswissenschaft student the Fachbereich's offices, buildings and pages with the university's", () => {
    const wiwi = campusDirectory("ecoba-po2023");
    expect(ids(wiwi.contacts)).toEqual(
      expect.arrayContaining(["studienfachberatung", "pruefungsamt", "studierendensekretariat"]),
    );
    expect(ids(wiwi.places)).toContain("nauklerstrasse-47");
    expect(ids(wiwi.links)).toContain("faq-bachelor");
    expect(ids(wiwi.portals)).toEqual(expect.arrayContaining(["fachbibliothek", "alma"]));
  });

  it("leaves another department's student only the university's entries, never the Fachbereich's", () => {
    const elsewhere = campusDirectory("bsc-unknown-po2030");
    const all = [...elsewhere.contacts, ...elsewhere.places, ...elsewhere.links, ...elsewhere.portals];
    expect(all.filter((entry) => entry.department !== undefined)).toEqual([]);
    expect(ids(elsewhere.contacts)).toEqual(
      expect.arrayContaining(["studierendensekretariat", "zentrale-studienberatung"]),
    );
    expect(ids(elsewhere.portals)).toEqual(expect.arrayContaining(["alma", "ilias"]));
  });
});
