/**
 * The Juristische Fakultät's own exam rules. For the Bachelor-Nebenfach Rechtswissenschaft (AT 2020, AmtlBek 2020 Nr. 3, S. 38–53):
 * juristische Punkte, passed from 4, one retake by the semester after next, no Überdenkung, no Nachteilsausgleich deadline. None of
 * it comes from the KRPO, which governs the Hauptfach beside it. For the Staatsexamen: its StudPrO 2019 with the JAPrO, whose exams each
 * have rules of their own, so most of them are words here (`wording`) and give no exam a date.
 */
import type { ExamProcedure, RuleSource } from "./types";

export const AMTLBEK_2020 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2020/";

const at = (ref: string, page: string): RuleSource => ({
  doc: "AT Nebenfach Rechtswissenschaft 2020",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2020,
});

export const JURA_NF_2020: ExamProcedure = {
  id: "jura-nf2020",
  name: "AT Nebenfach Rechtswissenschaft 2020",
  withdrawal: {
    writtenWorkingDays: 1,
    oralWorkingDays: 6,
    saturdayCounts: false,
    sources: [at("§ 27 Abs. 1 S. 3 und 4", "S. 50")],
  },
  illness: { sources: [at("§ 27 Abs. 2", "S. 50")], certificate: null },
  noShow: { sources: [at("§ 27 Abs. 1 S. 1 und 2, Abs. 3", "S. 50 f.")] },
  // "einmal wiederholt", "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch im übernächsten Semester",
  // else "nicht ausreichend (0 Punkte)"; a passed exam is never repeated.
  retake: {
    maxAttempts: 2,
    withinSemesters: [2],
    graceWeeks: null,
    passedRepeatable: false,
    sources: [at("§ 22 Abs. 1 S. 1, Abs. 2, Abs. 6", "S. 48 f.")],
  },
  passing: {
    passedFrom: 4,
    averageDecimals: 2,
    averageCut: true,
    sources: [at("§ 18 Abs. 2 und 3, § 21 Abs. 1", "S. 47 f.")],
  },
  inspection: { withinWeeks: 4, sources: [at("§ 30 Abs. 1", "S. 52")] },
  reconsideration: null,
  // § 14 (4): longer time or another form on application, with a medical certificate; § 28 (2): longer retake deadlines for a long
  // illness or a disability. Neither sets a time before the exam.
  disadvantage: { weeksBefore: null, sources: [at("§ 14 Abs. 4", "S. 44"), at("§ 28 Abs. 2", "S. 51")] },
};

/** The faculty's page with the StudPrO's Lesefassung (Stand 16.12.2024), the Studienplan and the JAPrO. */
export const JURA_ORDINANCES =
  "https://uni-tuebingen.de/fakultaeten/juristische-fakultaet/studium/studienfachberatung/studien-und-pruefungsordnungen-und-weitere-ausbildungsvorschriften/";
/** The Landesjustizprüfungsamt's page with the JAPrO. */
export const LJPA_LAW =
  "https://jum.baden-wuerttemberg.de/de/justiz/justizpruefungsamt/juristenausbildung-und-pruefungen/ausbildungs-und-pruefungsrecht";

export const studPro = (ref: string, page: string): RuleSource => ({
  doc: "StudPrO 2019",
  ref,
  page,
  kind: "ordinance",
  url: JURA_ORDINANCES,
});
/** The state office's page on the Staatsprüfung. */
const LJPA_EXAM =
  "https://jum.baden-wuerttemberg.de/de/justiz/justizpruefungsamt/juristenausbildung-und-pruefungen/staatspruefung-in-der-ersten-juristischen-pruefung";
export const ljpa = (ref: string): RuleSource => ({
  doc: "Landesjustizprüfungsamt",
  ref,
  kind: "office",
  url: LJPA_EXAM,
});
/** The state's announcement of a Staatsprüfung, which alone sets the last day to apply. */
export const announcement = (ref: string, page: string): RuleSource => ({
  doc: "Ausschreibung Frühjahr 2027",
  ref,
  page,
  kind: "office",
  url: LJPA_EXAM,
});
export const japro = (ref: string, page: string): RuleSource => ({
  doc: "JAPrO 2019",
  ref,
  page,
  kind: "ordinance",
  url: LJPA_LAW,
});

