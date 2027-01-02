/**
 * The rules of the B.Sc. Medizintechnik, which Tübingen and Stuttgart run together, over the whole study: its Besondere Teile of
 * 2020, 2024 and 2025 beside the BRPO, and the joint Prüfungsamt's page. All exams, Stuttgart's too, are registered in Alma.
 */
import { btMt2020, btMt2024, btMt2025, mtOffice } from "../generalPartsMedizintechnikPflege";
import type { RuleSource, StudyRules } from "../types";

interface Version {
  year: 2020 | 2024 | 2025;
  from: StudyRules["po"]["from"];
  until: StudyRules["po"]["until"];
  validity: readonly RuleSource[];
  /** All modules of the first four semesters: their CP together. */
  admissionEcts: number;
  admission: RuleSource;
  allExams: RuleSource;
  grade: RuleSource;
  thesis: RuleSource;
  improve: RuleSource;
  /** More CP than the degree asks for. */
  additional: RuleSource;
}

const rules = (version: Version): StudyRules => ({
  catalogId: `bsc-medizintechnik-po${version.year}`,
  po: { name: `PO ${version.year}`, from: version.from, until: version.until, sources: version.validity },
  procedure: `brpo2021-medizintechnik-${version.year}`,
  allExamsBy: { studySemester: 10, sources: [version.allExams] },
  trackChoice: null,
  thesis: {
    admission: {
      wording: `Alle Module des 1. bis 4. Fachsemesters, zusammen ${version.admissionEcts} CP. Die Zulassung beantragst du per Mail beim Prüfungsamt`,
      ects: version.admissionEcts,
      sources: [version.admission, mtOffice("Bachelorarbeit")],
    },
    allocation: null,
  },
  abroadApplication: null,
  grade: {
    wording: "Nach CP gewichtet, das Abschlussmodul doppelt",
    decimals: 2,
    cut: null,
    sources: [version.grade],
  },
  additional: { maxEcts: null, wording: "nur aus den Modulen des Studiengangs", sources: [version.additional] },
  further: [
    {
      title: "Prüfungen in Stuttgart",
      wording:
        "Alle Prüfungen, auch die der Universität Stuttgart, meldest du in Alma an. Ort und Zeit stehen in der Prüfungsauflistung, die das Prüfungsamt jedes Semester veröffentlicht",
      sources: [mtOffice("Prüfungsanmeldung, Downloads")],
    },
    {
      title: "Krank am Prüfungstag",
      wording:
        "Am selben Tag per Mail beim Prüfungsamt krankmelden und die Prüfung nennen. Das Attest muss innerhalb einer Woche im Original dort sein, auf der Vorlage des Prüfungsamts. Zum nächsten Termin meldest du dich selbst neu an",
      sources: [mtOffice("Atteste")],
    },
    {
      title: "Note verbessern",
      wording:
        "Mit 96 CP zum Vorlesungsbeginn des 5. Fachsemesters kannst du bestandene Prüfungen in höchstens zwei Modulen einmal wiederholen, spätestens zum übernächsten Termin. Die bessere Note zählt. Antrag beim Prüfungsamt",
      sources: [version.improve],
    },
    {
      title: "Zeit für die Bachelorarbeit",
      wording:
        "Höchstens fünf Monate ab der Ausgabe des Themas. Abgabe als PDF per Mail beim Prüfungsamt; es zählt der Eingang der Mail",
      sources: [version.thesis, mtOffice("Bachelorarbeit")],
    },
  ],
});

export const MEDIZINTECHNIK_RULES: readonly StudyRules[] = [
  rules({
    year: 2025,
    from: "WS 2025/26",
    until: null,
    validity: [btMt2025("§ 20 S. 2", "S. 239")],
    admissionEcts: 120,
    admission: btMt2025("§ 12", "S. 236"),
    allExams: btMt2025("§ 13", "S. 236"),
    grade: btMt2025("§ 14", "S. 236"),
    thesis: btMt2025("§ 11 Abs. 2 und 3", "S. 235 f."),
    improve: btMt2025("§ 10", "S. 235"),
    additional: btMt2025("§ 2 Abs. 3", "S. 230"),
  }),
  rules({
    year: 2024,
    from: "WS 2024/25",
    until: "2030-09-30",
    validity: [btMt2024("§ 20 S. 2", "S. 482"), btMt2025("§ 20 S. 3 und 4", "S. 239")],
    admissionEcts: 120,
    admission: btMt2024("§ 12", "S. 479"),
    allExams: btMt2024("§ 13", "S. 480"),
    grade: btMt2024("§ 14", "S. 480"),
    thesis: btMt2024("§ 11 Abs. 2 und 3", "S. 479"),
    improve: btMt2024("§ 10", "S. 478 f."),
    additional: btMt2024("§ 2 Abs. 3", "S. 475"),
  }),
  rules({
    year: 2020,
    from: "WS 2020/21",
    until: "2029-09-30",
    validity: [btMt2020("§ 27 S. 2", "S. 201"), btMt2024("§ 20 S. 3 und 4", "S. 482")],
    admissionEcts: 126,
    admission: btMt2020("§ 19", "S. 199"),
    allExams: btMt2020("§ 22", "S. 200"),
    grade: btMt2020("§ 24", "S. 200"),
    thesis: btMt2020("§ 18 Abs. 2 und 4", "S. 198 f."),
    improve: btMt2020("§ 14", "S. 197"),
    additional: btMt2020("§ 2 Abs. 2 S. 4", "S. 191"),
  }),
];
