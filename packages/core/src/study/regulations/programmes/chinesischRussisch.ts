/**
 * The rules of the Lehramt subjects Chinesisch (Sinologie) and Russisch (Slavistik) over the whole study, next to their part catalogs:
 * the Besondere Teile II 3 and II 21 of the B.Ed. and the M.Ed., under the general part of each degree. Read 02.01.2027.
 */
import { AT_BED, atBed, atMed } from "../lehramtSources";
import type { RuleSource, StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
type Ref = [ref: string, page: string];

interface Part {
  degree: "B.Ed." | "M.Ed.";
  name: "Chinesisch" | "Russisch";
  /** The year the Besonderer Teil was published in, and the one of the amendment its PO's start comes from. */
  year: number;
  amended?: number;
  catalogId: string;
  po: Omit<StudyRules["po"], "sources">;
  start: Ref;
  admission: Ref;
  admissionWording: string;
  grade: Ref;
  gradeWording?: string;
  /** The B.Ed.'s Vorleistungen Masterstudium (amended 2020). */
  inAdvance?: { wording: string; at: Ref };
}

function rulesOf(part: Part): StudyRules {
  const source =
    (year: number, suffix = "") =>
    ([ref, page]: Ref): RuleSource => ({
      doc: `BT ${part.degree} ${part.name} ${suffix || year}`,
      ref,
      page,
      kind: "ordinance",
      url: `${AMTLBEK}${year}/`,
    });
  const bt = source(part.year);
  const amendment = (year: number) => source(year, `${part.year}, Änderung ${year}`);
  const bed = part.degree === "B.Ed.";
  return {
    catalogId: part.catalogId,
    po: { ...part.po, sources: [(part.amended ? amendment(part.amended) : bt)(part.start)] },
    procedure: bed ? "bed2015" : "med2018",
    allExamsBy: bed
      ? { studySemester: 12, sources: [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")] }
      : { studySemester: 8, sources: [atMed("§ 8a S. 1"), atMed("§ 8a S. 2")] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: `Bei einer Arbeit in ${part.name}: ${part.admissionWording}`,
        ects: null,
        sources: bed
          ? [bt(part.admission), atBed("§ 15 Nr. 3")]
          : [bt(part.admission), atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        part.gradeWording ??
        `Fachnote: Schnitt der benoteten Module des Fachs nach ECTS gewichtet, ohne die ${bed ? "Abschlussarbeit" : "Masterarbeit"}`,
      decimals: 1,
      cut: true,
      sources: [
        bt(part.grade),
        ...(bed
          ? [atBed("§ 14 Abs. 2"), atBed("§ 14 Abs. 3 S. 2")]
          : [atMed("§ 14 Abs. 2"), atMed("§ 14 Abs. 3 S. 2")]),
      ],
    },
    additional: part.inAdvance
      ? {
          maxEcts: 22,
          wording: part.inAdvance.wording,
          sources: [amendment(2020)(part.inAdvance.at), { ...AT_BED, ref: "§ 3c" }],
        }
      : { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] },
  };
}

const INTERNSHIP = "dazu das bestandene Schulpraxissemester";

export const CHINESISCH_RUSSISCH_RULES: readonly StudyRules[] = [
  rulesOf({
    degree: "B.Ed.",
    name: "Chinesisch",
    year: 2016,
    amended: 2019,
    catalogId: "bed-chinesisch-po2020",
    po: { name: "PO 2020", from: "SS 2020", until: null },
    start: ["Art. 2 S. 2", "S. 473"],
    admission: ["§ 6", "S. 45"],
    admissionWording: "alle Module, die bis zum 4. Semester vorgesehen sind",
    grade: ["§ 8", "S. 46"],
    inAdvance: {
      wording: "nur Module des M.Ed. vorab: SIN-ME-2, SIN-ME-3, SIN-ME-4",
      at: ["§ 3 Abs. 3", "S. 325"],
    },
  }),
  rulesOf({
    degree: "M.Ed.",
    name: "Chinesisch",
    year: 2018,
    amended: 2019,
    catalogId: "med-chinesisch-po2020",
    po: { name: "PO 2020", from: "SS 2020", until: null },
    start: ["Art. 2 S. 2", "S. 481"],
    admission: ["§ 6", "S. 842"],
    admissionWording: `alle Module, die bis zum 3. Semester vorgesehen sind, ${INTERNSHIP}`,
    grade: ["§ 8", "S. 842"],
  }),
  rulesOf({
    degree: "B.Ed.",
    name: "Russisch",
    year: 2015,
    catalogId: "bed-russisch-po2015",
    po: { name: "PO 2015", from: "WS 2015/16", until: null },
    start: ["§ 9 S. 2", "S. 583"],
    admission: ["§ 6", "S. 583"],
    admissionWording: "RU_Be_09 (Sprachwissenschaft) oder RU_Be_10 (Literaturwissenschaft), je nach Thema",
    grade: ["§ 8", "S. 583"],
    gradeWording:
      "Fachnote: Schnitt der benoteten Module des Fachs nach ECTS gewichtet, ohne RU_Be_01, RU_Be_02, RU_Be_03 und ohne die Abschlussarbeit",
    inAdvance: {
      wording: "nur Module des M.Ed. vorab: RU-Me-1 oder RU-Me-2, RU-Me-4 oder RU-Me-5, RU-Me-6",
      at: ["§ 3 Abs. 4 S. 2 und 3", "S. 358"],
    },
  }),
  rulesOf({
    degree: "M.Ed.",
    name: "Russisch",
    year: 2018,
    catalogId: "med-russisch-po2018",
    po: { name: "PO 2018", from: "WS 2018/19", until: null },
    start: ["§ 9 S. 2", "S. 939"],
    admission: ["§ 6", "S. 938"],
    admissionWording: `alle Module, die bis zum 3. Semester vorgesehen sind, ${INTERNSHIP}`,
    grade: ["§ 8", "S. 938"],
  }),
];
