/**
 * The exam rules of the general parts the department's programmes follow: BRPO 2021 (B.Sc.), KRPO 2021 (Nebenfach), MRPO 2021
 * (M.Sc.), and the Lehramt's B.Ed. (2015) and M.Ed. (2018) general parts. Each with its paragraph and the page of the Amtliche
 * Bekanntmachungen it stands on (read 11.11.2026). The three working days for a certificate are the Studienfachberatung's FAQs
 * (Bachelor and Master), never the ordinance's. The three Rahmenordnungen are the university's, for every department's programmes:
 * another department's take them as `-uni`, without Wirtschaftswissenschaft's FAQ, or with its own department's certificate
 * deadline (`-psychologie`). Unconfirmed: the B.Ed.'s twelve working days stand in its general part, but
 * whether they apply to a Wirtschaftswissenschaft exam imported from a B.Sc. (§ 25 Abs. 6) the texts don't settle. Programmes of
 * other departments that keep a general part of their own from before 2021 have it here too, with its own name (a Fachbereich's,
 * such as Asien- und Orientwissenschaften', under that Fachbereich's name).
 */
import { MATHNAT_GENERAL_PARTS } from "./generalPartsMathNat";
import { AT_BED, AT_MED, atBed, atMed, type LehramtRef } from "./lehramtSources";
import { BT_ADVANCED_BIOCHEMISTRY_2026, BT_PHYSIK_MSC_2025 } from "./programmes/mathnatSources";
import type { ExamProcedure, IllnessRule, RuleSource } from "./types";

const ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/fachbereich-wirtschaftswissenschaft/downloads/";
const FAQS =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft/studium/service-beratung/studienfachberatung/";
const FAQ: RuleSource = { doc: "FAQ der Studienfachberatung", ref: "Prüfungen", kind: "office", url: `${FAQS}faqs-bachelor/` };
const FAQ_MASTER: RuleSource = { doc: "FAQ der Studienfachberatung (Master)", ref: "Prüfungen", kind: "office", url: `${FAQS}faqs-master/` };

/** Psychologie's Klausuren page: "Ein Attest muss bis zum 3. Tag nach der verpassten Prüfung beim Prüfungsamt vorliegen" (read 12.12.2026). */
const PSY_KLAUSUREN: RuleSource = {
  doc: "Website des Fachbereichs",
  ref: "Klausuren",
  kind: "website",
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/psychologie/studium/im-studium/klausuren/",
};
const PSY_CERTIFICATE: IllnessRule["certificate"] = { calendarDays: 3, sources: [PSY_KLAUSUREN] };

/** Where the university publishes the Rahmenordnungen for every department: Amtliche Bekanntmachungen Nr. 4/2021. */
const AMTLBEK_2021 = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/";

const at =
  (doc: string, url = ORDINANCES) =>
  (ref: string, page: string): RuleSource => ({ doc, ref, page, kind: "ordinance", url });

/** Where the examinations office publishes the Philosophische Fakultät's ordinances, the programmes' own general parts included. */
const PHIL_ORDINANCES = "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
/** AT B.A. Computerlinguistik, AmtlBek 2014 Nr. 11 S. 475-494, amended AmtlBek 2016 Nr. 23 S. 667-668. */
const clBa = at("AT B.A. Computerlinguistik 2014", PHIL_ORDINANCES);
const clBa2016 = at("AT B.A. Computerlinguistik, Änderung 2016", PHIL_ORDINANCES);
/** AT for the Fachbereich Neuphilologie's M.A. programmes, AmtlBek 2017 Nr. 7 S. 197-214 (§ 1 Abs. 1 Nr. 11: Computerlinguistik). */
const neuphilMa = at("AT M.A. Neuphilologie 2017", PHIL_ORDINANCES);
/** AT M.A. Medienwissenschaft, AmtlBek 2019 Nr. 1 S. 31-49. */
const mewMa = at("AT M.A. Medienwissenschaft 2019", PHIL_ORDINANCES);

