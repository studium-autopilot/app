/**
 * The rules of the Englisches Seminar's programmes of 2021 and 2022 beside English and American Studies: B.A. Interdisciplinary
 * American Studies with and without the integrated year abroad (BRPO 2021), M.A. American Studies and M.A. English Linguistics
 * (MRPO 2021). The B.A.'s paragraphs as of 2022: the amendment of 2025 (AmtlBek 7/2025) inserted a new § 2 and moved every later
 * one up by one; in the M.A.s it only changed § 2. Each rule with its page of the Amtliche Bekanntmachungen (read 02.01.2027).
 */
import type { StudyRules } from "../types";
import { MRPO_GRADE, MRPO_UNI, NO_MRPO_ADDITIONAL, PHIL_ORDINANCES } from "./philSources";

const ordinance = (doc: string) => ({ doc, kind: "ordinance" as const, url: PHIL_ORDINANCES });
const BT_IAS = ordinance("BT B.A. Interdisciplinary American Studies 2022");
const BT_IAS_ABROAD = ordinance("BT B.A. Interdisciplinary American Studies mit Auslandsjahr 2022");
const BT_AMS = ordinance("BT M.A. American Studies 2021");
const BT_ELI = ordinance("BT M.A. English Linguistics 2021");
const BRPO = { ...MRPO_UNI, doc: "BRPO 2021" };
const MHB_IAS = {
  doc: "Modulhandbuch B.A. Interdisciplinary American Studies",
  kind: "handbook" as const,
  url: PHIL_ORDINANCES,
};

