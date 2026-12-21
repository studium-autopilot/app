/**
 * The Fachbereich Neuphilologie's general part for its B.A. programmes of 2017 (AmtlBek 2017 Nr. 7, S. 175-196), whose
 * Hauptfächer from before the KRPO keep it (Allgemeine Sprachwissenschaft PO 2013, Germanistik PO 2012): one Hauptfach of 99
 * CP with the Bachelorarbeit, one Nebenfach of 60 CP, which may be any Nebenfach of the Philosophische or the Wirtschafts- und
 * Sozialwissenschaftliche Fakultät, the KRPO 2021 ones and those of older frames, and 21 CP überfachliche Kompetenzen the
 * Hauptfach's catalog holds. Read 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK_2017 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2017/";
const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Neuphilologie 2017",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2017,
});

export const NEUPHIL_2017: Frame = {
  id: "neuphil2017",
  name: "AT B.A. Neuphilologie 2017",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1, accepts: "any" },
    ],
    // § 1 (7): a Nebenfach of another faculty or Fachbereich follows its own ordinance. § 3 (1) S. 5 limits the Nebenfach to
    // those of the Philosophische and the Wirtschafts- und Sozialwissenschaftliche Fakultät (S. 7 allows other established
    // Nebenfächer on application, at the risk of a longer study); `accepts` can't name faculties, so every Nebenfach of any
    // frame is offered and the app doesn't check that one of another faculty was approved (gap `nebenfachFaculty` in the
    // Hauptfächer's catalogs).
    sources: [at("§ 1 Abs. 5 S. 1 und 3", "S. 176"), at("§ 1 Abs. 7", "S. 177"), at("§ 3 Abs. 1 S. 5", "S. 177")],
  },
  thesis: { roles: ["major"], weight: null, sources: [at("§ 1 Abs. 5 S. 3", "S. 176"), at("§ 25", "S. 188")] },
  grade: {
    weights: { major: 5, minor: 3 },
    decimals: 2,
    cut: true,
    wording: "Fachnoten von Hauptfach und Nebenfach im Verhältnis 5 : 3; zwei Dezimalstellen, ohne Rundung",
    sources: [at("§ 29 Abs. 2 S. 1", "S. 192"), at("§ 29 Abs. 2 S. 2", "S. 192"), at("§ 22 Abs. 3 S. 2", "S. 187")],
  },
  combination: { sources: [at("§ 3 Abs. 1 S. 8 bis 10", "S. 178")] },
};
