/**
 * The rules of B.A. Anglistik/Amerikanistik as Hauptfach and Nebenfach under the Fachbereich Neuphilologie's general part of 2017,
 * for the students who started before WS 2022/23 and stay under it until 31.03.2028 (the PO 2022 renamed the subject English and
 * American Studies). The Besonderer Teil of 2012 as amended in 2016 (in force from WS 2016/17) and 2018; neither part sets a last
 * study semester for all exams or a number of Zusatzleistungen. A part's `grade` is its Fachnote; the frame (`neuphil2017`) makes
 * the Gesamtnote. Each rule with its paragraph and page of the Amtliche Bekanntmachungen (read 13.12.2026).
 */
import { orientationRetake } from "../orientationRetake";
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

const BT_2016 = {
  doc: "BT B.A. Anglistik/Amerikanistik, Änderung 2016",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2016/`,
};
const BT_2018 = {
  doc: "BT B.A. Anglistik/Amerikanistik, Änderung 2018",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2018/`,
};
const BT_2022_HF = {
  doc: "BT Hauptfach English and American Studies 2022",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2022/`,
};
const BT_2022_NF = {
  doc: "BT Nebenfach English and American Studies 2022",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2022/`,
};
const AT = { doc: "AT B.A. Neuphilologie 2017", kind: "ordinance" as const, url: `${AMTLBEK}2017/` };
/** AT § 9 S. 2 allows one retake and names no semester for it: § 27 Abs. 2 S. 1 does, within the Orientierungsprüfung's own deadline. */
const ONCE = { maxAttempts: 2, withinSemesters: [2] };
const AT_RETAKE = [
  { ...AT, ref: "§ 9 S. 2 und 3", page: "S. 181" },
  { ...AT, ref: "§ 27 Abs. 1 S. 1 und Abs. 2 S. 1", page: "S. 190 f." },
];

export const ANGLISTIK_AMERIKANISTIK_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-anglistik-amerikanistik-po2016",
    po: {
      name: "PO 2016",
      from: "WS 2016/17",
      until: "2028-03-31",
      sources: [
        { ...BT_2016, ref: "Art. 2 S. 2", page: "S. 10" },
        { ...BT_2022_HF, ref: "§ 15 S. 3", page: "S. 761" },
      ],
    },
    procedure: "at-neuphil-ba-2017",
    orientationRetake: orientationRetake(["EAS_BA_01", "AAK-EAS_BA_04"], ONCE, [
      ...AT_RETAKE,
      { ...BT_2018, ref: "Nr. 1 (§ 8 Abs. 2)", page: "S. 47" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Die bestandene Orientierungs- und Zwischenprüfung und EAS_BA_10 (Focus Module I)",
        ects: null,
        sources: [
          { ...BT_2016, ref: "Art. 1 Nr. 5 (§ 10)", page: "S. 10" },
          { ...AT, ref: "§ 23 Nr. 2 und 3", page: "S. 188" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 20 % Bachelor Thesis, 40 % Zwischenprüfung (EAS_BA_06 bis 09) und 40 % EAS_BA_10 bis 12, jeweils nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_2016, ref: "Art. 1 Nr. 6 (§ 12 Abs. 1)", page: "S. 10" },
        { ...AT, ref: "§ 29 Abs. 2", page: "S. 192" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "nf-anglistik-amerikanistik-po2016",
    po: {
      name: "PO 2016",
      from: "WS 2016/17",
      until: "2028-03-31",
      sources: [
        { ...BT_2016, ref: "Art. 2 S. 2", page: "S. 10" },
        { ...BT_2022_NF, ref: "§ 11 S. 3", page: "S. 766" },
      ],
    },
    procedure: "at-neuphil-ba-2017",
    orientationRetake: orientationRetake(["EAS_BA_01", "AAK-EAS_BA_04"], ONCE, [
      ...AT_RETAKE,
      { ...BT_2018, ref: "Nr. 1 (§ 8 Abs. 2)", page: "S. 47" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt von EAS_BA_06 bis 09 nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_2016, ref: "Art. 1 Nr. 6 (§ 12 Abs. 2)", page: "S. 10" },
        { ...AT, ref: "§ 29 Abs. 2", page: "S. 192" },
      ],
    },
    additional: null,
  },
];
