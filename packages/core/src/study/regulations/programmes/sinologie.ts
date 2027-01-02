/**
 * The rules of Sinologie/Chinese Studies over the whole study, next to its catalogs: the three-year B.A. as Hauptfach and Nebenfach,
 * the four-year B.A. mit berufspraktischem Schwerpunkt and the M.A. under the ordinances of 2019, and the M.A. Politik und
 * Gesellschaft Ostasiens (2012, amended 2019), all from SS 2020 (read 02.01.2027).
 */
import type { PoValidity, StudyRules } from "../types";
import { DECIMALS, KEY_SKILLS_FIRST, UNSET, office, ordinance } from "./ostasienSources";

const bt = ordinance("BT B.A. Sinologie/Chinese Studies 2019", 2019);
const btMbs = ordinance("BT B.A. Sinologie/Chinese Studies mit berufspraktischem Schwerpunkt 2019", 2019);
const btMa = ordinance("BT M.A. Sinologie/Chinese Studies 2019", 2019);
const btPgo = ordinance("BT M.A. Politik und Gesellschaft Ostasiens 2012", 2012);
const btPgo2019 = ordinance("BT M.A. Politik und Gesellschaft Ostasiens, Änderung 2019", 2019);
const ABROAD = office("Abteilung für Sinologie, Auslandsstudium", "sinologie/studium/auslandsstudium/");
const PGO_ABROAD = office(
  "M.A. Politik und Gesellschaft Ostasiens, Studieren in Ostasien",
  "sinologie/studium/studiengaenge/ma-politik-und-gesellschaft-ostasiens/studieren-in-ostasien/",
);

const PO_2020 = { name: "PO 2020", from: "SS 2020", until: null } as const;
const PO_BA: PoValidity = { ...PO_2020, sources: [bt("§ 13 S. 2", "S. 463")] };
/** The Masters' voluntary exchange year, applied for in the first study semester. */
const EXCHANGE = {
  studySemester: 1,
  months: [11],
  wording:
    "Freiwilliger Austausch an einer Partneruniversität in Asien: bis 1. Dezember für das folgende Wintersemester und das übernächste Sommersemester",
} as const;

export const SINOLOGIE_RULES: readonly StudyRules[] = [
  {
    ...UNSET,
    catalogId: "hf-sinologie-po2020",
    po: PO_BA,
    procedure: "aow-ba2012-mf",
    thesis: {
      admission: {
        wording:
          "85 der 99 LP im Fach, die Orientierungsprüfung, die Lehrveranstaltungen des 5. Fachsemesters und 21 LP überfachliche Kompetenzen",
        ects: 85,
        sources: [bt("§ 10 Abs. 1", "S. 462 f."), KEY_SKILLS_FIRST.baMf],
      },
      allocation: null,
    },
    grade: {
      wording:
        "Fachnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach LP, ohne überfachliche Kompetenzen; SIN-BA3-9 zählt mit 3 LP",
      decimals: 2,
      cut: null,
      sources: [bt("§ 12 Abs. 1", "S. 463"), ...DECIMALS.baMf],
    },
  },
  {
    ...UNSET,
    catalogId: "nf-sinologie-po2020",
    po: PO_BA,
    procedure: "aow-ba2012-mf",
    thesis: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module nach LP",
      decimals: 2,
      cut: null,
      sources: [bt("§ 12 Abs. 2", "S. 463"), ...DECIMALS.baMf],
    },
  },
  {
    ...UNSET,
    catalogId: "hf-sinologie-berufspraktisch-po2020",
    po: { ...PO_2020, sources: [btMbs("§ 13 S. 2", "S. 471")] },
    procedure: "aow-ba8-2012",
    thesis: {
      admission: {
        wording:
          "145 der 156 LP im Fach, die Orientierungsprüfung, die Lehrveranstaltungen des 7. Fachsemesters und 21 LP überfachliche Kompetenzen",
        ects: 145,
        sources: [btMbs("§ 10", "S. 470"), KEY_SKILLS_FIRST.ba8],
      },
      allocation: null,
    },
    grade: {
      wording:
        "Fachnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach LP, ohne überfachliche Kompetenzen; SIN-BA3-9 zählt mit 3 LP",
      decimals: 2,
      cut: null,
      sources: [btMbs("§ 12", "S. 470"), ...DECIMALS.ba8],
    },
  },
  {
    ...UNSET,
    catalogId: "ma-sinologie-po2020",
    po: { ...PO_2020, sources: [btMa("§ 11 S. 2", "S. 480")] },
    procedure: "aow-ma2012",
    thesis: {
      admission: {
        wording: "74 LP und die Lehrveranstaltungen des 1. bis 3. Fachsemesters",
        ects: 74,
        sources: [btMa("§ 8", "S. 480")],
      },
      allocation: null,
    },
    abroadApplication: { ...EXCHANGE, sources: [ABROAD] },
    grade: {
      wording: "25 % Prüfungsmodul, 75 % Schnitt der übrigen benoteten Module nach LP",
      decimals: 2,
      cut: true,
      sources: [btMa("§ 10", "S. 480"), ...DECIMALS.ma],
    },
  },
  {
    ...UNSET,
    catalogId: "ma-politik-und-gesellschaft-ostasiens-po2020",
    po: {
      name: "PO 2020",
      from: "SS 2020",
      until: null,
      sources: [btPgo2019("Art. 2 S. 2", "S. 484")],
    },
    procedure: "pgo-ma2012",
    thesis: {
      admission: {
        wording:
          "Regelmäßige und erfolgreiche Teilnahme an den Lehrveranstaltungen, die für das 3. und 4. Fachsemester vorgesehen sind",
        ects: null,
        sources: [btPgo("§ 8", "S. 628")],
      },
      allocation: null,
    },
    abroadApplication: { ...EXCHANGE, sources: [ABROAD, PGO_ABROAD] },
    grade: {
      wording: "20 % Masterprüfung, 80 % Schnitt der übrigen benoteten Module nach LP",
      decimals: 2,
      cut: true,
      sources: [btPgo("§ 10", "S. 628"), ...DECIMALS.pgo],
    },
  },
];
