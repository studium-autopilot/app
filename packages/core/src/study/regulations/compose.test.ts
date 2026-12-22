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

  it("preserves part scope on tied allExamsBy exceptions when only one part has an extension note", () => {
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
      sources: [shared, aOnly, bOnly],
      byPart: [{ part: "a", wording: "Verlängerung A", sources: [shared, aOnly] }],
    });
    expect(rules?.allExamsBy?.wording).toBeUndefined();
  });

  it("deduplicates identical allExamsBy wording across tied parts without byPart clutter", () => {
    const shared = src("AT", "§ 8a");
    const aOnly = src("BT A", "§ 9");
    const bOnly = src("BT B", "§ 11");
    const rules = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { allExamsBy: { studySemester: 8, wording: "Sprachverlängerung", sources: [shared, aOnly] } }),
        b: base("b", { allExamsBy: { studySemester: 8, wording: "Sprachverlängerung", sources: [shared, bOnly] } }),
      }),
    );
    expect(rules?.allExamsBy).toEqual({
      studySemester: 8,
      wording: "Sprachverlängerung",
      sources: [shared, aOnly, bOnly],
    });
    expect(rules?.allExamsBy?.byPart).toBeUndefined();
  });

  it("keeps distinct allExamsBy wording per part when tied parts differ", () => {
    const sA = src("BT A", "§ 9");
    const sB = src("BT B", "§ 11");
    const rules = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { allExamsBy: { studySemester: 8, wording: "Ausnahme A", sources: [sA] } }),
        b: base("b", { allExamsBy: { studySemester: 8, wording: "Ausnahme B", sources: [sB] } }),
      }),
    );
    expect(rules?.allExamsBy).toEqual({
      studySemester: 8,
      sources: [sA, sB],
      byPart: [
        { part: "a", wording: "Ausnahme A", sources: [sA] },
        { part: "b", wording: "Ausnahme B", sources: [sB] },
      ],
    });
  });

  it("omits wording and byPart when composed additional maxEcts is 0 or all parts are unlimited", () => {
    const sA = src("BT A", "§ 2");
    const sB = src("BT B", "§ 2");
    const bothZero = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { additional: { maxEcts: 0, sources: [sA] } }),
        b: base("b", { additional: { maxEcts: 0, sources: [sB] } }),
      }),
    );
    expect(bothZero?.additional).toEqual({ maxEcts: 0, sources: [sA, sB] });
    expect(bothZero?.additional?.wording).toBeUndefined();
    expect(bothZero?.additional?.byPart).toBeUndefined();

    const bothUnlimited = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { additional: { maxEcts: null, sources: [sA] } }),
        b: base("b", { additional: { maxEcts: null, sources: [sB] } }),
      }),
    );
    expect(bothUnlimited?.additional).toEqual({ maxEcts: null, sources: [sA, sB] });
    expect(bothUnlimited?.additional?.wording).toBeUndefined();
    expect(bothUnlimited?.additional?.byPart).toBeUndefined();
  });

  it("returns structured byPart limits without German UI wording when parts carry caps", () => {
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
      byPart: [
        { part: "a", maxEcts: null },
        { part: "b", maxEcts: 15 },
      ],
      sources: [sA, sB],
    });
    expect(mixedCap?.additional?.wording).toBeUndefined();

    const mixedZero = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { additional: { maxEcts: null, sources: [sA] } }),
        b: base("b", { additional: { maxEcts: 0, sources: [sB] } }),
      }),
    );
    expect(mixedZero?.additional).toEqual({
      maxEcts: null,
      byPart: [
        { part: "a", maxEcts: null },
        { part: "b", maxEcts: 0 },
      ],
      sources: [sA, sB],
    });
    expect(mixedZero?.additional?.wording).toBeUndefined();

    const bothCapped = composedRules(
      "krpo2021:a+b",
      rulesFor({
        a: base("a", { additional: { maxEcts: 30, sources: [sA] } }),
        b: base("b", { additional: { maxEcts: 15, sources: [sB] } }),
      }),
    );
    expect(bothCapped?.additional).toEqual({
      maxEcts: 45,
      byPart: [
        { part: "a", maxEcts: 30 },
        { part: "b", maxEcts: 15 },
      ],
      sources: [sA, sB],
    });
    expect(bothCapped?.additional?.wording).toBeUndefined();
  });
});
