/**
 * The Fachbereich Asien- und Orientwissenschaften' general part for its B.A. programmes with Flexibilitätsfenster (AmtlBek 2012
 * Nr. 15 S. 1116 ff., amended AmtlBek 2019 Nr. 14 S. 377 f.), which Sprachen, Geschichte und Kulturen des Nahen Ostens follows:
 * the same combination as its sister without one (`aow2012.ts`), in a document of its own. Read 02.01.2027.
 */
import type { RuleSource } from "../../regulations/types";
import { oldBaFrame } from "./oldBa";
import type { Frame } from "./types";

const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster 2012",
  ref,
  page,
  kind: "ordinance",
  url: "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2012/",
});

export const AOW_MF_2012: Frame = oldBaFrame({
  id: "aow-mf2012",
  name: "AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster 2012",
  slotSources: [at("§ 3 Abs. 2 S. 1", "S. 1118")],
  gradeSources: [at("§ 29 Abs. 2", "S. 1133"), at("§ 22 Abs. 3 S. 2", "S. 1129")],
});
