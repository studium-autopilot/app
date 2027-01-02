/**
 * The rules of the M.Sc. Kognitionswissenschaft over the whole study, from its Besondere Teile (PO 2022 with the amendment of 2023,
 * which the department also calls PO 2023, and PO 2018; read 29.12.2026 and 01.01.2027), each with its paragraph and page. PO 2018
 * has an Allgemeiner Teil of its own (`kognitionswissenschaft-msc-at2012`) and no last study semester; its end was moved from
 * 30.09.2026 to 31.03.2028, which only the department's FAQ says. The track is the Bachelor held, set at admission.
 */
import type { RuleSource, StudyRules } from "../types";

const ordinance = (doc: string): RuleSource => ({
  doc,
  kind: "ordinance",
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/kognitionswissenschaft-msc/",
});
const AT_2012 = ordinance("AT Kognitionswissenschaft M.Sc. 2012");
const BT_2018 = ordinance("BT M.Sc. Kognitionswissenschaft 2018");
const BT_2022 = ordinance("BT M.Sc. Kognitionswissenschaft 2022");
const FAQ: RuleSource = {
  doc: "FAQ Kognitionswissenschaft",
  ref: "Maximale Studiendauer",
  kind: "website",
  url: "https://uni-tuebingen.de/de/79193",
};

export const KOGNITIONSWISSENSCHAFT_MASTER_RULES: readonly StudyRules[] = [
  {
    catalogId: "msc-kognitionswissenschaft-po2022",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: null,
      sources: [{ ...BT_2022, ref: "§ 14 S. 2", page: "S. 271" }],
    },
    procedure: "mrpo2021-informatik",
    allExamsBy: {
      studySemester: 8,
      wording: "später, wer die Fristüberschreitung nicht zu vertreten hat",
      sources: [{ ...BT_2022, ref: "§ 12 S. 1 und 2", page: "S. 270" }],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Module der Modultabelle im Umfang von zusammen mindestens 45 CP",
        ects: 45,
        sources: [{ ...BT_2022, ref: "§ 11", page: "S. 270" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Durchschnitt der nach CP gewichteten Noten aller benoteten Module",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_2022, ref: "§ 13", page: "S. 271" }],
    },
    additional: {
      maxEcts: 30,
      wording: "nur aus den in § 5 Abs. 1 genannten Modulen des Studiengangs",
      sources: [{ ...BT_2022, ref: "§ 3 Abs. 3", page: "S. 262" }],
    },
  },
  {
    catalogId: "msc-kognitionswissenschaft-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2028-03-31",
      sources: [{ ...BT_2018, ref: "§ 11 S. 2", page: "S. 584" }, FAQ],
    },
    procedure: "kognitionswissenschaft-msc-at2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Regelmäßige und erfolgreiche Teilnahme an den Lehrveranstaltungen, die für das 1. bis 3. Studiensemester vorgesehen sind",
        ects: null,
        sources: [{ ...BT_2018, ref: "§ 8", page: "S. 583" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Durchschnitt der nach CP gewichteten Noten aller benoteten Module",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_2018, ref: "§ 10", page: "S. 584" },
        { ...AT_2012, ref: "§ 21 Abs. 2 S. 2, § 14 Abs. 3 S. 2", page: "S. 782, 778" },
      ],
    },
    additional: null,
  },
];
