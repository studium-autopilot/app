import {
  bundledCatalog,
  catalogOf,
  type StudyData,
  type StudyProgress,
  type StudyRules,
} from "@studium-autopilot/core";
import type * as Core from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { studyRuleGroups } from "./studyRules";

// EcoBA's rules, with overrides for Zusatzleistungen and allExamsBy to exercise composed/edge cases.
const replaced = vi.hoisted(() => ({
  additional: undefined as StudyRules["additional"] | undefined,
  allExamsBy: undefined as StudyRules["allExamsBy"] | undefined,
}));
vi.mock("@studium-autopilot/core", async (importOriginal) => {
  const core = await importOriginal<typeof Core>();
  return {
    ...core,
    studyRulesOf: (id: string) => {
      const rules = core.studyRulesOf(id);
      if (!rules) return rules;
      return {
        ...rules,
        ...(replaced.additional !== undefined ? { additional: replaced.additional } : {}),
        ...(replaced.allExamsBy !== undefined ? { allExamsBy: replaced.allExamsBy } : {}),
      };
    },
  };
});

const TODAY = "2027-01-02";
const study = { catalog: { id: "ecoba-po2023", tracks: [] } } as unknown as StudyData;
const composedStudy = {
  catalog: {
    ...bundledCatalog("ecoba-po2023"),
    composition: {
      frame: "krpo2021",
      parts: [
        { id: "hf-a", role: "major", name: "Politikwissenschaft", department: "wiso" },
        { id: "nf-b", role: "minor", name: "Betriebswirtschaftslehre", department: "wiso" },
      ],
      missing: [],
    },
  },
  profile: { track: "economics" },
} as unknown as StudyData;
const progress = { milestones: [] } as unknown as StudyProgress;
const additionalLine = (data: StudyData = study) =>
  studyRuleGroups(data, progress, (kind) => kind, TODAY).find((g) => g.title === "Zusatzleistungen")?.lines[0]?.text;
// The line's soft hyphens and word joiners (`tie`) out, its no-break spaces as spaces.
const [SHY, JOINER, NBSP] = [0xad, 0x2060, 0xa0].map((code) => String.fromCharCode(code)) as [string, string, string];
const plain = (text: string | undefined) => text?.split(SHY).join("").split(JOINER).join("").split(NBSP).join(" ");

