/**
 * The rules of the M.Sc. Astro and Particle Physics over the whole study, from its Besondere Teile (PO 2025, and PO 2017 until
 * 30.09.2029; read 29.12.2026 and 01.01.2027), each with its paragraph and page. PO 2017 keeps an Allgemeiner Teil of its own
 * (`app-msc-at2017`), which sets no last study semester. Neither sets an Orientierungsprüfung.
 */
import type { RuleSource, StudyRules } from "../types";
import { MRPO } from "./mathnatSources";

const ordinance = (doc: string): RuleSource => ({
  doc,
  kind: "ordinance",
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/astro-particle-physics-msc/",
});
const BT_2017 = ordinance("BT Astro and Particle Physics M.Sc. 2017");
const AT_2017 = ordinance("AT Astro and Particle Physics M.Sc. 2017");
const BT_2025 = ordinance("BT Astro and Particle Physics M.Sc. 2025");

const GRADE =
  "67 % Abschlussmodul, 33 % Schnitt nach CP aus APP101, APP102 und 12 CP der benoteten Specialisation-Module, die du selbst bestimmst";

export const ASTRO_PARTICLE_PHYSICS_RULES: readonly StudyRules[] = [
  {
    catalogId: "msc-astro-and-particle-physics-po2025",
    po: {
      name: "PO 2025",
      from: "WS 2025/26",
      until: null,
      sources: [{ ...BT_2025, ref: "§ 14 S. 2", page: "S. 175" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: {
      studySemester: 8,
      wording: "später, wer die Fristüberschreitung nicht zu vertreten hat",
      sources: [{ ...BT_2025, ref: "§ 12 S. 1 und 2", page: "S. 175" }],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "APP101, APP102, APP103 und APP105 und drei Specialisation-Module mit zusammen mindestens 18 CP; die Arbeit soll während APP401 angemeldet werden",
        ects: 48,
        sources: [
          { ...BT_2025, ref: "§ 11", page: "S. 175" },
          { ...BT_2025, ref: "§ 10 Abs. 2 S. 1", page: "S. 174" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: GRADE,
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_2025, ref: "§ 13", page: "S. 175" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2, § 19 Abs. 3", page: "S. 131, 123" },
      ],
    },
    additional: {
      maxEcts: 30,
      wording: "nur aus den Modulen des Studiengangs",
      sources: [{ ...BT_2025, ref: "§ 3 Abs. 3", page: "S. 172" }],
    },
  },
  {
    catalogId: "msc-astro-and-particle-physics-po2017",
    po: {
      name: "PO 2017",
      from: "WS 2017/18",
      until: "2029-09-30",
      sources: [
        { ...BT_2017, ref: "§ 11 S. 2", page: "S. 167" },
        { ...BT_2025, ref: "§ 14 S. 3", page: "S. 175" },
      ],
    },
    procedure: "app-msc-at2017",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "APP101 bis APP104 und drei Specialisation-Module mit zusammen mindestens 18 CP",
        ects: 48,
        sources: [{ ...BT_2017, ref: "§ 8", page: "S. 166" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: GRADE,
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_2017, ref: "§ 10", page: "S. 166" },
        { ...AT_2017, ref: "§ 21 Abs. 2 S. 2, § 14 Abs. 3 S. 2", page: "S. 158, 154" },
      ],
    },
    additional: null,
  },
];
