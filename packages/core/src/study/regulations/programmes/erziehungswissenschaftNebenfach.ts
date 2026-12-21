/**
 * The rules of the Nebenfach Erziehungswissenschaft over the whole study, next to its catalog: a part under the KRPO 2021, from
 * WS 2026/27. Each rule with its paragraph and the page of the Amtliche Bekanntmachungen (read 13.12.2026); what no source says is
 * null, never another programme's value.
 */
import type { StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT = { doc: "BT Nebenfach Erziehungswissenschaft 2026", kind: "ordinance" as const, url: `${AMTLBEK}2026/` };

export const ERZIEHUNGSWISSENSCHAFT_NF_RULES: readonly StudyRules[] = [
  {
    catalogId: "nf-erziehungswissenschaft-po2026",
    po: { name: "PO 2026", from: "WS 2026/27", until: null, sources: [{ ...BT, ref: "§ 10 S. 2", page: "S. 140" }] },
    procedure: "krpo2021-uni",
    allExamsBy: {
      studySemester: 10,
      wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später",
      sources: [{ ...BT, ref: "§ 8 S. 1", page: "S. 140" }, { ...BT, ref: "§ 8 S. 2", page: "S. 140" }],
    },
    trackChoice: { studySemester: 2, wording: "Profilbereich nach dem ersten Studiensemester wählen", sources: [{ ...BT, ref: "§ 3 Abs. 1 S. 2", page: "S. 139" }] },
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 9", page: "S. 140" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }],
    },
    additional: {
      maxEcts: 10,
      wording: "nur aus den Modulen des Nebenfachs",
      sources: [{ ...BT, ref: "§ 2 Abs. 3", page: "S. 138" }, { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" }],
    },
  },
];
