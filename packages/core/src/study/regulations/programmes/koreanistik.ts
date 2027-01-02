/**
 * The rules of Koreanistik/Korean Studies over the whole study. The B.A. as Hauptfach and Nebenfach, next to its two part catalogs:
 * the Besonderer Teil of 2012 as amended from WS 2019/20, under the Fachbereich Asien- und Orientwissenschaften' general part
 * (AT 2012 ohne Flexibilitätsfenster, amended 2019). Each rule with its paragraph and the page of the Amtliche Bekanntmachungen
 * (read 13.12.2026); what no source says is null, never another programme's value. No ordinance sets a semester for all exams or
 * a limit for Zusatzleistungen. A Fachnote's `cut` is null: AT § 29 Abs. 2 S. 2 states the cut for the Bachelor-Note only (the
 * catalogs' gap `gradeTruncation`). The M.A. with its dual degree MAKES: the Besonderer Teil of 2014 as amended from WS 2019/20, under
 * the Fachbereich's M.A. general part (read 02.01.2027).
 */
import type { StudyRules } from "../types";
import { DECIMALS, UNSET, ordinance } from "./ostasienSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const AT = { doc: "AT B.A. Asien- und Orientwissenschaften 2012", kind: "ordinance" as const, url: `${AMTLBEK}2012/` };
const BT = { doc: "BT B.A. Koreanistik/Korean Studies 2012", kind: "ordinance" as const, url: `${AMTLBEK}2012/` };
const BT_2019 = {
  doc: "BT B.A. Koreanistik/Korean Studies, Zweite Änderungssatzung 2019",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2019/`,
};
const PO = {
  name: "PO 2019",
  from: "WS 2019/20" as const,
  until: null,
  sources: [{ ...BT_2019, ref: "Art. 2 S. 2", page: "S. 503" }],
};
const btMa = ordinance("BT M.A. Koreanistik/Korean Studies 2014", 2014);
const btMa2016 = ordinance("BT M.A. Koreanistik/Korean Studies, Änderung 2016", 2016);
const btMa2019 = ordinance("BT M.A. Koreanistik/Korean Studies, Änderung 2019", 2019);
const AT_GRADE = [
  { ...AT, ref: "§ 29 Abs. 2", page: "S. 1104" },
  { ...AT, ref: "§ 22 Abs. 3 S. 2", page: "S. 1100" },
];

export const KOREANISTIK_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-koreanistik-po2019",
    po: PO,
    procedure: "aow-ba2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Regelmäßige und erfolgreiche Teilnahme an den Lehrveranstaltungen des 5. Fachsemesters und bestandene Zwischenprüfung",
        ects: null,
        sources: [{ ...BT, ref: "§ 10 Abs. 1", page: "S. 1181 f." }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 20 % Prüfungsmodul Bachelor-Arbeit, 80 % Schnitt der übrigen benoteten Module nach LP, ohne überfachliche Kompetenzen",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 12 Abs. 1", page: "S. 1182" }, ...AT_GRADE],
    },
    additional: null,
  },
  {
    catalogId: "nf-koreanistik-po2019",
    po: PO,
    procedure: "aow-ba2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Prüfungsleistungen nach LP",
      decimals: 2,
      cut: null,
      sources: [{ ...BT, ref: "§ 12 Abs. 2", page: "S. 1182" }, ...AT_GRADE],
    },
    additional: null,
  },
  {
    ...UNSET,
    catalogId: "ma-koreanistik-po2019",
    po: {
      name: "PO 2019",
      from: "WS 2019/20",
      until: null,
      sources: [btMa2019("Art. 2 S. 2", "S. 507")],
    },
    procedure: "aow-ma2012",
    // MAKES is applied for in the first semester; the ordinance and the page name no day.
    trackChoice: null,
    thesis: {
      admission: {
        wording: "90 LP und die Lehrveranstaltungen des 1. bis 3. Fachsemesters",
        ects: 90,
        sources: [btMa("§ 8", "S. 329")],
      },
      allocation: null,
    },
    grade: {
      wording: "30 % Prüfungsmodul, 70 % Schnitt der übrigen benoteten Module nach LP",
      decimals: 2,
      cut: true,
      sources: [btMa("§ 10", "S. 329"), btMa2016("§ 10a Abs. 4 S. 1", "S. 139"), ...DECIMALS.ma],
    },
  },
];