/** The university's Satzung on the LL.B. within the law degree, in force since 18.08.2026, and the faculty's page with the form. */
export const llb = (ref: string, page: string): RuleSource => ({
  doc: "LL.B.-Satzung 2026",
  ref,
  page,
  kind: "ordinance",
  url: "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2026/",
});
export const llbPage: RuleSource = {
  doc: "Juristische Fakultät, Integrierter Bachelor of Laws",
  kind: "website",
  url: "https://uni-tuebingen.de/fakultaeten/juristische-fakultaet/studium/im-studium/integrierter-bachelor-of-laws-llb/",
};

export const JURA_STUDPRO_2019: ExamProcedure = {
  id: "jura-studpro2019",
  name: "StudPrO 2019",
  // Calendar days, and only for the exams the faculty registers in Alma: the Universitätsprüfung (§ 21) and the Staatsprüfung follow the JAPrO.
  withdrawal: {
    writtenWorkingDays: null,
    oralWorkingDays: null,
    saturdayCounts: true,
    wording:
      "Klausuren der Übungen und der Grundlagenfächer: Abmeldung in Alma bis einen Tag vorher. Melde dich in einer Übung für Anfänger nie von nur einer der beiden Klausuren ab: Wer nur eine mitschreibt, hat in diesem Fach einen Fehlversuch in der Zwischenprüfung. Bei Krankheit angemeldet bleiben und den Rücktritt beantragen",
    sources: [
      {
        doc: "Hinweise der Juristischen Fakultät in Alma",
        ref: "WS 2026/27",
        kind: "office",
        url: "https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=showCourseCatalog-flow&periodId=237&path=title%3A19400%7Ctitle%3A19409",
      },
      {
        doc: "Prüfungsamt der Juristischen Fakultät",
        ref: "Attest bei Prüfungsunfähigkeit",
        kind: "office",
        url: "https://uni-tuebingen.de/fakultaeten/juristische-fakultaet/einrichtungen/pruefungsamt/informationen-und-formulare/",
      },
    ],
  },
  illness: {
    wording:
      "Krank: unverzüglich zurücktreten, mit ärztlichem Attest; eine Arbeitsunfähigkeitsbescheinigung reicht in der Regel nicht aus. Für Universitätsprüfung und Staatsprüfung gelten eigene Regeln (Studium, Regeln und Fristen)",
    sources: [studPro("§ 23a Abs. 1 und 2", "S. 13")],
    certificate: null,
  },
  noShow: {
    wording:
      "Eine der beiden Klausuren einer Übung für Anfänger nicht mitgeschrieben, ohne genehmigten Rücktritt: Dieser Teil der Zwischenprüfung ist nicht bestanden und lässt sich nur einmal wiederholen",
    sources: [studPro("§ 5 Abs. 2 S. 2, § 6 Abs. 1 S. 3", "S. 3")],
  },
  // No source limits how often an Übung may be tried, so nothing here says so.
  retake: {
    maxAttempts: null,
    withinSemesters: [],
    wording:
      "Orientierungsprüfung: nicht bestandene Teile einmal und nur im folgenden Fachsemester, im Grundlagenfach höchstens drei Klausuren. Zwischenprüfung: jeder Teil einmal. Universitätsprüfung und Staatsprüfung: je einmal",
    graceWeeks: null,
    passedRepeatable: false,
    sources: [
      studPro("§ 3 Abs. 1", "S. 2"),
      studPro("§ 6 Abs. 1 S. 3", "S. 4"),
      studPro("§ 20 Abs. 6", "S. 12"),
      japro("§ 21 Abs. 1", "S. 15"),
    ],
  },
  passing: {
    passedFrom: 4,
    averageDecimals: 2,
    averageCut: true,
    sources: [studPro("§ 5 Abs. 2 S. 1, § 20 Abs. 3 und 4", "S. 3, 12"), japro("§ 15, § 19 Abs. 3", "S. 12, 14")],
  },
  // Six months to ask for the Universitätsprüfung's file (§ 23), no time after the result: said with that exam (`further`).
  inspection: { withinWeeks: null, sources: [studPro("§ 23", "S. 12")] },
  reconsideration: { sources: [studPro("§ 2 Abs. 5, § 4 Abs. 5 S. 3", "S. 2 f.")] },
  disadvantage: {
    weeksBefore: 1,
    // The Staatsprüfung's, as the Landesjustizprüfungsamt asks for it on its page (Abschnitt 4).
    weeksBeforeOf: { StP: 4 },
    wording:
      "Antrag möglichst frühzeitig, mindestens eine Woche vor der Prüfung. Für die Staatsprüfung gelten eigene Regeln (Studium, Regeln und Fristen)",
    sources: [studPro("§ 31 Abs. 3", "S. 17"), ljpa("Abschnitt 4")],
  },
};