/**
 * AT B.A. Asien- und Orientwissenschaften ohne Flexibilitätsfenster, AmtlBek 2012 Nr. 15 S. 1088-1108, amended AmtlBek 2019 Nr. 14
 * S. 374-376 (Koreanistik, Ethnologie, Indologie).
 */
const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const aowBa = at("AT B.A. Asien- und Orientwissenschaften 2012", `${AMTLBEK}2012/`);
const aowBa2019 = at("AT B.A. Asien- und Orientwissenschaften, Änderung 2019", `${AMTLBEK}2019/`);

/**
 * BRPO, KRPO and MRPO 2021 share their exam paragraphs word for word; only the pages differ. `certificate`: the days for the
 * certificate where a department names them (its Studienfachberatung, its website); the ordinance alone gives none.
 */
function rahmenordnung(id: string, name: string, pages: Record<string, string>, certificate: IllnessRule["certificate"], url = ORDINANCES): ExamProcedure {
  const source = at(name, url);
  return {
    id,
    name,
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 6,
      saturdayCounts: false,
      sources: [source("§ 22 Abs. 1", pages.withdrawal as string)],
    },
    illness: {
      sources: [source("§ 22 Abs. 2 und 4", pages.illness as string)],
      certificate,
    },
    noShow: { sources: [source("§ 22 Abs. 3, § 23 Abs. 1", pages.noShow as string)] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 4],
      graceWeeks: 4,
      passedRepeatable: false,
      sources: [source("§ 26 Abs. 1, 2, 6 und 7", pages.retake as string)],
    },
    passing: { passedUpTo: 4, averageDecimals: 2, averageCut: true, sources: [source("§ 19 Abs. 3, § 21 Abs. 1", pages.passing as string)] },
    inspection: { withinWeeks: 4, sources: [source("§ 25 Abs. 2 und 3", pages.inspection as string)] },
    reconsideration: { sources: [source("§ 19 Abs. 5", pages.reconsideration as string)] },
    disadvantage: { weeksBefore: 4, sources: [source("§ 18 Abs. 3", pages.disadvantage as string)] },
  };
}

