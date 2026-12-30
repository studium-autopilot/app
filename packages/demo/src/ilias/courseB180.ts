/**
 * The two first-semester courses of the demo student (third semester): S100, the second attempt after a failed exam, and
 * B180, moved from the first semester. Lecturers appear only as chairs; every title and number is invented.
 */
import type { DemoDay } from "../dates";
import { exerciseSheet, sheet, slides, type DocumentRevision } from "../documents/files";

import type { CourseNode, FileNode, FolderNode } from "./tree";

const B180_HEADER = "B180 Jahresabschluss";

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

function b180Chapter3(revision: DocumentRevision) {
  const second = revision === 2;
  return slides(B180_HEADER, [
    { heading: "Kapitel III: Der Jahresabschluss", lines: [] },
    {
      heading: "Bestandteile",
      lines: second
        ? [
            "Bilanz und Gewinn- und Verlustrechnung (§ 242 HGB)",
            "Kapitalgesellschaften zusätzlich: Anhang (§ 264 HGB)",
            "Lagebericht für mittelgroße und große Kapitalgesellschaften",
          ]
        : ["Bilanz und Gewinn- und Verlustrechnung", "Kapitalgesellschaften: Anhang"],
    },
    {
      heading: "Grundsätze ordnungsmäßiger Buchführung",
      lines: second
        ? [
            "Vorsichtsprinzip und Imparitätsprinzip",
            "Realisationsprinzip: Gewinne erst bei Umsatz",
            "Beispiel: drohender Verlust aus einem Liefervertrag",
          ]
        : ["Vorsichtsprinzip", "Realisationsprinzip"],
    },
    {
      heading: "Fristen",
      lines: ["Aufstellung innerhalb von drei Monaten nach dem Stichtag", "Offenlegung im Unternehmensregister"],
    },
  ]);
}

export function b180Course(_day: DemoDay, semester: string, revision: DocumentRevision): CourseNode {
  return {
    kind: "course",
    ref: 5310200,
    title: `B180 Jahresabschluss - ${semester}`,
    moduleCode: "B180",
    description: "Vorlesung Di 8–10 Uhr, Übung Do 10–12 Uhr",
    intro: "Die Vorlesungsaufzeichnungen erscheinen jeweils am Folgetag.",
    blocks: [
      {
        title: "Inhalt",
        rows: "_other",
        items: [
          {
            kind: "folder",
            type: "fold",
            ref: 5310210,
            title: "Vorlesungsfolien",
            children: [
              file(
                5310211,
                "Folien Kapitel I – Gegenstand und Zweck des Rechnungswesens",
                slides(B180_HEADER, [
                  { heading: "Kapitel I: Gegenstand und Zweck des betrieblichen Rechnungswesens", lines: [] },
                  {
                    heading: "Adressaten",
                    lines: ["Intern: Management, Controlling", "Extern: Eigentümer, Gläubiger, Fiskus"],
                  },
                ]),
                -29,
                470,
              ),
              file(
                5310212,
                "Folien Kapitel II – Finanzbuchhaltung",
                slides(B180_HEADER, [
                  { heading: "Kapitel II: Finanzbuchhaltung", lines: [] },
                  {
                    heading: "Doppelte Buchführung",
                    lines: ["Jeder Geschäftsvorfall berührt mindestens zwei Konten", "Buchungssatz: Soll an Haben"],
                  },
                  {
                    heading: "Beispiel",
                    lines: [
                      "Kauf von Waren auf Ziel, 1.000 €",
                      "Waren 1.000 € an Verbindlichkeiten aus L. u. L. 1.000 €",
                    ],
                  },
                ]),
                -15,
                475,
              ),
              file(
                5310213,
                "Folien Kapitel III – Der Jahresabschluss",
                b180Chapter3(revision),
                revision === 2 ? -1 : -8,
                revision === 2 ? 1060 : 545,
                revision === 2 ? 2 : undefined,
              ),
            ],
          },
          {
            kind: "folder",
            type: "fold",
            ref: 5310220,
            title: "Übungen",
            children: [
              file(
                5310221,
                "Übungsblatt 3 – Buchungssätze",
                exerciseSheet(B180_HEADER, "Übungsblatt 3", [
                  ["Bilden Sie die Buchungssätze: Barverkauf von Waren für 500 €."],
                  ["Tilgung eines Darlehens über 2.000 € per Bank."],
                ]),
                -7,
                600,
              ),
              file(
                5310222,
                "Kontenrahmen (Auszug)",
                sheet(B180_HEADER, [
                  {
                    heading: "Kontenrahmen (Auszug)",
                    lines: ["0 Anlagevermögen", "1 Umlaufvermögen", "2 Eigenkapital", "3 Fremdkapital"],
                  },
                ]),
                -29,
                480,
              ),
            ],
          },
          {
            kind: "object",
            type: "exc",
            ref: 5310230,
            title: "Hausaufgabe 2: Buchungssätze",
            due: { days: 5, minute: 1435 },
          },
          {
            kind: "object",
            type: "webr",
            ref: 5310240,
            title: "Vorlesungsaufzeichnungen",
            description: "Nur im Uni-Netz abrufbar.",
          },
        ],
      },
      { title: "Gruppen", rows: "_other", items: [b180Tutorial()] },
    ],
  };
}

/** Its title in ILIAS's spelling with a stray space in the time, as teachers type it. */
export function b180Tutorial(): FolderNode {
  return {
    kind: "folder",
    type: "grp",
    ref: 5310250,
    title: "Tutorium 4 - Donnerstag, 12:15 - 13: 45 Uhr",
    member: true,
    children: [],
  };
}
