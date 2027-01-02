/**
 * The rules of the Philosophisches Seminar's parts over the whole study: Philosophie/Ethik as a Lehramt subject (B.Ed. and M.Ed.)
 * and Philosophie as Hauptfach and Nebenfach of the B.A., each in its PO 2026 and the PO before it, whose students may finish
 * under it until a deadline. Taken from the Besondere Teile with their amendments, the Lehramt general parts, the KRPO 2021 and the
 * module handbooks (read 13.12.2026), each with its paragraph and page.
 */
import type { StudyRules } from "../types";
import { PHILOSOPHIE_LEHRAMT_RULES } from "./philosophieLehramt";

/** The examinations office's page with the faculty's current ordinances and handbooks. */
const ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const bt = (doc: string) => ({ doc, kind: "ordinance" as const, url: ORDINANCES });
const BT_HF_26 = bt("BT B.A. Philosophie (Hauptfach) 2026");
const BT_HF_21 = bt("BT B.A. Philosophie (Hauptfach) 2021");
const BT_NF_26 = bt("BT B.A. Philosophie (Nebenfach) 2026");
const BT_NF_21 = bt("BT B.A. Philosophie (Nebenfach) 2021");
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
/** The office lists each older PO and its handbook next to the PO 2026 (read 13.12.2026): students still study under them. */
const OFFICE = {
  doc: "Zentrales Prüfungsamt, Prüfungsordnungen und Modulhandbücher (aktuell)",
  kind: "office" as const,
  url: ORDINANCES,
};

const hfGrade =
  "Fachgesamtnote: 30 % das Abschlussmodul (Bachelorarbeit 75 %, mündliche Prüfung 25 %), 70 % der Schnitt der übrigen benoteten Module nach CP";
const nfGrade = "Fachgesamtnote: Schnitt aller benoteten Module nach CP gewichtet";
const nfExtension = "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später";

export const PHILOSOPHIE_RULES: readonly StudyRules[] = [
  ...PHILOSOPHIE_LEHRAMT_RULES,
  {
    catalogId: "hf-philosophie-po2021",
    po: {
      name: "PO 2021",
      from: "SS 2021",
      until: "2032-03-31",
      sources: [
        { ...BT_HF_21, ref: "§ 19 S. 2", page: "S. 229" },
        { ...BT_HF_26, ref: "§ 19 S. 3", page: "S. 217" },
        OFFICE,
      ],
      changeBy: {
        date: "2027-09-30",
        to: "PO 2026",
        sources: [{ ...BT_HF_26, ref: "§ 19 S. 3-7", page: "S. 217" }],
      },
    },
    procedure: "krpo2021-uni",
    allExamsBy: { studySemester: 15, sources: [{ ...BT_HF_21, ref: "§ 15", page: "S. 228" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Studienberatung bei einer Lehrperson, die CP aller Module, die die Tabelle bis zum 5. Fachsemester vorsieht, und Graecum oder Latinum",
        ects: null,
        sources: [{ ...BT_HF_21, ref: "§ 12 Abs. 5", page: "S. 228" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: hfGrade,
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_HF_21, ref: "§ 17", page: "S. 229" },
        { ...BT_HF_21, ref: "§ 12 Abs. 4", page: "S. 228" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_HF_21, ref: "§ 4 Abs. 3", page: "S. 225" },
        { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "hf-philosophie-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_HF_26, ref: "§ 19 S. 2", page: "S. 217" }],
    },
    procedure: "krpo2021-uni",
    allExamsBy: { studySemester: 15, sources: [{ ...BT_HF_26, ref: "§ 15", page: "S. 216" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Studienberatung bei einer Lehrperson (bis zum Ende des 4. Fachsemesters) und die CP aller Module, die die Tabelle bis zum 5. Fachsemester vorsieht",
        ects: null,
        sources: [{ ...BT_HF_26, ref: "§ 12 Abs. 5", page: "S. 216" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: hfGrade,
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_HF_26, ref: "§ 17", page: "S. 217" },
        { ...BT_HF_26, ref: "§ 12 Abs. 4", page: "S. 216" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_HF_26, ref: "§ 4 Abs. 3", page: "S. 213" },
        { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "nf-philosophie-po2021",
    po: {
      name: "PO 2021",
      from: "SS 2021",
      until: "2032-03-31",
      sources: [
        { ...BT_NF_21, ref: "§ 16 S. 2", page: "S. 235" },
        { ...BT_NF_26, ref: "§ 16 S. 3", page: "S. 223" },
        OFFICE,
      ],
      changeBy: {
        date: "2027-03-31",
        to: "PO 2026",
        sources: [{ ...BT_NF_26, ref: "§ 16 S. 3-7", page: "S. 223" }],
      },
    },
    procedure: "krpo2021-uni",
    allExamsBy: { studySemester: 15, wording: nfExtension, sources: [{ ...BT_NF_21, ref: "§ 12", page: "S. 234" }] },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: nfGrade,
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_NF_21, ref: "§ 14", page: "S. 234" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_NF_21, ref: "§ 3 Abs. 3", page: "S. 232" },
        { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "nf-philosophie-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_NF_26, ref: "§ 16 S. 2", page: "S. 223" }],
    },
    procedure: "krpo2021-uni",
    allExamsBy: { studySemester: 15, wording: nfExtension, sources: [{ ...BT_NF_26, ref: "§ 12", page: "S. 222" }] },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: nfGrade,
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_NF_26, ref: "§ 14", page: "S. 222" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_NF_26, ref: "§ 3 Abs. 3", page: "S. 220" },
        { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" },
      ],
    },
  },
];
