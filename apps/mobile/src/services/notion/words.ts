/** Every word the student reads in Notion: the databases, their columns and views. */
import type { NotionWords } from "@studium-autopilot/notion";
import { COURSE_KIND_LABEL } from "../../ui/text";

const KEY = "Studium-Autopilot-ID";

export const NOTION_WORDS: NotionWords = {
  sources: {
    entries: { title: "Kalender", icon: "🗓️" },
    tasks: { title: "Aufgaben", icon: "☑️" },
    files: { title: "Unterlagen", icon: "📚" },
  },
  props: {
    entries: {
      title: "Name",
      when: "Datum",
      kind: "Art",
      module: "Modul",
      place: "Ort",
      hint: "Hinweis",
      done: "Erledigt",
      link: "Link",
      key: KEY,
    },
    tasks: { title: "Aufgabe", done: "Erledigt", when: "Fällig", module: "Modul", key: KEY },
    files: {
      title: "Name",
      module: "Modul",
      folder: "Ordner",
      file: "Datei",
      changed: "Stand",
      hint: "Hinweis",
      link: "ILIAS",
      key: KEY,
    },
  },
  kinds: {
    lecture: { name: COURSE_KIND_LABEL.lecture, color: "blue" },
    exercise: { name: COURSE_KIND_LABEL.exercise, color: "green" },
    tutorial: { name: COURSE_KIND_LABEL.tutorial, color: "green" },
    seminar: { name: COURSE_KIND_LABEL.seminar, color: "purple" },
    course: { name: COURSE_KIND_LABEL.other, color: "gray" },
    exam: { name: "Prüfung", color: "red" },
    deadline: { name: "Frist", color: "orange" },
    registration: { name: "Anmeldung", color: "yellow" },
    event: { name: "Termin", color: "default" },
  },
  views: {
    month: "Monat",
    week: "Woche",
    upcoming: "Fristen und Prüfungen",
    all: "Alle Termine",
    open: "Offen",
    allTasks: "Alle Aufgaben",
    byModule: "Nach Modul",
    newest: "Neueste",
  },
  removed: "Nicht mehr in der App",
  tooLarge: "Nur in ILIAS: zu groß für deinen Notion-Tarif",
  notTaken: "Nur in ILIAS: Notion nimmt diese Dateiart nicht",
  notHere: "Nur in ILIAS: über 50 MB",
  keyNotes: {
    files: "Verbindet die Datei mit Studium Autopilot. Bitte nicht ändern.",
    entries: "Verbindet den Termin mit Studium Autopilot. Bitte nicht ändern.",
    tasks: "Verbindet die Aufgabe mit Studium Autopilot. Bitte nicht ändern.",
  },
};
