/**
 * The rules of the B.A. Medienwissenschaft as Hauptfach and Nebenfach over the whole study, next to its four part catalogs: PO 2026
 * under the KRPO 2021, and PO 2019 under the programme's own general part of 2019, which its students keep until 30.09.2033. Each
 * rule with its paragraph and the page of the Amtliche Bekanntmachungen (read 13.12.2026); what no source says is null, never
 * another programme's value. No ordinance sets a semester for all exams. Every Fachnote's `cut` is null: KRPO § 35 Abs. 3 S. 2
 * cites only § 19 Abs. 3 S. 2, and AT 2019 § 29 Abs. 2 S. 2 states the cut for the Bachelornote only (gap `gradeTruncation`).
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const HF_2026 = { doc: "BT Hauptfach Medienwissenschaft 2026", kind: "ordinance" as const, url: `${AMTLBEK}2026/` };
const NF_2026 = { doc: "BT Nebenfach Medienwissenschaft 2026", kind: "ordinance" as const, url: `${AMTLBEK}2026/` };
const BT_2019 = { doc: "BT B.A. Medienwissenschaft 2019", kind: "ordinance" as const, url: `${AMTLBEK}2019/` };
const AT_2019 = { doc: "AT B.A. Medienwissenschaft 2019", kind: "ordinance" as const, url: `${AMTLBEK}2019/` };
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const ZPA =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const MHB_2026 = { doc: "Modulhandbuch B.A. Medienwissenschaft 2026", kind: "modelPlan" as const, url: ZPA };
const MHB_2021 = { doc: "Modulhandbuch B.A. Medienwissenschaft 2021", kind: "modelPlan" as const, url: ZPA };

const KRPO_GRADE = { ...KRPO, ref: "§ 35 Abs. 3 S. 2, § 19 Abs. 3 S. 3", page: "S. 109, 101" };
const AT_2019_GRADE = [
  { ...AT_2019, ref: "§ 29 Abs. 2", page: "S. 20" },
  { ...AT_2019, ref: "§ 22 Abs. 3 S. 2", page: "S. 16" },
];
const PO_2019_UNTIL = (doc: typeof HF_2026, paragraph: string, page: string) => ({
  name: "PO 2019",
  from: "WS 2019/20" as const,
  until: "2033-09-30",
  sources: [
    { ...BT_2019, ref: "§ 13 S. 2", page: "S. 30" },
    { ...doc, ref: `${paragraph} S. 3`, page },
  ],
  changeBy: { date: "2027-03-31", to: "PO 2026", sources: [{ ...doc, ref: `${paragraph} S. 3-7`, page }] },
});

export const MEDIENWISSENSCHAFT_BACHELOR_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-medienwissenschaft-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...HF_2026, ref: "§ 15 S. 2", page: "S. 90" }],
    },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: {
      studySemester: 4,
      wording:
        "Profil I „Medienkultur und Ästhetik“ oder Profil II „Medien und öffentliche Kommunikation“: die Profilmodule beginnen im 4. Fachsemester",
      sources: [{ ...MHB_2026, ref: "2.2 Übersicht nach Studienverlauf (HF)", page: "S. 7 f." }],
    },
    thesis: {
      admission: {
        wording:
          "Module von mindestens 60 CP, darunter G1, G2, G3, F1, F2 und S1 I (Profil I) oder S1a II und S1b II (Profil II)",
        ects: 60,
        sources: [{ ...HF_2026, ref: "§ 11", page: "S. 89" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachgesamtnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach CP, ohne P1 und ÜbK",
      decimals: 2,
      cut: null,
      sources: [{ ...HF_2026, ref: "§ 13", page: "S. 89 f." }, KRPO_GRADE],
    },
    additional: {
      maxEcts: 9,
      wording: "Höchstens 9 zusätzliche CP aus den Modulen des Teilstudiengangs, nicht aus L1",
      sources: [
        { ...HF_2026, ref: "§ 3 Abs. 3", page: "S. 86" },
        { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "nf-medienwissenschaft-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...NF_2026, ref: "§ 10 S. 2", page: "S. 99" }],
    },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Schnitt aller benoteten Module nach CP",
      decimals: 2,
      cut: null,
      sources: [{ ...NF_2026, ref: "§ 9", page: "S. 99" }, KRPO_GRADE],
    },
    additional: {
      maxEcts: 9,
      wording: "Höchstens 9 zusätzliche CP aus den Modulen des Teilstudiengangs, nicht aus L1",
      sources: [
        { ...NF_2026, ref: "§ 3 Abs. 3", page: "S. 97" },
        { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "hf-medienwissenschaft-po2019",
    po: PO_2019_UNTIL(HF_2026, "§ 15", "S. 90"),
    procedure: "at-mew-ba-2019",
    allExamsBy: null,
    trackChoice: {
      studySemester: 4,
      wording:
        "Profil I „Medienkultur und Ästhetik“ oder Profil II „Medien und öffentliche Kommunikation“: die Profilmodule beginnen im 4. Fachsemester",
      sources: [{ ...MHB_2021, ref: "2.2 Übersicht nach Studienverlauf (HF)", page: "S. 7 f." }],
    },
    thesis: {
      admission: {
        wording:
          "Mindestens 60 ECTS-Punkte, darunter G1, G2, G3, F1, F2 und S1 I (Profil I) oder S1a II (Profil II); Orientierungs- und Zwischenprüfung bestanden",
        ects: 60,
        sources: [
          { ...BT_2019, ref: "§ 10", page: "S. 30" },
          { ...AT_2019, ref: "§ 23", page: "S. 16" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 20 % Modul Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach ECTS, ohne überfachliche Kompetenzen",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_2019, ref: "§ 12 Abs. 1", page: "S. 30" }, ...AT_2019_GRADE],
    },
    additional: null,
  },
  {
    catalogId: "nf-medienwissenschaft-po2019",
    po: PO_2019_UNTIL(NF_2026, "§ 10", "S. 99"),
    procedure: "at-mew-ba-2019",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Prüfungsleistungen nach ECTS",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_2019, ref: "§ 12 Abs. 2", page: "S. 30" }, ...AT_2019_GRADE],
    },
    additional: null,
  },
];
