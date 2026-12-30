/**
 * Suggestions for an own chapter list (No. 16), from what the device already has, best first: a contents page of the first slide
 * sets ("Inhalt", "Gliederung": the central lists come from there too), the week table on the ILIAS course page ("Woche | Datum |
 * Thema"), the numbered slide sets, and the ILIAS sessions' topics; last the weeks of the lecture, which every module has, so no
 * student has to type before the plan works. Each gives chapters for the sheet's text and says where they come from. A suggestion
 * needs at least three chapters: fewer say nothing about the module. The PDF outline (bookmarks) is not read: that needs native
 * code.
 */
import { mondayOf, type IsoDate } from "../time/isoDate";
import { lectureWeekTitle } from "./lectureWeek";
import { MAX_OWN_CHAPTERS, parseChapterText, type DraftChapter } from "./ownList";

export interface ListSuggestion {
  /** Over the sheet's field: "Vorschlag aus Folien 00, S. 4". */
  label: string;
  /** Stored with the list and said under the plan: "aus Folien 00, S. 4". */
  source: string;
  chapters: DraftChapter[];
  /** The chapters are only the weeks of the lecture, by their Mondays: the last resort, which any outline is better than. */
  weekly?: readonly IsoDate[];
}

export interface ChapterSources {
  /** The module's first slide sets, earliest first, with the text of their first pages. */
  contents: readonly { title: string; pages: readonly string[] }[];
  /** The tables on the module's ILIAS course pages, rows of cells, the head first. */
  tables: readonly (readonly (readonly string[])[])[];
  /** The module's PDFs with their page counts, when indexed. */
  files: readonly { title: string; pages: number | null }[];
  /** The module's ILIAS sessions. */
  sessions: readonly { date: IsoDate; topic: string }[];
  /** The days of the module's lectures; without any in the timetable, one a week of the lecture period. */
  lectures: readonly IsoDate[];
}

const MIN_CHAPTERS = 3;
const MAX_LINE = 100;

const CONTENTS =
  /^(?:inhalt(?:sverzeichnis|sübersicht)?|inhalte|gliederung|agenda|überblick|übersicht|outline|contents|table of contents|(?:vorlesungs|veranstaltungs|lehr)inhalte|themen(?:übersicht)?|aufbau der (?:vorlesung|veranstaltung)|kapitelübersicht)\s*:?$/i;
// A slide's furniture around a list: page numbers, dates, links, copyright, the lecturer, the university.
const FURNITURE =
  /^(?:\d{1,4}|(?:seite|folie|slide) \d+|\d{1,2}\.\d{1,2}\.\d{2,4})$|https?:\/\/|www\.|©|\(c\)|universität|university|prof\.|dr\./i;
const NUMBERED = /^\s*(?:\d{1,3}(?:\.\d{1,3})*[.:)]?|[IVXLC]{1,6}[.:)]|[A-Z][.)])\s+\S/;
// Rows of a week plan or sessions that are no chapter.
const NOT_A_CHAPTER =
  /^(?:-+|–|—|\/|x|tba|tbd|n\.\s?n\.)$|entfällt|ausfall|fällt aus|feiertag|vorlesungsfrei|weihnacht|keine (?:vorlesung|veranstaltung|sitzung)|klausur|prüfung|\bexam|organisator|fragestunde|wiederholung|q ?& ?a/i;
const SLIDE_SET =
  /^(?:(vorlesung|vl|folien(?:satz)?|kapitel|kap\.|chapter|lecture|lec|slides?|teil|einheit|lektion|unit)\s*[-_ ]?\s*)?(\d{1,2})(?:\s*[-_:.–—)]\s*|\s+|$)(.*)$/i;
const NOT_SLIDES =
  /übung|uebung|tutorium|tutorial|lösung|loesung|blatt|aufgabe|exercise|solution|klausur|exam|quiz|\btest\b|probe|organisator/i;
const SESSION_LABEL = /^(?:sitzung|vorlesung|vl|termin|woche|session|lecture|einheit)\s*\d+\s*[:.–—-]?\s*/i;

const enough = (chapters: readonly DraftChapter[]) =>
  chapters.length >= MIN_CHAPTERS && chapters.length <= MAX_OWN_CHAPTERS;

/** The number of a slide set from its title ("Folien 03 Märkte", "VL_3", "03 – Märkte"); null for exercises and other files. */
export function slideSetNumber(title: string): number | null {
  const name = title
    .replace(/\.(?:pdf|pptx?|key)$/i, "")
    .replace(/_/g, " ")
    .trim();
  if (NOT_SLIDES.test(name)) return null;
  const match = SLIDE_SET.exec(name);
  // A bare number with nothing after it ("3.pdf") names nothing.
  return match && (match[1] || match[3]) ? Number(match[2]) : null;
}

/** Lines of a list as chapters: furniture dropped; where most lines are numbered, an unnumbered line continues the one before. */
function listChapters(lines: readonly string[]): DraftChapter[] {
  const kept = lines.filter((line) => line.trim() && line.trim().length <= MAX_LINE && !FURNITURE.test(line.trim()));
  const numbered = kept.filter((line) => NUMBERED.test(line)).length;
  const joined: string[] = [];
  for (const line of kept) {
    if (joined.length && numbered >= kept.length * 0.6 && !NUMBERED.test(line) && !/^\s/.test(line))
      joined[joined.length - 1] += ` ${line.trim()}`;
    else joined.push(line);
  }
  return parseChapterText(joined.join("\n"));
}

