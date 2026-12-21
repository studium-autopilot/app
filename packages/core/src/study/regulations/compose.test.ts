import { describe, expect, it } from "vitest";
import { composedRules } from "./compose";
import type { RuleSource, StudyRules } from "./types";

const src = (doc: string, ref: string): RuleSource => ({ doc, ref, kind: "ordinance" });

const base = (catalogId: string, overrides: Partial<StudyRules> = {}): StudyRules => ({
  catalogId,
  po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [src(catalogId, "§ 1")] },
  procedure: "krpo2021-uni",
  allExamsBy: null,
  trackChoice: null,
  thesis: null,
  abroadApplication: null,
  grade: { wording: "Fachnote", decimals: 2, cut: true, sources: [src(catalogId, "§ 10")] },
  additional: { maxEcts: 0, sources: [src(catalogId, "§ 2")] },
  ...overrides,
});

const rulesFor = (map: Record<string, StudyRules>) => (id: string) => map[id] ?? null;

describe("composedRules", () => {
  it("picks the earliest trackChoice studySemester across parts", () => {
    const later = { studySemester: 4, sources: [src("A", "§ 5")] };
    const earlier = { studySemester: 2, sources: [src("B", "§ 3")] };
    const rules = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { trackChoice: later }),
        b: base("b", { trackChoice: earlier }),
      }),
    );
    expect(rules?.trackChoice).toEqual(earlier);
  });

  it("merges sources when multiple parts share the earliest allExamsBy studySemester", () => {
    const shared = src("AT", "§ 8a");
    const aOnly = src("BT A", "§ 9");
    const bOnly = src("BT B", "§ 11");
    const rules = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { allExamsBy: { studySemester: 10, wording: "Verlängerung A", sources: [shared, aOnly] } }),
        b: base("b", { allExamsBy: { studySemester: 10, sources: [shared, bOnly] } }),
      }),
    );
    expect(rules?.allExamsBy).toEqual({
      studySemester: 10,
      wording: "Verlängerung A",
      sources: [shared, aOnly, bOnly],
    });
  });

  it("omits nonsensical wording when composed additional maxEcts is 0", () => {
    const sA = src("BT A", "§ 2");
    const sB = src("BT B", "§ 2");
    const rules = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { additional: { maxEcts: 0, sources: [sA] } }),
        b: base("b", { additional: { maxEcts: 0, sources: [sB] } }),
      }),
    );
    expect(rules?.additional).toEqual({ maxEcts: 0, sources: [sA, sB] });
    expect(rules?.additional?.wording).toBeUndefined();
  });

  it("notes capped parts cleanly when combined with an unlimited part", () => {
    const sA = src("BT A", "§ 2");
    const sB = src("BT B", "§ 2");
    const mixedCap = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { additional: { maxEcts: null, sources: [sA] } }),
        b: base("b", { additional: { maxEcts: 15, sources: [sB] } }),
      }),
    );
    expect(mixedCap?.additional).toEqual({
      maxEcts: null,
      wording: "jeder Teil nach seiner eigenen Ordnung; ein Teil: bis zu 15 ECTS",
      sources: [sA, sB],
    });

    const mixedZero = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { additional: { maxEcts: null, sources: [sA] } }),
        b: base("b", { additional: { maxEcts: 0, sources: [sB] } }),
      }),
    );
    expect(mixedZero?.additional).toEqual({
      maxEcts: null,
      wording: "jeder Teil nach seiner eigenen Ordnung; ein Teil: keine vorgesehen",
      sources: [sA, sB],
    });

    const bothUnlimited = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { additional: { maxEcts: null, sources: [sA] } }),
        b: base("b", { additional: { maxEcts: null, sources: [sB] } }),
      }),
    );
    expect(bothUnlimited?.additional).toEqual({ maxEcts: null, sources: [sA, sB] });
    expect(bothUnlimited?.additional?.wording).toBeUndefined();
  });
});
