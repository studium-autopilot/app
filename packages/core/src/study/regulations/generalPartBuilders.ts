/**
 * The exam rules of the general parts the department's programmes follow: BRPO 2021 (B.Sc.), KRPO 2021 (Nebenfach), MRPO 2021
 * (M.Sc.), and the Lehramt's B.Ed. (2015) and M.Ed. (2018) general parts. Each with its paragraph and the page of the Amtliche
 * Bekanntmachungen it stands on (read 11.11.2026). The three working days for a certificate are the Studienfachberatung's FAQs
 * (Bachelor and Master), never the ordinance's. The three Rahmenordnungen are the university's, for every department's programmes:
 * another department's take them as `-uni`, without Wirtschaftswissenschaft's FAQ, or with its own department's certificate
 * deadline (`-psychologie`, `-informatik`, `-biologie`, `-zith`). Unconfirmed, so the app shows no date: the B.Ed.'s last day to
 * withdraw, on which the sources contradict each other (read 02.01.2027). Its general part, never amended there: "bis einschließlich
 * zwölf Werktage (ohne Samstage) vor dem ersten Tag des Prüfungstermins", an oral exam "am vierten Werktag" (§ 25 Abs. 2, S. 488).
 * The Prüfungsamt of the natural sciences, for the seven subjects it is responsible for (`-mnf`, `-biologie`, `-informatik`): "Bis
 * 23:59 Uhr am Tag vor der Prüfung (MNF-Sonderregelung)"; the Zentrum für Islamische Theologie for its B.A., B.Ed., M.A. and M.Ed.
 * (`-zith`): "bis einschließlich einen Werktag (ohne Samstage) vor der Prüfung", an oral one three, where KRPO and the M.Ed.'s general
 * part say six. The other subjects' offices name no day, so nothing but the ordinance is cited for them. An exam imported from a B.Sc. follows that
 * programme's rule (§ 25 Abs. 6). Programmes of other departments that keep a general part of their own from before 2021 have it
 * here too, with its own name.
 */

import type { LehramtRef } from "./lehramtSources";
import { BT_ADVANCED_BIOCHEMISTRY_2026, BT_PHYSIK_MSC_2025 } from "./programmes/mathnatSources";
import type { ExamProcedure, IllnessRule, RuleSource } from "./types";

const ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/fachbereich-wirtschaftswissenschaft/downloads/";
const FAQS =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft/studium/service-beratung/studienfachberatung/";
export const FAQ: RuleSource = {
  doc: "FAQ der Studienfachberatung",
  ref: "Prüfungen",
  kind: "office",
  url: `${FAQS}faqs-bachelor/`,
};
export const FAQ_MASTER: RuleSource = {
  doc: "FAQ der Studienfachberatung (Master)",
  ref: "Prüfungen",
  kind: "office",
  url: `${FAQS}faqs-master/`,
};

/** Psychologie's Klausuren page: "Ein Attest muss bis zum 3. Tag nach der verpassten Prüfung beim Prüfungsamt vorliegen" (read 12.12.2026). */
const PSY_KLAUSUREN: RuleSource = {
  doc: "Website des Fachbereichs",
  ref: "Klausuren",
  kind: "website",
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/psychologie/studium/im-studium/klausuren/",
};
export const PSY_CERTIFICATE: IllnessRule["certificate"] = { calendarDays: 3, sources: [PSY_KLAUSUREN] };

/**
 * Informatik's semester leaflet ("Informationen zum aktuellen Semester incl. Anmeldemodalitäten", on its downloads page):
 * "innerhalb von 3 Werktagen nach dem Prüfungstermin dem Prüfungsamt ein ärztliches Attest vorlegen" (read 22.12.2026).
 */
const INFO_ANMELDEMODALITAETEN: RuleSource = {
  doc: "Website des Fachbereichs",
  ref: "Anmeldemodalitäten",
  kind: "website",
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/informatik/studium/studierende/downloads/informationen-und-formulare/",
};
export const INFO_CERTIFICATE: IllnessRule["certificate"] = { workingDays: 3, sources: [INFO_ANMELDEMODALITAETEN] };

