/**
 * The rules of the Institut für Sportwissenschaft's B.Sc. over the whole study, next to its catalogs: one programme per Profil, as
 * each has its own admission, table of modules and thesis admission. The PO 2026 follows the BRPO 2021 and has no
 * Orientierungsprüfung, only a deadline for module 5 (BT § 13); the PO 2018, under its own general part, keeps the students who
 * started before WS 2026/27 until 31.03.2031. Coaching im Sport exists only since the PO 2026. `cut` is null for the PO 2026 as for
 * every Rahmenordnung programme (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import { atSport } from "../generalPartsSport";
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const BRPO = ordinance("BRPO 2021", 2021);
const BT_2026 = ordinance("BT B.Sc. Sportwissenschaft 2026", 2026);
const BT_2018 = ordinance("BT B.Sc. Sportwissenschaft 2018", 2018);
const MHB_2018 = {
  doc: "Modulhandbuch B.Sc. Sportwissenschaft 2018",
  kind: "handbook" as const,
  url: "https://uni-tuebingen.de/de/12867",
};
const GRADE = "Schnitt aller benoteten Module nach CP gewichtet; Praktikum und Schlüsselqualifikationen sind unbenotet";

const po2026 = (slug: string, admission: string): StudyRules => ({
  catalogId: `bsc-sportwissenschaft-${slug}-po2026`,
  po: {
    name: "PO 2026",
    from: "WS 2026/27",
    until: null,
    sources: [{ ...BT_2026, ref: "§ 17 S. 2", page: "S. 50" }],
  },
  procedure: "brpo2021-uni",
  allExamsBy: { studySemester: 12, sources: [{ ...BT_2026, ref: "§ 14", page: "S. 50" }] },
  trackChoice: null,
  thesis: {
    admission: {
      wording: `Bestanden: ${admission}`,
      ects: null,
      sources: [{ ...BT_2026, ref: "§ 12", page: "S. 49 f." }],
    },
    allocation: null,
  },
  abroadApplication: null,
  grade: {
    wording: GRADE,
    decimals: 2,
    cut: null,
    sources: [
      { ...BT_2026, ref: "§ 15", page: "S. 50" },
      { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
    ],
  },
  additional: {
    maxEcts: 30,
    wording: "nur Module des Studiengangs",
    sources: [
      { ...BT_2026, ref: "§ 3 Abs. 3", page: "S. 42" },
      { ...BRPO, ref: "§ 2 Abs. 5", page: "S. 70" },
    ],
  },
});

/** `modules`: what the handbook asks for, which is narrower than the ordinance's 30 CP; both are said, the ordinance's first. */
const po2018 = (slug: string, pool: string, modules: string, page: string): StudyRules => ({
  catalogId: `bsc-sportwissenschaft-${slug}-po2018`,
  po: {
    name: "PO 2018",
    from: "WS 2018/19",
    until: "2031-03-31",
    sources: [
      { ...BT_2018, ref: "§ 14 S. 2", page: "S. 639" },
      { ...BT_2026, ref: "§ 17 S. 3-5", page: "S. 50 f." },
    ],
  },
  procedure: "at-sport-bsc-2018",
  allExamsBy: { studySemester: 12, sources: [atSport("§ 10a", "S. 621")] },
  trackChoice: null,
  thesis: {
    admission: {
      wording: `Orientierungsprüfung bestanden und mindestens 30 CP aus den Modulen ${pool}; laut Modulhandbuch müssen ${modules} bestanden sein`,
      ects: null,
      sources: [
        { ...BT_2018, ref: "§ 11", page: "S. 639" },
        atSport("§ 17 Nr. 2", "S. 625"),
        { ...MHB_2018, ref: "Modul Bachelorarbeit", page },
      ],
    },
    allocation: null,
  },
  abroadApplication: null,
  grade: {
    wording: GRADE,
    decimals: 2,
    cut: true,
    sources: [{ ...BT_2018, ref: "§ 13", page: "S. 639" }, atSport("§ 23 Abs. 2, § 16 Abs. 3 S. 2", "S. 629, 624")],
  },
  additional: null,
});

export const SPORTWISSENSCHAFT_BACHELOR_RULES: readonly StudyRules[] = [
  po2026(
    "gesundheitsfoerderung",
    "Vertiefung im Bereich Gesundheitsförderung II (Modul 11_Ges 2) und Innere Medizin und medizinische Trainingstherapie (12_Med 2)",
  ),
  po2026(
    "sportmanagement",
    "Vertiefung im Bereich Sportmanagement II (Modul 11_SM 2) und Mathematische Methoden der Wirtschaftswissenschaft (S100)",
  ),
  po2026(
    "medien-und-kommunikation",
    "Vertiefung im Bereich Medien und Kommunikation II (Modul 11_MK 2) und Einführung in die Methoden der Medienforschung (12_MeWi 2)",
  ),
  po2026(
    "coaching-im-sport",
    "Vertiefung im Bereich Coaching im Sport I (Modul 11_Coa 1) und Naturwissenschaftliche Perspektiven auf Training und Wettkampf (12_Coa 1)",
  ),
  po2018("gesundheitsfoerderung", "6, 11_Ges 1, 11_Ges 2 und 12_Med 2", "die Module 6, 11_Ges 2 und 12_Med 2", "S. 25"),
  po2018("sportmanagement", "6, 11_SM 1, 11_SM 2 und S100", "die Module 6, 11_SM 2 und S100", "S. 29"),
  po2018(
    "medien-und-kommunikation",
    "6, 11_MK 1, 11_MK 2 und 12_MeWi 2",
    "die Module 6, 11_MK 2 und 12_MeWi 2",
    "S. 33",
  ),
];
