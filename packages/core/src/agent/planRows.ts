/**
 * The plan's chapter rows and share setting for the snapshot (consent 3), so an assistant can name the chapters it ticks. Rows
 * are capped so the worst snapshot stays far below the 64 KB the server takes: titles at `AGENT_PLAN_TITLE_CHARS`, a module at
 * `AGENT_PLAN_MODULE_ROWS` (its last chapters lose their sub-chapters, `partsLeftOut`), the snapshot at `AGENT_PLAN_ROWS` (the
 * modules after carry chapters only while those fit, then none, `chaptersLeftOut`). A module's chapters are all there or none
 * are, so an id the rows lack is one the list lacks.
 */
import { truncate } from "../text";
import type { ModuleCode } from "../moduleCode";
import type { SemesterName } from "../study/semester/semesterName";
import { chapterIdOf, isChapterIdSegment } from "../studyPlan/keys";
import { chooseShare } from "../studyPlan/target";
import type { ChapterKey } from "../studyPlan/types";
import {
  AGENT_PLAN_MODULE_ROWS,
  AGENT_PLAN_NUMBER_CHARS,
  AGENT_PLAN_ROWS,
  AGENT_PLAN_SEALED_BYTES,
  AGENT_PLAN_TITLE_CHARS,
  type AgentPlanChapter,
  type AgentPlanPart,
  type AgentPlanSettings,
  type AgentReach,
  type AgentShare,
} from "./types";

interface RowSource {
  key: ChapterKey;
  /** As the student sees it ("3", "2.1", an own list's place). */
  number: string;
  title: string;
}

/** A planned module's chapter list: `ChapterList` and the app's plan module both fit. */
export interface PlanRowsModule {
  moduleCode: ModuleCode;
  semester: SemesterName;
  chapters: readonly (RowSource & { parts: readonly RowSource[] })[];
}

export type AgentChapterRows = { chapterList: AgentPlanChapter[] } | { chaptersLeftOut: true };

const rowCount = (module: PlanRowsModule) =>
  module.chapters.reduce((sum, chapter) => sum + 1 + chapter.parts.length, 0);

/** A row, or null for a key the grammar can't name under `parent` (a chapter's id, or null for a chapter). */
function row(
  module: PlanRowsModule,
  source: RowSource,
  parent: string | null,
  ticked: ReadonlySet<ChapterKey>,
): AgentPlanPart | null {
  const id = chapterIdOf(module.moduleCode, module.semester, source.key);
  const own = parent === null ? id : id?.startsWith(`${parent}/`) ? id.slice(parent.length + 1) : null;
  if (id === null || !isChapterIdSegment(own)) return null;
  const shown = source.number !== own && source.number !== "" && source.number.length <= AGENT_PLAN_NUMBER_CHARS;
  return {
    id,
    ...(shown ? { number: source.number } : {}),
    title: truncate(source.title, AGENT_PLAN_TITLE_CHARS),
    ...(ticked.has(source.key) ? { understood: true as const } : {}),
  };
}

/**
 * Each module's rows in the modules' order, from the stored ticks (`ticked`: a chapter's own tick, never its derived "done"),
 * within `rows` rows in all: a rung of the size ladder (`AGENT_PLAN_ROWS` above), never more than `AGENT_PLAN_ROWS`.
 */
export function agentChapterRows(
  modules: readonly PlanRowsModule[],
  ticked: ReadonlySet<ChapterKey>,
  rows = AGENT_PLAN_ROWS,
): AgentChapterRows[] {
  let left = Math.max(0, Math.min(AGENT_PLAN_ROWS, Math.floor(rows)));
  return modules.map((module): AgentChapterRows => {
    const cap = Math.min(AGENT_PLAN_MODULE_ROWS, left);
    if (module.chapters.length > cap) return { chaptersLeftOut: true };
    let used = rowCount(module);
    // Chapters from `cut` on lose their sub-chapters, last ones first, until the module fits.
    let cut = module.chapters.length;
    while (used > cap) used -= module.chapters[--cut]!.parts.length;
    const chapterList: AgentPlanChapter[] = [];
    for (const [index, chapter] of module.chapters.entries()) {
      const head = row(module, chapter, null, ticked);
      const parts = head && index < cut ? chapter.parts.map((part) => row(module, part, head.id, ticked)) : [];
      // A key that can't be named back (another list's): rather no rows than a list with a hole.
      if (!head || parts.some((part) => part === null)) return { chaptersLeftOut: true };
      chapterList.push({
        ...head,
        ...(parts.length ? { parts: parts as AgentPlanPart[] } : {}),
        ...(index >= cut && chapter.parts.length ? { partsLeftOut: chapter.parts.length } : {}),
      });
    }
    left -= used;
    return { chapterList };
  });
}

const SHARES: readonly AgentShare[] = [60, 70, 80];

/** The share setting as the plan reads it: the student's choice and, from it or the target grade, the share in effect. */
export function agentPlanSettings(sharePercent: number | null, targetGrade: number | null): AgentPlanSettings {
  const share = SHARES.find((value) => value === sharePercent) ?? null;
  return { share, used: Math.round(chooseShare(sharePercent, targetGrade).share * 100) as AgentShare };
}

/**
 * What a snapshot is built with: its chapter rows' budget (null: a link without the plan's rows), how far its days reach, and how
 * many entries of the student's own pages it carries (`agentBoards`).
 */
export interface AgentRung {
  rows: number | null;
  reach: AgentReach;
  entries: number;
}

/** The ladder's rungs, the most first (`AGENT_PLAN_ROWS` in `types.ts`); far days go before the last 200 chapter rows do. */
export const AGENT_LADDER: readonly AgentRung[] = [
  { rows: AGENT_PLAN_ROWS, reach: "wide", entries: 400 },
  { rows: 400, reach: "wide", entries: 400 },
  { rows: 200, reach: "wide", entries: 200 },
  { rows: 200, reach: "narrow", entries: 100 },
  { rows: 100, reach: "narrow", entries: 100 },
  { rows: 50, reach: "narrow", entries: 50 },
  { rows: 0, reach: "narrow", entries: 0 },
];
/** For a link whose snapshot carries no chapter rows. */
export const AGENT_LADDER_WITHOUT_ROWS: readonly AgentRung[] = [
  { rows: null, reach: "wide", entries: 0 },
  { rows: null, reach: "narrow", entries: 0 },
];

/**
 * Climbs down a ladder: builds with each rung (`build`, which passes the rows to `agentChapterRows` and the reach to
 * `agentSnapshot`) and seals (`seal`), and takes the first whose sealed bytes are at most `AGENT_PLAN_SEALED_BYTES`. The last rung
 * is taken whatever it seals to: there is nothing more to leave out. No other rung is promised to fit.
 */
export async function fitSnapshot<T>(
  build: (rung: AgentRung) => T,
  seal: (built: T) => Promise<Uint8Array>,
  ladder: readonly AgentRung[],
): Promise<{ built: T; sealed: Uint8Array; rung: AgentRung }> {
  for (const [index, rung] of ladder.entries()) {
    const built = build(rung);
    const sealed = await seal(built);
    if (sealed.length <= AGENT_PLAN_SEALED_BYTES || index === ladder.length - 1) return { built, sealed, rung };
  }
  throw new Error("The ladder has rungs");
}
