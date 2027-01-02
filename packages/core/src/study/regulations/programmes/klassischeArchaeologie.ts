/**
 * The rules of Klassische Archäologie over the whole study: the B.A. as Hauptfach and Nebenfach in the versions of 2012 and 2021
 * under the Fachbereich Altertums- und Kunstwissenschaften's general part of 2012, and the M.A. of 2021 under the MRPO 2021. Each
 * rule with its paragraph and the page of the Amtliche Bekanntmachungen (read 02.01.2027); what no source says is null. The version
 * of 2012 has no last day: who began before WS 2021/22 finishes under it, unless they asked to change by 31.03.2022. A Fachnote's
 * `cut` is null as for Kunstgeschichte: AT § 29 Abs. 2 S. 2 states the cut for the Bachelor-Note only.
 */
import { akuOrientationRetake } from "../generalPartsAltertum";
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL } from "./philSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const BT = ordinance("BT B.A. Klassische Archäologie 2012", 2012);
const BT_2021 = ordinance("BT B.A. Klassische Archäologie, Erste Änderungssatzung 2021", 2021);
const BT_MA = ordinance("BT M.A. Klassische Archäologie 2021", 2021);
const AT = ordinance("AT B.A. Altertums- und Kunstwissenschaften 2012", 2012);
const AT_GRADE = [
  { ...AT, ref: "§ 29 Abs. 2", page: "S. 1003" },
  { ...AT, ref: "§ 22 Abs. 3 S. 2", page: "S. 999" },
];

interface Version {
  po: StudyRules["po"];
  year: 2012 | 2021;
  admission: string;
  admissionSource: { doc: string; kind: "ordinance"; url: string; ref: string; page: string };
}
const VERSIONS: readonly Version[] = [
  {
    year: 2021,
    po: {
      name: "PO 2021",
      from: "WS 2021/22",
      until: null,
      sources: [{ ...BT_2021, ref: "Art. 2 S. 2", page: "S. 215" }],
    },
    admission:
      "Orientierungsprüfung bestanden, regelmäßige Teilnahme an den Lehrveranstaltungen des 5. Fachsemesters, Lateinkenntnisse, 15 CP überfachliche berufsfeldorientierte Kompetenzen",
    admissionSource: { ...BT_2021, ref: "§ 10 Abs. 1", page: "S. 214" },
  },
  {
    year: 2012,
    po: {
      name: "PO 2012",
      from: "WS 2012/13",
      until: null,
      sources: [
        { ...BT, ref: "§ 13 S. 2", page: "S. 1043" },
        { ...BT_2021, ref: "Art. 2 S. 3 und 4", page: "S. 215" },
      ],
    },
    admission:
      "Orientierungs- und Zwischenprüfung bestanden, regelmäßige Teilnahme an den Lehrveranstaltungen des 5. Fachsemesters, Latinum, 15 CP überfachliche berufsfeldorientierte Kompetenzen",
    admissionSource: { ...BT, ref: "§ 10 Abs. 1", page: "S. 1042" },
  },
];

const major = ({ year, po, admission, admissionSource }: Version): StudyRules => ({
  catalogId: `hf-klassische-archaeologie-po${year}`,
  po,
  procedure: "aku-ba2012",
  orientationRetake: akuOrientationRetake(["KLA-BA-01", "KLA-BA-02", "KLA-BA-03"], {
    ...BT,
    ref: "§ 8 Abs. 3",
    page: "S. 1041",
  }),
  allExamsBy: null,
  trackChoice: null,
  thesis: {
    admission: {
      wording: admission,
      ects: null,
      sources: [admissionSource, { ...AT, ref: "§ 23 Nr. 2 bis 4", page: "S. 999" }],
    },
    allocation: null,
  },
  abroadApplication: null,
  grade: {
    wording:
      "Fachnote: 25 % Prüfungsmodul KLA-BA-10 (Bachelorarbeit und mündliche Prüfung), 75 % Schnitt der übrigen Module nach CP, ohne die Zusatzqualifikationen",
    decimals: 2,
    cut: null,
    sources: [{ ...BT, ref: "§ 12 Abs. 1", page: "S. 1042" }, ...AT_GRADE],
  },
  additional: null,
});

const minor = ({ year, po }: Version): StudyRules => ({
  catalogId: `nf-klassische-archaeologie-po${year}`,
  po,
  procedure: "aku-ba2012",
  orientationRetake: akuOrientationRetake(["KLA-BA-01", "KLA-BA-03"], { ...BT, ref: "§ 8 Abs. 4", page: "S. 1041" }),
  allExamsBy: null,
  trackChoice: null,
  thesis: null,
  abroadApplication: null,
  grade: {
    wording: "Fachnote: Schnitt der benoteten Prüfungsleistungen nach CP",
    decimals: 2,
    cut: null,
    sources: [{ ...BT, ref: "§ 12 Abs. 2", page: "S. 1043" }, ...AT_GRADE],
  },
  additional: null,
});

export const KLASSISCHE_ARCHAEOLOGIE_RULES: readonly StudyRules[] = [
  ...VERSIONS.map(major),
  ...VERSIONS.map(minor),
  {
    catalogId: "ma-klassische-archaeologie-po2021",
    po: { name: "PO 2021", from: "SS 2021", until: null, sources: [{ ...BT_MA, ref: "§ 15 S. 2", page: "S. 222" }] },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: {
      studySemester: 1,
      wording: "Eine Profillinie ist freiwillig; ihre Module beginnen im 1. Fachsemester",
      sources: [
        { ...BT_MA, ref: "§ 3 Abs. 1 S. 4", page: "S. 217" },
        { ...BT_MA, ref: "§ 5, Tabellen A bis C", page: "S. 217 ff." },
      ],
    },
    thesis: {
      admission: {
        wording:
          "84 CP: alle Module außer dem Kolloquium (KLA-MA-22) und dem Prüfungsmodul (KLA-MA-23); dazu Altgriechischkenntnisse",
        ects: 84,
        sources: [{ ...BT_MA, ref: "§ 9", page: "S. 221" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "25 % Prüfungsmodul (Masterarbeit und mündliche Prüfung), 75 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 1,
      cut: true,
      sources: [
        { ...BT_MA, ref: "§ 13 Abs. 2", page: "S. 222" },
        { ...BT_MA, ref: "§ 13 Abs. 1 S. 2", page: "S. 222" },
      ],
    },
    additional: {
      maxEcts: 0,
      wording: "Zusätzliche CP nur, wo der Besondere Teil sie zulässt; dieser sieht keine vor",
      sources: [MRPO_ADDITIONAL],
    },
  },
];
