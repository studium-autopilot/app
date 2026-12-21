/**
 * The real-size demo's own files (docs/demo.md › Real size): 60 files the student put into S110's folder, most of them in the
 * course's own folders beside its downloads, as a student's notes and worked copies lie. The app writes them into the module's
 * folder after the first sync; they are tiny text files whatever their names say.
 */
import type { ModuleCode } from "@studium-autopilot/core";
import { LAB_FOLDER_ON_DISK, VIDEO_FOLDER_ON_DISK, VIDEO_TITLES } from "./names";
import type { DemoVariant } from "../variant";

export interface DemoOwnFile {
  moduleCode: ModuleCode;
  /** The folders below the module's folder, "/" separated; "" directly in it. */
  folder: string;
  name: string;
}

const two = (number: number) => String(number).padStart(2, "0");

function largeOwnFiles(): DemoOwnFile[] {
  const own = (folder: string, name: string): DemoOwnFile => ({ moduleCode: "S110", folder, name });
  const range = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
  return [
    own("", "Lernzettel Klausur.pdf"),
    own("", "Zusammenfassung Kapitel 1 bis 3.pdf"),
    own("", "Formelsammlung eigene Notizen.pdf"),
    own("", "Stundenplan Tutorien.png"),
    ...range(12).map((week) => own("Mitschriften", `Mitschrift Vorlesung ${two(week)}.pdf`)),
    ...["WS 2022-23", "WS 2023-24", "WS 2024-25", "WS 2025-26"].flatMap((term) => [
      own("Altklausuren", `Klausur ${term}.pdf`),
      own("Altklausuren", `Klausur ${term} Lösungsskizze.pdf`),
    ]),
    ...range(4).flatMap((lab) => [
      own(`${LAB_FOLDER_ON_DISK}/R Lab ${lab}`, `Lab${lab} eigene Lösung.Rmd`),
      own(`${LAB_FOLDER_ON_DISK}/R Lab ${lab}`, `Lab${lab} eigene Lösung.nb.html`),
      own(`${LAB_FOLDER_ON_DISK}/R Lab ${lab}`, `umfrage_lab${lab} bereinigt.csv`),
    ]),
    ...VIDEO_TITLES.slice(5, 17).map((title) => own(VIDEO_FOLDER_ON_DISK, `Notizen ${title}.pdf`)),
    ...range(7).map((number) =>
      own(`Übungsblätter/Übungsblatt ${two(number)}`, `Übungsblatt ${two(number)} bearbeitet.pdf`),
    ),
    ...range(5).map((number) => own(`Übungsblätter/Übungsblatt ${two(number)}`, `Scan Tutorium ${two(number)}.pdf`)),
  ];
}

/** The own files of the demo a launch asks for: none but in the real-size one. */
export function demoOwnFiles(variant: DemoVariant | undefined): DemoOwnFile[] {
  return variant?.data === "large" ? largeOwnFiles() : [];
}
