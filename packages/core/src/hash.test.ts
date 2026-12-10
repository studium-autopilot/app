import { describe, expect, it } from "vitest";
import { fnv1a32, seededUnit, shortHash } from "./hash";

describe("hash", () => {
  it("is FNV-1a 32 (published test vectors)", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(fnv1a32("a")).toBe(0xe40c292c);
    expect(fnv1a32("foobar")).toBe(0xbf9cf968);
  });

  it("gives eight hex digits for keys", () => {
    expect(shortHash("")).toBe("811c9dc5");
    expect(shortHash("B110")).toMatch(/^[0-9a-f]{8}$/);
  });

  it("gives the same number in [0, 1) for the same seed", () => {
    const unit = seededUnit("card:k1a2b3c");
    expect(unit).toBe(seededUnit("card:k1a2b3c"));
    expect(unit).toBeGreaterThanOrEqual(0);
    expect(unit).toBeLessThan(1);
    expect(seededUnit("card:k1a2b3d")).not.toBe(unit);
  });
});
