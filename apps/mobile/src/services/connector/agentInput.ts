/**
 * What the app uploads for the student's AI assistant: core's `agentSnapshot` over the snapshot the screens show, with the app's
 * own parts shaped here (docs/connector.md). The plan is today's rows and each module's standing and, once the
 * student was told (consent 3), its chapters with their ticks and „Alles verstanden nach“; the cards
 * deck names with counts and, once the student was told, each deck's statistics, the documents titles and short page excerpts:
 * never a card's text, a file's content, a note or a mail. Core removes course passwords from every ILIAS title and excerpt.
 */
import {
  agentChapterRows,
  agentDeckStats,
  agentPlanSettings,
  agentSnapshot,
  AGENT_EXCERPT_CHARS,
  AGENT_FORECAST_DAYS,
  type AgentCards,
  type AgentDocuments,
  type AgentPlan,
  type AgentPlanModule,
  type AgentRung,
  type AgentSnapshot,
  type ChapterKey,
  type IsoDate,
  learningDay,
  type PlanStatusKind,
  targetAsGrade,
  toBerlin,
  semesterOfDate,
} from "@studium-autopilot/core";
import type { PageBlock, PageLines } from "@studium-autopilot/uni";
import type { DocumentsSnapshot } from "../../state/documents";
import type { LearningSnapshot } from "../../state/learning";
import type { AppSnapshot } from "../../state/store";
import type { PlanSnapshot } from "../planView";

const STATUS: Record<PlanStatusKind, AgentPlan["modules"][number]["status"]> = {
  ahead: "ahead",
  onTrack: "on_track",
  behind: "behind",
  waiting: "waiting",
  preLearn: "pre_learn",
  preparation: "preparation",
  done: "done",
  examPast: "exam_past",
};
/** The next open chapters a module names, as the module page's "Als Nächstes" does. */
const NEXT_CHAPTERS = 3;

const chapterTitle = (chapter: { number: string; title: string }) =>
  chapter.number ? `${chapter.number} ${chapter.title}` : chapter.title;

/** A share 0–1; anything else (NaN, a rounding past 1) is clamped, so one odd value can't make the whole snapshot unreadable. */
const unit = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/** What consent 3 adds to the plan: the chapter rows within `rows` (a rung of the size ladder, `fitSnapshot`), and the target grade. */
export interface PlanRows {
  rows: number;
  targetGrade: number | null;
  /** Names the modules without chapters, for an assistant to make their list (consent 9, `sawChapterLists`). */
  gaps?: boolean;
}

/** Each module's plan fields and chapter rows from the stored ticks (a chapter's and a sub-chapter's own), and the share setting. */
function planFields(
  plan: PlanSnapshot,
  input: PlanRows,
): { modules: Partial<AgentPlanModule>[]; settings: AgentPlan["settings"] } {
  const ticked = new Set<ChapterKey>(
    plan.modules.flatMap((module) =>
      module.chapters.flatMap((chapter) => [
        ...(chapter.ticked ? [chapter.key] : []),
        ...chapter.parts.filter((part) => part.ticked).map((part) => part.key),
      ]),
    ),
  );
  const rows = agentChapterRows(plan.modules, ticked, input.rows);
  return {
    modules: plan.modules.map((module, i) => ({
      semester: module.semester,
      target: module.target,
      exam: module.exam,
      examEstimated: module.examEstimated,
      progress: unit(module.understood),
      expected: unit(module.chart?.lanes[0]?.expected ?? 0),
      ...rows[i],
    })),
    settings: agentPlanSettings(plan.settings.sharePercent, input.targetGrade),
  };
}

/**
 * Today's rows and each planned module's standing; null without a plan (no module with a chapter list, nor one an assistant can
 * make a list for). With `rows` (a link at
 * consent 3, `sawPlan`) also each module's plan fields with its chapter rows, and the share setting; without, exactly what the
 * app sent before them.
 */
