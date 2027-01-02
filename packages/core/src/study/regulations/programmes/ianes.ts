/**
 * The rules of the Institut für die Kulturen des Alten Orients' two subjects over the whole study, each as Hauptfach and Nebenfach:
 * Ägyptologie and Vorderasiatische Archäologie und Palästina-Archäologie, both with a Besonderer Teil of 2020 under the institute's
 * general part of 2012. Their Besondere Teile share the wording paragraph for paragraph; pages and numbers differ. Amtliche
 * Bekanntmachungen 2020 Nr. 16 (read 02.01.2027); what no source says is null. A Fachnote's `cut` is null: AT § 29 Abs. 2 S. 2
 * states the cut for the Bachelor-Note only (the catalogs' gap `gradeTruncation`).
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const AT = ordinance(
  "AT B.A. Ägyptologie, Altorientalische Philologie, Vorderasiatische und Palästina-Archäologie 2012",
  2012,
);
const AT_GRADE = [
  { ...AT, ref: "§ 29 Abs. 2", page: "S. 598" },
  { ...AT, ref: "§ 22 Abs. 3 S. 2", page: "S. 594" },
];

interface Subject {
  id: string;
  bt: ReturnType<typeof ordinance>;
  /** Of the admission (§ 10), the grade (§ 12) and the validity (§ 13). */
  page: string;
  thesis: string;
  grade: string;
}
const SUBJECTS: readonly Subject[] = [
  {
    id: "aegyptologie",
    bt: ordinance("BT B.A. Ägyptologie 2020", 2020),
    page: "S. 232",
    thesis: "Alle für das 5. Fachsemester vorgesehenen Module und 15 CP der überfachlichen Kompetenzen",
    grade:
      "Fachnote: 30 % Prüfungsmodul ÄGY-BA-11 (20 % Bachelorarbeit, 10 % mündliche Prüfung), 70 % Schnitt der übrigen benoteten Module nach CP, ohne Importmodul und überfachliche Kompetenzen",
  },
  {
    id: "vorderasiatische-archaeologie",
    bt: ordinance("BT B.A. Vorderasiatische Archäologie und Palästina-Archäologie 2020", 2020),
    page: "S. 238",
    thesis: "Alle für das 5. Fachsemester vorgesehenen Module und 15 CP der überfachlichen Kompetenzen",
    grade:
      "Fachnote: 20 % Bachelorarbeit (VAA-BA-13), 10 % mündliche Abschlussprüfung (VAA-BA-12), 70 % Schnitt der übrigen benoteten Module nach CP, ohne überfachliche Kompetenzen",
  },
];

const shared = ({ bt, page }: Subject) => ({
  po: { name: "PO 2020", from: "WS 2020/21" as const, until: null, sources: [{ ...bt, ref: "§ 13 S. 2", page }] },
  procedure: "ianes-ba2012",
  allExamsBy: null,
  trackChoice: null,
  abroadApplication: null,
  additional: null,
});

const major = (subject: Subject): StudyRules => ({
  ...shared(subject),
  catalogId: `hf-${subject.id}-po2020`,
  thesis: {
    admission: {
      wording: subject.thesis,
      ects: null,
      sources: [
        { ...subject.bt, ref: "§ 10 Abs. 1", page: subject.page },
        { ...AT, ref: "§ 23 Nr. 4", page: "S. 594" },
      ],
    },
    allocation: null,
  },
  grade: {
    wording: subject.grade,
    decimals: 2,
    cut: null,
    sources: [{ ...subject.bt, ref: "§ 12 Abs. 1", page: subject.page }, ...AT_GRADE],
  },
});

const minor = (subject: Subject): StudyRules => ({
  ...shared(subject),
  catalogId: `nf-${subject.id}-po2020`,
  thesis: null,
  grade: {
    wording: "Fachnote: Schnitt der benoteten Module nach CP",
    decimals: 2,
    cut: null,
    sources: [{ ...subject.bt, ref: "§ 12 Abs. 2", page: subject.page }, ...AT_GRADE],
  },
});

export const IANES_RULES: readonly StudyRules[] = [...SUBJECTS.map(major), ...SUBJECTS.map(minor)];
