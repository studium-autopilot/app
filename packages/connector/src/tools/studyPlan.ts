/**
 * `study_plan`: Heute's study list, where each module's plan stands, and the flashcards: today's cards and every deck with the
 * numbers its statistics show, as the app counted them. Links whose app applies Lernplan changes get a variant beside
 * `update_study_plan` (`registry.ts`): each module's semester, target, exam and where it stands, the share, the changes waiting
 * for the app, with `module` each named module's chapters with the ids `update_study_plan` takes, and from an app that takes one,
 * the modules without a chapter list, which `add_chapter_list` gives one. The other links' answers stay as they were.
 */
import {
  addDays,
  isAgentDeckId,
  type AgentCards,
  type AgentDeck,
  type AgentPlan,
  type AgentPlanChapter,
  type AgentPlanModule,
  type AgentPlanPart,
  type AgentPlanSettings,
  type IsoDate,
  type ModuleCode,
} from "@studium-autopilot/core";
import { LIST_NEXT } from "../plan/chapterListText";
import { PLAN_FIELD_TEXT, PLAN_NEXT, PLAN_TOOL_TEXT } from "../plan/planText";
import { cleanAgentText } from "../sanitize";
import type { SnapshotRecord } from "../store";
import { ERRORS, FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import type { Arguments } from "./params";
import { matches, moduleNames, resolveModules } from "./modules";
import { largest, MAX_RESULT_BYTES, size, toolError, type Json, type ToolOutcome } from "./result";
import { A, B, compact, I, O, output, personal, S } from "./rows";
import { READ_ONLY, type ToolDefinition } from "./types";

export const pickRow = (pick: AgentPlan["today"]["picks"][number]) =>
  compact({ kind: pick.kind, module: pick.module, title: pick.title, pages: pick.pages, minutes: pick.minutes });

/** A deck as the agent reads it: states without cards left out; ratings and recall stay at 0 of 0, so "never learned" says so. */
function deckRow(deck: AgentDeck): Json {
  const stats = deck.stats;
  return compact({
    // From an app that deletes decks an assistant names: the id `delete_flashcards` takes.
    id: deck.id !== undefined && isAgentDeckId(deck.id) ? deck.id : undefined,
    name: deck.name,
    module: deck.module,
    paused: deck.paused,
    due: deck.due,
    cards: stats ? Object.fromEntries(Object.entries(stats.cards).filter(([, count]) => count > 0)) : undefined,
    ratings_7_days: stats?.ratings.days7,
    ratings_30_days: stats?.ratings.days30,
    recall_30_days: stats?.recall,
    leeches: stats?.leeches,
    last_learned: stats?.lastDay,
  });
}

/** The streak and the days ahead, of all decks together, so only without a module filter; days without a card due are left out. */
const aheadRow = ({ streak, forecast }: AgentCards, today: IsoDate): Json =>
  compact({
    streak_days: streak,
    due_next_days: forecast?.flatMap((count, i) => (count ? [{ date: addDays(today, i), cards: count }] : [])),
  });

const moduleOf = (deck: AgentDeck) => deck.module ?? "";

/**
 * The result with all `decks`, or, when they don't fit, cut between modules: decks without a module first (no filter reaches
 * them), then module by module in the order they first come, so `next` names exactly the modules left out and the calls it
 * asks for repeat no deck. Only a module whose decks alone don't fit is cut inside.
 */
function withDecks(
  body: (decks: readonly Json[]) => Json,
  record: SnapshotRecord,
  now: number,
  decks: readonly AgentDeck[],
): Json {
  const whole = personal(record, now, body(decks.map(deckRow)));
  if (size(whole) <= MAX_RESULT_BYTES || !decks.length) return whole;
  const order = [...new Set(decks.map(moduleOf))].sort((a, b) => Number(a !== "") - Number(b !== ""));
  const sorted = order.flatMap((module) => decks.filter((deck) => moduleOf(deck) === module));
  const value = personal(record, now, body(sorted.map(deckRow)));
  const cards = value.cards as { decks: readonly Json[] };
  const cut = (count: number): Json => {
    const rest = sorted.slice(count);
    const modules = [...new Set(rest.flatMap((deck) => (deck.module === undefined ? [] : [deck.module])))];
    // The codes come from the snapshot, so they are cleaned like every other string the agent reads.
    const next = cleanAgentText(NEXT.decks(modules, rest.filter((deck) => deck.module === undefined).length));
    return { ...value, cards: { ...cards, decks: cards.decks.slice(0, count) }, truncated: true, next };
  };
  const fits = (count: number) => size(cut(count)) <= MAX_RESULT_BYTES;
  const starts = [...sorted.keys()].filter(
    (i) => i > 0 && moduleOf(sorted[i] as AgentDeck) !== moduleOf(sorted[i - 1] as AgentDeck),
  );
  return cut(starts.length && fits(starts[0] as number) ? largest(starts, fits) : largest([...sorted.keys()], fits));
}

const share = (value: number | undefined) => (value === undefined ? undefined : Math.round(value * 100) / 100);
const partRow = (part: AgentPlanPart) =>
  compact({ id: part.id, number: part.number, title: part.title, understood: part.understood });
const chapterRow = (chapter: AgentPlanChapter) =>
  compact({
    id: chapter.id,
    number: chapter.number,
    title: chapter.title,
    understood: chapter.understood,
    parts: chapter.parts?.map(partRow),
    parts_left_out: chapter.partsLeftOut,
  });
const settingsRow = (settings: AgentPlanSettings) => ({
  share: settings.share === null ? "grade" : `${settings.share}`,
  share_used: settings.used,
});

/** What the plan links' variant adds: the changes waiting, and whether `module` named modules, whose chapters it then lists. */
interface PlanExtras {
  waiting: number;
  named: boolean;
}

/** `value` with `texts` added to its `next`; `truncated` when the first, chapter lists cut from the answer, is there. */
function withNext(value: Json, [rest, ...texts]: readonly (string | null)[]): Json {
  const added = [rest, ...texts].filter((text): text is string => text !== null && text !== undefined);
  if (!added.length) return value;
  const next = cleanAgentText([...(typeof value.next === "string" ? [value.next] : []), ...added].join(" "));
  return { ...value, ...(rest ? { truncated: true } : {}), next };
}

function answer(args: Arguments, record: SnapshotRecord, now: number, extras: PlanExtras | null): ToolOutcome {
  const snapshot = record.snapshot;
  const { plan, cards } = snapshot;
  if (!plan && !cards) {
    const omitted = snapshot.omitted?.some((part) => part === "plan" || part === "cards");
    return {
      ok: false,
      error: toolError(
        "not_available",
        omitted ? ERRORS.omitted("study plan and flashcards", "Lernplan, Karteikarten") : ERRORS.noPlan,
      ),
    };
  }
  const filter = resolveModules(args.modules("module"), snapshot);
  if (!filter.ok) return filter;
  const names = moduleNames(snapshot);
  const modules = plan?.modules.filter((module) => matches(filter.codes, module.code));
  const gaps = (extras && plan?.without?.filter((module) => matches(filter.codes, module.code))) || [];
  const gapsText = gaps.length ? LIST_NEXT.missing(gaps.map((module) => module.code)) : null;
  const moduleRow = (module: AgentPlanModule, lists: ReadonlySet<ModuleCode>) => {
    const row = {
      code: module.code,
      name: names(module.code),
      chapters: module.chapters,
      understood: module.understood,
      this_week: module.thisWeek,
      status: module.status,
      next: module.next,
    };
    if (!extras) return compact(row);
    const planned = {
      semester: module.semester,
      target: module.target,
      exam: module.exam,
      exam_estimated: module.examEstimated,
      progress: share(module.progress),
      expected: share(module.expected),
    };
    const listed = extras.named
      ? {
          chapter_list: lists.has(module.code) ? module.chapterList?.map(chapterRow) : undefined,
          chapters_left_out: module.chaptersLeftOut,
        }
      : {};
    return compact({ ...row, ...planned, ...listed });
  };
  const body = (decks: readonly Json[], lists: ReadonlySet<ModuleCode>) =>
    compact({
      today: plan
        ? {
            date: plan.today.date,
            minutes: plan.today.minutes,
            picks: plan.today.picks.filter((pick) => matches(filter.codes, pick.module)).map(pickRow),
          }
        : undefined,
      modules: modules?.map((module) => moduleRow(module, lists)),
      without_chapters: gaps.map(({ code, exam }) => ({ code, name: names(code), exam })),
      settings: extras && plan?.settings ? settingsRow(plan.settings) : undefined,
      changes_waiting: extras?.waiting,
      cards: cards
        ? { due: cards.due, ...(filter.codes === null ? aheadRow(cards, snapshot.today) : {}), decks }
        : undefined,
    });
  const decks = cards?.decks.filter((deck) => matches(filter.codes, deck.module)) ?? [];
  const fitted = (lists: readonly ModuleCode[]) => withDecks((rows) => body(rows, new Set(lists)), record, now, decks);
  if (!extras) return { ok: true, value: fitted([]) };
  const withRows = (modules ?? []).filter((module) => module.chapterList !== undefined).map((module) => module.code);
  if (!extras.named)
    return { ok: true, value: withNext(fitted([]), [null, withRows.length ? PLAN_NEXT.chapters : null, gapsText]) };
  const leftOut = (modules ?? []).filter((module) => module.chaptersLeftOut).map((module) => module.code);
  const leftOutText = leftOut.length ? PLAN_NEXT.chaptersLeftOut(leftOut) : null;
  // Decks are cut first (`withDecks`); chapter lists only when one module's with no deck still doesn't fit, between modules.
  for (let keep = withRows.length; keep > 0; keep--) {
    const value = fitted(withRows.slice(0, keep));
    if (size(value) <= MAX_RESULT_BYTES)
      return {
        ok: true,
        value: withNext(value, [
          keep < withRows.length ? PLAN_NEXT.chaptersRest(withRows.slice(keep)) : null,
          leftOutText,
          gapsText,
        ]),
      };
  }
  return {
    ok: true,
    value: withNext(fitted([]), [withRows.length ? PLAN_NEXT.chaptersRest(withRows) : null, leftOutText, gapsText]),
  };
}

export const studyPlan: ToolDefinition = {
  name: "study_plan",
  ...TOOL_TEXT.study_plan,
  personal: true,
  params: { module: { kind: "module", description: FIELD_TEXT.module } },
  outputSchema: output({ as_of: O, today: O, modules: A, cards: O, truncated: B, next: S }, ["as_of"]),
  run: (args, { record, clock }) => answer(args, record, clock.now(), null),
};

/** The variant links whose app applies Lernplan changes get, in `study_plan`'s place. */
export const studyPlanWithChapters: ToolDefinition = {
  name: "study_plan",
  ...PLAN_TOOL_TEXT.study_plan,
  personal: true,
  plans: true,
  hints: READ_ONLY,
  params: { module: { kind: "module", description: PLAN_FIELD_TEXT.studyPlanModule } },
  outputSchema: output(
    {
      as_of: O,
      today: O,
      modules: A,
      without_chapters: A,
      settings: O,
      changes_waiting: I,
      cards: O,
      truncated: B,
      next: S,
    },
    ["as_of"],
  ),
  async run(args, { record, clock, plan }) {
    return answer(args, record, clock.now(), {
      waiting: await plan.waiting(),
      named: args.modules("module").length > 0,
    });
  },
};
