import { describe, expect, it } from "vitest";
import { isModuleCode } from "./moduleCode";
import { CODE_SHAPES } from "./moduleCodeShapes";
import { isStoredModuleCode, MAX_STORED_CODE } from "./storedModuleCode";

describe("a module code as a stored record carries it", () => {
  it("keeps every code this build knows", () => {
    for (const code of CODE_SHAPES.flatMap((shape) => shape.examples))
      expect(isStoredModuleCode(code), code).toBe(true);
  });

  it("keeps the forms a newer build may write, with spaces, dots and umlauts", () => {
    // Invented codes in forms handbooks print; this build's shapes know none of them.
    for (const code of ["NEU-B 7.IIa", "QQ NF 4", "ZÜK-Ö3.6", "XYZ_BE_L III K", "Q".repeat(MAX_STORED_CODE)]) {
      expect(isModuleCode(code), code).toBe(false);
      expect(isStoredModuleCode(code), code).toBe(true);
    }
  });

  it("refuses what no build writes as a code", () => {
    const refused: unknown[] = [
      "",
      " B110",
      "B110 ",
      "EKW-B  1",
      "EKW-B\t1",
      "EKW-B\n1",
      "EKW-B 1",
      `B110${String.fromCodePoint(0x202e)}`,
      `B1${String.fromCodePoint(0)}10`,
      "Q".repeat(MAX_STORED_CODE + 1),
      110,
      null,
      undefined,
      ["B110"],
    ];
    for (const value of refused) expect(isStoredModuleCode(value), JSON.stringify(value)).toBe(false);
  });
});
