/**
 * The rules of the Romanisches Seminar's Lehramt subjects Französisch, Italienisch and Spanisch over the whole study, next to their part
 * catalogs: B.Ed. under the Besondere Teile of 2015 (until 31.03.2028) and 2022, M.Ed. under that of 2022, each under the general
 * part of its degree. The three languages have the same rules on their own pages. Read 13.12.2026 (Italienisch 29.12.2026) in the cumulated
 * ordinances of 05.08.2026; each value with its paragraph and page.
 */
import { AT_BED, atBed, atMed } from "../lehramtSources";
import type { RuleSource, StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ZPA =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const TUESE =
  "https://uni-tuebingen.de/einrichtungen/zentrale-einrichtungen/tuebingen-school-of-education-tuese/studium/informationen-fuer-lehramtsstudierende/pruefungsordnungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });

const BED_EXAMS = { studySemester: 12, sources: [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")] };
const MED_EXAMS = { studySemester: 8, sources: [atMed("§ 8a S. 1"), atMed("§ 8a S. 2")] };
const MED_ADDITIONAL = { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] };

/** Where each language's Besondere Teile stand: the publication and the pages of the paragraphs cited. */
interface Pages {
  code: "FRA" | "ITA" | "SPA";
  name: string;
  slug: string;
  /** The subject's entry in the cumulated B.Ed. ordinance's table of contents, which marks the 2015 part "auslaufend". */
  toc: { entry: string; page: string };
  bed2015: { p6: string; p8: string; pVL: string };
  bed2022: { p3: string; p6: string; p8: string; p9: string };
  med2022: { p6: string; p8: string; p9: string };
}

const PAGES: readonly Pages[] = [
  {
    code: "FRA",
    name: "Französisch",
    slug: "franzoesisch",
    toc: { entry: "II 7 Französisch (auslaufend)", page: "S. 113" },
    bed2015: { p6: "S. 519", p8: "AmtlBek 23/2016, S. 680", pVL: "AmtlBek 19/2020, S. 332" },
    bed2022: { p3: "S. 284", p6: "S. 285", p8: "S. 286", p9: "S. 286" },
    med2022: { p6: "S. 170", p8: "S. 170", p9: "S. 170 f." },
  },
  {
    code: "ITA",
    name: "Italienisch",
    slug: "italienisch",
    toc: { entry: "II 13 Italienisch (auslaufend)", page: "S. 182" },
    bed2015: { p6: "S. 549", p8: "AmtlBek 23/2016, S. 686", pVL: "AmtlBek 19/2020, S. 342" },
    bed2022: { p3: "S. 289", p6: "S. 290", p8: "S. 291", p9: "S. 291" },
    med2022: { p6: "S. 176", p8: "S. 176", p9: "S. 176" },
  },
  {
    code: "SPA",
    name: "Spanisch",
    slug: "spanisch",
    toc: { entry: "II 22 Spanisch (auslaufend)", page: "S. 263" },
    bed2015: { p6: "S. 587", p8: "AmtlBek 23/2016, S. 688", pVL: "AmtlBek 19/2020, S. 360" },
    bed2022: { p3: "S. 294", p6: "S. 295", p8: "S. 296", p9: "S. 296" },
    med2022: { p6: "S. 182", p8: "S. 182", p9: "S. 182 f." },
  },
];

function rulesOf(lang: Pages): StudyRules[] {
  const bt2015 = ordinance(`BT B.Ed. ${lang.name} 2015`, 2015);
  // The amendments of 2016 (§ 8, the Fachnote) and 2020 (§ 3 Abs. 4, Vorleistungen Masterstudium), by their publication.
  const bt2015Amended = (page: string): RuleSource => ({
    doc: `BT B.Ed. ${lang.name} 2015 (Änderung)`,
    page,
    kind: "ordinance",
    url: AMTLBEK,
  });
  const bt2022 = ordinance(`BT B.Ed. ${lang.name} 2022`, 2022);
  const btMed = ordinance(`BT M.Ed. ${lang.name} 2022`, 2022);
  const c = (part: string) => `${lang.code}_${part}`;
  const office: RuleSource = {
    doc: "Zentrales Prüfungsamt, Prüfungsordnungen und Modulhandbücher (aktuell)",
    kind: "office",
    url: ZPA,
  };
  // Still published, marked as running out rather than gone: students who began before WS 2022/23 study under it.
  const cumulated: RuleSource = {
    doc: "Studien- und Prüfungsordnung B.Ed. Lehramt Gymnasium, kumulierte Fassung (Stand 05.08.2026)",
    ref: `Inhaltsverzeichnis, „${lang.toc.entry}“`,
    page: lang.toc.page,
    kind: "office",
    url: TUESE,
  };
  return [
    {
      catalogId: `bed-${lang.slug}-po2015`,
      po: {
        name: "PO 2015",
        from: "WS 2015/16",
        until: "2028-03-31",
        sources: [{ ...bt2022, ref: "§ 9 S. 3-5", page: lang.bed2022.p9 }, cumulated, office],
      },
      procedure: "bed2015",
      allExamsBy: BED_EXAMS,
      trackChoice: null,
      thesis: {
        admission: {
          wording: `Bei einer Arbeit in ${lang.name}: alle Module, die bis zum 4. Semester vorgesehen sind`,
          ects: null,
          sources: [{ ...bt2015, ref: "§ 6", page: lang.bed2015.p6 }, atBed("§ 15 Nr. 3")],
        },
        allocation: null,
      },
      abroadApplication: null,
      grade: {
        wording: `Fachnote: nach ECTS gewichtet ohne ${c("BE_LKW I")}, ${c("BE_SW I")}, ${c("BE_SP I")}; ${c("BE_LKW IIIa/b")}, ${c("BE_SW IIIa/b")} und ${c("BE_FD")} doppelt, ${c("BE_SP III")} einfach; ohne die Abschlussarbeit`,
        decimals: 1,
        cut: true,
        sources: [
          { ...bt2015, ref: "§ 8", page: lang.bed2015.p6 },
          { ...bt2015Amended(lang.bed2015.p8), ref: "§ 8 S. 2-4 (neu)" },
          atBed("§ 14 Abs. 2"),
          atBed("§ 14 Abs. 3 S. 2"),
        ],
      },
      additional: {
        maxEcts: 16,
        wording: `nur Module des M.Ed. vorab: ${c("MED_LKW I")}, ${c("MED_SW I")}`,
        sources: [
          { ...bt2015Amended(lang.bed2015.pVL), ref: "§ 3 Abs. 4 (neu)" },
          { ...AT_BED, ref: "§ 3c" },
        ],
      },
    },
    {
      catalogId: `bed-${lang.slug}-po2022`,
      po: {
        name: "PO 2022",
        from: "WS 2022/23",
        until: null,
        sources: [{ ...bt2022, ref: "§ 9 S. 2", page: lang.bed2022.p9 }],
      },
      procedure: "bed2015",
      allExamsBy: BED_EXAMS,
      trackChoice: null,
      thesis: {
        admission: {
          wording: `Bei einer Arbeit in ${lang.name}: ${["L I", "L II", "S I", "S II", "P I", "P II", "FD"].map((m) => c(`BE_${m}`)).join(", ")}`,
          ects: null,
          sources: [{ ...bt2022, ref: "§ 6", page: lang.bed2022.p6 }, atBed("§ 15 Nr. 3")],
        },
        allocation: null,
      },
      abroadApplication: null,
      grade: {
        wording: "Fachnote: Schnitt der benoteten Module des Fachs nach ECTS gewichtet, ohne die Abschlussarbeit",
        decimals: 1,
        cut: true,
        sources: [{ ...bt2022, ref: "§ 8", page: lang.bed2022.p8 }, atBed("§ 14 Abs. 2"), atBed("§ 14 Abs. 3 S. 2")],
      },
      additional: {
        maxEcts: 6,
        wording: `nur ein Modul des M.Ed. vorab: ${c("MED_LK")} oder ${c("MED_SK")}`,
        sources: [
          { ...bt2022, ref: "§ 3 Abs. 4", page: lang.bed2022.p3 },
          { ...AT_BED, ref: "§ 3c" },
        ],
      },
    },
    {
      catalogId: `med-${lang.slug}-po2022`,
      po: {
        name: "PO 2022",
        from: "WS 2022/23",
        until: null,
        sources: [{ ...btMed, ref: "§ 9 S. 2", page: lang.med2022.p9 }],
      },
      procedure: "med2018",
      allExamsBy: MED_EXAMS,
      trackChoice: null,
      thesis: {
        admission: {
          wording: `Bei einer Arbeit in ${lang.name}: ${c("MED_FD")} und ${c("MED_L")} oder ${c("MED_S")}, dazu das bestandene Schulpraxissemester`,
          ects: null,
          sources: [{ ...btMed, ref: "§ 6", page: lang.med2022.p6 }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
        },
        allocation: null,
      },
      abroadApplication: null,
      grade: {
        wording:
          "Fachnote: nach ECTS gewichtet, das Schwerpunktmodul zweifach, die Wissenschaftliche Vernetzung dreifach; ohne die Masterarbeit",
        decimals: 1,
        cut: true,
        sources: [{ ...btMed, ref: "§ 8", page: lang.med2022.p8 }, atMed("§ 14 Abs. 2"), atMed("§ 14 Abs. 3 S. 2")],
      },
      additional: MED_ADDITIONAL,
    },
  ];
}

export const ROMANISTIK_RULES: readonly StudyRules[] = PAGES.flatMap(rulesOf);
