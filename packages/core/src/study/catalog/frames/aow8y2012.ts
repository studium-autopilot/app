/**
 * The Fachbereich Asien- und Orientwissenschaften' general part for its four-year B.A. programmes (AmtlBek 2012 Nr. 15 S. 1138 ff.,
 * amended 2015 Nr. 12 and 2019 Nr. 14): Japanologie with its year in Kyōto and Sinologie mit berufspraktischem Schwerpunkt with its
 * year in Beijing. 240 CP in eight semesters: one Hauptfach of 180 CP with its thesis and the überfachliche Kompetenzen, and one
 * Nebenfach of 60 CP, which may be any subject that can be studied with 60 CP (§ 3 Abs. 2), under its own ordinance (§ 1 Abs. 7).
 * The Fachnoten weigh three to one since the amendment of 2015 (five to three before). Read 02.01.2027.
 */
import type { RuleSource } from "../../regulations/types";
import { oldBaFrame } from "./oldBa";
import type { Frame } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const DOC = "AT B.A. Asien- und Orientwissenschaften, vierjährig, 2012";
const at = (ref: string, page: string): RuleSource => ({
  doc: DOC,
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2012/`,
});

export const AOW_8Y_2012: Frame = oldBaFrame({
  id: "aow8-2012",
  name: DOC,
  slotSources: [at("§ 1 Abs. 5", "S. 1139"), at("§ 1 Abs. 7", "S. 1140"), at("§ 3 Abs. 2 S. 1 und Abs. 3", "S. 1140")],
  weights: { major: 3, minor: 1 },
  gradeWording:
    "Fachnote des Hauptfachs dreifach, des Nebenfachs einfach gewichtet; zwei Dezimalstellen, alle weiteren gestrichen",
  gradeSources: [
    {
      doc: "AT B.A. Asien- und Orientwissenschaften, vierjährig, Änderung 2015",
      ref: "§ 29 Abs. 2 S. 1",
      page: "S. 411",
      kind: "ordinance",
      url: `${AMTLBEK}2015/`,
    },
    at("§ 29 Abs. 2 S. 2", "S. 1154"),
    at("§ 22 Abs. 3 S. 2", "S. 1150"),
  ],
});
