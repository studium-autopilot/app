import { examProcedureOf, type ExamProcedure } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examRuleGroups, illnessLine, inspectionLine } from "./examRules";

const of = (id: string) => examProcedureOf(id) as ExamProcedure;
/** Rule texts keep their parts together with no-break spaces (`tie`); compared here with plain ones. */
const plainOf = <T,>(value: T): T => JSON.parse(JSON.stringify(value).split(String.fromCharCode(160)).join(" ")) as T;

describe("exam rules in words", () => {
  it("says an FAQ's three working days with the FAQ as basis, the ordinance's 'unverzüglich' where no FAQ speaks", () => {
    expect(plainOf(illnessLine(of("ecoba-po2023")))).toEqual({
      text: "Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen",
      basis: "laut FAQ der Studienfachberatung",
      // "sofort" is the ordinance's, the three days the FAQ's: the line cites both.
      sources: "§ 22 Abs. 2 und 4 BRPO 2021, S. 80 · FAQ der Studienfachberatung (Prüfungen)",
    });
    expect(plainOf(illnessLine(of("msc-economics-po2023")))).toMatchObject({ text: "Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen", basis: "laut FAQ der Studienfachberatung (Master)" });
    expect(plainOf(illnessLine(of("med-wirtschaftswissenschaft-po2018")))).toMatchObject({ text: "Krank: unverzüglich zurücktreten, mit ärztlichem Attest", basis: "laut § 25 Abs. 3 AT M.Ed. 2018" });
    expect(plainOf(inspectionLine(of("ecoba-po2023")))).toEqual({
      text: "Einsicht in der Regel innerhalb von 4 Wochen nach dem Ergebnis",
      basis: "laut § 25 Abs. 2 und 3 BRPO 2021",
      sources: "§ 25 Abs. 2 und 3 BRPO 2021, S. 81",
    });
  });

  it("folds the general part into groups, each line with its own paragraphs and pages", () => {
    const groups = plainOf(examRuleGroups(of("ecoba-po2023")));
    expect(groups.map((g) => g.title)).toEqual(["Abmelden und Rücktritt", "Wiederholen", "Bestehen", "Einsicht und Überdenkung", "Nachteilsausgleich"]);
    expect(groups[0]?.lines[0]?.text).toBe("Ohne Grund abmelden: schriftliche Prüfungen bis 1 Werktag vorher, mündliche bis 6 Werktage vorher, Samstage zählen nicht");
    expect(groups[0]?.lines.map((l) => l.sources)).toEqual([
      "§ 22 Abs. 1 BRPO 2021, S. 79 f.",
      "§ 22 Abs. 2 und 4 BRPO 2021, S. 80 · FAQ der Studienfachberatung (Prüfungen)",
      "§ 22 Abs. 3, § 23 Abs. 1 BRPO 2021, S. 80",
    ]);
    // Lines on one paragraph share it: the list names it once, under the last of them.
    expect(new Set(groups[1]?.lines.map((l) => l.sources))).toEqual(new Set(["§ 26 Abs. 1, 2, 6 und 7 BRPO 2021, S. 82"]));
    expect(groups[3]?.lines.map((l) => l.sources)).toEqual(["§ 25 Abs. 2 und 3 BRPO 2021, S. 81", "§ 19 Abs. 5 BRPO 2021, S. 79"]);
    expect(groups[1]?.lines.map((l) => l.text)).toEqual([
      "Höchstens 3 Versuche; bestandene Prüfungen können nicht wiederholt werden",
      "1. Wiederholung spätestens im 2. Semester nach der Prüfung, die 2. im 4.; sonst 5,0",
      "Eine Wiederholung in den ersten 4 Wochen des nächsten Semesters zählt für die Fristen der Orientierungsprüfung und des Studiums noch zum Semester davor",
    ]);
  });

  it("marks the B.Ed.'s twelve working days as an estimate and counts its retakes from the first failure", () => {
    const groups = plainOf(examRuleGroups(of("bed-wiwi-po2015")));
    expect(groups[0]?.lines[0]).toMatchObject({ basis: "geschätzt" });
    expect(groups[0]?.lines[0]?.text).toContain("bis 12 Werktage vorher, mündliche bis 4 Werktage vorher");
    expect(groups[1]?.lines[1]?.text).toBe("Wiederholungen spätestens im 2. Semester nach dem ersten Fehlversuch, sonst 5,0");
    // No Überdenkung and no deadline for a Nachteilsausgleich in the Lehramt's general part.
    expect(groups.find((g) => g.title === "Einsicht und Überdenkung")?.lines).toHaveLength(1);
    expect(groups.at(-1)?.lines[0]?.text).toBe("Auf Antrag beim Prüfungsausschuss");
  });

  it("says one decimal place in the singular: the Lehramt's \"Schnitte mit 1 Nachkommastelle\" (it said \"1 Nachkommastellen\")", () => {
    const passing = plainOf(examRuleGroups(of("bed-wiwi-po2015"))).find((g) => g.title === "Bestehen");
    expect(passing?.lines[0]?.text).toBe("Bestanden bis 4,0; Schnitte mit 1 Nachkommastelle, abgeschnitten");
    expect(plainOf(examRuleGroups(of("ecoba-po2023"))).find((g) => g.title === "Bestehen")?.lines[0]?.text).toContain("Schnitte mit 2 Nachkommastellen");
  });
});