/** A contents page of one of the first slide sets: the lines under a "Gliederung" heading. */
export function contentsSuggestion(documents: ChapterSources["contents"]): ListSuggestion | null {
  for (const document of documents) {
    for (const [index, text] of document.pages.entries()) {
      const lines = text.split(/\r?\n/).map((line) => line.trimEnd());
      const head = lines.findIndex((line) => CONTENTS.test(line.trim()));
      if (head < 0) continue;
      const chapters = listChapters(lines.slice(head + 1));
      if (!enough(chapters)) continue;
      const where = `${document.title}, S. ${index + 1}`;
      return { label: `Vorschlag aus ${where}`, source: `aus ${where}`, chapters };
    }
  }
  return null;
}

/** The week plan on the ILIAS course page: the topic column ("Thema", "Inhalt") of a table, in its order, without free weeks. */
export function weekTableSuggestion(tables: ChapterSources["tables"]): ListSuggestion | null {
  for (const rows of tables) {
    const head = rows[0]?.map((cell) => cell.trim().toLowerCase()) ?? [];
    const column = head.findIndex((cell) =>
      /^(?:thema|themen|inhalt|inhalte|topic|topics|content|vorlesungsinhalt|titel)\b/.test(cell),
    );
    if (column < 0) continue;
    const topics: string[] = [];
    for (const row of rows.slice(1)) {
      const cell = (row[column] ?? "").replace(/\s+/g, " ").trim();
      if (cell && !NOT_A_CHAPTER.test(cell) && !topics.includes(cell)) topics.push(cell);
    }
    const chapters = parseChapterText(topics.join("\n"));
    if (enough(chapters))
      return { label: "Vorschlag aus der Wochentabelle in ILIAS", source: "aus der Wochentabelle in ILIAS", chapters };
  }
  return null;
}

/** The numbered slide sets ("Folien 03 Märkte"): a chapter each, by number, with its pages. */
export function slideSetSuggestion(files: ChapterSources["files"]): ListSuggestion | null {
  const sets = new Map<number, { title: string; pages: number | null }>();
  for (const file of files) {
    const number = slideSetNumber(file.title);
    if (number === null || sets.has(number)) continue;
    const name = file.title
      .replace(/\.(?:pdf|pptx?|key)$/i, "")
      .replace(/_/g, " ")
      .trim();
    const rest = (SLIDE_SET.exec(name)?.[3] ?? "").replace(/^[-–—:.)\s]+/, "").trim();
    sets.set(number, { title: rest || name, pages: file.pages });
  }
  const chapters = [...sets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([number, set]): DraftChapter => ({
      number: String(number),
      title: set.title.slice(0, 140),
      pages: set.pages && set.pages <= 2000 ? set.pages : null,
      minutes: null,
      parts: [],
    }));
  return enough(chapters)
    ? { label: "Vorschlag aus den Foliensätzen", source: "aus den Foliensätzen", chapters }
    : null;
}

/** The ILIAS sessions' topics in date order ("Sitzung 1: Vektoren und Matrizen" → "Vektoren und Matrizen"). */
export function sessionSuggestion(sessions: ChapterSources["sessions"]): ListSuggestion | null {
  const topics: string[] = [];
  for (const session of [...sessions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    const topic = session.topic.replace(/\s+/g, " ").trim().replace(SESSION_LABEL, "");
    if (topic && !NOT_A_CHAPTER.test(topic) && !topics.includes(topic)) topics.push(topic);
  }
  const chapters = parseChapterText(topics.join("\n"));
  return enough(chapters)
    ? { label: "Vorschlag aus den ILIAS-Sitzungen", source: "aus den ILIAS-Sitzungen", chapters }
    : null;
}

/** Going over one lecture, slides and notes. */
const MINUTES_PER_LECTURE = 60;

/** One chapter per week with a lecture ("Vorlesung ab 12.10."): what a student can place without any outline of the module. */
export function lectureWeekSuggestion(lectures: ChapterSources["lectures"]): ListSuggestion | null {
  const weeks = new Map<IsoDate, number>();
  for (const day of [...new Set(lectures)].sort()) weeks.set(mondayOf(day), (weeks.get(mondayOf(day)) ?? 0) + 1);
  const chapters = [...weeks].map(([monday, count], i): DraftChapter => ({
    number: String(i + 1),
    title: lectureWeekTitle(monday),
    pages: null,
    minutes: count * MINUTES_PER_LECTURE,
    parts: [],
  }));
  return enough(chapters)
    ? { label: "Vorschlag nach Vorlesungswochen", source: "nach Vorlesungswochen", chapters, weekly: [...weeks.keys()] }
    : null;
}

/** Every suggestion that has enough chapters, best first; one with the same chapters as a better one is left out. */
export function suggestChapterLists(input: ChapterSources): ListSuggestion[] {
  const found = [
    contentsSuggestion(input.contents),
    weekTableSuggestion(input.tables),
    slideSetSuggestion(input.files),
    sessionSuggestion(input.sessions),
    lectureWeekSuggestion(input.lectures),
  ];
  const seen = new Set<string>();
  return found.filter((s): s is ListSuggestion => {
    if (!s) return false;
    const titles = s.chapters.map((c) => c.title.toLowerCase()).join("\n");
    if (seen.has(titles)) return false;
    seen.add(titles);
    return true;
  });
}
