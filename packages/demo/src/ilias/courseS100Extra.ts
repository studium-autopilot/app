/**
 * The two first-semester courses of the demo student (third semester): S100, the second attempt after a failed exam, and
 * B180, moved from the first semester. Lecturers appear only as chairs; every title and number is invented.
 */

import { exerciseSheet, sheet, slides, type DocumentRevision } from "../documents/files";

import type { Block, FileNode, FolderNode } from "./tree";

const S100_HEADER = "S100 Mathematische Methoden der Wirtschaftswissenschaft";

const s100Sheet = (number: number, topic: string, tasks: readonly (readonly string[])[]) =>
  exerciseSheet(S100_HEADER, `Übungsblatt ${number} – ${topic}`, tasks);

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
export function s100ExtraBlocks(revision: DocumentRevision): Block[] {
  return [
    {
      title: "Übung",
      itemGroup: 5310120,
      rows: "_other",
      items: [
        {
          kind: "folder",
          type: "fold",
          ref: 5310121,
          title: "Übungsblätter",
          children: [
            {
              kind: "folder",
              type: "fold",
              ref: 5310122,
              title: "Lösungen",
              children: [
                file(
                  5310123,
                  "Lösung Übungsblatt 1",
                  sheet(S100_HEADER, [
                    {
                      heading: "Lösung Übungsblatt 1",
                      lines: ["Aufgabe 1: AB = ((7, 10), (15, 22))", "Aufgabe 2: x = 2, y = –1"],
                    },
                  ]),
                  -20,
                  600,
                ),
                file(
                  5310124,
                  "Lösung Übungsblatt 2",
                  sheet(S100_HEADER, [
                    {
                      heading: "Lösung Übungsblatt 2",
                      lines: ["Aufgabe 1: det(A) = –2, A ist invertierbar", "Aufgabe 2: Rang 2"],
                    },
                  ]),
                  -13,
                  600,
                ),
                file(
                  5310125,
                  "Lösung Übungsblatt 3",
                  sheet(S100_HEADER, [
                    {
                      heading: "Lösung Übungsblatt 3",
                      lines: [
                        "Aufgabe 1: Elastizität –0,5 bei p = 4 (unelastisch)",
                        "Aufgabe 2: f ist für x > 0 streng konkav",
                      ],
                    },
                  ]),
                  -6,
                  600,
                ),
              ],
            },
            file(
              5310126,
              "Übungsblatt 1",
              s100Sheet(1, "Matrizen", [
                ["Berechnen Sie AB für A = ((1, 2), (3, 4)) und B = A."],
                ["Lösen Sie 2x + y = 3, x – y = 3."],
              ]),
              -28,
              840,
            ),
            file(
              5310127,
              "Übungsblatt 2",
              s100Sheet(2, "Determinanten", [
                ["Berechnen Sie det(A) für A = ((1, 2), (3, 4))."],
                ["Bestimmen Sie den Rang von ((1, 2), (2, 4))."],
              ]),
              -21,
              840,
            ),
            file(
              5310128,
              "Übungsblatt 3",
              s100Sheet(3, "Elastizitäten", [
                ["Berechnen Sie die Preiselastizität von x(p) = 12 – p bei p = 4."],
                ["Zeigen Sie, dass f(x) = ln x streng konkav ist."],
              ]),
              -14,
              840,
            ),
            file(
              5310129,
              "Übungsblatt 4",
              s100Sheet(4, "Optimierung", [
                ["Maximieren Sie G(x) = –2x² + 40x – 50."],
                ["Ein Monopolist hat p(x) = 100 – 2x und K(x) = 20x. Bestimmen Sie x*."],
                ["Abgabe als PDF in ILIAS bis zur angegebenen Frist."],
              ]),
              -5,
              845,
            ),
          ],
        },
        {
          kind: "object",
          type: "exc",
          ref: 5310130,
          title: "Abgabe Übungsblatt 4",
          description: "Abgabe einzeln oder zu zweit",
          due: { days: 2, minute: 720 },
        },
        {
          kind: "folder",
          type: "fold",
          ref: 5310160,
          title: "Tutorien",
          description: "Bitte nur einer Gruppe beitreten",
          children: [
            {
              kind: "folder",
              type: "grp",
              ref: 5310161,
              title: "Tutorium Gruppe 1",
              description: "Dienstag, 16:15 - 17:45 Uhr, Alte Physik, Raum 0.12",
              member: false,
              children: [],
            },
            s100Tutorial(),
            {
              kind: "folder",
              type: "grp",
              ref: 5310163,
              title: "Tutorium Gruppe 3",
              description: "Freitag, 08:15 - 09:45 Uhr, Kupferbau, Raum 21",
              member: false,
              children: [],
            },
          ],
        },
      ],
    },
    {
      title: "Inhalt",
      rows: "_other",
      items: [
        {
          kind: "folder",
          type: "fold",
          ref: 5310140,
          title: "Altklausuren",
          description: "Zur Klausurvorbereitung",
          children: [
            file(
              5310141,
              "Altklausur WS 2024/25",
              sheet(S100_HEADER, [
                {
                  heading: "Klausur WS 2024/25 – Aufgabe 1 (20 Punkte)",
                  lines: ["Lösen Sie das Gleichungssystem mit dem Gauß-Verfahren."],
                },
                { heading: "Aufgabe 2 (25 Punkte)", lines: ["Maximieren Sie U(x, y) = x·y unter 2x + 4y = 40."] },
                {
                  heading: "Aufgabe 3 (15 Punkte)",
                  lines: ["Berechnen Sie die Konsumentenrente für p(x) = 10 – x bei p = 4."],
                },
              ]),
              -40,
              610,
            ),
            file(
              5310142,
              "Altklausur WS 2024/25 – Lösungsskizze",
              sheet(S100_HEADER, [
                {
                  heading: "Lösungsskizze WS 2024/25",
                  lines: ["Aufgabe 2: x* = 10, y* = 5, Lambda = 2,5", "Aufgabe 3: KR = 18"],
                },
              ]),
              -40,
              615,
            ),
          ],
        },
        { kind: "object", type: "frm", ref: 5310150, title: "Fragen zur Vorlesung" },
        ...(revision === 2
          ? [
              {
                kind: "object" as const,
                type: "webr" as const,
                ref: 5310151,
                title: "Probe-Zwischentest",
                description: "Zum Üben vor dem Zwischentest",
              },
            ]
          : []),
      ],
    },
  ];
}

export function s100Tutorial(): FolderNode {
  return {
    kind: "folder",
    type: "grp",
    ref: 5310162,
    title: "Tutorium Gruppe 2",
    description: "Mittwoch, 14:15 - 15:45 Uhr, Seminarraum E 02",
    member: true,
    children: [
      file(
        5310164,
        "Tutorium Gruppe 2 – Folien Woche 4",
        slides(S100_HEADER, [
          { heading: "Tutorium Gruppe 2 – Woche 4", lines: [] },
          { heading: "Wiederholung", lines: ["Notwendige und hinreichende Bedingung", "Randlösungen nicht vergessen"] },
        ]),
        -4,
        1010,
      ),
      file(
        5310165,
        "Zusatzaufgaben Optimierung",
        exerciseSheet(S100_HEADER, "Zusatzaufgaben", [
          ["Bestimmen Sie die Extrema von f(x) = x³ – 3x."],
          ["Wo ist f(x) = x · e^(–x) maximal?"],
        ]),
        -4,
        1015,
      ),
    ],
  };
}
