/**
 * The chapter-list sheet (No. 16): what its text field starts with and the other lists it can take ("Andere"), the line under the
 * field, and how many ticked chapters a text would leave out. The text continues the list the module has this semester, the own
 * one while it applies, else the central one (as `planActions.saveOwnList` does); a module without one starts from its lists of
 * other semesters ("Liste aus SS 2027": the same chapters, new ids, no ticks).
 */
import {
  chapterText,
  type ListSuggestion,
  compareSemesters,
  draftChapters,
  draftMinutes,
  MAX_OWN_CHAPTERS,
  MAX_OWN_PARTS,
  ownChapterList,
  ownFromCentral,
  parseChapterText,
  type ChapterKey,
  type ChapterList,
  type ModuleCode,
  type OwnChapter,
  type OwnList,
  type SemesterName,
} from "@studium-autopilot/core";
import { count, joinParts } from "../../ui/text";

/** Lines the parser reads, with the separators every keyboard has (the "·" of a saved list is not on a phone's first layer). */
export const EXAMPLE_LINES = ["1 Märkte, 28\u00a0S.", "2 Kosten - 90\u00a0Min."] as const;

/** The example that stays over the field while the student types; the placeholder goes with the first letter (Philip, 23.12.). */
export const EXAMPLE_HINT = `Je Zeile: ${EXAMPLE_LINES.join(" oder ")}`;

export interface ListChoice {
  /** Over the field ("Liste aus SS 2027"); empty for the module's own list of this semester. */
  label: string;
  text: string;
  /** Where the list came from, stored with it and said under the plan ("aus Folien 00, S. 4"). */
  source: string;
}

export interface SheetStart {
  /** The module has a list this semester, which the sheet edits ("Sichern"); else it makes one ("Lernplan anlegen"). */
  editing: boolean;
  /** The chapters the text continues, for `removedTicked`. */
  previous: readonly OwnChapter[];
  /** What the field can start with, the first chosen. */
  choices: readonly ListChoice[];
}

export function sheetStart(
  moduleCode: ModuleCode,
  semester: SemesterName,
  lists: { central: readonly ChapterList[]; own: readonly OwnList[] },
): SheetStart {
  const same = (l: { moduleCode: ModuleCode; semester: SemesterName }) =>
    l.moduleCode === moduleCode && l.semester === semester;
  const stored = lists.own.find(same);
  const central = lists.central.find(same);
  if (stored && (stored.active || !central))
    return {
      editing: true,
      previous: stored.chapters,
      choices: [{ label: "", text: chapterText(stored.chapters), source: stored.source }],
    };
  if (central) {
    const copy = ownFromCentral(central);
    return {
      editing: true,
      previous: copy,
      choices: [{ label: "", text: chapterText(copy), source: "aus der zentralen Liste" }],
    };
  }
  // Other semesters' lists, newest first, the own one before the central one of the same semester.
  const other = (l: { moduleCode: ModuleCode; semester: SemesterName }) =>
    l.moduleCode === moduleCode && l.semester !== semester;
  const earlier = [
    ...lists.own.filter(other).map((l) => ({ semester: l.semester, chapters: l.chapters })),
    ...lists.central.filter(other).map((l) => ({ semester: l.semester, chapters: ownFromCentral(l) })),
  ];
  const seen = new Set<SemesterName>();
  const choices = earlier
    .map((l, i) => ({ ...l, i }))
    .sort((a, b) => compareSemesters(b.semester, a.semester) || a.i - b.i)
    .filter((l) => !seen.has(l.semester) && Boolean(seen.add(l.semester)))
    .map((l): ListChoice => ({
      label: `Liste aus ${l.semester}`,
      text: chapterText(l.chapters),
      source: `aus der Liste von ${l.semester}`,
    }));
  return { editing: false, previous: [], choices };
}

/** The suggestions found on the device after the module's lists of other semesters (the student's own work first). */
export function withSuggestions(start: SheetStart, found: readonly ListSuggestion[]): readonly ListChoice[] {
  if (start.editing) return start.choices;
  return [
    ...start.choices,
    ...found.map((s): ListChoice => ({ label: s.label, text: chapterText(s.chapters), source: s.source })),
  ];
}

/**
 * A module's row under "Ohne Lernplan": what the sheet would start with ("Vorschlag: 6 Kapitel aus Folien 00, S. 4"), else what
 * to do there, in the Windows app (`desktop`) without the touch keyboard's word.
 */
export function startHint(start: SheetStart, found: ListSuggestion | undefined, desktop: boolean): string {
  const first = start.choices[0];
  if (first?.label) return `${first.label} übernehmen`;
  return found
    ? `Vorschlag: ${count(found.chapters.length, "Kapitel", "Kapitel")} ${found.source}`
    : desktop
      ? "Kapitel eingeben"
      : "Kapitel eintippen";
}

/** The line under the field: "6 Kapitel · etwa 11 Std.", or what keeps the list from being saved. */
export function textSummary(text: string): { line: string; chapters: number; problem: string | null } {
  const drafts = parseChapterText(text);
  const minutes = drafts.reduce((sum, d) => sum + draftMinutes(d), 0);
  const problem =
    drafts.length > MAX_OWN_CHAPTERS
      ? `Höchstens ${MAX_OWN_CHAPTERS} Kapitel`
      : drafts.some((d) => d.parts.length > MAX_OWN_PARTS)
        ? `Höchstens ${MAX_OWN_PARTS} Unterkapitel je Kapitel`
        : null;
  const time = minutes >= 120 ? `etwa ${Math.round(minutes / 60)} Std.` : `etwa ${minutes} Min.`;
  return {
    line: drafts.length ? joinParts(count(drafts.length, "Kapitel", "Kapitel"), time) : "",
    chapters: drafts.length,
    problem,
  };
}

/**
 * How many chapters with a tick (on them or a sub-chapter, `touched`) the text leaves out: saving asks first. The ticks stay
 * stored, so "Rückgängig" brings them back with the chapters.
 */
export function removedTicked(
  moduleCode: ModuleCode,
  semester: SemesterName,
  previous: readonly OwnChapter[],
  text: string,
  touched: ReadonlySet<ChapterKey>,
): number {
  let n = 0;
  const kept = new Set(draftChapters(previous, parseChapterText(text), () => `~${n++}`).map((c) => c.id));
  const keyed = ownChapterList({
    moduleCode,
    semester,
    chapters: previous,
    source: "",
    since: null,
    active: true,
    kept: false,
  }).chapters;
  return previous.filter((c, i) => !kept.has(c.id) && touched.has(keyed[i]!.key)).length;
}
