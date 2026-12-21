import type { StudyData, StudyProgress, StudyRules } from "@studium-autopilot/core";
import type * as Core from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { studyRuleGroups } from "./studyRules";

// EcoBA's rules, with Zusatzleistungen as an ordinance before 2021 may give them: allowed without a number, or not mentioned.
const replaced = vi.hoisted(() => ({ additional: undefined as StudyRules["additional"] | undefined }));
vi.mock("@studium-autopilot/core", async (importOriginal) => {
  const core = await importOriginal<typeof Core>();
  return {
    ...core,
    studyRulesOf: (id: string) => {
      const rules = core.studyRulesOf(id);
      return rules && replaced.additional !== undefined ? { ...rules, additional: replaced.additional } : rules;
    },
  };
});

const study = { catalog: { id: "ecoba-po2023", tracks: [] } } as unknown as StudyData;
const progress = { milestones: [] } as unknown as StudyProgress;
const additionalLine = () =>
  studyRuleGroups(study, progress, (kind) => kind).find((g) => g.title === "Zusatzleistungen")?.lines[0]?.text;
// The line's soft hyphens and word joiners (`tie`) out, its no-break spaces as spaces.
const [SHY, JOINER, NBSP] = [0xad, 0x2060, 0xa0].map((code) => String.fromCharCode(code)) as [string, string, string];
const plain = (text: string | undefined) => text?.split(SHY).join("").split(JOINER).join("").split(NBSP).join(" ");

describe("studyRuleGroups: Zusatzleistungen", () => {
  it("names the ordinance's limit, says where it sets none or allows none, and leaves the line out where no source says", () => {
    replaced.additional = undefined;
    expect(plain(additionalLine())).toBe("Bis zu 30 ECTS über den Abschluss hinaus; sie zählen nicht in die Note");
    replaced.additional = { maxEcts: null, sources: [{ doc: "AT 2013", ref: "§ 2 Abs. 3", kind: "ordinance" }] };
    expect(plain(additionalLine())).toBe(
      "Über den Abschluss hinaus möglich, die Ordnung nennt keine Obergrenze; sie zählen nicht in die Note",
    );
    replaced.additional = { maxEcts: 0, sources: [{ doc: "MRPO 2021", ref: "§ 2 Abs. 5 S. 1", kind: "ordinance" }] };
    expect(plain(additionalLine())).toBe("Keine über den Abschluss hinaus vorgesehen");
    replaced.additional = null;
    expect(additionalLine()).toBeUndefined();
  });
});

describe("studyRuleGroups: all exams by", () => {
  // The Informatik department's Besondere Teile keep the Prüfungsanspruch where the student isn't at fault (Bachelors § 14 S. 2,
  // KogWis § 12 S. 2, Masters § 14 S. 2, Machine Learning § 13 S. 2), and so do Psychologie's (B.Sc. § 13 S. 2, polyvalent
  // § 16 S. 2, M.Sc. § 14 S. 2, KliPP § 18 S. 2).
  it.each([
    ["bsc-informatik-po2021", 10],
    ["bsc-medieninformatik-po2021", 10],
    ["bsc-bioinformatik-po2021", 10],
    ["bsc-kognitionswissenschaft-po2022", 10],
    ["msc-informatik-po2021", 7],
    ["msc-bioinformatik-po2021", 7],
    ["msc-machine-learning-po2021", 7],
    ["bsc-psychologie-po2026", 10],
    ["bsc-psychologie-po2021", 10],
    ["bsc-psychologie-polyvalent-po2026", 10],
    ["bsc-psychologie-polyvalent-po2021", 10],
    ["msc-psychologie-po2024", 8],
    ["msc-psychologie-po2021", 8],
    ["msc-klinische-psychologie-und-psychotherapie-po2023", 8],
  ])("names the no-fault exception for %s", (id, semester) => {
    replaced.additional = undefined;
    const lines = studyRuleGroups(
      { catalog: { id, tracks: [] } } as unknown as StudyData,
      progress,
      (kind) => kind,
    ).flatMap((g) => g.lines);
    expect(lines.map((line) => plain(line.text))).toContain(
      `Alle Prüfungen bis zum Ende des ${semester}. Fachsemesters; später, wer die Fristüberschreitung nicht zu vertreten hat, sonst erlischt der Prüfungsanspruch`,
    );
  });
});
