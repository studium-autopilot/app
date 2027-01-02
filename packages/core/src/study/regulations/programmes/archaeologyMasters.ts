/**
 * The rules of the Institut für Ur- und Frühgeschichte und Archäologie des Mittelalters' three Masters over the whole study: Ur- und
 * Frühgeschichtliche Archäologie, Archäologie des Mittelalters und der Neuzeit (both AmtlBek 2020 Nr. 28) and Archaeology (AmtlBek
 * 2022 Nr. 22), all under the MRPO 2021, which the Besondere Teile take "in der jeweils geltenden Fassung". Read 02.01.2027. Two of
 * them say themselves that there is no deadline for the degree (§ 11); no source names a day for choosing a Profillinie.
 */
import type { StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE } from "./philSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

interface Master {
  catalogId: string;
  doc: string;
  year: number;
  po: { name: string; from: "WS 2021/22" | "WS 2022/23"; ref: string; page: string };
  admission: { wording: string; page: string };
  grade: { ungraded: string; ref: string; page: string };
}

const master = ({ catalogId, doc, year, po, admission, grade }: Master): StudyRules => {
  const bt = { doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` };
  return {
    catalogId,
    po: { name: po.name, from: po.from, until: null, sources: [{ ...bt, ref: po.ref, page: po.page }] },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: admission.wording,
        ects: 90,
        sources: [{ ...bt, ref: "§ 9", page: admission.page }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: `Schnitt aller benoteten Module nach CP gewichtet, ohne ${grade.ungraded}`,
      decimals: 2,
      cut: null,
      sources: [{ ...bt, ref: grade.ref, page: grade.page }, MRPO_GRADE],
    },
    additional: {
      maxEcts: 0,
      wording: "Zusätzliche CP nur, wo der Besondere Teil sie zulässt; dieser sieht keine vor",
      sources: [MRPO_ADDITIONAL],
    },
  };
};

export const ARCHAEOLOGY_MASTER_RULES: readonly StudyRules[] = [
  master({
    catalogId: "ma-ufg-po2021",
    doc: "BT M.A. Ur- und Frühgeschichtliche Archäologie 2020",
    year: 2020,
    po: { name: "PO 2021", from: "WS 2021/22", ref: "§ 14 S. 2", page: "S. 809" },
    admission: {
      wording: "Alle Module der Fachsemester 1 bis 3, mit Profillinie auch deren Module",
      page: "S. 808",
    },
    grade: { ungraded: "die Archäologische Praxis", ref: "§ 12", page: "S. 808" },
  }),
  master({
    catalogId: "ma-archaeologie-des-mittelalters-und-der-neuzeit-po2021",
    doc: "BT M.A. Archäologie des Mittelalters und der Neuzeit 2020",
    year: 2020,
    po: { name: "PO 2021", from: "WS 2021/22", ref: "§ 14 S. 2", page: "S. 801" },
    admission: {
      wording: "Alle Module der Fachsemester 1 bis 3, mit Profillinie auch deren Module",
      page: "S. 800",
    },
    grade: { ungraded: "die Praxis (Grabung und Bauforschung)", ref: "§ 12", page: "S. 801" },
  }),
  master({
    catalogId: "ma-archaeology-po2022",
    doc: "BT M.A. Archaeology 2022",
    year: 2022,
    po: { name: "PO 2022", from: "WS 2022/23", ref: "§ 11 S. 2", page: "S. 601" },
    admission: { wording: "Alle Module der Fachsemester 1 bis 3", page: "S. 601" },
    grade: { ungraded: "Archaeological Practice", ref: "§ 10", page: "S. 601" },
  }),
];
