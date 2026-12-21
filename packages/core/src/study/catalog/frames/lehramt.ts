/**
 * The Lehramt Gymnasium's general parts: B.Ed. 2015 (AmtlBek 2015 Nr. 14) and M.Ed. 2018 (AmtlBek 2018 Nr. 20). Two subjects and
 * the Bildungswissenschaften, the thesis weighted on its own. Read 13.12.2026 in the cumulated versions of 05.08.2026.
 */
import { atBed as bed, atMed as med } from "../../regulations/lehramtSources";
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const BT_BIWI_BED: RuleSource = {
  doc: "BT B.Ed. Bildungswissenschaften",
  ref: "§ 6",
  page: "S. 494",
  kind: "ordinance",
  url: `${AMTLBEK}2015/`,
};
const BT_IV_BED: RuleSource = {
  doc: "BT IV B.Ed. Vorleistungen Masterstudium",
  ref: "§ 1 Abs. 2 S. 1",
  page: "S. 366",
  kind: "ordinance",
  url: `${AMTLBEK}2020/`,
};

const SUBJECTS = [
  { role: "subject", count: 2 },
  { role: "education", count: 1 },
] as const;

export const BED_2015: Frame = {
  id: "bed2015",
  name: "AT B.Ed. 2015",
  // Two subjects of 81 CP, the Bildungswissenschaften 12 CP, the Bachelorarbeit 6 CP.
  slots: { roles: SUBJECTS, sources: [bed("§ 1 Abs. 4"), bed("§ 3 Abs. 3 S. 1")] },
  // Part of the subject it is written in; none in the Bildungswissenschaften.
  thesis: { roles: ["subject"], weight: 5, sources: [bed("§ 1 Abs. 5 S. 2"), BT_BIWI_BED, bed("§ 21 Abs. 2 S. 1")] },
  grade: {
    weights: { subject: 43, education: 9 },
    decimals: 1,
    cut: true,
    wording: "Fächer je 43 %, Bildungswissenschaften 9 %, Bachelorarbeit 5 %; eine Dezimalstelle, ohne Rundung",
    sources: [bed("§ 21 Abs. 2 S. 1"), bed("§ 21 Abs. 2 S. 2"), bed("§ 14 Abs. 3 S. 2")],
  },
  // The Vorleistungen Masterstudium, each subject's own modules of the M.Ed. (its BT), up to 24 CP for the degree as a whole.
  additional: {
    maxEcts: 24,
    wording: "Vorleistungen Masterstudium, in beiden Fächern und den Bildungswissenschaften zusammen",
    sources: [BT_IV_BED],
  },
  combination: { sources: [bed("§ 3 Abs. 2")] },
};

export const MED_2018: Frame = {
  id: "med2018",
  name: "AT M.Ed. 2018",
  // Two subjects of 28 CP, the Bildungswissenschaften 33 CP, the Schulpraxissemester 16 CP (under the Bildungswissenschaften'
  // rules, § 3a S. 1) and the Masterarbeit 15 CP.
  slots: { roles: SUBJECTS, sources: [med("§ 1 Abs. 4"), med("§ 3 Abs. 3 S. 1"), med("§ 3a S. 1")] },
  // In a subject or in the Bildungswissenschaften, by the student's choice, binding once the application reaches that board.
  thesis: { roles: ["subject", "education"], weight: 14, sources: [med("§ 1 Abs. 5 S. 2-4"), med("§ 17 Abs. 1 S. 1")] },
  grade: {
    weights: { subject: 27, education: 32 },
    decimals: 1,
    cut: true,
    wording: "Fächer je 27 %, Bildungswissenschaften 32 %, Masterarbeit 14 %; eine Dezimalstelle, ohne Rundung",
    sources: [med("§ 21 Abs. 2 S. 1"), med("§ 21 Abs. 2 S. 2")],
  },
  additional: {
    maxEcts: 21,
    wording: "in beiden Fächern und den Bildungswissenschaften zusammen",
    sources: [med("§ 1 Abs. 4 S. 4")],
  },
  combination: { sources: [med("§ 3 Abs. 2")] },
};
