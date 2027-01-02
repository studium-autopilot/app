/**
 * The exam rules of the Mathematisch-Naturwissenschaftliche Fakultät's programmes that still have an Allgemeiner Teil of their
 * own, from before the 2021 Rahmenordnungen: B.Sc. Physik (AT 2013), B.Sc. Chemie (AT 2014), M.Sc. Chemie (AT 2012), B.Sc.
 * Biochemie (AT 2014), M.Sc. Biochemistry (AT 2012), B.Sc. Nano-Science (AT 2013), M.Sc. Nano-Science (AT 2014), M.Sc.
 * Kognitionswissenschaft (AT 2012), M.Sc. Mathematik and Mathematical Physics (AT 2019) and M.Sc. Astro and Particle Physics
 * (AT 2017). Each with its
 * paragraph and the page of the Amtliche Bekanntmachungen it stands on (read 12.12.2026 and 02.01.2027); what an AT doesn't say is
 * null, never a Rahmenordnung's value. None of them has an Überdenkung, a deadline for a Nachteilsausgleich (the AT lets the
 * Prüfungsausschuss allow another form on a medical certificate) or a grace period for retakes; each counts a retake's deadline in
 * semesters after a failed attempt (which one, `fromPrevious` says).
 */
import { INFO_CERTIFICATE } from "./generalPartBuilders";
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
  /** Null where the day would be wrong for some of the programme's oral exams. */
  oralWorkingDays: number | null;
  retakes: readonly number[];
  /** Each retake's deadline counts from the failed attempt before it (`RetakeRule.fromPrevious`). */
  fromPrevious: boolean;
  paragraphs: Paragraphs;
  /** The department's deadline for the certificate, where its own page names one. */
  certificate?: IllnessRule["certificate"];
}

