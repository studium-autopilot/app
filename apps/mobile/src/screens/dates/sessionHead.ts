/**
 * The head of the session sheet: one title, then what kind of session it is (review 18.11.: the bar said "Tutorium", a line
 * the module, a serif title "Übung zu Explorative Datenanalyse" and a serif date, and nobody could tell which was the heading).
 * The title is the module, named as everywhere ("S110 Datenanalyse"); the kind line says Vorlesung, Übung or Tutorium. Alma's
 * title of the course follows only where it says more than those two and names no other kind: Alma titles every group course
 * "Übung zu …", also S110's Tutorien, which the central data names as their teachers do (`docs/central-data.md`).
 */
import { courseKindOf, type CourseSeries, type MyGroup, type ProgrammeCatalog } from "@studium-autopilot/core";
import { withCourseLanguage } from "../../ui/courseLanguage";
import { COURSE_KIND_LABEL } from "../../ui/labels";
import { moduleLabel, moduleShort, moduleTitle } from "../model/moduleNames";
import { groupLabel } from "./groups";

export interface SessionHead {
  /** The module as every row names it, else the course's own title (a Ringvorlesung Alma lists without a module). */
  title: string;
  /** The kind's word; for a course of kind "other" with a module, its own name ("Data Science Lab"), which says what it is. */
  kind: string;
  /** After the kind: the group and how it became the student's, and "in Alma nur vorgemerkt" while Alma lists no course of the semester. */
  facts: string[];
  /** Alma's title of the course where it says more than module and kind, else null. */
  courseTitle: string | null;
}

export interface SessionContext {
  /** Alma lists no course on "Belegungen" for the course's semester (`almaBookmarked`): the timetable has it only as bookmarked. */
  bookmarked?: boolean;
  /** How the series became the student's group (`MyGroup.via`). */
  via?: MyGroup["via"];
}

/**
 * Where the student's group comes from stands with the group, the one place it explains something (whether to pick another): a
 * line of its own at the sheet's foot ("Zentrale Daten · deine Gruppe laut ILIAS", "Alma-Stundenplan") said where the data
 * came from, which no student needs ("Unnecessary", review 18.11.).
 */
const VIA: Readonly<Record<MyGroup["via"], { after: string; alone: string }>> = {
  alma: { after: " laut Alma", alone: "deine Gruppe laut Alma" },
  ilias: { after: " laut ILIAS", alone: "deine Gruppe laut ILIAS" },
  choice: { after: ", selbst gewählt", alone: "deine Gruppe, selbst gewählt" },
};

export function sessionHead(catalog: ProgrammeCatalog, series: CourseSeries, { bookmarked, via }: SessionContext = {}): SessionHead {
  const code = series.moduleCode;
  const named = series.kind === "other" && code !== undefined && !repeatsModule(catalog, series);
  const group = groupLabel(series.group);
  const groupFact = via ? (group ? `${group}${VIA[via].after}` : VIA[via].alone) : group;
  const facts = [groupFact, bookmarked ? "in Alma nur vorgemerkt" : null].filter((fact): fact is string => fact !== null);
  return {
    title: code ? moduleLabel(catalog, code) : series.title,
    kind: withCourseLanguage(named ? series.title : COURSE_KIND_LABEL[series.kind], series.language),
    facts,
    courseTitle: code && !named && !repeatsModule(catalog, series) && !namesOtherKind(series) ? series.title : null,
  };
}

/** The title names another kind than the course's ("Übung zu …" on a Tutorium): beside the kind line it would contradict it. */
function namesOtherKind(series: CourseSeries): boolean {
  const titled = courseKindOf(series.title);
  return titled !== "other" && titled !== series.kind;
}

/** Words that name a kind of course or join it to the module's name: "Übung zu", "Tutorial on", "Microeconomics II - Tutorial". */
const KIND_WORDS = /(?<![\p{L}\p{N}])(?:übung|übungen|uebung|tutorium|tutorien|tutorial|exercise|vorlesung|lecture|seminar|kolloquium|colloquium|zu|zum|zur|on|for|in|der|des|die)(?![\p{L}\p{N}])/giu;

/** The title says nothing but the module and kinds of course: without the module's names and those words no letter is left. */
function repeatsModule(catalog: ProgrammeCatalog, series: CourseSeries): boolean {
  const code = series.moduleCode;
  if (!code) return false;
  const names = [moduleTitle(catalog, code), moduleShort(catalog, code), code].sort((a, b) => b.length - a.length);
  let rest = ` ${series.title.toLowerCase()} `;
  for (const name of names) rest = rest.split(name.toLowerCase()).join(" ");
  return !/\p{L}/u.test(rest.replace(KIND_WORDS, " "));
}
