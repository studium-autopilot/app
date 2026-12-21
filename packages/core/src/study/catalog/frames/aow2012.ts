/**
 * The Fachbereich Asien- und Orientwissenschaften' general part for its three-year B.A. programmes without Flexibilitätsfenster
 * (AmtlBek 2012 Nr. 15 S. 1088 ff., amended AmtlBek 2019 Nr. 14 S. 374 ff. in §§ 6, 26 and 30 only): one Hauptfach of 99 CP with
 * its thesis plus the 21 CP of überfachliche berufsfeldorientierte Kompetenzen, and one Nebenfach of 60 CP. Koreanistik and
 * Ethnologie are Hauptfach or Nebenfach, Indologie Nebenfach only (§ 3 Abs. 1); any other subject that can be studied with 60 CP may
 * be the Nebenfach (§ 3 Abs. 2), under its own ordinance (§ 1 Abs. 7), so the minor slot takes the Nebenfächer of any frame. Read
 * 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Asien- und Orientwissenschaften 2012",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2012/`,
});

export const AOW_2012: Frame = {
  id: "aow2012",
  name: "AT B.A. Asien- und Orientwissenschaften 2012",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1, accepts: "any" },
    ],
    sources: [
      at("§ 1 Abs. 5 S. 1 und 3", "S. 1089"),
      at("§ 1 Abs. 7", "S. 1090"),
      at("§ 3 Abs. 1 und 2 S. 1", "S. 1090"),
    ],
  },
  // "99 ECTS-Punkte entfallen auf das Hauptfach (davon 12 ECTS-Punkte auf die Bachelorarbeit)"; its grade is inside the
  // Hauptfach's Fachnote by the Besonderer Teil.
  thesis: { roles: ["major"], weight: null, sources: [at("§ 1 Abs. 5 S. 3", "S. 1089")] },
  grade: {
    weights: { major: 5, minor: 3 },
    decimals: 2,
    cut: true,
    wording:
      "Fachnote des Hauptfachs fünffach, des Nebenfachs dreifach gewichtet; zwei Dezimalstellen, alle weiteren gestrichen",
    sources: [at("§ 29 Abs. 2", "S. 1104"), at("§ 22 Abs. 3 S. 2", "S. 1100")],
  },
  combination: { sources: [at("§ 3 Abs. 2 S. 5 und 6", "S. 1090")] },
};
