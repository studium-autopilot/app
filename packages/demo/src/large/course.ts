/**
 * The real-size course (docs/demo.md › Real size): S110 as a course organised by folders and object groups, at the size of a
 * real one late in the semester. About 80 files: the lecture's slides, comprehension questions whose first file ILIAS no longer
 * lists once the second version is published, data and code, 29 videos in a subfolder, exercise sheets and lab material in a
 * subfolder each, extra reading; a forum, an empty folder, five groups to join in an object group, and a week plan on the course
 * page. 28 files changed in the last two days, and "R Lab 5" appears with the second version. Every title is invented.
 */
import { addDays, mondayOf, publishedCalendar, semesterDates, type IsoDate } from "@studium-autopilot/core";
import type { DemoDay } from "../dates";
import { exerciseSheet, plain, sheet, slides, type DemoFile, type DocumentRevision } from "../documents/files";
import type { CourseNode, FileNode, FolderNode, TreeNode } from "../ilias/tree";
import { LAB_FOLDER, VIDEO_TITLES } from "./names";

const HEADER = "S110 Explorative Datenanalyse";
const BASE = 5_320_000;

/** A file `days` before today (0 to -2 shows as "Neu"); refs count up from the course's base. */
function files(start: number) {
  let ref = start;
  return (title: string, demo: DemoFile, days: number, description?: string): FileNode => ({
    kind: "file",
    ref: ref++,
    title,
    file: demo,
    modified: { days, minute: 540 + (ref % 7) * 35 },
    ...(description ? { description } : {}),
  });
}

const folder = (ref: number, title: string, children: TreeNode[], description?: string): FolderNode => ({
  kind: "folder",
  type: "fold",
  ref,
  title,
  children,
  ...(description ? { description } : {}),
});

const pages = (title: string, lines: readonly string[]) => [
  { heading: title, lines: [] },
  { heading: "Inhalt", lines },
];
const csv = (name: string) => plain("csv", `id,${name},gruppe\n1,12.5,a\n2,9.8,b\n3,14.1,a\n`);
const video = (title: string) => plain("mp4", `Platzhalter für das Video ${title}`);
const script = (title: string) => plain("r", `# ${title}\ndaten <- read.csv("daten.csv")\nsummary(daten)\n`);
const notebook = (title: string) => plain("rmd", `---\ntitle: "${title}"\n---\n\nsummary(daten)\n`);
const rendered = (title: string) => plain("html", `<html><body><h1>${title}</h1></body></html>`);

/** 29 videos, the eleven last ones new. */
function videos(): FolderNode {
  const file = files(BASE + 300);
  // The eleven newest came in over the last three days, the latest today.
  const children = VIDEO_TITLES.map((title, index) =>
    file(
      title,
      video(title),
      index >= VIDEO_TITLES.length - 11 ? -Math.floor((VIDEO_TITLES.length - 1 - index) / 4) : -40 + index,
    ),
  );
  return folder(BASE + 30, "Lehrvideos (sind auch in den Folien verlinkt)", [
    folder(BASE + 31, "Videos zum Herunterladen", children),
  ]);
}

/** Seven sheets in a folder each: the sheet, for most its data and, once discussed, its solution. 17 files, 6 of them new. */
function sheets(): FolderNode {
  const file = files(BASE + 400);
  const children = [1, 2, 3, 4, 5, 6, 7].map((number) => {
    const name = `Übungsblatt ${String(number).padStart(2, "0")}`;
    const age = -7 * (7 - number) - 1;
    const inner = [
      file(
        name,
        exerciseSheet(HEADER, name, [
          ["Beschreiben Sie die Verteilung der Variable."],
          ["Berechnen Sie Median und Quartile."],
        ]),
        number >= 6 ? -1 : age,
      ),
    ];
    if (number >= 3) inner.push(file(`Daten zu ${name}`, csv(`blatt${number}`), number >= 6 ? -1 : age));
    if (number <= 5)
      inner.push(
        file(
          `Lösung ${name}`,
          sheet(
            HEADER,
            pages(`Lösung ${name}`, ["Aufgabe 1: rechtsschief", "Aufgabe 2: Median 12, Quartile 9 und 15"]),
          ),
          number >= 4 ? -2 : age + 7,
        ),
      );
    return folder(BASE + 40 + number, name, inner);
  });
  return folder(BASE + 40, "Übungsblätter", children, "Die Übungsblätter werden in den Präsenztutorien besprochen");
}

