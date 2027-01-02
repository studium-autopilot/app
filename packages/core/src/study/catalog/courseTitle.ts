/**
 * The module a course title names where the faculty prints no codes (`ProgrammeCatalog.coursesByTitle`): only the module's own
 * name at the start of the title, alone or before a subtitle. A name further in belongs to another course ("Examinatorium im
 * Familienrecht", "Seminar im Kartellrecht"), as does one followed by another kind of course ("Sachenrecht (Tutorium)"). Whatever
 * stays unsure names none: the student sees such a course unassigned, never under the wrong lecture.
 */
import { titleKey } from "../../text";
import type { ModuleFacts, ProgrammeCatalog } from "../rules/types";

interface Name {
  words: readonly string[];
  module: ModuleFacts;
}

/** What a title says besides the course's name: its semester, its group, "Vorlesung" or the teacher before it. */
const SEMESTER =
  /(?<![\p{L}\p{N}])(?:WS|WiSe|SS|SoSe|Winter-?semester|Sommer-?semester)\s*(?:20)?\d{2}(?:\s*[/-]\s*(?:20)?\d{2})?(?!\p{N})/giu;
const GROUP = /(?<!\p{L})(?:Gruppe|Gr\.)\s*(?:\d+|[A-Z](?!\p{L}))/giu;
const TEACHER = /^\s*(?:Prof\.|PD|Dr\.)[^:|]*?(?:[:|]| - )/iu;
const LECTURE = /^\s*(?:Vorlesung|VL|SPW|SPP)(?![\p{L}\p{N}-])\s*[:|-]?/iu;

/** Words of another course on the same subject, unless the module's own name has them ("Europarecht II: Vertiefung"). */
const OTHER_COURSE =
  /^(?:übung|fallbesprechung|besprechung|seminar|proseminar|examinatorium|examen|repetitorium|tutor|kolloquium|klausur|moot|lektüre|exegese|ag$|arbeitsg|lerngruppe|crash|probe|ferien|vertiefung|wiederholung|ergänzung|nebenf|erasmus)/u;

const namesOf = new WeakMap<ProgrammeCatalog, readonly Name[]>();

function names(catalog: ProgrammeCatalog): readonly Name[] {
  let all = namesOf.get(catalog);
  if (!all) {
    // "Seminar" alone is a kind of course, not the name of one.
    all = catalog.modules
      .flatMap((module) =>
        [module.title, ...(module.courses ?? [])].map((name) => ({ words: titleKey(name).split(" "), module })),
      )
      .filter(({ words }) => words.some((word) => !OTHER_COURSE.test(word)));
    namesOf.set(catalog, all);
  }
  return all;
}

const startsWith = (words: readonly string[], name: readonly string[], at = 0) =>
  name.every((word, index) => words[at + index] === word);

export function moduleNamedBy(catalog: ProgrammeCatalog, title: string): ModuleFacts | null {
  const plain = title
    .replace(/[‐-―]/g, "-")
    .replace(SEMESTER, " ")
    .replace(GROUP, " ")
    .replace(/\(\s*\)|\[\s*\]/g, " ")
    .replace(TEACHER, "")
    .replace(LECTURE, "");
  const found = [...plain.matchAll(/[\p{L}\p{N}]+/gu)];
  const words = found.map((match) => match[0].toLowerCase());
  const fitting = names(catalog).filter((name) => startsWith(words, name.words));
  const longest = Math.max(0, ...fitting.map((name) => name.words.length));
  const [first, ...more] = fitting.filter((name) => name.words.length === longest);
  if (!first || more.some((name) => name.module !== first.module)) return null;
  const rest = words.slice(longest);
  const next = found[longest];
  const last = found[longest - 1];
  if (!next || !last) return first.module;
  const between = plain.slice(last.index + last[0].length, next.index);
  const teacher = /^(?:prof|dr|pd)$/u.test(rest[0] ?? "");
  if (!teacher && !/[:(|[]| -\s/u.test(between)) return null;
  const own = new Set(names(catalog).flatMap((name) => (name.module === first.module ? name.words : [])));
  if (rest.some((word) => OTHER_COURSE.test(word) && !own.has(word))) return null;
  // "Familienrecht - Erbrecht" is a course on both, "Examinatorium Zivilrecht: Sachenrecht" one on the first.
  const both = (name: Name) => name.module !== first.module && rest.some((_, at) => startsWith(rest, name.words, at));
  return between.includes("-") && names(catalog).some(both) ? null : first.module;
}