/**
 * Biologie's general FAQ ("FAQ Studium allgemein", covering B.Sc., M.Sc., B.Ed. and M.Ed.): "Reichen Sie innerhalb von drei
 * Werktagen ein Attest beim Prüfungsamt Biologie ein" (read 22.12.2026).
 */
const BIO_FAQ: RuleSource = {
  doc: "FAQ des Fachbereichs",
  ref: "Studium allgemein",
  kind: "office",
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/biologie/faqs/studium-allg/",
};
export const BIO_CERTIFICATE: IllnessRule["certificate"] = { workingDays: 3, sources: [BIO_FAQ] };

/**
 * The Zentrum für Islamische Theologie's page on Modulprüfungen, for its B.A., B.Ed. and M.Ed.: who falls ill after the last day to
 * withdraw tells the Prüfungsfachberatung in writing "unverzüglich (spätestens am Tag nach der Säumnis)", with the certificate (read
 * 29.12.2026).
 */
export const ZITH_MODULPRUEFUNGEN: RuleSource = {
  doc: "Website des Zentrums für Islamische Theologie",
  ref: "Modulprüfungen",
  kind: "website",
  url: "https://uni-tuebingen.de/de/57483",
};
export const ZITH_CERTIFICATE: IllnessRule["certificate"] = { calendarDays: 1, sources: [ZITH_MODULPRUEFUNGEN] };

/** What contradicts the B.Ed.'s general part on the last day to withdraw (the quotes: this file's head). */
export const MNF_WITHDRAWAL: RuleSource = {
  doc: "Website des Prüfungsamts",
  ref: "Fristen naturwissenschaftlicher Fächer",
  kind: "office",
  url: "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/naturwissenschaftliche-faecher-und-mathematik/fristen-pruefungsanmeldung-und-bachelor-masterarbeit/",
};

/** Where the university publishes the Rahmenordnungen for every department: Amtliche Bekanntmachungen Nr. 4/2021. */
export const AMTLBEK_2021 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/";

export const MRPO_PAGES = {
  withdrawal: "S. 124",
  illness: "S. 124",
  noShow: "S. 124 f.",
  retake: "S. 126",
  passing: "S. 123 f.",
  inspection: "S. 126",
  reconsideration: "S. 123 f.",
  disadvantage: "S. 123",
};

export const at =
  (doc: string, url = ORDINANCES) =>
  (ref: string, page: string): RuleSource => ({ doc, ref, page, kind: "ordinance", url });

/** Where the examinations office publishes the Philosophische Fakultät's ordinances, the programmes' own general parts included. */
const PHIL_ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
/** AT B.A. Computerlinguistik, AmtlBek 2014 Nr. 11 S. 475-494, amended AmtlBek 2016 Nr. 23 S. 667-668. */
export const clBa = at("AT B.A. Computerlinguistik 2014", PHIL_ORDINANCES);
export const clBa2016 = at("AT B.A. Computerlinguistik, Änderung 2016", PHIL_ORDINANCES);
/** AT for the Fachbereich Neuphilologie's M.A. programmes, AmtlBek 2017 Nr. 7 S. 197-214 (§ 1 Abs. 1 Nr. 11: Computerlinguistik). */
export const neuphilMa = at("AT M.A. Neuphilologie 2017", PHIL_ORDINANCES);
/** AT M.A. Medienwissenschaft, AmtlBek 2019 Nr. 1 S. 31-49. */
export const mewMa = at("AT M.A. Medienwissenschaft 2019", PHIL_ORDINANCES);

/**
 * BRPO, KRPO and MRPO 2021 share their exam paragraphs word for word; only the pages differ. `certificate`: the days for the
 * certificate where a department names them (its Studienfachberatung, its website); the ordinance alone gives none.
 */