/** The Lehramt's general parts: their own paragraphs, retakes counted from the first failure, no Überdenkung, no deadline for a Nachteilsausgleich. */
function lehramt(id: string, name: string, writtenWorkingDays: number, unconfirmed: boolean, source: (ref: LehramtRef) => RuleSource): ExamProcedure {
  return {
    id,
    name,
    withdrawal: {
      writtenWorkingDays,
      oralWorkingDays: id === "bed2015" ? 4 : 6,
      saturdayCounts: false,
      sources: [source("§ 25 Abs. 2")],
      ...(unconfirmed ? { unconfirmed: true as const } : {}),
    },
    illness: { sources: [source("§ 25 Abs. 3")], certificate: null },
    noShow: { sources: [source("§ 25 Abs. 1 und 4")] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [source("§ 19 Abs. 1 und 2")],
    },
    passing: { passedUpTo: 4, averageDecimals: 1, averageCut: true, sources: [source("§ 14 Abs. 3, § 18 Abs. 1")] },
    inspection: { withinWeeks: 4, sources: [source("§ 28 Abs. 2 und 3")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [source("§ 10 Abs. 4")] },
  };
}

/**
 * The B.A. Erziehungswissenschaft's own general part (AmtlBek 1/2013, S. 7–24), as its Erste Änderungssatzung (AmtlBek 17/2018,
 * S. 690–694) left it: seven working days to withdraw, retakes in the next two semesters, no grace weeks, no Überdenkung and no
 * deadline for a Nachteilsausgleich. None of it comes from the Rahmenordnungen.
 */
const EW_ORDINANCES =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/erziehungswissenschaft/downloads/pruefungsordnungen/";
const atEw = at("AT B.A. Erziehungswissenschaft 2012", EW_ORDINANCES);
const atEw2018 = at("AT B.A. Erziehungswissenschaft 2012, Änderung 2018", EW_ORDINANCES);
const EW_BA_2012: ExamProcedure = {
  id: "ew-ba2012",
  name: "AT B.A. Erziehungswissenschaft 2012",
  withdrawal: { writtenWorkingDays: 7, oralWorkingDays: 7, saturdayCounts: false, sources: [atEw("§ 30 Abs. 1 S. 3 und 4", "S. 22")] },
  illness: { sources: [atEw("§ 30 Abs. 2", "S. 22")], certificate: null },
  noShow: { sources: [atEw("§ 30 Abs. 1 und 3", "S. 22")] },
  retake: { maxAttempts: 3, withinSemesters: [2, 2], graceWeeks: null, passedRepeatable: false, sources: [atEw("§ 24 Abs. 1, 2 und 6", "S. 19 f.")] },
  passing: { passedUpTo: 4, averageDecimals: 2, averageCut: true, sources: [atEw("§ 19 Abs. 3", "S. 16"), atEw2018("§ 23 Abs. 1", "S. 690")] },
  inspection: { withinWeeks: 4, sources: [atEw("§ 33 Abs. 2", "S. 23 f.")] },
  reconsideration: null,
  disadvantage: { weeksBefore: null, sources: [atEw("§ 15 Abs. 4", "S. 14")] },
};

/**
 * MRPO 2021 with M.Sc. Physik PO 2025 § 8 (AmtlBek 9/2025 S. 164): the first retake by the next semester, the second within six
 * months of the first retake's result, except for students with a six-semester Bachelor, who keep MRPO § 26. The app doesn't know
 * which Bachelor a student has, so it dates no retake and gives both cases.
 */
function physikMaster(): ExamProcedure {
  const mrpo = rahmenordnung("mrpo2021-physik-msc", "MRPO 2021", MRPO_PAGES, null, AMTLBEK_2021);
  return {
    ...mrpo,
    retake: {
      ...mrpo.retake,
      withinSemesters: [],
      wording:
        "1. Wiederholung spätestens im folgenden Semester, die 2. innerhalb von 6 Monaten nach dem Ergebnis der 1.; mit sechssemestrigem Bachelor wie MRPO § 26: die 1. spätestens im 2. Semester nach der Prüfung, die 2. im 4.",
      sources: [{ ...BT_PHYSIK_MSC_2025, ref: "§ 8", page: "S. 164" }, ...mrpo.retake.sources],
    },
  };
}

/**
 * MRPO 2021 with M.Sc. Advanced Biochemistry PO 2026 § 9 (AmtlBek 16/2026 S. 341): the first retake "spätestens im ersten Semester
 * nach dem ersten, nichtbestandenen Versuch", the second "abweichend von § 26 Abs. 2 Sätze 1 und 2 MRPO, spätestens ein Semester
 * nach der ersten Wiederholungsprüfung". The rest of § 26, its grace weeks too, stays.
 */
function advancedBiochemistryMaster(): ExamProcedure {
  const mrpo = rahmenordnung("mrpo2021-advanced-biochemistry-msc", "MRPO 2021", MRPO_PAGES, null, AMTLBEK_2021);
  return {
    ...mrpo,
    retake: {
      ...mrpo.retake,
      withinSemesters: [1, 1],
      fromPrevious: true,
      sources: [{ ...BT_ADVANCED_BIOCHEMISTRY_2026, ref: "§ 9", page: "S. 341" }, ...mrpo.retake.sources],
    },
  };
}

const BRPO_PAGES = { withdrawal: "S. 79 f.", illness: "S. 80", noShow: "S. 80", retake: "S. 82", passing: "S. 79", inspection: "S. 81", reconsideration: "S. 79", disadvantage: "S. 78" };
const KRPO_PAGES = { withdrawal: "S. 102", illness: "S. 102", noShow: "S. 102 f.", retake: "S. 104", passing: "S. 101 f.", inspection: "S. 104", reconsideration: "S. 101 f.", disadvantage: "S. 100" };
const MRPO_PAGES = { withdrawal: "S. 124", illness: "S. 124", noShow: "S. 124 f.", retake: "S. 126", passing: "S. 123 f.", inspection: "S. 126", reconsideration: "S. 123 f.", disadvantage: "S. 123" };

export const GENERAL_PARTS: readonly ExamProcedure[] = [
  rahmenordnung("brpo2021", "BRPO 2021", BRPO_PAGES, { workingDays: 3, sources: [FAQ] }),
  rahmenordnung("krpo2021", "KRPO 2021", KRPO_PAGES, { workingDays: 3, sources: [FAQ] }),
  // The Master FAQ's "nur während der Anmeldephase abmelden" is outdated (it still gives the old address). § 22 Abs. 1 gives the
  // working day before a written exam and the sixth before an oral one, Saturdays not counted; the Prüfungsamt's Fristen page for
  // the whole Fachbereich also ends a written exam's withdrawal the day before, though it says "einen Tag", not "Werktag" (read
  // 05.12.2026). Shown to students (Philip, 05.12.).
  rahmenordnung("mrpo2021", "MRPO 2021", MRPO_PAGES, { workingDays: 3, sources: [FAQ_MASTER] }),
  // The same ordinances for another department's programmes, without a FAQ's certificate deadline (a department whose own FAQ
  // names one gets an entry of its own with that source).
  rahmenordnung("brpo2021-uni", "BRPO 2021", BRPO_PAGES, null, AMTLBEK_2021),
  rahmenordnung("krpo2021-uni", "KRPO 2021", KRPO_PAGES, null, AMTLBEK_2021),
  rahmenordnung("mrpo2021-uni", "MRPO 2021", MRPO_PAGES, null, AMTLBEK_2021),
  rahmenordnung("brpo2021-psychologie", "BRPO 2021", BRPO_PAGES, PSY_CERTIFICATE, AMTLBEK_2021),
  rahmenordnung("mrpo2021-psychologie", "MRPO 2021", MRPO_PAGES, PSY_CERTIFICATE, AMTLBEK_2021),
  // Their pages with every Lehramt subject's citations of the same general parts (`lehramtSources.ts`).
  lehramt("bed2015", AT_BED.doc, 12, true, atBed),
  lehramt("med2018", AT_MED.doc, 1, false, atMed),
  physikMaster(),
  advancedBiochemistryMaster(),
  // Programmes with an Allgemeiner Teil of their own.
  EW_BA_2012,
  ...MATHNAT_GENERAL_PARTS,
  // Computerlinguistik's own general parts, from before the Rahmenordnungen: ten working days' withdrawal in the B.A., each retake
  // by the semester after next counted from the first failure, no Überdenkung, no grace weeks, no deadline for a Nachteilsausgleich.
  {
    id: "at-cl-ba-2014",
    name: "AT B.A. Computerlinguistik 2014",
    withdrawal: { writtenWorkingDays: 10, oralWorkingDays: 10, saturdayCounts: false, sources: [clBa("§ 33 Abs. 1 S. 3 und 4", "S. 491 f.")] },
    illness: { sources: [clBa("§ 33 Abs. 2", "S. 492")], certificate: null },
    noShow: { sources: [clBa("§ 33 Abs. 1 und 3", "S. 491 f.")] },
    retake: {
      maxAttempts: 2,
      withinSemesters: [2],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [clBa("§ 27 Abs. 1 und 6", "S. 489"), clBa2016("Art. 1 Nr. 10 (§ 27 Abs. 2 S. 1)", "S. 668")],
    },
    passing: { passedUpTo: 4, averageDecimals: 2, averageCut: true, sources: [clBa("§ 22 Abs. 3 S. 2, § 26 Abs. 1, § 29 Abs. 2", "S. 486, 488, 490")] },
    inspection: { withinWeeks: 4, sources: [clBa("§ 36 Abs. 2", "S. 493")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [clBa("§ 18 Abs. 4", "S. 483")] },
  },
  {
    id: "at-neuphil-ma-2017",
    name: "AT M.A. Neuphilologie 2017",
    withdrawal: { writtenWorkingDays: 1, oralWorkingDays: 3, saturdayCounts: false, sources: [neuphilMa("§ 25 Abs. 1 S. 3 und 4", "S. 212")] },
    illness: { sources: [neuphilMa("§ 25 Abs. 2", "S. 212")], certificate: null },
    noShow: { sources: [neuphilMa("§ 25 Abs. 1 und 3", "S. 211 f.")] },
    retake: { maxAttempts: 3, withinSemesters: [2, 2], graceWeeks: null, passedRepeatable: false, sources: [neuphilMa("§ 19 Abs. 1, 2 und 6", "S. 209")] },
    passing: { passedUpTo: 4, averageDecimals: 2, averageCut: true, sources: [neuphilMa("§ 14 Abs. 3 S. 2, § 18 Abs. 1, § 21 Abs. 2", "S. 206, 208, 210")] },
    inspection: { withinWeeks: 4, sources: [neuphilMa("§ 28 Abs. 2", "S. 214")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [neuphilMa("§ 10 Abs. 4", "S. 203")] },
  },
  // The M.A. Medienwissenschaft's own general part of 2019, for its PO 2019 (the PO 2026 follows the MRPO): each retake by the
  // semester after next counted from the first failure, no Überdenkung, no grace weeks, no deadline for a Nachteilsausgleich.
  {
    id: "at-mew-ma-2019",
    name: "AT M.A. Medienwissenschaft 2019",
    withdrawal: { writtenWorkingDays: 1, oralWorkingDays: 3, saturdayCounts: false, sources: [mewMa("§ 25 Abs. 1 S. 3 und 4", "S. 46")] },
    illness: { sources: [mewMa("§ 25 Abs. 2", "S. 46")], certificate: null },
    noShow: { sources: [mewMa("§ 25 Abs. 1 und 3", "S. 46")] },
    retake: { maxAttempts: 3, withinSemesters: [2, 2], graceWeeks: null, passedRepeatable: false, sources: [mewMa("§ 19 Abs. 1, 2 und 6", "S. 43 f.")] },
    passing: { passedUpTo: 4, averageDecimals: 2, averageCut: true, sources: [mewMa("§ 14 Abs. 3 S. 2, § 18 Abs. 1, § 21 Abs. 2", "S. 40, 43, 45")] },
    inspection: { withinWeeks: 4, sources: [mewMa("§ 28 Abs. 2", "S. 48")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [mewMa("§ 10 Abs. 4", "S. 38")] },
  },
  // The FB Asien- und Orientwissenschaften' B.A. general part: three working days' withdrawal before an oral exam, each retake by
  // the semester after next counted from the failed one, no Überdenkung, no grace weeks, no deadline for a Nachteilsausgleich. The
  // Orientierungsprüfung's exams have one retake only (§ 9), which the part's catalog notes.
  {
    id: "aow-ba2012",
    name: "AT B.A. Asien- und Orientwissenschaften 2012",
    withdrawal: { writtenWorkingDays: 1, oralWorkingDays: 3, saturdayCounts: false, sources: [aowBa("§ 33 Abs. 1 S. 3 und 4", "S. 1105")] },
    illness: { sources: [aowBa("§ 33 Abs. 2", "S. 1106")], certificate: null },
    noShow: { sources: [aowBa("§ 33 Abs. 1 und 3", "S. 1105 f.")] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [aowBa("§ 27 Abs. 1, 2 und 6", "S. 1103")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [aowBa("§ 22 Abs. 3 S. 2, § 26 Abs. 1", "S. 1100, 1102"), aowBa2019("Art. 2 Nr. 1 (§ 26 Abs. 1 S. 1)", "S. 375")],
    },
    inspection: { withinWeeks: 4, sources: [aowBa("§ 36 Abs. 2", "S. 1107")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [aowBa("§ 18 Abs. 4", "S. 1097 f.")] },
  },
];
