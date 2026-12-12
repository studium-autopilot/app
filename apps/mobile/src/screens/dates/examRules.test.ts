import { examProcedureOf, type ExamProcedure } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { illnessLine } from "./examRules";

const procedureOf = (catalogId: string) => examProcedureOf(catalogId) as ExamProcedure;
const plain = (text: string) => text.replace(/\u00a0/g, " ");

describe("illnessLine", () => {
  it("gives the certificate's days as the department counts them, on its basis, else the ordinance's word", () => {
    const ecoba = illnessLine(procedureOf("ecoba-po2023"));
    expect(plain(ecoba.text)).toBe("Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen");
    expect(ecoba.basis).toBe("laut FAQ der Studienfachberatung");
    const psychologie = illnessLine(procedureOf("bsc-psychologie-po2026"));
    expect(plain(psychologie.text)).toBe("Krank: sofort zurücktreten, Attest bis zum 3. Tag nach der Prüfung");
    expect(psychologie.text).toContain("3.\u00a0Tag");
    expect(psychologie.basis).toBe("laut Website des Fachbereichs");
    expect(psychologie.sources).toContain("§\u00a022 Abs.\u00a02 und 4 BRPO\u00a02021");
    expect(plain(illnessLine(procedureOf("msc-psychologie-po2024")).text)).toBe("Krank: sofort zurücktreten, Attest bis zum 3. Tag nach der Prüfung");
    expect(illnessLine(procedureOf("med-wirtschaftswissenschaft-po2018")).text).toBe("Krank: unverzüglich zurücktreten, mit ärztlichem Attest");
  });
});
