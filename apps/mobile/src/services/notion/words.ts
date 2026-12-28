/** Every word the student reads in Notion: the page, its databases, their columns and views. */
import type { NotionWords } from "@studium-autopilot/notion";
import { COURSE_KIND_LABEL } from "../../ui/text";

const KEY = "Studium-Autopilot-ID";

export const NOTION_WORDS: NotionWords = {
  page: {
    title: "Studium",
    icon: "🎓",
    intro:
      "Studium Autopilot hält Kalender, Aufgaben und Module aktuell. Jeder Termin ist eine Seite für deine Notizen. " +
      "Haken und Aufgaben gelten auch in der App.",
  },
  sources: {
    entries: { title: "Kalender", icon: "🗓️" },
    tasks: { title: "Aufgaben", icon: "☑️" },
    modules: { title: "Module", icon: "📚" },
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
    modules: { title: "Name", code: "Kürzel", semester: "Semester", ects: "ECTS", status: "Status", key: KEY },
  },
  backlinks: { entries: "Termine", tasks: "Aufgaben" },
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
    modules: "Alle Module",
  },
  removed: "Nicht mehr in der App",
  keyNote: "Verbindet die Zeile mit Studium Autopilot. Bitte nicht ändern.",
};
