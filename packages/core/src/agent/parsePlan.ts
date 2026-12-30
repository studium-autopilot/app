/** Study-plan schema validator for connector agent snapshots. */
import { isSemesterName } from "../study/semester/semesterName";
import { isChapterIdSegment } from "../studyPlan/keys";
import {
  AGENT_PLAN_MODULE_ROWS,
  AGENT_PLAN_NUMBER_CHARS,
  AGENT_PLAN_ROWS,
  AGENT_PLAN_TITLE_CHARS,
  type AgentPlan,
  type AgentPlanChapter,
  type AgentPlanModule,
} from "./types";
import {
  date,
  flag,
  is,
  list,
  nullable,
  number,
  oneOf,
  optional,
  shape,
  text,
  yes,
  type Check,
} from "./parseCombinators";

const share = (value: unknown) => value === 60 || value === 70 || value === 80;
const shareOf = is(share);
const fraction = is((value) => typeof value === "number" && value >= 0 && value <= 1);
const rowTitle = is((value) => typeof value === "string" && value.length <= AGENT_PLAN_TITLE_CHARS);
const rowNumber = is(
  (value) => typeof value === "string" && value.length > 0 && value.length <= AGENT_PLAN_NUMBER_CHARS,
);
const segment = is(isChapterIdSegment);
const planPart = shape({ id: text, number: optional(rowNumber), title: rowTitle, understood: optional(yes) });
const planChapter = shape({
  id: segment,
  number: optional(rowNumber),
  title: rowTitle,
  understood: optional(yes),
  parts: optional(list(planPart)),
  partsLeftOut: optional(is((value) => typeof value === "number" && Number.isInteger(value) && value > 0)),
});

/** Rows of one module: ids unique, a sub-chapter's under its chapter's, and only the last chapters without their sub-chapters. */
const chapterList: Check = (value) => {
  const problem = list(planChapter)(value);
  if (problem) return problem;
  const chapters = value as readonly AgentPlanChapter[];
  const ids = new Set<string>();
  let leftOut = false;
  for (let i = 0; i < chapters.length; i++) {
    const chapter = chapters[i]!;
    if (ids.has(chapter.id)) return [i, "id"];
    ids.add(chapter.id);
    if (chapter.parts && (leftOut || chapter.partsLeftOut !== undefined)) return [i, "parts"];
    leftOut ||= chapter.partsLeftOut !== undefined;
    const parts = chapter.parts ?? [];
    for (let j = 0; j < parts.length; j++) {
      const id = parts[j]!.id;
      const own = id.slice(chapter.id.length + 1);
      if (!id.startsWith(`${chapter.id}/`) || !isChapterIdSegment(own) || ids.has(id)) return [i, "parts", j, "id"];
      ids.add(id);
    }
  }
  return null;
};

const rowsOf = (planned: AgentPlanModule) =>
  (planned.chapterList ?? []).reduce((sum, chapter) => sum + 1 + (chapter.parts?.length ?? 0), 0);

const PLAN_FIELDS = [
  "target",
  "exam",
  "examEstimated",
  "progress",
  "expected",
  "chapterList",
  "chaptersLeftOut",
] as const;
const planFields = shape({
  semester: is(isSemesterName),
  target: date,
  exam: date,
  examEstimated: flag,
  progress: fraction,
  expected: fraction,
  chapterList: optional(chapterList),
  chaptersLeftOut: optional(yes),
});
const planModuleBase = shape({
  code: text,
  chapters: number,
  understood: number,
  thisWeek: number,
  status: oneOf("ahead", "on_track", "behind", "waiting", "pre_learn", "preparation", "done", "exam_past"),
  next: list(text),
});

/** The plan fields (consent 3) come together, with exactly one of the rows and `chaptersLeftOut`, every chapter in the rows. */
const planModule: Check = (value) => {
  const problem = planModuleBase(value);
  if (problem) return problem;
  const planned = value as AgentPlanModule;
  if (planned.semester === undefined) {
    const stray = PLAN_FIELDS.find((key) => planned[key] !== undefined);
    return stray ? [stray] : null;
  }
  const fields = planFields(value);
  if (fields) return fields;
  if ((planned.chapterList === undefined) === (planned.chaptersLeftOut === undefined)) return ["chapterList"];
  if (planned.chapterList && planned.chapterList.length !== planned.chapters) return ["chapterList"];
  return rowsOf(planned) > AGENT_PLAN_MODULE_ROWS ? ["chapterList"] : null;
};

const planShape = shape({
  today: shape({
    date,
    minutes: number,
    picks: list(
      shape({
        kind: oneOf("chapter", "todo"),
        module: optional(text),
        title: text,
        pages: optional(text),
        minutes: number,
      }),
    ),
  }),
  modules: list(planModule),
  settings: optional(shape({ share: nullable(shareOf), used: shareOf })),
  without: optional(list(shape({ code: text, semester: is(isSemesterName), exam: date }))),
});

/**
 * Every module carries the plan fields or none does, the share setting comes exactly with them, a chosen share is the one in
 * effect, and the rows of all modules together stay within `AGENT_PLAN_ROWS`. Left to the builder: that a chapter without
 * `parts` and `partsLeftOut` has no sub-chapters, and that the counts (`understood`, `progress`) agree with the rows' ticks.
 */
export const plan: Check = (value) => {
  const problem = planShape(value);
  if (problem) return problem;
  const { modules, settings } = value as AgentPlan;
  const withFields = modules[0]?.semester !== undefined;
  const mixed = modules.findIndex((planned) => (planned.semester !== undefined) !== withFields);
  if (mixed >= 0) return ["modules", mixed, "semester"];
  if (withFields !== (settings !== undefined)) return ["settings"];
  if (settings && settings.share !== null && settings.used !== settings.share) return ["settings", "used"];
  return modules.reduce((sum, planned) => sum + rowsOf(planned), 0) > AGENT_PLAN_ROWS ? ["modules"] : null;
};
