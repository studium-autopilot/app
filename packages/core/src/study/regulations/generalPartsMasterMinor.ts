/**
 * The exam rules of Masters and Nebenfächer that keep an Allgemeiner Teil of their own from before the 2021 Rahmenordnungen: the two
 * sport Masters and the M.A. Soziologie with the focus on empirical research (2018), the Nebenfächer Evangelische Theologie (2014),
 * Naturwissenschaftliche Archäologie and Paläoanthropologie (2015). Each with its paragraph and the page of the Amtliche
 * Bekanntmachungen it stands on (read 02.01.2027). None has an Überdenkung, a deadline for a Nachteilsausgleich or a grace period
 * for retakes.
 */
import { ownPart } from "./generalPartsMathNat";
import type { ExamProcedure } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

/** "Spätestens jedoch im übernächsten Semester nach der erstmals nicht bestandenen Prüfung": both retakes count from the first failure. */
const FROM_FIRST = { retakes: [2, 2], fromPrevious: false };
/** "In dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden": each from the one before. */
const FROM_EACH = { retakes: [2, 2], fromPrevious: true };

/** The two sport Masters' general parts are one text, printed twice 23 pages apart. */
const sport = (id: string, programme: string, page: (sportManagement: number) => number): ExamProcedure =>
  ownPart({
    id,
    name: `AT M.Sc. ${programme} 2018`,
    url: `${AMTLBEK}2018/`,
    writtenWorkingDays: 1,
    oralWorkingDays: 3,
    ...FROM_FIRST,
    paragraphs: {
      withdrawal: ["§ 25 Abs. 1 S. 3 und 4", `S. ${page(678)}`],
      illness: ["§ 25 Abs. 2", `S. ${page(678)}`],
      noShow: ["§ 25 Abs. 1 und 3", `S. ${page(677)} f.`],
      retake: ["§ 19 Abs. 1, 2 und 6", `S. ${page(675)}`],
      passing: ["§ 14 Abs. 3 S. 2, § 18 Abs. 1", `S. ${page(672)}, ${page(674)}`],
      inspection: ["§ 28 Abs. 2", `S. ${page(680)}`],
      disadvantage: ["§ 10 Abs. 4", `S. ${page(669)}`],
    },
  });

/** The two Nebenfächer of the Institut für Naturwissenschaftliche Archäologie have one text, too. */
const archaeology = (
  id: string,
  subject: string,
  pages: { exam: string; retake: string; cut: string; inspection: string; disadvantage: string },
): ExamProcedure =>
  ownPart({
    id,
    name: `AT Nebenfach ${subject} 2015`,
    url: `${AMTLBEK}2015/`,
    writtenWorkingDays: 1,
    oralWorkingDays: 1,
    ...FROM_EACH,
    paragraphs: {
      withdrawal: ["§ 27 Abs. 1 S. 3 und 4", pages.exam],
      illness: ["§ 27 Abs. 2", pages.exam],
      noShow: ["§ 27 Abs. 1 und 3", pages.exam],
      retake: ["§ 22 Abs. 1, 2 und 6", pages.retake],
      passing: ["§ 18 Abs. 3 S. 2, § 21 Abs. 1", pages.cut],
      inspection: ["§ 30 Abs. 1", pages.inspection],
      disadvantage: ["§ 14", pages.disadvantage],
    },
  });

export const MASTER_MINOR_GENERAL_PARTS: readonly ExamProcedure[] = [
  sport("sportmanagement-msc2018", "Sportmanagement", (page) => page),
  sport("sportwissenschaft-msc2018", "Sportwissenschaft", (page) => page - 23),
  ownPart({
    id: "soz-ma2018",
    name: "AT M.A. Soziologie (empirische Sozialforschung) 2018",
    url: `${AMTLBEK}2018/`,
    writtenWorkingDays: 1,
    oralWorkingDays: 6,
    ...FROM_FIRST,
    paragraphs: {
      withdrawal: ["§ 25 Abs. 1 S. 3 und 4", "S. 340"],
      illness: ["§ 25 Abs. 2", "S. 341"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 340 f."],
      retake: ["§ 19 Abs. 1, 2 und 6", "S. 338"],
      passing: ["§ 14 Abs. 3 S. 2, § 18 Abs. 1", "S. 334, 337"],
      inspection: ["§ 28 Abs. 2", "S. 342"],
      disadvantage: ["§ 10 Abs. 4", "S. 332"],
    },
  }),
  ownPart({
    id: "evtheol-nf2014",
    name: "AT Nebenfach Evangelische Theologie 2014",
    url: `${AMTLBEK}2014/`,
    writtenWorkingDays: 1,
    oralWorkingDays: 1,
    ...FROM_EACH,
    paragraphs: {
      withdrawal: ["§ 27 Abs. 1 S. 3 und 4", "S. 348"],
      illness: ["§ 27 Abs. 2", "S. 348"],
      noShow: ["§ 27 Abs. 1 und 3", "S. 347 f."],
      retake: ["§ 22 Abs. 1, 2 und 6", "S. 345 f."],
      passing: ["§ 18 Abs. 3 S. 2, § 21 Abs. 1", "S. 343, 345"],
      inspection: ["§ 30 Abs. 1", "S. 350"],
      disadvantage: ["§ 14 Abs. 4", "S. 341"],
    },
  }),
  archaeology("nwa-nf2015", "Naturwissenschaftliche Archäologie", {
    exam: "S. 739",
    retake: "S. 736 f.",
    cut: "S. 735, 736",
    inspection: "S. 741",
    disadvantage: "S. 732",
  }),
  archaeology("palaeo-nf2015", "Paläoanthropologie", {
    exam: "S. 718 f.",
    retake: "S. 716 f.",
    cut: "S. 714, 716",
    inspection: "S. 720",
    disadvantage: "S. 712",
  }),
];