/** The two versions of the B.A. share every rule but the last study semester and the year abroad. */
const interdisciplinary = (own: {
  catalogId: string;
  bt: typeof BT_IAS;
  from: [ref: string, page: string];
  last: { studySemester: number; ref: string; page: string };
  admissionPage: string;
  grade: [ref: string, page: string];
  additionalPage: string;
  abroadApplication: StudyRules["abroadApplication"];
}): StudyRules => ({
  catalogId: own.catalogId,
  po: {
    name: "PO 2022",
    from: "WS 2022/23",
    until: null,
    sources: [{ ...own.bt, ref: own.from[0], page: own.from[1] }],
  },
  procedure: "brpo2021-uni",
  allExamsBy: {
    studySemester: own.last.studySemester,
    sources: [{ ...own.bt, ref: own.last.ref, page: own.last.page }],
  },
  trackChoice: null,
  thesis: {
    admission: {
      wording:
        "Die CP von IAS_BA_09; das Modulhandbuch nennt dazu IAS_BA_01 bis 08, 10 und 11. Die Arbeit wird auf Englisch geschrieben",
      ects: null,
      sources: [
        { ...own.bt, ref: "§ 9 Abs. 3, § 10", page: own.admissionPage },
        { ...MHB_IAS, ref: "1.4", page: "S. 5" },
      ],
    },
    allocation: null,
  },
  abroadApplication: own.abroadApplication,
  grade: {
    wording:
      "20 % Bachelorarbeit, 30 % Schnitt von IAS_BA_06 bis 09 nach CP, 20 % IAS_BA_14, 15 % Schnitt von IAS_BA_10 und 11, 10 % IAS_BA_13, 5 % IAS_BA_12; die Basismodule und die überfachlichen Kompetenzen zählen nicht",
    decimals: 2,
    cut: null,
    sources: [
      { ...own.bt, ref: own.grade[0], page: own.grade[1] },
      { ...BRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 86" },
    ],
  },
  additional: {
    maxEcts: 30,
    wording: "aus den Modulen des Studiengangs",
    sources: [
      { ...own.bt, ref: "§ 2 Abs. 3", page: own.additionalPage },
      { ...BRPO, ref: "§ 2 Abs. 5", page: "S. 70" },
    ],
  },
});

/** The two M.A.s' common rules: half the grade from the thesis module, no deadline and no additional CP in the Besonderer Teil. */
const master = (own: {
  catalogId: string;
  bt: typeof BT_AMS;
  from: [ref: string, page: string];
  admission: { wording: string; ref: string };
  grade: { wording: string; ref: string; page: string };
}): StudyRules => ({
  catalogId: own.catalogId,
  po: {
    name: "PO 2021",
    from: "WS 2021/22",
    until: null,
    sources: [{ ...own.bt, ref: own.from[0], page: own.from[1] }],
  },
  procedure: "mrpo2021-uni",
  allExamsBy: null,
  trackChoice: null,
  thesis: {
    admission: {
      wording: `${own.admission.wording}; die Arbeit wird auf Englisch geschrieben`,
      ects: null,
      sources: [{ ...own.bt, ref: own.admission.ref, page: own.bt === BT_AMS ? "S. 260" : "S. 266" }],
    },
    allocation: null,
  },
  abroadApplication: null,
  grade: {
    wording: own.grade.wording,
    decimals: 2,
    cut: null,
    sources: [{ ...own.bt, ref: own.grade.ref, page: own.grade.page }, MRPO_GRADE],
  },
  additional: NO_MRPO_ADDITIONAL,
});

export const AMERICAN_STUDIES_RULES: readonly StudyRules[] = [
  interdisciplinary({
    catalogId: "ba-interdisciplinary-american-studies-po2022",
    bt: BT_IAS,
    from: ["§ 13 S. 2", "S. 750"],
    // The ordinance prints this paragraph without a number.
    last: { studySemester: 12, ref: "Frist für den Studienabschluss", page: "S. 749" },
    admissionPage: "S. 749",
    grade: ["§ 12", "S. 750"],
    additionalPage: "S. 747",
    abroadApplication: null,
  }),
  interdisciplinary({
    catalogId: "ba-interdisciplinary-american-studies-with-integrated-year-abroad-po2022",
    bt: BT_IAS_ABROAD,
    from: ["§ 14 S. 2", "S. 755"],
    last: { studySemester: 16, ref: "§ 12", page: "S. 755" },
    admissionPage: "S. 754",
    grade: ["§ 13", "S. 755"],
    additionalPage: "S. 752",
    abroadApplication: {
      studySemester: 2,
      // The places close on 1 August, so July is the month to apply in.
      months: [7],
      wording:
        "Austauschplatz für das 5. und 6. Fachsemester bewerben, spätestens am 1. August, gut ein Jahr vor Beginn im Wintersemester. Für das Auslandsjahr kannst du dich bis zum Ende des 4. Fachsemesters entscheiden; auch Praktika zählen",
      sources: [{ ...MHB_IAS, ref: "1.5", page: "S. 5 f." }],
    },
  }),
  master({
    catalogId: "ma-american-studies-po2021",
    bt: BT_AMS,
    from: ["§ 16 S. 2", "S. 261"],
    admission: { wording: "AMS-MA 01 bis AMS-MA 05 erfolgreich erbracht", ref: "§ 10 Abs. 3, § 11" },
    grade: {
      wording: "50 % Abschlussmodul, 50 % Schnitt von AMS-MA 02 bis 05 nach CP; AMS-MA 01 zählt nicht",
      ref: "§ 15 S. 1",
      page: "S. 261",
    },
  }),
  master({
    catalogId: "ma-english-linguistics-po2021",
    bt: BT_ELI,
    from: ["§ 15 S. 2", "S. 267"],
    admission: { wording: "ELI-MA-01 bis ELI-MA-04 erfolgreich erbracht", ref: "§ 9 Abs. 3, § 10" },
    grade: {
      wording: "50 % Abschlussmodul, 50 % Schnitt von ELI-MA-01 bis -04 nach CP; ELI-MA-06 zählt nicht",
      ref: "§ 14 S. 1",
      page: "S. 266",
    },
  }),
];
