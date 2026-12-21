/**
 * Allgemeine Rhetorik's own general part for its B.A. of 2012 (AmtlBek 2012 Nr. 17, S. 1358-1380; no amendment found in the
 * AmtlBek indexes up to 2025), which the BT of 2019 keeps until the KRPO BTs of 2023 take over (31.09.2028, read as 30.09.2028):
 * one Hauptfach of 99 CP with the Bachelorarbeit plus the 21 CP of überfachliche Kompetenzen, one Nebenfach of 60 CP. With
 * Rhetorik as Hauptfach the Nebenfach may be any of the Philosophische or the Wirtschafts- und Sozialwissenschaftliche Fakultät
 * (others on application), under its own ordinance, so the minor slot takes a Nebenfach of any frame. Read 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Allgemeine Rhetorik 2012",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2012/`,
});

export const RHETORIK_2012: Frame = {
  id: "rhetorik2012",
  name: "AT B.A. Allgemeine Rhetorik 2012",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1, accepts: "any" },
    ],
    // § 3 (1) S. 3 and 4 limit the Nebenfach to those of the two faculties (others on application); `accepts` can't name
    // faculties, so every Nebenfach of any frame is offered and the app doesn't check that one of another faculty was approved
    // (gap `nebenfachFaculty` in the Hauptfach's catalog).
    sources: [
      at("§ 1 Abs. 5 S. 1 und 3", "S. 1360"),
      at("§ 1 Abs. 7", "S. 1360"),
      at("§ 3 Abs. 1 S. 2 bis 5", "S. 1360"),
    ],
  },
  // "99 ECTS-Punkte entfallen auf das Hauptfach (davon 12 ECTS-Punkte auf die Bachelorarbeit)"; the BT weighs the thesis inside
  // the Hauptfach's Fachnote.
  thesis: { roles: ["major"], weight: null, sources: [at("§ 1 Abs. 5 S. 3", "S. 1360"), at("§ 25", "S. 1372 f.")] },
  grade: {
    weights: { major: 5, minor: 3 },
    decimals: 2,
    cut: true,
    wording:
      "Fachnote des Hauptfachs fünffach, des Nebenfachs dreifach gewichtet; zwei Dezimalstellen, alle weiteren gestrichen",
    sources: [at("§ 29 Abs. 2", "S. 1375"), at("§ 22 Abs. 3 S. 2", "S. 1371")],
  },
  combination: { sources: [at("§ 3 Abs. 1 S. 7", "S. 1361")] },
};
