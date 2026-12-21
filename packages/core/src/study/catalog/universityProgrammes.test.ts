import { describe, expect, it } from "vitest";
import list from "../../../data/tuebingen-programmes.json";
import { SUGGESTION_LIMITS } from "../../suggestion";
import { cleanLine } from "../../text";
import { PICKABLE_PROGRAMMES } from "./registry";
import { listedProgramme, listedProgrammeOf, UNIVERSITY_PROGRAMMES } from "./universityProgrammes";

/** The forms a name takes: a degree and the name, the Nebenfach, Lehramt and the other degrees as the directory has them. */
const WELL_FORMED = [
  // "Bachelor" and "Master" alone where no official page names the degree (docs/screens.md).
  /^(B\.A\.|B\.Sc\.|M\.A\.|M\.Sc\.|LL\.M\.|PhD|Bachelor|Master) \S/,
  /^(B\.Ed\.|M\.Ed\.) (Lehramt Gymnasium|Höheres Lehramt an Beruflichen Schulen), (Fach|Erweiterungsfach|Quereinstieg) \S/,
  /^B\.Ed\. Vorleistungen Erweiterungsfach \S/,
  /^Nebenfach \S.* \(Bachelor\)$/,
  /^NF \S/,
  /^(Staatsexamen|Diplom|Kirchlicher Abschluss|Magister Theologiae|Theologische Hauptprüfung) \S/,
  /^Master of Public Policy and Social Change \(M\.A\.\)$/,
];

describe("the university's programme list", () => {
  it("names its source and the day it was taken", () => {
    expect(list.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(list.sources.length).toBeGreaterThan(0);
    for (const source of list.sources) expect(source.url).toMatch(/^https:\/\/uni-tuebingen\.de\//);
  });

  it("has each programme once, well formed, within what a request may send", () => {
    const names = list.programmes.map((programme) => programme.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(cleanLine(name), name).toBe(name);
      expect(name.length, name).toBeLessThanOrEqual(SUGGESTION_LIMITS.programme);
      expect(
        WELL_FORMED.some((form) => form.test(name)),
        name,
      ).toBe(true);
    }
    // A full name only where the name leaves part of it out.
    for (const { name, official } of list.programmes)
      if (official) expect(official.length, name).toBeGreaterThan(name.length);
  });

  it("finds every programme the app has a catalog for, and only those count as in the app", () => {
    const listed = new Set(list.programmes.map((programme) => programme.name));
    for (const programme of PICKABLE_PROGRAMMES) {
      const entry = listedProgrammeOf(programme.id);
      expect(entry && listed.has(entry.name), `${programme.name} is not in tuebingen-programmes.json`).toBe(true);
      expect(entry?.inApp).not.toBeNull();
    }
    const inApp = UNIVERSITY_PROGRAMMES.filter((programme) => programme.inApp !== null);
    expect(
      inApp.every((programme) => programme.inApp !== null && listedProgrammeOf(programme.inApp) === programme),
    ).toBe(true);
    // No catalog fell outside the list and was added under its own name.
    expect(UNIVERSITY_PROGRAMMES).toHaveLength(list.programmes.length);
  });

  it("matches a catalog's spelling of a name: dashes, commas, slashes and the translation after a slash", () => {
    expect(listedProgrammeOf("ecoba-po2023")?.name).toBe("B.Sc. Economics and Business Administration");
    // The catalog's name is longer than a request may send; the list's fits.
    expect(listedProgrammeOf("msc-quantitative-data-science-methods-po2023")?.name).toBe(
      "M.Sc. Quantitative Data Science Methods",
    );
    expect(listedProgrammeOf("nf-bwl-po2023")?.name).toBe("Nebenfach Betriebswirtschaftslehre (Bachelor)");
    expect(listedProgrammeOf("bed-wiwi-po2015")?.name).toBe("B.Ed. Lehramt Gymnasium, Fach Wirtschaftswissenschaft");
  });

  it("looks a programme up by its exact name only", () => {
    expect(listedProgramme("B.Sc. Psychologie")).toMatchObject({ name: "B.Sc. Psychologie" });
    expect(listedProgramme("Biotechnologie")).toBeUndefined();
    expect(listedProgramme("b.sc. psychologie")).toBeUndefined();
  });
});