function ownPart({
  id,
  name,
  url,
  writtenWorkingDays,
  oralWorkingDays,
  retakes,
  fromPrevious,
  paragraphs,
  certificate = null,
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
    id: "chemie-msc-at2012",
    name: "AT Chemie M.Sc. 2012",
    url: `${SATZUNGEN}chemie-msc/`,
    writtenWorkingDays: 1,
    // Every exam of the programme is its own, so § 25 Abs. 5 (an imported exam follows its own programme) changes no day.
    oralWorkingDays: 3,
    // Two retakes, each "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden":
    // the B.Sc. Physik's wording, read the same way.
    retakes: [2, 2],
    fromPrevious: true,
    paragraphs: {
      withdrawal: ["§ 25 Abs. 1 S. 3 und 4", "S. 349"],
      illness: ["§ 25 Abs. 2", "S. 349"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 349"],
      retake: ["§ 19 Abs. 1 und 2", "S. 346 f."],
      passing: ["§ 14 Abs. 3, § 18 Abs. 1", "S. 343, 346"],
      inspection: ["§ 28 Abs. 2", "S. 351"],
      disadvantage: ["§ 10 Abs. 4", "S. 341"],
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
  ownPart({
    id: "kognitionswissenschaft-msc-at2012",
    name: "AT Kognitionswissenschaft M.Sc. 2012",
    url: `${SATZUNGEN}kognitionswissenschaft-msc/`,
    writtenWorkingDays: 1,
    // § 25 Abs. 1 S. 4 says three, but an exam imported from another programme follows that programme's ordinance (Abs. 5), and the
    // electives from the Informatik need six: no day rather than one that is three days too late.
    oralWorkingDays: null,
    // Two retakes, each "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden":
    // the B.Sc. Physik's wording, read the same way.
    retakes: [2, 2],
    fromPrevious: true,
    paragraphs: {
      withdrawal: ["§ 25 Abs. 1 S. 3", "S. 783"],
      illness: ["§ 25 Abs. 2", "S. 784"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 783 f."],
      retake: ["§ 19 Abs. 1 und 2", "S. 781"],
      passing: ["§ 14 Abs. 3, § 18 Abs. 1", "S. 778, 780"],
      inspection: ["§ 28 Abs. 2", "S. 785"],
      disadvantage: ["§ 10 Abs. 4", "S. 776"],
    },
    certificate: INFO_CERTIFICATE,
  }),
  ownPart({
    id: "mathmp-msc-at2019",
    name: "AT Mathematik und Mathematical Physics M.Sc. 2019",
    url: `${SATZUNGEN}mathematik-msc/`,
    writtenWorkingDays: 1,
    oralWorkingDays: 6,
    // The first retake "im spätestens übernächsten Semester" after the first failure, the second in the "übernächste Semester" after
    // the one the first was due in at the latest, whenever it was taken: both counted from the first failure.
    retakes: [2, 4],
    fromPrevious: false,
    paragraphs: {
      withdrawal: ["§ 22 Abs. 2 S. 1 und 2", "S. 65"],
      illness: ["§ 22 Abs. 3", "S. 65"],
      noShow: ["§ 22 Abs. 1, § 23 Abs. 1", "S. 65 f."],
      retake: ["§ 26 Abs. 1 und 2", "S. 67"],
      passing: ["§ 19 Abs. 3, § 21 Abs. 1", "S. 64 f."],
      inspection: ["§ 25 Abs. 2", "S. 67"],
      disadvantage: ["§ 18 Abs. 1", "S. 63"],
    },
  }),
  ownPart({
    id: "app-msc-at2017",
    name: "AT Astro and Particle Physics M.Sc. 2017",
    url: `${SATZUNGEN}astro-particle-physics-msc/`,
    writtenWorkingDays: 1,
    oralWorkingDays: 1,
    // Both retakes "spätestens jedoch im übernächsten Semester nach der erstmals nicht bestandenen Prüfung".
    retakes: [2, 2],
    fromPrevious: false,
    paragraphs: {
      withdrawal: ["§ 25 Abs. 1 S. 3 und 4", "S. 159"],
      illness: ["§ 25 Abs. 2", "S. 159"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 159 f."],
      retake: ["§ 19 Abs. 1 und 2", "S. 156 f."],
      passing: ["§ 14 Abs. 3, § 18 Abs. 1", "S. 154, 156"],
      inspection: ["§ 28 Abs. 2", "S. 161"],
      disadvantage: ["§ 10 Abs. 4", "S. 151"],
    },
  }),
  ownPart({
    id: "nano-science-bsc-at2013",
    name: "AT Nano-Science B.Sc. 2013",
    url: `${SATZUNGEN}nano-science-bsc/`,
    writtenWorkingDays: 1,
    // § 33 Abs. 1 S. 4 says three, but an exam imported from another programme follows that programme's ordinance (Abs. 5), and the
    // courses from Biologie, Chemie and Physik need up to six: no day rather than one that is three days too late.
    oralWorkingDays: null,
    // The B.Sc. Physik's wording, read the same way.
    retakes: [2, 2],
    fromPrevious: true,
    paragraphs: {
      withdrawal: ["§ 33 Abs. 1 S. 3", "S. 934"],
      illness: ["§ 33 Abs. 2", "S. 934"],
      noShow: ["§ 33 Abs. 1 und 3", "S. 934"],
      retake: ["§ 27 Abs. 1 und 2", "S. 931"],
      passing: ["§ 22 Abs. 3, § 26 Abs. 1", "S. 928, 930"],
      inspection: ["§ 36 Abs. 2", "S. 936"],
      disadvantage: ["§ 18 Abs. 4", "S. 925 f."],
    },
  }),
  ownPart({
    id: "nano-science-msc-at2014",
    name: "AT Nano-Science M.Sc. 2014",
    url: `${SATZUNGEN}nano-science-msc/`,
    writtenWorkingDays: 2,
    // § 25 Abs. 1 S. 4 says four; the same clause on imported exams (Abs. 5) as in the B.Sc., and the Focus Modules are made of them.
    oralWorkingDays: null,
    retakes: [2, 2],
    // Both retakes "spätestens jedoch im übernächsten Semester nach der erstmals nicht bestandenen Prüfung".
    fromPrevious: false,
    paragraphs: {
      withdrawal: ["§ 25 Abs. 1 S. 3", "S. 127"],
      illness: ["§ 25 Abs. 2", "S. 127"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 127"],
      retake: ["§ 19 Abs. 1 und 2", "S. 124"],
      passing: ["§ 14 Abs. 3, § 18 Abs. 1", "S. 121, 123"],
      inspection: ["§ 28 Abs. 2", "S. 129"],
      disadvantage: ["§ 10 Abs. 4", "S. 118"],
    },
  }),
];