export function agentPlan(
  plan: PlanSnapshot,
  todos: AppSnapshot["todos"],
  today: IsoDate,
  rows: PlanRows | null = null,
): AgentPlan | null {
  const gaps = rows?.gaps ? plan.without : null;
  if (!plan.modules.length && !gaps?.length) return null;
  const todoText = new Map(todos.map((todo) => [todo.id, todo.text]));
  const picks = plan.today.flatMap((pick): AgentPlan["today"]["picks"][number][] => {
    if (pick.kind === "todo") {
      const title = todoText.get(pick.todoId);
      return title
        ? [{ kind: "todo", ...(pick.moduleCode ? { module: pick.moduleCode } : {}), title, minutes: pick.minutes }]
        : [];
    }
    const chapter = plan.modules.find((module) => module.moduleCode === pick.moduleCode)?.chapters[pick.index];
    return chapter
      ? [{ kind: "chapter", module: pick.moduleCode, title: chapterTitle(chapter), minutes: pick.minutes }]
      : [];
  });
  const fields = rows ? planFields(plan, rows) : null;
  return {
    today: { date: today, minutes: plan.minutes, picks },
    modules: plan.modules.map((module, i) => ({
      code: module.moduleCode,
      chapters: module.chapters.length,
      understood: module.chapters.filter((chapter) => chapter.ticked || chapter.share >= 1).length,
      thisWeek: module.status.thisWeek.length,
      status: STATUS[module.status.kind],
      next: module.chapters
        .filter((chapter) => !chapter.ticked && chapter.share < 1)
        .slice(0, NEXT_CHAPTERS)
        .map(chapterTitle),
      ...fields?.modules[i],
    })),
    // The share comes with the modules' fields: without a module there are none.
    ...(fields && plan.modules.length ? { settings: fields.settings } : {}),
    ...(gaps
      ? { without: gaps.map(({ moduleCode, exam }) => ({ code: moduleCode, semester: semesterOfDate(today), exam })) }
      : {}),
  };
}

/**
 * Cards due today, and every deck, paused ones too, with its cards for today as its row counts them and the numbers its
 * statistics show (`learning.stats`, the same `collectionStats` the screen reads); null without a deck. Without `stats` it is what
 * 1.0.0 sent: the decks not paused, name, module and cards for today only.
 */
export function agentCards(
  learning: LearningSnapshot,
  now: number,
  { stats: deckStats, ids: deckIds = false, ahead = false }: CardParts,
): AgentCards | null {
  if (!learning.decks.length) return null;
  const today = learningDay(now, learning.options.dayStartHour);
  const all = ahead ? learning.stats(null) : null;
  return {
    due: { new: learning.due.new, review: learning.due.review, learning: learning.due.learning },
    ...(all ? { streak: all.streak, forecast: all.forecast.slice(0, AGENT_FORECAST_DAYS) } : {}),
    decks: learning.decks
      .filter((row) => deckStats || !row.deck.paused)
      .map((row) => ({
        ...(deckIds ? { id: row.deck.id } : {}),
        name: row.deck.title,
        ...(row.deck.moduleCode ? { module: row.deck.moduleCode } : {}),
        due: row.newCount + row.dueCount + row.learningCount,
        ...(deckStats && row.deck.paused ? { paused: true as const } : {}),
        ...(deckStats ? { stats: agentDeckStats(learning.stats(row.deck.id), today) } : {}),
      })),
  };
}

/** What of the decks' numbers goes, each only once the student saw the consent name it (`common.ts`). */
export interface CardParts {
  /** Each deck's statistics (`sawDecks`). */
  stats: boolean;
  /** Each deck's id, which `delete_flashcards` names (`sawDeckDeletes`). */
  ids?: boolean;
  /** The days learnt in a row and the cards due in the days ahead (`sawCards`). */
  ahead?: boolean;
}

