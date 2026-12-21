/**
 * The general part of the B.A. Soziologie of 2018 (AmtlBek 2018 Nr. 7, S. 265-286; no amendment in the AmtlBek indexes up to 2025),
 * which the Besonderer Teil of 2018 keeps until the KRPO BTs of 2023 take over (30.09.2028): one Hauptfach of 99 CP with the
 * Bachelorarbeit plus the 21 CP of überfachliche Kompetenzen, one Nebenfach of 60 CP. With Soziologie as Hauptfach the AT lists the
 * Nebenfächer (others on application), each under its own ordinance, so the minor slot takes a Nebenfach of any frame. Read
 * 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Soziologie 2018",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2018/`,
});

export const SOZ_2018: Frame = {
  id: "soz2018",
  name: "AT B.A. Soziologie 2018",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1, accepts: "any" },
    ],
    // § 3 (1) S. 2 lists the Nebenfächer the Hauptfach Soziologie takes (others on application); `accepts` can't name subjects,
    // so every Nebenfach of any frame is offered and the app doesn't check the list (gap `nebenfachList` in the Hauptfach's catalog).
    sources: [at("§ 1 Abs. 1 S. 2, Abs. 6 S. 1 bis 3", "S. 266 f."), at("§ 3 Abs. 1 S. 2", "S. 267 f.")],
  },
  // "99 ECTS-Punkte entfallen auf das Hauptfach (davon 8 ECTS-Punkte auf die Bachelorarbeit)"; the BT weighs the Prüfungsmodul
  // inside the Hauptfach's Fachnote.
  thesis: { roles: ["major"], weight: null, sources: [at("§ 1 Abs. 6 S. 3", "S. 267"), at("§ 26", "S. 279 f.")] },
  grade: {
    weights: { major: 2, minor: 1 },
    decimals: 2,
    cut: true,
    wording:
      "Fachnote des Hauptfachs zweifach, des Nebenfachs einfach gewichtet; zwei Dezimalstellen, alle weiteren gestrichen",
    // § 33 (1) S. 3 cites § 18, the Antwort-Wahl-Verfahren; (2) S. 2 names § 17 (2) and (3) S. 2 (gap `gradeReference`).
    sources: [at("§ 33 Abs. 1 S. 1 und 2, Abs. 2 S. 2", "S. 283"), at("§ 17 Abs. 2 und 3 S. 2", "S. 275")],
  },
  combination: { sources: [at("§ 3 Abs. 1 S. 4 und 5", "S. 268")] },
};
