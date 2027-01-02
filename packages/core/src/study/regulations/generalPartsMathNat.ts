/**
 * The exam rules of the Mathematisch-Naturwissenschaftliche Fakultät's programmes that still have an Allgemeiner Teil of their
 * own, from before the 2021 Rahmenordnungen: B.Sc. Physik (AT 2013), B.Sc. Chemie (AT 2014), B.Sc. Biochemie (AT 2014),
 * B.Sc. Biologie (AT 2012) and M.Sc. Biochemistry (AT 2012). Each with its paragraph and the page of the Amtliche Bekanntmachungen it stands on (read
 * 12.12.2026); what an AT doesn't say is null, never a Rahmenordnung's value. None of them has an Überdenkung, a deadline for a
 * Nachteilsausgleich (the AT lets the Prüfungsausschuss allow another form on a medical certificate) or a grace period for
 * retakes; each counts a retake's deadline in semesters after a failed attempt (which one, `fromPrevious` says).
 */
import { BIO_CERTIFICATE } from "./generalPartBuilders";
import type { ExamProcedure, IllnessRule, RuleSource } from "./types";

const SATZUNGEN =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";

interface Paragraphs {
  withdrawal: [string, string];
  illness: [string, string];
  noShow: [string, string];
  retake: [string, string];
  passing: [string, string];
  inspection: [string, string];
  disadvantage: [string, string];
}

interface OwnPart {
  id: string;
  name: string;
  url: string;
  writtenWorkingDays: number;
  oralWorkingDays: number;
  retakes: readonly number[];
  /** Each retake's deadline counts from the failed attempt before it (`RetakeRule.fromPrevious`). */
  fromPrevious: boolean;
  /** The department's own deadline for a medical certificate, where its FAQ names one. */
  certificate?: IllnessRule["certificate"];
  paragraphs: Paragraphs;
}

/** An Allgemeiner Teil from before 2021: what these older texts share, with each one's days, retakes and pages. */
export function ownPart({
  id,
  name,
  url,
  writtenWorkingDays,
  oralWorkingDays,
  retakes,
  fromPrevious,
  certificate = null,
  paragraphs,
}: OwnPart): ExamProcedure {
  const source = ([ref, page]: [string, string]): RuleSource => ({ doc: name, ref, page, kind: "ordinance", url });
  return {
    id,
    name,
    withdrawal: {
      writtenWorkingDays,
      oralWorkingDays,
      saturdayCounts: false,
      sources: [source(paragraphs.withdrawal)],
    },
    illness: { sources: [source(paragraphs.illness)], certificate },
    noShow: { sources: [source(paragraphs.noShow)] },
    retake: {
      maxAttempts: retakes.length + 1,
      withinSemesters: retakes,
      ...(fromPrevious ? { fromPrevious: true as const } : {}),
      graceWeeks: null,
      passedRepeatable: false,
      sources: [source(paragraphs.retake)],
    },
    passing: { passedUpTo: 4, averageDecimals: 2, averageCut: true, sources: [source(paragraphs.passing)] },
    inspection: { withinWeeks: 4, sources: [source(paragraphs.inspection)] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [source(paragraphs.disadvantage)] },
  };
}

