/**
 * The exam rules of the Mathematisch-Naturwissenschaftliche Fakultät's programmes that still have an Allgemeiner Teil of their
 * own, from before the 2021 Rahmenordnungen: B.Sc. Physik (AT 2013). Each with its paragraph and the page of the Amtliche
 * Bekanntmachungen it stands on (read 12.12.2026); what an AT doesn't say is null, never a Rahmenordnung's value. None of them has an Überdenkung, a deadline for a
 * Nachteilsausgleich (the AT lets the Prüfungsausschuss allow another form on a medical certificate) or a grace period for
 * retakes; each counts a retake's deadline in semesters after the failed attempt before it.
 */
import type { ExamProcedure, RuleSource } from "./types";

const SATZUNGEN = "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";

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
  paragraphs: Paragraphs;
}

function ownPart({ id, name, url, writtenWorkingDays, oralWorkingDays, retakes, fromPrevious, paragraphs }: OwnPart): ExamProcedure {
  const source = ([ref, page]: [string, string]): RuleSource => ({ doc: name, ref, page, kind: "ordinance", url });
  return {
    id,
    name,
    withdrawal: { writtenWorkingDays, oralWorkingDays, saturdayCounts: false, sources: [source(paragraphs.withdrawal)] },
    illness: { sources: [source(paragraphs.illness)], certificate: null },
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
    // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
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
];
