/**
 * The rules of Japanologie/Japanese Studies over the whole study, next to its catalogs: the four-year B.A. as Hauptfach and
 * Nebenfach and the M.A., all under the Besondere Teile of 2012 as amended from WS 2020/21 (read 02.01.2027).
 */
import type { PoValidity, StudyRules } from "../types";
import { DECIMALS, KEY_SKILLS_FIRST, UNSET, office, ordinance } from "./ostasienSources";

const bt = ordinance("BT B.A. Japanologie/Japanese Studies 2012", 2012);
const bt2015 = ordinance("BT B.A. Japanologie/Japanese Studies, Änderung 2015", 2015);
const bt2019 = ordinance("BT B.A. Japanologie/Japanese Studies, Änderung 2019", 2019);
const btMa = ordinance("BT M.A. Japanologie/Japanese Studies 2012", 2012);
const btMa2019 = ordinance("BT M.A. Japanologie/Japanese Studies, Änderung 2019", 2019);
const ABROAD = office("Abteilung für Japanologie, Auslandsstudium", "japanologie/studium/auslandsstudium/");

const PO = { name: "PO 2020", from: "WS 2020/21", until: null } as const;
const PO_BA: PoValidity = { ...PO, sources: [bt2019("Art. 2 S. 2", "S. 496")] };
/** The voluntary year at a partner university: a place for the next year is applied for in November. */
const PARTNER_UNIVERSITY =
  "Freiwilliges Jahr an einer Partneruniversität in Japan: Registrierung bis 20. Oktober, Bewerbung bis 25. November";

export const JAPANOLOGIE_RULES: readonly StudyRules[] = [
  {
    ...UNSET,
    catalogId: "hf-japanologie-po2020",
    po: PO_BA,
    procedure: "aow-ba8-2012",
    thesis: {
      admission: {
        wording:
          "124 LP im Hauptfach, die Orientierungsprüfung, die Lehrveranstaltungen des vierten Studienjahres und 21 LP überfachliche Kompetenzen",
        ects: 124,
        sources: [bt("§ 10 Abs. 1 Nr. 1", "S. 1163"), bt2015("§ 10 Abs. 1 Nr. 2", "S. 410"), KEY_SKILLS_FIRST.ba8],
      },
      allocation: null,
    },
    grade: {
      wording:
        "Fachnote: 20 % Prüfungsmodul Bachelor-Arbeit, 80 % Schnitt der übrigen benoteten Module nach LP, ohne die BQ-Module",
      decimals: 2,
      cut: null,
      sources: [bt2019("§ 12 S. 1", "S. 496"), ...DECIMALS.ba8],
    },
  },
  {
    ...UNSET,
    catalogId: "nf-japanologie-po2020",
    po: PO_BA,
    procedure: "aow-ba8-2012",
    thesis: null,
    abroadApplication: { studySemester: 3, months: [10, 11], wording: PARTNER_UNIVERSITY, sources: [ABROAD] },
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module nach LP",
      decimals: 2,
      cut: null,
      sources: [bt2019("§ 12 S. 2", "S. 496"), ...DECIMALS.ba8],
    },
  },
  {
    ...UNSET,
    catalogId: "ma-japanologie-po2020",
    po: { ...PO, sources: [btMa2019("Art. 2 S. 2", "S. 499")] },
    procedure: "aow-ma2012",
    thesis: {
      admission: {
        wording: "90 LP aus den bis zum 3. Fachsemester vorgesehenen Modulen",
        ects: 90,
        sources: [btMa2019("§ 8", "S. 499")],
      },
      allocation: null,
    },
    grade: {
      wording: "25 % Prüfungsmodul Master, 75 % Schnitt der übrigen benoteten Module nach LP",
      decimals: 2,
      cut: true,
      sources: [btMa("§ 10", "S. 1345"), ...DECIMALS.ma],
    },
  },
];
