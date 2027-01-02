import { bundledCatalog, moduleShortCode, PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { codeIn } from "./codeText";

/** A chip in the month of a 375 pt phone, the narrowest; `mini` is 10 pt. */
const NARROW = 41;

describe("a module's code in a phone's month", () => {
  it("stays whole where it fits", () => {
    expect(codeIn("S100", NARROW, 10)).toBe("S100");
    expect(codeIn("S100", NARROW, 14)).toBe("S100");
  });

  it("keeps its first letter and its end, where codes of one programme differ", () => {
    const [first, second] = ["Gesch_BE_AM_H1", "Gesch_BE_AM_H2"].map((code) => codeIn(code, NARROW, 10));
    expect(first).toMatch(/^G….*H1$/);
    expect(second).toMatch(/^G….*H2$/);
  });

  it("gives up where no two letters fit", () => {
    expect(codeIn("Gesch_BE_AM_H1", 12, 10)).toBeNull();
  });

  it("never makes two modules of one programme read the same", () => {
    const alike = PROGRAMMES.flatMap(({ id }) => {
      const catalog = bundledCatalog(id);
      const shown = new Map<string, string>();
      return catalog.modules.flatMap(({ code }) => {
        const text = codeIn(moduleShortCode(catalog, code), NARROW, 10) ?? "";
        const other = shown.get(text);
        shown.set(text, code);
        return other === undefined ? [] : [`${id}: ${other} and ${code} read "${text}"`];
      });
    });
    expect(alike).toEqual([]);
  });
});
