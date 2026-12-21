/**
 * The Institut für Politikwissenschaft's own general part for its B.A. Hauptfach and Nebenfach from WS 2019/20 (AmtlBek 2019 Nr. 10
 * S. 282–302, with its Besonderer Teil S. 303–310), kept by students who began before WS 2024/25 until 30.09.2029 (BT Hauptfach 2024
 * § 16 S. 3, BT Nebenfach 2024 § 12 S. 3, AmtlBek 2024 Nr. 4 S. 91 and 97). One Hauptfach of 99 CP with its thesis plus the 21 CP
 * of überfachliche berufsfeldorientierte Kompetenzen, and one Nebenfach of 60 CP. § 3 Abs. 1 S. 2 lists the Nebenfächer the
 * Hauptfach takes "bis auf Weiteres" (by faculty and name) and allows others on application (Nr. 5); a Nebenfach of another faculty
 * or Fachbereich follows its own ordinance (§ 1 Abs. 7), so the minor slot takes the Nebenfächer of any frame and the Hauptfach's
 * catalog says what the list leaves to the Prüfungsausschuss. Read 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Politikwissenschaft 2019",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2019/`,
});

export const POL_2019: Frame = {
  id: "pol2019",
  name: "AT B.A. Politikwissenschaft 2019",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1, accepts: "any" },
    ],
    sources: [at("§ 1 Abs. 5 S. 1 und 3", "S. 283"), at("§ 1 Abs. 7", "S. 284"), at("§ 3 Abs. 1 S. 2", "S. 284 f.")],
  },
  // "99 ECTS-Punkte entfallen auf das Hauptfach (davon 12 ECTS-Punkte auf die Bachelorarbeit)"; its grade is inside the
  // Hauptfach's Fachnote by the Besonderer Teil (§ 12 Abs. 1: 25 %).
  thesis: {
    roles: ["major"],
    weight: null,
    sources: [at("§ 1 Abs. 5 S. 3", "S. 283"), at("§ 25 Abs. 1 S. 3", "S. 295")],
  },
  grade: {
    weights: { major: 5, minor: 3 },
    decimals: 2,
    cut: true,
    wording:
      "Fachnote des Hauptfachs fünffach, des Nebenfachs dreifach gewichtet; zwei Dezimalstellen, alle weiteren gestrichen",
    sources: [at("§ 29 Abs. 2", "S. 298"), at("§ 22 Abs. 3 S. 2", "S. 294")],
  },
  combination: { sources: [at("§ 3 Abs. 1 S. 4 und 5", "S. 285")] },
};
