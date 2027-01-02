/**
 * The Fachbereich Asien- und Orientwissenschaften' general part for its three-year B.A. programmes with Flexibilitätsfenster
 * (AmtlBek 2012 Nr. 15 S. 1116 ff., amended 2013 Nr. 17 and 2019 Nr. 14), which carries Sinologie/Chinese Studies. The window itself
 * was for starts before WS 2013/14; what is left is the three-year combination of `aow2012` on this ordinance's own pages. Read
 * 02.01.2027.
 */
import type { RuleSource } from "../../regulations/types";
import { oldBaFrame } from "./oldBa";
import type { Frame } from "./types";

const DOC = "AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster 2012";
const at = (ref: string, page: string): RuleSource => ({
  doc: DOC,
  ref,
  page,
  kind: "ordinance",
  url: "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2012/",
});

export const AOW_2012_MF: Frame = oldBaFrame({
  id: "aow2012-mf",
  name: DOC,
  slotSources: [at("§ 1 Abs. 5", "S. 1117"), at("§ 3 Abs. 1 bis 3", "S. 1118")],
  gradeSources: [at("§ 29 Abs. 2", "S. 1133"), at("§ 22 Abs. 3 S. 2", "S. 1129")],
});
