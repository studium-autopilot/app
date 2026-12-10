import { bundledCatalog, catalogModule } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { factLine } from "./factLine";

const catalog = bundledCatalog();
const facts = (code: string) => catalogModule(catalog, code) ?? catalog.modules[0]!;

describe("Modulinfo's fact line", () => {
  it("says the handbook's chips, the form only where the header doesn't, the terms only when the module doesn't run", () => {
    expect(factLine(facts("B110"), false, true)).toBe("6 ECTS · 1. FS · WS · Klausur 90 Min., mit Unterlagen");
    expect(factLine(facts("B110"), true, false)).toBe("6 ECTS · 1. FS");
  });

  it("says \"unbenotet\" once, also where the handbook's form is that word (review b3: SQ100 \"unbenotet · unbenotet\")", () => {
    expect(factLine(facts("SQ100"), false, true)).toBe("9 ECTS · 4. FS · WS und SS · unbenotet");
    // E381's form stands in the header ("Prüfung: Termin folgt", "unbenotet"): the line doesn't say it again.
    expect(factLine(facts("E381"), false, false)).toBe("6 ECTS · 4. FS · WS und SS · Deutsch und Englisch");
    expect(factLine(facts("E381"), false, true)).toBe("6 ECTS · 4. FS · WS und SS · unbenotet · Deutsch und Englisch");
    // A form that doesn't say it: the chip does.
    expect(factLine({ ...facts("B110"), graded: false }, true, true)).toBe("6 ECTS · 1. FS · Klausur 90 Min., mit Unterlagen · unbenotet");
  });
});
