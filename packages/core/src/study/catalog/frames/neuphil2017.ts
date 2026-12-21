/**
 * The Fachbereich Neuphilologie's general part for its B.A. programmes of 2017 (AmtlBek 2017 Nr. 7, S. 175-196), whose
 * Hauptfächer from before the KRPO keep it (Allgemeine Sprachwissenschaft PO 2013, Germanistik PO 2012): one Hauptfach of 99
 * CP with the Bachelorarbeit, one Nebenfach of 60 CP, which may be any Nebenfach of the Philosophische or the Wirtschafts- und
 * Sozialwissenschaftliche Fakultät, the KRPO 2021 ones and those of older frames, and 21 CP überfachliche Kompetenzen the
 * Hauptfach's catalog holds. Read 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import { oldBaFrame } from "./oldBa";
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

export const NEUPHIL_2017: Frame = oldBaFrame({
  id: "neuphil2017",
  name: "AT B.A. Neuphilologie 2017",
  // § 1 (7): a Nebenfach of another faculty or Fachbereich follows its own ordinance. § 3 (1) S. 5 limits the Nebenfach to
  // those of the Philosophische and the Wirtschafts- und Sozialwissenschaftliche Fakultät (S. 7 allows other established
  // Nebenfächer on application, at the risk of a longer study); `accepts` can't name faculties, so every Nebenfach of any
  // frame is offered and the app doesn't check that one of another faculty was approved (gap `nebenfachFaculty` in the
  // Hauptfächer's catalogs).
  slotSources: [at("§ 1 Abs. 5 S. 1 und 3", "S. 176"), at("§ 1 Abs. 7", "S. 177"), at("§ 3 Abs. 1 S. 5", "S. 177")],
  gradeWording: "Fachnoten von Hauptfach und Nebenfach im Verhältnis 5 : 3; zwei Dezimalstellen, ohne Rundung",
  gradeSources: [at("§ 29 Abs. 2 S. 1", "S. 192"), at("§ 29 Abs. 2 S. 2", "S. 192"), at("§ 22 Abs. 3 S. 2", "S. 187")],
});
