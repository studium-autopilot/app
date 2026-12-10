import { describe, expect, it } from "vitest";
import { formatJoinCode, JOIN_CODE_LENGTH, newJoinCode, readJoinCode, type JoinCode } from "./joinCode";
import { counting, scriptedRandom, webRelayPlatform as web } from "./testing/platforms";

const CODE = "K7Q2M9XH4T3RW8BZP6NA" as JoinCode;

describe("the join code", () => {
  it("golden: 20 Crockford base32 characters from the first 100 bits of 13 random bytes", () => {
    expect(newJoinCode(scriptedRandom(web, counting(0x37, 13)))).toBe("6WW3JEHV7GYKWFT08514");
    // The last byte's low four bits are never used.
    const low = counting(0x37, 13);
    low[12] = (low[12] as number) ^ 0x0f;
    expect(newJoinCode(scriptedRandom(web, low))).toBe("6WW3JEHV7GYKWFT08514");
    expect(newJoinCode(scriptedRandom(web, new Uint8Array(13)))).toBe("0".repeat(20));
    expect(newJoinCode(scriptedRandom(web, new Uint8Array(13).fill(0xff)))).toBe("Z".repeat(20));
  });

  it("draws every character of the alphabet and reads back what it draws", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 64; i++) {
      const code = newJoinCode(web);
      expect(code).toMatch(/^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{20}$/);
      expect(readJoinCode(formatJoinCode(code))).toEqual({ kind: "ok", code });
      for (const char of code) seen.add(char);
    }
    expect(seen.size).toBe(32);
  });

  it("shows four groups of five", () => {
    expect(formatJoinCode(CODE)).toBe("K7Q2M 9XH4T 3RW8B ZP6NA");
  });

  it("join-code normalising: case, spaces and dashes anywhere, O as 0, I and L as 1", () => {
    for (const typed of [
      "K7Q2M 9XH4T 3RW8B ZP6NA",
      "k7q2m9xh4t3rw8bzp6na",
      "  K7Q2M-9XH4T-3RW8B-ZP6NA  ",
      "K7Q2M–9XH4T—3RW8B−ZP6NA",
      "K 7 Q 2 M\t9XH4T\n3RW8B ZP6NA",
    ]) {
      expect(readJoinCode(typed), JSON.stringify(typed)).toEqual({ kind: "ok", code: CODE });
    }
    expect(readJoinCode("o0OoI iLl12 34567 89abc")).toEqual({ kind: "ok", code: "00001111123456789ABC" });
  });

  it("join-code normalising: anything else is not a code", () => {
    expect(readJoinCode("K7Q2M 9XH4T 3RW8B ZP6NU")).toEqual({ kind: "invalid", reason: "character" });
    expect(readJoinCode("K7Q2M 9XH4T 3RW8B ZP6NÄ")).toEqual({ kind: "invalid", reason: "character" });
    // Unicode case mapping would read a dotless ı as I and so as 1; only ASCII letters are folded.
    expect(readJoinCode("K7Q2M 9XH4T 3RW8B ZP6Nı")).toEqual({ kind: "invalid", reason: "character" });
    expect(readJoinCode("K7Q2M_9XH4T 3RW8B ZP6NA")).toEqual({ kind: "invalid", reason: "character" });
    expect(readJoinCode("K7Q2M 9XH4T 3RW8B ZP6N")).toEqual({ kind: "invalid", reason: "length" });
    expect(readJoinCode("K7Q2M 9XH4T 3RW8B ZP6NAA")).toEqual({ kind: "invalid", reason: "length" });
    expect(readJoinCode("")).toEqual({ kind: "invalid", reason: "length" });
    expect(readJoinCode(" ".repeat(101))).toEqual({ kind: "invalid", reason: "length" });
    expect(JOIN_CODE_LENGTH).toBe(20);
  });
});
