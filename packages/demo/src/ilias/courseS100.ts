/**
 * The two first-semester courses of the demo student (third semester): S100, the second attempt after a failed exam, and
 * B180, moved from the first semester. Lecturers appear only as chairs; every title and number is invented.
 */
import type { DemoDay } from "../dates";
import { sheet, slides, type DocumentRevision } from "../documents/files";
import { permalinkUrl } from "./markup";
import { weekPlan, weeklySessions } from "./sessions";
import type { CourseNode, FileNode } from "./tree";

import { s100ExtraBlocks, s100Tutorial } from "./courseS100Extra";
export { s100Tutorial };

const S100_HEADER = "S100 Mathematische Methoden der Wirtschaftswissenschaft";

const S100_TOPICS = [
  "Vektoren und Matrizen",
  "Lineare Gleichungssysteme",
  "Determinanten und Inverse",
  "Eigenschaften univariater Funktionen",
  "Ableitungen und Elastizitäten",
  "Optimierung univariater Funktionen",
  "Multivariate Funktionen",
  "Komparative Statik",
  "Optimierung multivariater Funktionen",
  "Optimierung unter Nebenbedingungen",
  "Lagrange-Methode in der Ökonomik",
  "Integralrechnung",
  "Integralrechnung: Konsumenten- und Produzentenrente",
  "Wiederholung und Klausurvorbereitung",
];

function file(
  ref: number,
  title: string,
  demo: FileNode["file"],
  days: number,
  minute: number,
  version?: number,
): FileNode {
  return { kind: "file", ref, title, file: demo, modified: { days, minute }, ...(version ? { version } : {}) };
}

/**
 * S100. Revision 2 also edits the course page (a room change) and adds a web link, so the demo's first refresh shows them under
 * "Neu und geändert" next to B180's new version. `wholeSemester`: a session for every lecture week (the real-size demo).
 */
export function s100Course(
  day: DemoDay,
  semester: string,
  revision: DocumentRevision,
  wholeSemester = false,
): CourseNode {
  const sessions = weeklySessions(day, {
    wholeSemester,
    course: 1,
    weekday: 1,
    startMinute: 615,
    endMinute: 705,
    label: "Sitzung",
    topics: S100_TOPICS,
    header: S100_HEADER,
    outline: (topic) => [
      {
        heading: "Lernziele",
        lines: [
          `Begriffe und Sätze zu „${topic}“ anwenden`,
          "Rechenwege an ökonomischen Beispielen nachvollziehen",
          "Typische Klausuraufgaben erkennen",
        ],
      },
      {
        heading: "Beispiel",
        lines: [
          "Gewinnfunktion G(x) = –2x² + 40x – 50",
          "G'(x) = –4x + 40 = 0, also x* = 10",
          "G''(x) = –4 < 0: Maximum, G(10) = 150",
        ],
      },
    ],
  });
  return {
    kind: "course",
    ref: 5310100,
    title: `S100 Mathematische Methoden der Wirtschaftswissenschaft - ${semester}`,
    moduleCode: "S100",
    description: "Vorlesung Mo 10–12 Uhr, Übung Mi 14–16 Uhr",
    intro:
      revision === 2
        ? "Willkommen! Folien, Übungsblätter und Altklausuren finden Sie hier. Fragen bitte ins Forum. Die Vorlesung ist ab sofort im Hörsaal 21."
        : "Willkommen! Folien, Übungsblätter und Altklausuren finden Sie hier. Fragen bitte ins Forum.",
    weekPlan: weekPlan(day, S100_TOPICS, {
      sheets: permalinkUrl("fold", 5310121),
      recording: (week) => `https://timms.example.org/tp/s100-${week}`,
    }),
    blocks: [
      {
        title: "Vorlesung",
        itemGroup: 5310110,
        rows: "_other",
        items: [
          {
            kind: "folder",
            type: "fold",
            ref: 5310111,
            title: "Vorlesungsfolien",
            description: "Folien zu jedem Kapitel",
            children: [
              file(
                5310112,
                "Folien Kapitel 1 – Lineare Algebra",
                slides(S100_HEADER, [
                  { heading: "Kapitel 1: Lineare Algebra", lines: [] },
                  {
                    heading: "Matrizen",
                    lines: [
                      "Eine m×n-Matrix hat m Zeilen und n Spalten",
                      "Matrizen gleicher Größe werden elementweise addiert",
                      "Produkt AB: Spaltenzahl von A = Zeilenzahl von B",
                    ],
                  },
                  {
                    heading: "Lineare Gleichungssysteme",
                    lines: [
                      "Ax = b mit quadratischem A",
                      "Eindeutig lösbar genau dann, wenn det(A) ungleich 0",
                      "Lösung mit dem Gauß-Verfahren",
                    ],
                  },
                ]),
                -27,
                545,
              ),
              file(
                5310113,
                "Folien Kapitel 2 – Eigenschaften univariater Funktionen",
                slides(S100_HEADER, [
                  { heading: "Kapitel 2: Eigenschaften univariater Funktionen", lines: [] },
                  {
                    heading: "Monotonie und Krümmung",
                    lines: [
                      "f' > 0: streng monoton steigend",
                      "f'' < 0: streng konkav",
                      "Wendepunkt: f'' wechselt das Vorzeichen",
                    ],
                  },
                  {
                    heading: "Elastizität",
                    lines: ["Elastizität: f'(x) · x / f(x)", "Betrag > 1: elastisch, Betrag < 1: unelastisch"],
                  },
                ]),
                -13,
                560,
              ),
              file(
                5310114,
                "Folien Kapitel 3 – Optimierung univariater Funktionen",
                slides(S100_HEADER, [
                  { heading: "Kapitel 3: Optimierung univariater Funktionen", lines: [] },
                  {
                    heading: "Notwendige Bedingung",
                    lines: ["Ist x* ein inneres lokales Extremum, so gilt f'(x*) = 0"],
                  },
                  {
                    heading: "Hinreichende Bedingung",
                    lines: [
                      "f'(x*) = 0 und f''(x*) < 0: lokales Maximum",
                      "f'(x*) = 0 und f''(x*) > 0: lokales Minimum",
                    ],
                  },
                  {
                    heading: "Anwendung: Gewinnmaximierung",
                    lines: ["Grenzerlös = Grenzkosten", "Prüfen Sie die Randpunkte des Definitionsbereichs"],
                  },
                ]),
                -1,
                707,
              ),
            ],
          },
          file(
            5310115,
            "Formelsammlung",
            sheet(S100_HEADER, [
              {
                heading: "Formelsammlung – Ableitungen",
                lines: [
                  "(x^n)' = n · x^(n–1)",
                  "(e^x)' = e^x",
                  "(ln x)' = 1/x",
                  "Kettenregel: (f(g(x)))' = f'(g(x)) · g'(x)",
                ],
              },
              {
                heading: "Formelsammlung – Optimierung",
                lines: [
                  "Lagrange-Funktion: L = f(x, y) – Lambda · (g(x, y) – c)",
                  "Bedingungen: dL/dx = 0, dL/dy = 0, g(x, y) = c",
                ],
              },
            ]),
            -30,
            480,
          ),
        ],
      },
      { title: "Sitzungen", rows: "sess", items: sessions },
      ...s100ExtraBlocks(revision),
    ],
  };
}

/** The exercise group the student belongs to; it also appears in "Meine Kurse und Gruppen". */