export function rahmenordnung(
  id: string,
  name: string,
  pages: Record<string, string>,
  certificate: IllnessRule["certificate"],
  url = ORDINANCES,
): ExamProcedure {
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
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [source("§ 19 Abs. 3, § 21 Abs. 1", pages.passing as string)],
    },
    inspection: { withinWeeks: 4, sources: [source("§ 25 Abs. 2 und 3", pages.inspection as string)] },
    reconsideration: { sources: [source("§ 19 Abs. 5", pages.reconsideration as string)] },
    disadvantage: { weeksBefore: 4, sources: [source("§ 18 Abs. 3", pages.disadvantage as string)] },
  };
}

/** KRPO for the ZITh's B.A.: its page agrees on a written exam's last day and names three working days for an oral one, not six. */
export const zithBachelor = (krpo: ExamProcedure): ExamProcedure => ({
  ...krpo,
  withdrawal: {
    ...krpo.withdrawal,
    oralUnconfirmed: true,
    sources: [...krpo.withdrawal.sources, ZITH_MODULPRUEFUNGEN],
  },
});

/**
 * The Lehramt's general parts: their own paragraphs, retakes counted from the first failure, no Überdenkung, no deadline for a
 * Nachteilsausgleich. `doubt`: the last day to withdraw isn't certain, for all exams or the oral ones, and whose page says another.
 */
export function lehramt(
  id: string,
  name: string,
  writtenWorkingDays: number,
  doubt: { exams: "all" | "oral"; office?: RuleSource } | null,
  source: (ref: LehramtRef) => RuleSource,
  certificate: IllnessRule["certificate"] = null,
): ExamProcedure {
  return {
    id,
    name,
    withdrawal: {
      writtenWorkingDays,
      oralWorkingDays: id.startsWith("bed2015") ? 4 : 6,
      saturdayCounts: false,
      sources: [source("§ 25 Abs. 2"), ...(doubt?.office ? [doubt.office] : [])],
      ...(doubt?.exams === "all" ? { unconfirmed: true as const } : {}),
      ...(doubt?.exams === "oral" ? { oralUnconfirmed: true as const } : {}),
    },
    illness: { sources: [source("§ 25 Abs. 3")], certificate },
    noShow: { sources: [source("§ 25 Abs. 1 und 4")] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [source("§ 19 Abs. 1 und 2")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 1,
      averageCut: true,
      sources: [source("§ 14 Abs. 3, § 18 Abs. 1")],
    },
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
export const EW_BA_2012: ExamProcedure = {
  id: "ew-ba2012",
  name: "AT B.A. Erziehungswissenschaft 2012",
  withdrawal: {
    writtenWorkingDays: 7,
    oralWorkingDays: 7,
    saturdayCounts: false,
    sources: [atEw("§ 30 Abs. 1 S. 3 und 4", "S. 22")],
  },
  illness: { sources: [atEw("§ 30 Abs. 2", "S. 22")], certificate: null },
  noShow: { sources: [atEw("§ 30 Abs. 1 und 3", "S. 22")] },
  retake: {
    maxAttempts: 3,
    // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
    withinSemesters: [2, 2],
    fromPrevious: true,
    graceWeeks: null,
    passedRepeatable: false,
    sources: [atEw("§ 24 Abs. 1, 2 und 6", "S. 19 f.")],
  },
  passing: {
    passedUpTo: 4,
    averageDecimals: 2,
    averageCut: true,
    sources: [atEw("§ 19 Abs. 3", "S. 16"), atEw2018("§ 23 Abs. 1", "S. 690")],
  },
  inspection: { withinWeeks: 4, sources: [atEw("§ 33 Abs. 2", "S. 23 f.")] },
  reconsideration: null,
  disadvantage: { weeksBefore: null, sources: [atEw("§ 15 Abs. 4", "S. 14")] },
};

/**
 * MRPO 2021 with M.Sc. Physik PO 2025 § 8 (AmtlBek 9/2025 S. 164): the first retake by the next semester, the second within six
 * months of the first retake's result, except for students with a six-semester Bachelor, who keep MRPO § 26. The app doesn't know
 * which Bachelor a student has, so it dates no retake and gives both cases.
 */
export function physikMaster(): ExamProcedure {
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
export function advancedBiochemistryMaster(): ExamProcedure {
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
