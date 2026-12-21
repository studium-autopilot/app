import { describe, expect, it } from "vitest";
import type { Composition } from "../rules/types";
import { inCentralDepartment } from "./department";

const composition = (...departments: string[]): Composition => ({
  frame: "krpo2021",
  parts: departments.map((department, index) => ({
    id: `part-${index}`,
    role: index === 0 ? "major" : "minor",
    name: department,
    department,
  })),
  missing: [],
});

describe("inCentralDepartment", () => {
  it("takes a Wirtschaftswissenschaft catalog, and a degree with a part of it beside another department's Hauptfach", () => {
    expect(inCentralDepartment({ department: "wiwi" })).toBe(true);
    expect(inCentralDepartment({ department: "soziologie", composition: composition("soziologie", "wiwi") })).toBe(
      true,
    );
  });

  it("leaves out another department's catalog, alone or in a degree without a Wirtschaftswissenschaft part", () => {
    expect(inCentralDepartment({ department: "soziologie" })).toBe(false);
    expect(inCentralDepartment({ department: null })).toBe(false);
    expect(
      inCentralDepartment({ department: "soziologie", composition: composition("soziologie", "geschichte") }),
    ).toBe(false);
  });
});