const linesText = (lines: PageLines) => lines.filter((line): line is string => line !== null).join(" ");
function blockText(block: PageBlock): string[] {
  switch (block.kind) {
    case "heading":
    case "paragraph":
      return [linesText(block.lines)];
    case "list":
      return block.items.map((item) => `– ${linesText(item)}`);
    case "table":
      return block.rows.map((row) => row.map(linesText).filter(Boolean).join(" | "));
    case "box":
      return block.blocks.flatMap(blockText);
  }
}

const dayOf = (ms: number): IsoDate => toBerlin(ms).date;

/**
 * New and changed ILIAS files with their changed pages, other new items and edited course pages; null without a uni login, where
 * there are no documents at all.
 */
export function agentDocuments(documents: DocumentsSnapshot, hasLogin: boolean, today: IsoDate): AgentDocuments | null {
  if (!hasLogin) return null;
  const folderTitle = new Map(documents.modules.map((folder) => [folder.id, folder.title]));
  const folderModule = new Map(documents.modules.map((folder) => [folder.id, folder.moduleCode]));
  const link = (url: string | null) => (url ? { link: url } : {});
  return {
    files: documents.newFiles.map((file) => ({
      title: file.title,
      ...(file.moduleCode ? { module: file.moduleCode } : {}),
      folder: folderTitle.get(file.topFolderId) ?? "",
      kind: file.newVersion ? "new_version" : "new",
      ...(file.newVersion?.changedPages.length ? { changedPages: file.newVersion.changedPages } : {}),
      date: file.change ? dayOf(file.change.at) : (file.modifiedOn ?? today),
      ...link(file.iliasUrl),
    })),
    items: documents.changes.flatMap((change) =>
      change.entry?.kind === "item"
        ? [
            {
              kind: change.entry.row.type || "item",
              title: change.entry.row.title,
              ...(folderModule.get(change.moduleId) ? { module: folderModule.get(change.moduleId) as string } : {}),
              date: dayOf(change.at),
              ...link(change.entry.row.iliasUrl),
            },
          ]
        : [],
    ),
    coursePages: documents.coursePages
      .filter((page) => page.change !== null)
      .map((page) => ({
        course: page.courseName || (folderTitle.get(page.folderId) ?? ""),
        ...(page.moduleCode ? { module: page.moduleCode } : {}),
        excerpt: page.blocks
          .flatMap(blockText)
          .filter(Boolean)
          .join("\n")
          .slice(0, AGENT_EXCERPT_CHARS * 2),
        date: dayOf((page.change as { at: number }).at),
        ...link(page.iliasUrl),
      })),
  };
}

/**
 * The whole snapshot from what the screens show now; `cards` as `agentCards` takes them, the rung's rows (the
 * chapter rows' budget, a link at consent 3) as `agentPlan` does and its reach as core's `agentSnapshot`; `gaps` names the modules
 * without chapters (consent 9).
 */
export function agentSnapshotOf(
  snapshot: AppSnapshot,
  cards: CardParts,
  { rows, reach }: AgentRung = { rows: null, reach: "wide" },
  gaps = false,
): AgentSnapshot {
  const today = dayOf(snapshot.clock.now());
  const { connections } = snapshot;
  const login = connections.uniLogin;
  return agentSnapshot(
    {
      study: snapshot.study,
      timetable: snapshot.timetable,
      changes: snapshot.timetableChanges,
      todos: snapshot.todos,
      status: {
        lastRefreshAt: connections.refresh.lastSuccessAt,
        // The connector refuses an upload that names a problem it doesn't know, and is deployed apart from the app.
        problem: connections.refresh.problem === "folder-gone" ? "server" : connections.refresh.problem,
        uniLogin: login.state,
      },
      plan: agentPlan(
        snapshot.plan,
        snapshot.todos,
        today,
        rows === null
          ? null
          : {
              rows,
              gaps,
              targetGrade: targetAsGrade(snapshot.study.catalog.grades, snapshot.study.profile.targetGrade),
            },
      ),
      cards: agentCards(snapshot.learning, snapshot.clock.now(), cards),
      documents: agentDocuments(snapshot.documents, login.stored, today),
    },
    snapshot.clock,
    reach,
  );
}