/** Five labs in a folder each, 26 files; "R Lab 5" with its eight files appears with the second version. */
function labs(revision: DocumentRevision): FolderNode {
  const file = files(BASE + 500);
  const lab = (number: number, parts: readonly string[], days: number) =>
    folder(
      BASE + 60 + number,
      `R Lab ${number}`,
      parts.flatMap((part) => {
        const title = `Lab${number}${part}`;
        return part === "_Daten"
          ? [file(`umfrage_lab${number}`, csv(`lab${number}`), days)]
          : part === "_Aufzeichnung"
            ? [file(`Aufzeichnung_Data_Science_Lab_${number}`, video(title), days + 1)]
            : [file(title, notebook(title), days), file(`${title}.nb`, rendered(title), days)];
      }),
    );
  const children = [
    lab(1, ["", "_Daten", "_Aufzeichnung"], -38),
    lab(2, ["", "_Teil_b"], -31),
    lab(3, ["", "_Daten", "_Aufzeichnung"], -24),
    lab(4, ["", "_Teil_b"], -17),
    ...(revision === 2 ? [lab(5, ["", "_Teil_b", "_Zusatzaufgaben", "_Daten", "_Aufzeichnung"], -1)] : []),
  ];
  // Lab 1 and lab 3 also bring the script of their session.
  for (const index of [0, 2])
    children[index]?.children.push(
      file(`Skript_Sitzung_${index + 1}`, script(`Sitzung ${index + 1}`), -30 + index * 7),
    );
  return folder(BASE + 60, LAB_FOLDER, children);
}

/** One row per lecture week: its Monday, the topic, what to work on and what the tutorials discuss. */
function weekPlan(day: DemoDay): NonNullable<CourseNode["weekPlan"]> {
  const first = mondayOf(semesterDates(publishedCalendar(), day.semester).lectureStart);
  const german = (date: IsoDate) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
  const topics = [
    "Motivation und Visualisierung",
    "Verteilungsfunktion und Quantile",
    "Histogramm und Kerndichte",
    "Lage- und Streuungsmaße",
    "Boxplot und Ausreißer",
    "Konzentration und Ungleichheit",
    "Analyse von Daten, Kontingenztabellen",
    "Bedingte Verteilungen",
    "Zusammenhangsmaße",
    "Lineare Regression: Idee",
    "Lineare Regression: Güte",
    "Zeitreihen",
    "Indexzahlen",
    "Wiederholung",
  ];
  return {
    head: ["Woche", "Datum", "Themen", "Sternchenaufgaben", "Bearbeitungszeitraum", "Tutorium"],
    rows: topics.map((topic, index) => [
      String(index + 1),
      german(addDays(first, index * 7)),
      topic,
      `Aufgabe ${(index % 3) + 1}`,
      index < 13 ? `Übungsblatt ${index + 1}` : "",
      index > 0 ? `Übungsblatt ${index}` : "",
    ]),
  };
}

