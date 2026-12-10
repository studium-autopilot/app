import { describe, expect, it } from "vitest";
import { ruleBasis, sourceList, tie } from "./rules";

const NB = String.fromCharCode(160);
const plain = (text: string) => text.split(NB).join(" ");

describe("rule words", () => {
  it("keeps a citation's parts on one line: paragraph, page, year, a number with its unit", () => {
    expect(tie("§ 22 Abs. 1 BRPO 2021, S. 79 f.")).toBe(`§${NB}22 Abs.${NB}1 BRPO${NB}2021, S.${NB}79 f.`);
    expect(tie("Attest innerhalb von 3 Werktagen")).toBe(`Attest innerhalb von 3${NB}Werktagen`);
    expect(tie("spätestens im 2. Semester nach der Prüfung")).toBe(`spätestens im 2.${NB}Semester nach der Prüfung`);
    expect(tie("bis 01.10.2027")).toBe("bis 01.10.2027");
  });

  it("names the ordinance by paragraph, any other source by its document, and an unconfirmed value 'geschätzt'", () => {
    const ordinance = { doc: "BRPO 2021", ref: "§ 22 Abs. 1", page: "S. 79 f.", kind: "ordinance" as const };
    const faq = { doc: "FAQ der Studienfachberatung", ref: "Prüfungen", kind: "office" as const };
    expect(plain(ruleBasis({ sources: [faq, ordinance] }) ?? "")).toBe("laut § 22 Abs. 1 BRPO 2021");
    expect(ruleBasis({ sources: [faq] })).toBe("laut FAQ der Studienfachberatung");
    expect(ruleBasis({ sources: [ordinance], unconfirmed: true })).toBe("geschätzt");
    expect(plain(sourceList({ sources: [ordinance, faq], unconfirmed: true }))).toBe("§ 22 Abs. 1 BRPO 2021, S. 79 f. · FAQ der Studienfachberatung (Prüfungen) · nicht bestätigt");
  });
});
