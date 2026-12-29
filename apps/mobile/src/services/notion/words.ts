/** Every word the student reads in Notion: the databases, their columns and views. */
import type { NotionWords, SourceName } from "@studium-autopilot/notion";
import { COURSE_KIND_LABEL } from "../../ui/text";

const KEY = "Studium-Autopilot-ID";

const PROPS: NotionWords["props"] = {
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
};

/** What a column says it is for. The app finds a column the student renamed by it, so these words stay as they are. */
const notesOf = (name: SourceName, key: string): NotionWords["notes"][SourceName] => {
  const { title: _title, ...columns } = PROPS[name];
  const notes = Object.entries(columns).map(([prop, word]) => [prop, `Verbunden mit Studium Autopilot: ${word}`]);
  return { ...(Object.fromEntries(notes) as typeof columns), key };
};

export const NOTION_WORDS: NotionWords = {
  sources: {
    entries: { title: "Kalender", icon: "🗓️" },
    tasks: { title: "Aufgaben", icon: "☑️" },
    files: { title: "Unterlagen", icon: "📚" },
  },
  props: PROPS,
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
  notTaken: "Nur in ILIAS: Diese Dateiart kommt nicht nach Notion",
  notHere: "Nur in ILIAS: über 50 MB",
  refused: "Nur in ILIAS: Notion hat die Datei nicht angenommen",
  notes: {
    files: notesOf("files", "Verbindet die Datei mit Studium Autopilot. Bitte nicht ändern."),
    entries: notesOf("entries", "Verbindet den Termin mit Studium Autopilot. Bitte nicht ändern."),
    tasks: notesOf("tasks", "Verbindet die Aufgabe mit Studium Autopilot. Bitte nicht ändern."),
  },
  settingUp: " Wird noch eingerichtet.",
};
