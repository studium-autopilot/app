/**
 * The rules of the Philosophisches Seminar's parts over the whole study: Philosophie/Ethik as a Lehramt subject (B.Ed. and M.Ed.)
 * and Philosophie as Hauptfach and Nebenfach of the B.A., each in its PO 2026 and the PO before it, whose students may finish
 * under it until a deadline. Taken from the Besondere Teile with their amendments, the Lehramt general parts, the KRPO 2021 and the
 * module handbooks (read 13.12.2026), each with its paragraph and page.
 */
import type { RuleSource, StudyRules } from "../types";

/** The examinations office's page with the faculty's current ordinances and handbooks. */
const ORDINANCES = "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const bt = (doc: string) => ({ doc, kind: "ordinance" as const, url: ORDINANCES });
const BT_BED_26 = bt("BT B.Ed. Philosophie/Ethik 2026");
const BT_BED_15 = bt("BT B.Ed. Philosophie/Ethik 2015");
const BT_BED_21 = bt("BT B.Ed. Philosophie/Ethik, Änderung 2021");
const BT_MED_26 = bt("BT M.Ed. Philosophie/Ethik 2026");
const BT_MED_18 = bt("BT M.Ed. Philosophie/Ethik 2018");
const BT_MED_21 = bt("BT M.Ed. Philosophie/Ethik, Änderung 2021");
const BT_HF_26 = bt("BT B.A. Philosophie (Hauptfach) 2026");
const BT_HF_21 = bt("BT B.A. Philosophie (Hauptfach) 2021");
const BT_NF_26 = bt("BT B.A. Philosophie (Nebenfach) 2026");
const BT_NF_21 = bt("BT B.A. Philosophie (Nebenfach) 2021");
const AT_BED = { doc: "AT B.Ed. 2015", kind: "ordinance" as const, url: `${AMTLBEK}2015/` };
const AT_MED = { doc: "AT M.Ed. 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
/** The office lists each older PO and its handbook next to the PO 2026 (read 13.12.2026): students still study under them. */
const OFFICE = { doc: "Zentrales Prüfungsamt, Prüfungsordnungen und Modulhandbücher (aktuell)", kind: "office" as const, url: ORDINANCES };

const bedExams: RuleSource[] = [{ ...AT_BED, ref: "§ 8a S. 1", page: "S. 478" }, { ...AT_BED, ref: "§ 8a S. 2", page: "S. 478" }];
const medExams: RuleSource[] = [{ ...AT_MED, ref: "§ 8a S. 1", page: "S. 807" }, { ...AT_MED, ref: "§ 8a S. 2", page: "S. 807" }];
const bedAdmission = "Bei einer Arbeit in Philosophie/Ethik: PHIL-BE 01, PHIL-BE 06 und zwei der Module PHIL-BE 02 bis 05";
const bedGrade = "Fachnote: Schnitt aller benoteten Module des Fachs nach CP gewichtet, ohne die Bachelorarbeit";
const medAdditional = { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [{ ...AT_MED, ref: "§ 1 Abs. 4 S. 4", page: "S. 797" }] };
const hfGrade = "Fachgesamtnote: 30 % das Abschlussmodul (Bachelorarbeit 75 %, mündliche Prüfung 25 %), 70 % der Schnitt der übrigen benoteten Module nach CP";
const nfGrade = "Fachgesamtnote: Schnitt aller benoteten Module nach CP gewichtet";
const nfExtension = "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später";

export const PHILOSOPHIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-philosophie-ethik-po2015",
    po: { name: "PO 2015", from: "WS 2015/16", until: "2031-09-30", sources: [{ ...BT_BED_15, ref: "§ 9 S. 2", page: "S. 571" }, { ...BT_BED_21, ref: "Art. 2", page: "S. 507" }, { ...BT_BED_26, ref: "§ 13 S. 3", page: "S. 227" }, OFFICE] },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: bedExams },
    trackChoice: null,
    thesis: { admission: { wording: bedAdmission, ects: null, sources: [{ ...BT_BED_21, ref: "Art. 1 Nr. 5 (§ 6)", page: "S. 506" }] }, allocation: null },
    abroadApplication: null,
    grade: { wording: bedGrade, decimals: 1, cut: true, sources: [{ ...BT_BED_15, ref: "§ 8", page: "S. 570" }, { ...AT_BED, ref: "§ 14 Abs. 3 S. 2", page: "S. 482" }] },
    additional: { maxEcts: 22, wording: "nur PHIL-ME_01 und PHIL-ME_02 des M.Ed. vorab", sources: [{ ...BT_BED_21, ref: "Art. 1 Nr. 1 (§ 3 Abs. 3)", page: "S. 506" }, { ...AT_BED, ref: "§ 3c" }] },
  },
  {
    catalogId: "bed-philosophie-ethik-po2026",
    po: { name: "PO 2026", from: "WS 2026/27", until: null, sources: [{ ...BT_BED_26, ref: "§ 13 S. 2", page: "S. 227" }] },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: bedExams },
    trackChoice: null,
    thesis: { admission: { wording: bedAdmission, ects: null, sources: [{ ...BT_BED_26, ref: "§ 10", page: "S. 227" }] }, allocation: null },
    abroadApplication: null,
    grade: { wording: bedGrade, decimals: 1, cut: true, sources: [{ ...BT_BED_26, ref: "§ 12", page: "S. 227" }, { ...AT_BED, ref: "§ 14 Abs. 3 S. 2", page: "S. 482" }] },
    additional: { maxEcts: 19, wording: "nur PHIL-ME_01 und PHIL-ME_02a des M.Ed. vorab", sources: [{ ...BT_BED_26, ref: "§ 3 Abs. 3", page: "S. 225" }, { ...AT_BED, ref: "§ 3c" }] },
  },
  {
    catalogId: "hf-philosophie-po2021",
    po: { name: "PO 2021", from: "SS 2021", until: "2032-03-31", sources: [{ ...BT_HF_21, ref: "§ 19 S. 2", page: "S. 229" }, { ...BT_HF_26, ref: "§ 19 S. 3", page: "S. 217" }, OFFICE] },
    procedure: "krpo2021-uni",
    allExamsBy: { studySemester: 15, sources: [{ ...BT_HF_21, ref: "§ 15", page: "S. 228" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Studienberatung bei einer Lehrperson, die CP aller Module, die die Tabelle bis zum 5. Fachsemester vorsieht, und Graecum oder Latinum",
        ects: null,
        sources: [{ ...BT_HF_21, ref: "§ 12 Abs. 5", page: "S. 228" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: hfGrade, decimals: 2, cut: true, sources: [{ ...BT_HF_21, ref: "§ 17", page: "S. 229" }, { ...BT_HF_21, ref: "§ 12 Abs. 4", page: "S. 228" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_HF_21, ref: "§ 4 Abs. 3", page: "S. 225" }, { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }] },
  },
  {
    catalogId: "hf-philosophie-po2026",
    po: { name: "PO 2026", from: "WS 2026/27", until: null, sources: [{ ...BT_HF_26, ref: "§ 19 S. 2", page: "S. 217" }] },
    procedure: "krpo2021-uni",
    allExamsBy: { studySemester: 15, sources: [{ ...BT_HF_26, ref: "§ 15", page: "S. 216" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Studienberatung bei einer Lehrperson (bis zum Ende des 4. Fachsemesters) und die CP aller Module, die die Tabelle bis zum 5. Fachsemester vorsieht",
        ects: null,
        sources: [{ ...BT_HF_26, ref: "§ 12 Abs. 5", page: "S. 216" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: hfGrade, decimals: 2, cut: true, sources: [{ ...BT_HF_26, ref: "§ 17", page: "S. 217" }, { ...BT_HF_26, ref: "§ 12 Abs. 4", page: "S. 216" }, { ...BT_HF_26, ref: "§ 6 Abs. 1", page: "S. 214" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_HF_26, ref: "§ 4 Abs. 3", page: "S. 213" }, { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }] },
  },
  {
    catalogId: "med-philosophie-ethik-po2018",
    po: { name: "PO 2018", from: "WS 2018/19", until: "2030-03-31", sources: [{ ...BT_MED_18, ref: "§ 9", page: "S. 924" }, { ...BT_MED_21, ref: "Art. 2", page: "S. 511" }, { ...BT_MED_26, ref: "§ 13 S. 3", page: "S. 250" }, OFFICE] },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: medExams },
    trackChoice: null,
    thesis: { admission: { wording: "Bei einer Arbeit in Philosophie/Ethik: die CP zweier Module der Tabelle", ects: null, sources: [{ ...BT_MED_18, ref: "§ 6", page: "S. 923" }] }, allocation: null },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module des Fachs nach CP gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED_18, ref: "§ 8", page: "S. 923" }, { ...AT_MED, ref: "§ 21 Abs. 2 S. 1", page: "S. 817" }, { ...AT_MED, ref: "§ 21 Abs. 2 S. 2", page: "S. 817" }],
    },
    additional: medAdditional,
  },
  {
    catalogId: "med-philosophie-ethik-po2026",
    po: { name: "PO 2026", from: "WS 2026/27", until: null, sources: [{ ...BT_MED_26, ref: "§ 13 S. 2", page: "S. 250" }] },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: medExams },
    trackChoice: null,
    thesis: {
      admission: { wording: "Bei einer Arbeit in Philosophie/Ethik: PHIL-ME_02a und PHIL-ME_01 oder PHIL-ME_03", ects: null, sources: [{ ...BT_MED_26, ref: "§ 10", page: "S. 249" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module des Fachs nach CP gewichtet, ohne das Masterarbeitsmodul; dessen Note (Arbeit 75 %, mündliche Prüfung 25 %) zählt als Note der Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED_26, ref: "§ 12", page: "S. 250" }, { ...BT_MED_26, ref: "§ 11 Abs. 5", page: "S. 250" }, { ...AT_MED, ref: "§ 21 Abs. 2 S. 1", page: "S. 817" }],
    },
    additional: medAdditional,
  },
  {
    catalogId: "nf-philosophie-po2021",
    po: { name: "PO 2021", from: "SS 2021", until: "2032-03-31", sources: [{ ...BT_NF_21, ref: "§ 16 S. 2", page: "S. 235" }, { ...BT_NF_26, ref: "§ 16 S. 3", page: "S. 223" }, OFFICE] },
    procedure: "krpo2021-uni",
    allExamsBy: { studySemester: 15, wording: nfExtension, sources: [{ ...BT_NF_21, ref: "§ 12", page: "S. 234" }] },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: { wording: nfGrade, decimals: 2, cut: true, sources: [{ ...BT_NF_21, ref: "§ 14", page: "S. 234" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_NF_21, ref: "§ 3 Abs. 3", page: "S. 232" }, { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }] },
  },
  {
    catalogId: "nf-philosophie-po2026",
    po: { name: "PO 2026", from: "WS 2026/27", until: null, sources: [{ ...BT_NF_26, ref: "§ 16 S. 2", page: "S. 223" }] },
    procedure: "krpo2021-uni",
    allExamsBy: { studySemester: 15, wording: nfExtension, sources: [{ ...BT_NF_26, ref: "§ 12", page: "S. 222" }] },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: { wording: nfGrade, decimals: 2, cut: true, sources: [{ ...BT_NF_26, ref: "§ 14", page: "S. 222" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_NF_26, ref: "§ 3 Abs. 3", page: "S. 220" }, { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }] },
  },
];
