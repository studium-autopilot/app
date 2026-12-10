import { bundledCatalog, catalogModule } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { deckTitle, moduleDetailTitle, moduleLabel, weekModuleName } from "./moduleNames";

const catalog = bundledCatalog();

describe("a module beside the week", () => {
  it("reads as the week's boxes name it: the short name on an iPhone, code and short name on an iPad (\"B180 Tutorium\" under \"Jahresabschluss\", review 17.11.)", () => {
    expect(weekModuleName(catalog, "S100", false)).toBe("Mathe");
    expect(weekModuleName(catalog, "S100", true)).toBe("S100 Mathe");
    expect(weekModuleName(catalog, "B180", false)).toBe("Jahresabschluss");
  });
});

describe("titles of a module's screens", () => {
  it("names a module's other screens by what they are and the code, so only its page reads like the module", () => {
    expect(moduleLabel(catalog, "S100")).not.toBe(moduleDetailTitle("Lernplan", "S100"));
    expect(moduleDetailTitle("Lernplan", "S100")).toBe("Lernplan S100");
  });

  it("keeps a deck's own name and calls one named only as its module 'Karteikarten S100'", () => {
    const title = catalogModule(catalog, "S100")?.title ?? "";
    expect(deckTitle(catalog, { title: "Mikro II – Kapitel 3", moduleCode: "S100" })).toBe("Mikro II – Kapitel 3");
    expect(deckTitle(catalog, { title: moduleLabel(catalog, "S100"), moduleCode: "S100" })).toBe("Karteikarten S100");
    expect(deckTitle(catalog, { title: ` ${title.toUpperCase()} `, moduleCode: "S100" })).toBe("Karteikarten S100");
    expect(deckTitle(catalog, { title: "s100", moduleCode: "S100" })).toBe("Karteikarten S100");
    expect(deckTitle(catalog, { title: "S100", moduleCode: null })).toBe("S100");
  });
});
