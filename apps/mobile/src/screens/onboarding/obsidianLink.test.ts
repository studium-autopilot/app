import { describe, expect, it } from "vitest";
import { OBSIDIAN_PULL_URL, readObsidianLink, type LinkParams } from "./obsidianLink";

const TODAY = "2026-11-30";
/** The query of the link the plugin sends, as expo-router hands it over (decoded). */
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

describe("readObsidianLink", () => {
  it("takes every answer of the plugin's link", () => {
    expect(answers(FULL)).toEqual({
      programme: "ecoba-po2023",
      studyStart: "WS 2025/26",
      track: "economics",
      firstName: "Kim",
      targetGrade: 1.7,
      userName: "zxabc01",
    });
  });

  it("is no link from Obsidian without von=obsidian", () => {
    expect(readObsidianLink({}, TODAY)).toEqual({ kind: "none" });
    expect(readObsidianLink({ ...FULL, von: "ilias" }, TODAY)).toEqual({ kind: "none" });
  });

  it("ignores the answers of another version of the link, or one without a version", () => {
    expect(readObsidianLink({ ...FULL, v: "2" }, TODAY)).toEqual({ kind: "unsupported", version: "2" });
    const { v: _v, ...noVersion } = FULL;
    expect(readObsidianLink(noVersion, TODAY)).toEqual({ kind: "unsupported", version: null });
  });

  it("takes the link with nothing but von and v, answering nothing", () => {
    expect(answers({ von: "obsidian", v: "1" })).toEqual({});
  });

  it("drops each invalid answer alone and keeps the others", () => {
    expect(answers({ ...FULL, studiengang: "msc-unbekannt" })).toEqual({ studyStart: "WS 2025/26", firstName: "Kim", targetGrade: 1.7, userName: "zxabc01" });
    expect(answers({ ...FULL, beginn: "Winter 2025" })).not.toHaveProperty("studyStart");
    expect(answers({ ...FULL, variante: "physics" })).not.toHaveProperty("track");
    expect(answers({ ...FULL, zielnote: "5,0" })).not.toHaveProperty("targetGrade");
    expect(answers({ ...FULL, zielnote: "gut" })).not.toHaveProperty("targetGrade");
    expect(answers({ ...FULL, kennung: "zx abc'01" })).not.toHaveProperty("userName");
    expect(answers({ ...FULL, vorname: "   " })).not.toHaveProperty("firstName");
    expect(answers({ ...FULL, beginn: "WS 2025/26", zielnote: "x" })).toMatchObject({ programme: "ecoba-po2023", studyStart: "WS 2025/26", track: "economics" });
  });

  it("takes a study start up to the coming semester, not later and not a wrong year pair", () => {
    expect(answers({ ...FULL, beginn: "SS 2027" }).studyStart).toBe("SS 2027");
    expect(answers({ ...FULL, beginn: "WS 2027/28" })).not.toHaveProperty("studyStart");
    expect(answers({ ...FULL, beginn: "WS 2025/27" })).not.toHaveProperty("studyStart");
    expect(answers({ ...FULL, beginn: "SS 1999" })).not.toHaveProperty("studyStart");
    expect(answers({ ...FULL, beginn: "SS 2019" }).studyStart).toBe("SS 2019");
  });

  it("takes a Variante only with a valid programme, and 'open' only where there is a choice", () => {
    expect(answers({ ...FULL, variante: "open" }).track).toBe("open");
    expect(answers({ ...FULL, variante: "none" }).track).toBe("none");
    expect(answers({ ...FULL, studiengang: undefined })).not.toHaveProperty("track");
    expect(answers({ ...FULL, studiengang: "bsc-iba-po2023", variante: "open" })).not.toHaveProperty("track");
    expect(answers({ ...FULL, studiengang: "bsc-iba-po2023", variante: "economics" })).not.toHaveProperty("track");
  });

  it("trims the Vorname, removes control characters and caps its length", () => {
    expect(answers({ ...FULL, vorname: "  Anna  Lena \n" }).firstName).toBe("Anna Lena");
    expect(answers({ ...FULL, vorname: "A\u0000\u0007B" }).firstName).toBe("A B");
    const long = answers({ ...FULL, vorname: "Ä".repeat(60) }).firstName ?? "";
    expect(Array.from(long)).toHaveLength(40);
  });

  it("reads the Zielnote as a German decimal against the programme's grades", () => {
    expect(answers({ ...FULL, zielnote: "2" }).targetGrade).toBe(2);
    expect(answers({ ...FULL, zielnote: "1.3" }).targetGrade).toBe(1.3);
    expect(answers({ ...FULL, zielnote: "0,7" })).not.toHaveProperty("targetGrade");
  });

  it("ignores a parameter given twice", () => {
    expect(answers({ ...FULL, vorname: ["Kim", "Lena"] })).not.toHaveProperty("firstName");
    expect(readObsidianLink({ ...FULL, von: ["obsidian", "obsidian"] }, TODAY)).toEqual({ kind: "none" });
  });

  it("never reads a password, whatever the link carries", () => {
    expect(answers({ ...FULL, passwort: "geheim", password: "geheim" })).not.toHaveProperty("password");
    expect(JSON.stringify(answers({ ...FULL, passwort: "geheim" }))).not.toContain("geheim");
  });
});

describe("OBSIDIAN_PULL_URL", () => {
  it("asks the plugin's action that answers with the link, carrying nothing itself", () => {
    const url = new URL(OBSIDIAN_PULL_URL);
    expect(url.protocol).toBe("obsidian:");
    expect(url.host).toBe("studium-autopilot");
    expect([...url.searchParams.entries()]).toEqual([["aktion", "angaben-zur-app"]]);
  });
});
