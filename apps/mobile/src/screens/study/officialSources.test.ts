import { bundledCatalog, PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { officialSources } from "./officialSources";

describe("official documents", () => {
  it("lists the ordinances first, then the model plans and the handbook, then the FAQ", () => {
    expect(officialSources(bundledCatalog("ecoba-po2023")).map((s) => s.title.split(" ")[0])).toEqual([
      "Prüfungsordnung",
      "Bachelor-Rahmenprüfungsordnung",
      "Studienverlaufspläne",
      "Modulhandbuch",
      "Zulassungs-",
      "FAQ",
    ]);
  });

  it("gives every programme its ordinance and handbook, each document once", () => {
    for (const { id } of PROGRAMMES) {
      const sources = officialSources(bundledCatalog(id));
      expect(sources[0]?.title, id).toMatch(/ordnung/i);
      expect(sources.some((s) => /modul\s*handbu|module handbook/i.test(s.title)), id).toBe(true);
      expect(new Set(sources.map((s) => `${s.title}|${s.url}`)).size, id).toBe(sources.length);
    }
  });
});