export function largeCourse(day: DemoDay, semester: string, revision: DocumentRevision): CourseNode {
  const file = files(BASE + 100);
  const group = (number: number, when: string): FolderNode => ({
    kind: "folder",
    type: "grp",
    ref: BASE + 80 + number,
    title: `Tutorium Gruppe ${number}`,
    description: when,
    member: false,
    children: [],
  });
  const questions =
    revision === 1
      ? file(
          "Explorative_Datenanalyse_Fragen",
          sheet(HEADER, pages("Verständnisfragen", ["Was zeigt ein Histogramm?", "Wann ist der Median robuster?"])),
          -20,
          "Fragen 1 bis 5",
        )
      : {
          ...file(
            "ExplorativeDatenanalyseFragen",
            sheet(
              HEADER,
              pages("Verständnisfragen", ["Was zeigt ein Histogramm?", "Wie liest man eine Kontingenztabelle?"]),
            ),
            -1,
            "bis Fragen 7",
          ),
          ref: BASE + 199,
        };
  return {
    kind: "course",
    ref: BASE,
    title: `S110 Explorative Datenanalyse - ${semester}`,
    moduleCode: "S110",
    description: "Vorlesung Mo 8–10 Uhr, Tutorien in sieben Gruppen, Data Science Lab Fr 14–16 Uhr",
    intro:
      "Herzlich willkommen zur Explorativen Datenanalyse! Folien, Verständnisfragen, Übungsblätter und das Material aus dem Data Science Lab finden Sie in den Ordnern unten. Die Übungsblätter werden in den Tutorien besprochen; bitte treten Sie genau einer Tutoriumsgruppe bei.",
    weekPlan: weekPlan(day),
    blocks: [
      {
        title: "Die Folien zur Vorlesung",
        itemGroup: BASE + 10,
        rows: "_other",
        items: [
          file(
            "Explorative_Datenanalyse",
            slides(HEADER, [
              { heading: "Explorative Datenanalyse", lines: [] },
              ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => ({
                heading: `Abschnitt ${n}`,
                lines: ["Begriffe", "Beispiel", "Zusammenfassung"],
              })),
            ]),
            -54,
          ),
        ],
      },
      { title: "Die Verständnisfragen zur Vorlesung", itemGroup: BASE + 11, rows: "_other", items: [questions] },
      {
        title: "Excel-Tabellen, R-Code und Daten aus der Vorlesung",
        itemGroup: BASE + 12,
        rows: "_other",
        items: [
          file(
            "Klausurpunkte_Jahrgang_2012",
            csv("punkte"),
            -1,
            "Die Daten, die in der vierten Vorlesung verwendet wurden (Klausurpunkte eines doppelten Jahrgangs)",
          ),
          file(
            "Vorlesung_4_Kerndichten_und_Histogramme",
            script("Vierte Vorlesung"),
            -1,
            "Programm, das in der vierten Vorlesung benutzt wurde. Kerndichten und Histogramme für Gehälter und Klausurnoten",
          ),
        ],
      },
      {
        title: "Zusatzmaterial",
        itemGroup: BASE + 13,
        rows: "_other",
        items: [
          file(
            "Bestimmung_von_empirischen_Quantilen",
            sheet(HEADER, pages("Empirische Quantile", ["Definition", "Interpolation zwischen Rangplätzen"])),
            -76,
          ),
          file(
            "Artikel_Selektierte_Stichproben",
            sheet(
              HEADER,
              pages("Selektierte Stichproben", ["Beispiel aus der Umfrageforschung", "Folgen für Mittelwerte"]),
            ),
            -76,
            "Artikel im Kontext „Selektierte Stichproben“",
          ),
        ],
      },
      {
        title: "Tutorien: bitte genau einer Gruppe beitreten",
        itemGroup: BASE + 14,
        rows: "_other",
        items: [
          group(1, "Montag, 16:15 - 17:45 Uhr"),
          group(2, "Dienstag, 12:15 - 13:45 Uhr"),
          group(3, "Mittwoch, 12:15 - 13:45 Uhr"),
          group(4, "Mittwoch, 16:15 - 17:45 Uhr"),
          group(5, "Donnerstag, 08:15 - 09:45 Uhr"),
        ],
      },
      {
        title: "Inhalt",
        rows: "_other",
        items: [
          { kind: "object", type: "frm", ref: BASE + 20, title: "Diskussionsforum" },
          videos(),
          sheets(),
          folder(BASE + 50, "Tutorium 5: Donnerstag 08:00 - 10:00 c.t., Hörsaal 23 (Kupferbau)", []),
          labs(revision),
          file("Informationen zur Vorlesung", video("Informationen zur Vorlesung"), -55),
        ],
      },
    ],
  };
}
