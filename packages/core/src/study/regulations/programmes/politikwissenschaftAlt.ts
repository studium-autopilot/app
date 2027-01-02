/**
 * The rules of the Institut für Politikwissenschaft's older parts of a degree, which students who began before WS 2024/25 keep until
 * 30.09.2029: Hauptfach and Nebenfach of the B.A. PO 2019 and PO 2018 under the Institut's own general parts (AmtlBek 10/2019,
 * 9/2018), and the B.Ed. subject in the version of 2018 (BT II 20, AmtlBek 9/2018, amended 19/2020) under the AT B.Ed. 2015. Each
 * rule with its paragraph and the page of the Amtliche Bekanntmachungen (read 13. and 14.12.2026); what no source says is null,
 * never another programme's value.
 */
import { atBed } from "../lehramtSources";
import { ONCE_NEXT_SEMESTER, orientationRetake } from "../orientationRetake";
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const AT_BA = { doc: "AT B.A. Politikwissenschaft 2019", kind: "ordinance" as const, url: `${AMTLBEK}2019/` };
const BT_BA = { doc: "BT B.A. Politikwissenschaft 2019", kind: "ordinance" as const, url: `${AMTLBEK}2019/` };
const AT_BA_2018 = { doc: "AT B.A. Politikwissenschaft 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_BA_2018 = { doc: "BT B.A. Politikwissenschaft 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_HF_2024 = { doc: "BT Hauptfach Politikwissenschaft 2024", kind: "ordinance" as const, url: `${AMTLBEK}2024/` };
const BT_NF_2024 = { doc: "BT Nebenfach Politikwissenschaft 2024", kind: "ordinance" as const, url: `${AMTLBEK}2024/` };
const BT_BED = { doc: "BT II 20 B.Ed. Politikwissenschaft 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_BED_2020 = {
  doc: "BT II 20 B.Ed. Politikwissenschaft (Änderung 2020)",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2020/`,
};
const BT_BED_2024 = {
  doc: "BT II 20 B.Ed. Politikwissenschaft (Änderung 2024)",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2024/`,
};

const BA_FROM = { ...AT_BA, ref: "§ 37 S. 2", page: "S. 302" };
const BA_GRADE_RULE = { ...AT_BA, ref: "§ 29 Abs. 2 S. 2, § 22 Abs. 3 S. 2", page: "S. 298, 294" };
const BA_2018_FROM = { ...BT_BA_2018, ref: "§ 13 S. 2 bis 4", page: "S. 376" };
const BA_2018_GRADE_RULE = { ...AT_BA_2018, ref: "§ 29 Abs. 2 S. 2, § 22 Abs. 3 S. 2", page: "S. 365, 361" };

export const POLITIKWISSENSCHAFT_ALT_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-politikwissenschaft-po2019",
    po: {
      name: "PO 2019",
      from: "WS 2019/20",
      until: "2029-09-30",
      sources: [BA_FROM, { ...BT_HF_2024, ref: "§ 16 S. 3", page: "S. 91" }],
    },
    procedure: "pol-ba2019",
    orientationRetake: orientationRetake(["APOL-M1", "POL-M2", "POL-M3"], ONCE_NEXT_SEMESTER, [
      { ...AT_BA, ref: "§ 9 S. 2", page: "S. 288" },
      { ...AT_BA, ref: "§ 27 Abs. 1 S. 1", page: "S. 297" },
      { ...BT_BA, ref: "§ 8 Abs. 3", page: "S. 308" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Orientierungs- und Zwischenprüfung bestanden und die Lehrveranstaltungen des fünften Semesters erfolgreich besucht",
        ects: null,
        sources: [
          { ...AT_BA, ref: "§ 23", page: "S. 294" },
          { ...BT_BA, ref: "§ 10 Abs. 1", page: "S. 309" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 25 % Bachelorarbeit, 75 % Schnitt der übrigen benoteten Module nach CP gewichtet, ohne die Schlüsselqualifikationen",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_BA, ref: "§ 12 Abs. 1", page: "S. 309" }, BA_GRADE_RULE],
    },
    additional: null,
  },
  {
    catalogId: "nf-politikwissenschaft-po2019",
    po: {
      name: "PO 2019",
      from: "WS 2019/20",
      until: "2029-09-30",
      sources: [BA_FROM, { ...BT_NF_2024, ref: "§ 12 S. 3", page: "S. 97" }],
    },
    procedure: "pol-ba2019",
    orientationRetake: orientationRetake(["APOL-NF-M1", "POL-M2"], ONCE_NEXT_SEMESTER, [
      { ...AT_BA, ref: "§ 9 S. 2", page: "S. 288" },
      { ...AT_BA, ref: "§ 27 Abs. 1 S. 1", page: "S. 297" },
      { ...BT_BA, ref: "§ 8 Abs. 4", page: "S. 308" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_BA, ref: "§ 12 Abs. 2", page: "S. 309" }, BA_GRADE_RULE],
    },
    additional: null,
  },
  {
    catalogId: "bed-politikwissenschaft-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2029-09-30",
      sources: [
        { ...BT_BED, ref: "§ 9 S. 2", page: "S. 381" },
        { ...BT_BED_2024, ref: "Art. 3 S. 3", page: "S. 99" },
      ],
    },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Politikwissenschaft: die CP der Module M1 bis M8",
        ects: null,
        sources: [{ ...BT_BED, ref: "§ 6", page: "S. 380" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module M2 bis M7 nach CP gewichtet; M1, M8 und M9 zählen nicht",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED, ref: "§ 8", page: "S. 381" }, atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 36,
      wording: "nur die M.Ed.-Module PW1 bis PW4 vorab (Vorleistungen Masterstudium)",
      sources: [{ ...BT_BED_2020, ref: "Art. 1 (§ 3 Abs. 3 neu)", page: "S. 356" }],
    },
  },
  {
    catalogId: "hf-politikwissenschaft-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2029-09-30",
      sources: [BA_2018_FROM, { ...BT_HF_2024, ref: "§ 16 S. 3", page: "S. 91" }],
    },
    procedure: "pol-ba2018",
    orientationRetake: orientationRetake(["APOL-M1", "POL-M2", "POL-M3"], ONCE_NEXT_SEMESTER, [
      { ...AT_BA_2018, ref: "§ 9 S. 2", page: "S. 355" },
      { ...AT_BA_2018, ref: "§ 27 Abs. 1 S. 1", page: "S. 364" },
      { ...BT_BA_2018, ref: "§ 8 Abs. 3", page: "S. 375" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Zwischenprüfung bestanden und die Lehrveranstaltungen des fünften Semesters erfolgreich besucht",
        ects: null,
        sources: [
          { ...AT_BA_2018, ref: "§ 23", page: "S. 361" },
          { ...BT_BA_2018, ref: "§ 10 Abs. 1", page: "S. 376" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 25 % Bachelorarbeit, 75 % Schnitt der übrigen benoteten Module nach CP gewichtet, ohne die Schlüsselqualifikationen",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_BA_2018, ref: "§ 12 Abs. 1", page: "S. 376" }, BA_2018_GRADE_RULE],
    },
    additional: null,
  },
  {
    catalogId: "nf-politikwissenschaft-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2029-09-30",
      sources: [BA_2018_FROM, { ...BT_NF_2024, ref: "§ 12 S. 3", page: "S. 97" }],
    },
    procedure: "pol-ba2018",
    orientationRetake: orientationRetake(["APOL-NF-M1", "POL-M2", "POL-M3"], ONCE_NEXT_SEMESTER, [
      { ...AT_BA_2018, ref: "§ 9 S. 2", page: "S. 355" },
      { ...AT_BA_2018, ref: "§ 27 Abs. 1 S. 1", page: "S. 364" },
      { ...BT_BA_2018, ref: "§ 8 Abs. 4", page: "S. 375" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_BA_2018, ref: "§ 12 Abs. 2", page: "S. 376" }, BA_2018_GRADE_RULE],
    },
    additional: null,
  },
];