export const MATHNAT_GENERAL_PARTS: readonly ExamProcedure[] = [
  ownPart({
    id: "physik-bsc-at2013",
    name: "AT Physik B.Sc. 2013",
    url: `${SATZUNGEN}physik-bsc/`,
    writtenWorkingDays: 1,
    oralWorkingDays: 3,
    // Two retakes (§ 27 Abs. 1 S. 1), each "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem
    // darauf folgenden Semester" (Abs. 2 S. 1). A failed first retake is the failed exam the second follows: where the AT means
    // the first attempt it says so ("Erstprüfung", Abs. 4), as the faculty's Biochemie AT 2014 does ("erstmals nicht bestanden").
    retakes: [2, 2],
    fromPrevious: true,
    paragraphs: {
      withdrawal: ["§ 33 Abs. 1 S. 3 und 4", "S. 783"],
      illness: ["§ 33 Abs. 2", "S. 783"],
      noShow: ["§ 33 Abs. 1 und 3", "S. 783"],
      retake: ["§ 27 Abs. 1 und 2", "S. 780"],
      passing: ["§ 22 Abs. 3, § 26 Abs. 1", "S. 777, 779"],
      inspection: ["§ 36 Abs. 2", "S. 785"],
      disadvantage: ["§ 18 Abs. 4", "S. 774"],
    },
  }),
  ownPart({
    id: "chemie-bsc-at2014",
    name: "AT Chemie B.Sc. 2014",
    url: `${SATZUNGEN}chemie-bsc/`,
    writtenWorkingDays: 1,
    oralWorkingDays: 3,
    // "im selben Semester oder in dem … folgenden Semester, spätestens jedoch im übernächsten Semester nach dem vorangegangenen
    // erfolglosen Prüfungsversuch".
    retakes: [2, 2],
    fromPrevious: true,
    paragraphs: {
      withdrawal: ["§ 30 Abs. 1 S. 3 und 4", "S. 67"],
      illness: ["§ 30 Abs. 2", "S. 67"],
      noShow: ["§ 30 Abs. 1 und 3", "S. 67"],
      retake: ["§ 24 Abs. 1 und 2", "S. 64"],
      // § 23 Abs. 1 as the 1. Änderungssatzung (AmtlBek 10/2019, S. 311) rewrote it: 4,0 or "bestanden", each part of a module.
      passing: ["§ 19 Abs. 3; § 23 Abs. 1 i. d. F. der 1. ÄndS 2019", "S. 61; AmtlBek 10/2019 S. 311"],
      inspection: ["§ 33 Abs. 2", "S. 69"],
      disadvantage: ["§ 15 Abs. 4", "S. 58"],
    },
  }),
  ownPart({
    id: "biochemie-bsc-at2014",
    name: "AT Biochemie B.Sc. 2014",
    url: `${SATZUNGEN}biochemie-bsc/`,
    writtenWorkingDays: 5,
    oralWorkingDays: 5,
    retakes: [2, 2],
    // Both retakes "spätestens jedoch im übernächsten Semester nach der erstmals nicht bestandenen Prüfung".
    fromPrevious: false,
    paragraphs: {
      withdrawal: ["§ 30 Abs. 1 S. 3 und 4", "S. 226"],
      illness: ["§ 30 Abs. 2", "S. 226"],
      noShow: ["§ 30 Abs. 1 und 3", "S. 226"],
      retake: ["§ 24 Abs. 1 und 2", "S. 223"],
      passing: ["§ 19 Abs. 3, § 23 Abs. 1", "S. 219, 222"],
      inspection: ["§ 33 Abs. 2", "S. 228"],
      disadvantage: ["§ 15 Abs. 4", "S. 217"],
    },
  }),
  ownPart({
    id: "biologie-bsc-at2012",
    name: "AT Biologie B.Sc. 2012",
    url: `${SATZUNGEN}biologie-bsc/`,
    writtenWorkingDays: 1,
    oralWorkingDays: 3,
    // As in the Physik AT 2013, word for word.
    retakes: [2, 2],
    fromPrevious: true,
    certificate: BIO_CERTIFICATE,
    paragraphs: {
      withdrawal: ["§ 33 Abs. 1 S. 3 und 4", "S. 1280"],
      illness: ["§ 33 Abs. 2", "S. 1280"],
      noShow: ["§ 33 Abs. 1 und 3", "S. 1280"],
      retake: ["§ 27 Abs. 1, 2 und 6", "S. 1278"],
      passing: ["§ 22 Abs. 3, § 26 Abs. 1", "S. 1275, 1277"],
      inspection: ["§ 36 Abs. 2", "S. 1282"],
      disadvantage: ["§ 18 Abs. 4", "S. 1272"],
    },
  }),
  ownPart({
    id: "biochemistry-msc-at2012",
    name: "AT Biochemistry M.Sc. 2012",
    url: `${SATZUNGEN}biochemistry-msc/`,
    writtenWorkingDays: 4,
    oralWorkingDays: 4,
    // One retake only: "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden".
    retakes: [2],
    fromPrevious: false,
    paragraphs: {
      withdrawal: ["§ 25 Abs. 1 S. 3 und 4", "S. 371"],
      illness: ["§ 25 Abs. 2", "S. 371"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 371"],
      retake: ["§ 19 Abs. 1 und 2", "S. 368 f."],
      passing: ["§ 14 Abs. 3, § 18 Abs. 1", "S. 365, 368"],
      inspection: ["§ 28 Abs. 2", "S. 373"],
      disadvantage: ["§ 10 Abs. 4", "S. 363"],
    },
  }),
];
