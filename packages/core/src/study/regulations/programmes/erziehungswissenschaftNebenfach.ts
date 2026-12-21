/**
 * The rules of the Nebenfach Erziehungswissenschaft over the whole study, next to its catalogs: a part under the KRPO 2021, from
 * WS 2026/27, and the version under its own general part of 2012 as amended from WS 2018/19, which students who began before
 * WS 2026/27 keep until 31.03.2030. Each rule with its paragraph and the page of the Amtliche Bekanntmachungen (read 13.12.2026);
 * what no source says is null, never another programme's value.
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT = { doc: "BT Nebenfach Erziehungswissenschaft 2026", kind: "ordinance" as const, url: `${AMTLBEK}2026/` };
const AT_2012 = {
  doc: "AT B.A.-Nebenfach Erziehungswissenschaft 2012",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2012/`,
};
const BT_2012 = {
  doc: "BT B.A.-Nebenfach Erziehungswissenschaft 2012",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2013/`,
};
const CHANGE_2018 = {
  doc: "B.A.-Nebenfach Erziehungswissenschaft 2012, Änderung 2018",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2018/`,
};

export const ERZIEHUNGSWISSENSCHAFT_NF_RULES: readonly StudyRules[] = [
  {
    catalogId: "nf-erziehungswissenschaft-po2026",
    po: { name: "PO 2026", from: "WS 2026/27", until: null, sources: [{ ...BT, ref: "§ 10 S. 2", page: "S. 140" }] },
    procedure: "krpo2021-uni",
    allExamsBy: {
      studySemester: 10,
      wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später",
      sources: [
        { ...BT, ref: "§ 8 S. 1", page: "S. 140" },
        { ...BT, ref: "§ 8 S. 2", page: "S. 140" },
      ],
    },
    trackChoice: {
      studySemester: 2,
      wording: "Profilbereich nach dem ersten Studiensemester wählen",
      sources: [{ ...BT, ref: "§ 3 Abs. 1 S. 2", page: "S. 139" }],
    },
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT, ref: "§ 9", page: "S. 140" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 10,
      wording: "nur aus den Modulen des Nebenfachs",
      sources: [
        { ...BT, ref: "§ 2 Abs. 3", page: "S. 138" },
        { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "nf-erziehungswissenschaft-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2030-03-31",
      sources: [
        { ...CHANGE_2018, ref: "Nr. 4 (AT § 32 Abs. 1 S. 2)", page: "S. 695 f." },
        { ...BT, ref: "§ 10 S. 3", page: "S. 140 f." },
      ],
    },
    procedure: "ew-nf2012",
    allExamsBy: {
      studySemester: 12,
      wording: "Nebenfachprüfung bis zum Ende des 6. Fachsemesters; der Prüfungsanspruch erlischt nach dem 12.",
      sources: [{ ...CHANGE_2018, ref: "Nr. 2 (AT § 12a)", page: "S. 695" }],
    },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet; Modul 1 ist unbenotet",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_2012, ref: "§ 10", page: "S. 255" },
        { ...AT_2012, ref: "§ 24 Abs. 2 S. 2, § 19 Abs. 3 S. 2", page: "S. 765, 762" },
      ],
    },
    additional: null,
  },
];