describe("studyRuleGroups: Zusatzleistungen", () => {
  it("names the ordinance's limit, says where it sets none or allows none, and leaves the line out where no source says", () => {
    replaced.additional = undefined;
    replaced.allExamsBy = undefined;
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

  it("formats structured per-part limits cleanly in German for mixed and summed caps", () => {
    replaced.allExamsBy = undefined;
    const sources = [{ doc: "KRPO 2021", ref: "§ 2 Abs. 5", kind: "ordinance" as const }];
    replaced.additional = {
      maxEcts: null,
      byPart: [
        { part: "hf-a", maxEcts: null },
        { part: "nf-b", maxEcts: 15 },
      ],
      sources,
    };
    expect(plain(additionalLine(composedStudy))).toBe(
      "Über den Abschluss hinaus möglich (Politikwissenschaft: ohne Obergrenze, Betriebswirtschaftslehre: bis zu 15 ECTS); sie zählen nicht in die Note",
    );

    replaced.additional = {
      maxEcts: null,
      byPart: [
        { part: "hf-a", maxEcts: null },
        { part: "nf-b", maxEcts: 0 },
      ],
      sources,
    };
    expect(plain(additionalLine(composedStudy))).toBe(
      "Über den Abschluss hinaus möglich (Politikwissenschaft: ohne Obergrenze, Betriebswirtschaftslehre: keine vorgesehen); sie zählen nicht in die Note",
    );

    replaced.additional = {
      maxEcts: 45,
      byPart: [
        { part: "hf-a", maxEcts: 30 },
        { part: "nf-b", maxEcts: 15 },
      ],
      sources,
    };
    expect(plain(additionalLine(composedStudy))).toBe(
      "Bis zu 45 ECTS über den Abschluss hinaus (Politikwissenschaft: bis zu 30 ECTS, Betriebswirtschaftslehre: bis zu 15 ECTS); sie zählen nicht in die Note",
    );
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
    replaced.allExamsBy = undefined;
    const lines = studyRuleGroups(
      { catalog: { id, tracks: [] } } as unknown as StudyData,
      progress,
      (kind) => kind,
      TODAY,
    ).flatMap((g) => g.lines);
    expect(lines.map((line) => plain(line.text))).toContain(
      `Alle Prüfungen bis zum Ende des ${semester}. Fachsemesters; später, wer die Fristüberschreitung nicht zu vertreten hat, sonst erlischt der Prüfungsanspruch`,
    );
  });

  it("scopes tied allExamsBy exceptions to their part instead of applying them degree-wide", () => {
    replaced.additional = undefined;
    replaced.allExamsBy = undefined;
    // M.Ed. Biologie (8 FS, no extension) + Geschichte (8 FS, Latinum extension) + Bildungswissenschaften (8 FS, own note).
    const med = catalogOf({
      programme: "med-biologie-po2024",
      parts: ["med-biologie-po2024", "med-geschichte-po2018", "med-bildungswissenschaften-po2018"],
    });
    const group = studyRuleGroups(
      { catalog: med, profile: { track: med.undecidedTrack } } as unknown as StudyData,
      progress,
      (kind) => kind,
      TODAY,
    ).find((g) => g.title === "allExams");
    const texts = group?.lines.map((line) => plain(line.text));
    expect(texts?.[0]).toBe("Alle Prüfungen bis zum Ende des 8. Fachsemesters, sonst erlischt der Prüfungsanspruch");
    expect(texts?.[1]).toMatch(/^Geschichte: wer das Latinum nicht mit dem Reifezeugnis nachweist/);
    expect(texts?.[2]).toMatch(/^Bildungswissenschaften: Ohne das Schulpraxissemester/);
  });

  it("groups parts that share the same tied allExamsBy exception into one line", () => {
    replaced.additional = undefined;
    const srcA = { doc: "BT A", ref: "§ 9", kind: "ordinance" as const };
    const srcB = { doc: "BT B", ref: "§ 9", kind: "ordinance" as const };
    replaced.allExamsBy = {
      studySemester: 12,
      sources: [srcA, srcB],
      byPart: [
        { part: "hf-a", wording: "bis zu 2 Semester später", sources: [srcA] },
        { part: "nf-b", wording: "bis zu 2 Semester später", sources: [srcB] },
      ],
    };
    const group = studyRuleGroups(composedStudy, progress, (kind) => kind, TODAY).find((g) => g.title === "allExams");
    expect(group?.lines.map((line) => plain(line.text))).toEqual([
      "Alle Prüfungen bis zum Ende des 12. Fachsemesters, sonst erlischt der Prüfungsanspruch",
      "Politikwissenschaft, Betriebswirtschaftslehre: bis zu 2 Semester später",
    ]);
  });
});

describe("studyRuleGroups: asking for the next PO", () => {
  const lines = (programme: string, parts: readonly string[] = [], today = TODAY) =>
    studyRuleGroups(
      {
        catalog: catalogOf({ programme, ...(parts.length ? { parts: [programme, ...parts] } : {}) } as Parameters<
          typeof catalogOf
        >[0]),
        profile: { track: "open" },
      } as unknown as StudyData,
      progress,
      (kind) => kind,
      today,
    )
      .find((group) => group.title === "poChange")
      ?.lines.map((line) => plain(line.text));

  it("says to the last day where to ask, the form the office has, and what holds without asking", () => {
    const old = "bsc-sportwissenschaft-sportmanagement-po2018";
    expect(lines(old, [], "2027-03-31")).toEqual([
      "In die PO 2026 auf schriftlichen Antrag, der bis 31.03.2027 beim zuständigen Prüfungsamt eingegangen sein muss. " +
        "Das Formular hat das Prüfungsamt; unterschrieben geht es auch als Scan per Mail. " +
        "Ohne Antrag gilt für dich weiter die PO 2018, für Prüfungen nach dem 31.03.2031 die PO 2026. " +
        "Beim Wechsel wird Bestandenes nach der neuen PO angerechnet, Fehlversuche in derselben Prüfung zählen weiter",
    ]);
    expect(lines(old, [], "2027-04-01")).toBeUndefined();
  });

  it("names no form where the office has none, and the PO that comes in between", () => {
    const [text] = lines("hf-allgemeine-rhetorik-po2019", ["nf-philosophie-po2026"]) ?? [];
    expect(text).toMatch(/^Allgemeine Rhetorik \(Hauptfach\): In die PO 2026 auf schriftlichen Antrag/);
    expect(text).not.toContain("Formular");
    expect(text).toContain(
      "Ohne Antrag gilt für dich weiter die PO 2019, für Prüfungen nach dem 30.09.2028 die PO 2023 und nach dem 31.03.2032 die PO 2026",
    );
  });

  it("gives each subject its own line with its name and day", () => {
    const both = lines("hf-philosophie-po2021", ["nf-allgemeine-rhetorik-po2023"]);
    expect(both).toHaveLength(2);
    expect(both?.[0]).toMatch(
      /^Philosophie \(Hauptfach\): .* der bis 30\.09\.2027 .* die PO 2021, .* 31\.03\.2032 die PO 2026/,
    );
    expect(both?.[1]).toMatch(
      /^Allgemeine Rhetorik \(Nebenfach\): .* der bis 31\.03\.2027 .* die PO 2023, .* 31\.03\.2032 die PO 2026/,
    );
    const lehramt = lines("bed-deutsch-po2022", ["bed-sport-po2015", "bed-bildungswissenschaften-po2015"]);
    expect(lehramt).toHaveLength(1);
    expect(lehramt?.[0]).toMatch(/^Sport: In die PO 2026 /);
  });
});
