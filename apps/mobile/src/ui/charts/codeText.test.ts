import { bundledCatalog, moduleShortCode, PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { codeReader } from "./codeText";

/** A chip in the month of a 375 pt phone, the narrowest; `mini` is 10 pt. */
const NARROW = 41;
const read = (codes: readonly string[], width = NARROW, size = 10) => {
  const reader = codeReader(codes, size);
  return codes.map((code) => reader(code, width));
};

describe("a module's code in a phone's month", () => {
  it("stays whole where it fits", () => {
    expect(read(["S100", "B180"])).toEqual(["S100", "B180"]);
    expect(read(["S100"], NARROW, 14)).toEqual(["S100"]);
  });

  it("keeps its first letter and its end, where codes of one programme differ", () => {
    const [first, second] = read(["Gesch_BE_AM_H1", "Gesch_BE_AM_H2"]);
    expect(first).toMatch(/^G….*H1$/);
    expect(second).toMatch(/^G….*H2$/);
  });

  it("gives up the first letter where the code before the end tells two modules apart", () => {
    const [first, second] = read(["BS-11_Coa 1", "BS-12_Coa 1"]);
    expect(first).toMatch(/^…1.*Coa 1$/);
    expect(second).toMatch(/^…2.*Coa 1$/);
  });

  it("says nothing rather than name two modules alike, or where no two letters fit", () => {
    expect(read(["BS-11_Coaching 1", "BS-12_Coaching 1"])).toEqual([null, null]);
    expect(read(["Gesch_BE_AM_H1"], 12)).toEqual([null]);
  });

  it("names nearly every module of every programme, and none as another", () => {
    const shown = PROGRAMMES.map(({ id }) => {
      const catalog = bundledCatalog(id);
      return read([...new Set(catalog.modules.map(({ code }) => moduleShortCode(catalog, code)))]);
    });
    for (const texts of shown) {
      const named = texts.filter((text) => text !== null);
      expect(new Set(named).size).toBe(named.length);
    }
    const all = shown.flat();
    expect(all.filter((text) => text === null).length / all.length).toBeLessThan(0.01);
  });
});
