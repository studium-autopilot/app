import { describe, expect, it } from "vitest";
import { decodeComponent } from "./decode";

describe("decodeComponent", () => {
  it("decodes a component", () => {
    expect(decodeComponent("module%3AB110")).toBe("module:B110");
    expect(decodeComponent("kim%40uni.de")).toBe("kim@uni.de");
  });

  it("gives null for broken escapes instead of throwing", () => {
    expect(decodeComponent("%E0%A4%A")).toBeNull();
    expect(decodeComponent("%")).toBeNull();
  });
});
