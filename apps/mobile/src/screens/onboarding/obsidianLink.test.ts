import { describe, expect, it } from "vitest";
import { readObsidianLink, type LinkParams } from "./obsidianLink";

const TODAY = "2026-11-30";
const FULL: LinkParams = {
  von: "obsidian",
  v: "1",
  studiengang: "ecoba-po2023",
  beginn: "WS 2025/26",
  variante: "economics",
  vorname: "Kim",
  zielnote: "1,7",
  kennung: "zxabc01",
};
const answers = (params: LinkParams) => {
  const link = readObsidianLink(params, TODAY);
  if (link.kind !== "answers") throw new Error(`no answers: ${link.kind}`);
  return link.answers;
};

describe("readObsidianLink validation & safety", () => {
  it("parses a valid link and rejects wrong source or unsupported/missing version", () => {
    expect(answers(FULL)).toEqual({
      programme: "ecoba-po2023",
      studyStart: "WS 2025/26",
      track: "economics",
      firstName: "Kim",
      targetGrade: 1.7,
      userName: "zxabc01",
    });
    expect(readObsidianLink({ ...FULL, von: "ilias" }, TODAY)).toEqual({ kind: "none" });
    expect(readObsidianLink({ ...FULL, v: "2" }, TODAY)).toEqual({ kind: "unsupported", version: "2" });
    const { v: _v, ...noVersion } = FULL;
    expect(readObsidianLink(noVersion, TODAY)).toEqual({ kind: "unsupported", version: null });
  });

  it("drops invalid, out-of-range or duplicate params, strips control chars and caps name length", () => {
    expect(answers({ ...FULL, studiengang: "msc-unbekannt", zielnote: "5,0", kennung: "zx abc'01" })).toEqual({
      studyStart: "WS 2025/26",
      firstName: "Kim",
    });
    expect(answers({ ...FULL, beginn: "WS 2027/28", variante: "physics" })).not.toHaveProperty("studyStart");
    expect(answers({ ...FULL, vorname: ["Kim", "Lena"] })).not.toHaveProperty("firstName");
    expect(answers({ ...FULL, vorname: "A\u0000\u0007B" }).firstName).toBe("A B");
    expect(Array.from(answers({ ...FULL, vorname: "Ä".repeat(60) }).firstName ?? "")).toHaveLength(40);
  });

  it("never reads a password from link parameters", () => {
    const parsed = answers({ ...FULL, passwort: "geheim", password: "geheim" });
    expect(parsed).not.toHaveProperty("password");
    expect(JSON.stringify(parsed)).not.toContain("geheim");
  });
});
