/**
 * What the programmes of Japanologie, Sinologie and Politik und Gesellschaft Ostasiens cite alike: the Besondere Teile by
 * publication year, the 2012 general parts' rules for the Gesamtnote, and a part's rules that no ordinance here sets. The general
 * parts cut the Bachelor-Note after two decimals but don't say so for the Fachnote, so a part's `cut` is null (the catalogs' gap
 * `gradeTruncation`); the Masters' Gesamtnote they do cut.
 */
import type { RuleSource, StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const AOW = "https://uni-tuebingen.de/fakultaeten/philosophische-fakultaet/fachbereiche/asien-orient-wissenschaften/";

export const ordinance =
  (doc: string, year: number) =>
  (ref: string, page: string): RuleSource => ({
    doc,
    ref,
    page,
    kind: "ordinance",
    url: `${AMTLBEK}${year}/`,
  });
export const office = (doc: string, path: string): RuleSource => ({ doc, kind: "office", url: `${AOW}${path}` });

/** No ordinance here sets a semester for all exams, a date for the track, an application abroad or a limit for Zusatzleistungen. */
export const UNSET = {
  allExamsBy: null,
  trackChoice: null,
  abroadApplication: null,
  additional: null,
} as const satisfies Partial<StudyRules>;

const at8 = ordinance("AT B.A. Asien- und Orientwissenschaften, vierjährig, 2012", 2012);
const atMf = ordinance("AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster 2012", 2012);
const atMa = ordinance("AT M.A. Asien- und Orientwissenschaften 2012", 2012);
const atPgo = ordinance("AT M.A. Politik und Gesellschaft Ostasiens 2012", 2012);

/** What each general part says of the two decimals. */
export const DECIMALS = {
  ba8: [at8("§ 29 Abs. 2", "S. 1154"), at8("§ 22 Abs. 3 S. 2", "S. 1150")],
  baMf: [atMf("§ 29 Abs. 2", "S. 1133"), atMf("§ 22 Abs. 3 S. 2", "S. 1129")],
  ma: [atMa("§ 21 Abs. 2 S. 2", "S. 1337")],
  pgo: [atPgo("§ 21 Abs. 2 S. 2", "S. 621")],
} as const;
/** The general parts' own condition for the Bachelorarbeit: the 21 CP of überfachliche Kompetenzen. */
export const KEY_SKILLS_FIRST = { ba8: at8("§ 23 Nr. 4", "S. 1150"), baMf: atMf("§ 23 Nr. 4", "S. 1129") } as const;
