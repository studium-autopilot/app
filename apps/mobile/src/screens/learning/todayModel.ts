import type { IsoDate, Todo, TodayPick } from "@studium-autopilot/core";
import type { PlanChapter, PlanModule, PlanSnapshot } from "../../services/planView";
import { count, joinParts, minutes, shortDate } from "../../ui/text";
import { restOfWeek, restSummary } from "./planChartModel";

export interface TodayRow {
  pick: TodayPick;
  /** Checked today: the row stays where it was, with its check set. */
  done: boolean;
  title: string;
  meta: string;
  overdue: boolean;
}

/**
 * Heute's rows: the open ones and those checked today, in the plan's order (rank, due date), so a checked row keeps its place.
 * A chapter row says what of the chapter it is: its sub-chapters ("Unterkapitel 1.4–1.6"), or today's part of it ("heute
 * 45 Min. von 2 Std."), else the minutes. "Überfällig" is the row's state, by the one rule of every page (`chapterCounts`): the
 * chapter fell due before this week and isn't understood. A chapter the plan expected partly done by last week but due later
 * says when it is due instead ("bis So 22.11."; review o4 #7: Heute tagged it while the headline didn't count it).
 */
export function todayRows(plan: PlanSnapshot, todos: readonly Todo[], today: IsoDate): TodayRow[] {
  const rows = [
    ...plan.today.map((pick) => ({ pick, done: false })),
    ...plan.done.map((pick) => ({ pick, done: true })),
  ];
  rows.sort(
    (a, b) =>
      a.pick.rank - b.pick.rank ||
      (a.pick.due < b.pick.due ? -1 : a.pick.due > b.pick.due ? 1 : 0) ||
      (a.pick.id < b.pick.id ? -1 : 1),
  );
  return rows.map(({ pick, done }): TodayRow => {
    if (pick.kind === "todo") {
      return {
        pick,
        done,
        title: todos.find((t) => t.id === pick.todoId)?.text ?? "To-do",
        meta: joinParts(minutes(pick.minutes), `fällig ${shortDate(pick.due, today)}`),
        overdue: false,
      };
    }
    const chapter = plan.modules
      .find((m) => m.moduleCode === pick.moduleCode)
      ?.chapters.find((c) => c.key === pick.key);
    const overdue = Boolean(chapter && chapter.flags.overdue && chapter.share < 1 - 1e-6);
    const parts = chapter ? chapter.parts.filter((p) => pick.parts.includes(p.key)).map((p) => p.number) : [];
    const size =
      pick.part !== undefined
        ? `heute ${minutes(pick.minutes)} von ${minutes(pick.part)}`
        : parts.length
          ? joinParts(
              `Unterkapitel ${parts.length > 1 ? `${parts[0]}–${parts[parts.length - 1]}` : parts[0]}`,
              minutes(pick.minutes),
            )
          : minutes(pick.minutes);
    return {
      pick,
      done,
      title: chapter ? `${chapter.number} ${chapter.title}` : "Kapitel",
      // A due date gone by is never said, as `pastDue` asks: a row ticked understood today read "… · bis So 08.11." (17.11.).
      meta: joinParts(size, !overdue && pick.due >= today && `bis ${shortDate(pick.due, today)}`),
      overdue,
    };
  });
}

/** Chapters after Heute's rows, in one of the Lernplan's groups of the rest of the week. */
export interface RestGroup {
  /** "Nachholen" (overdue), or "Diese Woche eingeplant" (due by Sunday, or worked on this week and due later). */
  key: "late" | "due";
  rows: { module: PlanModule; chapter: PlanChapter }[];
  /** Their time, to the quarter hour. */
  minutes: number;
}

/**
 * What Heute's card lists after today's rows where its column leaves room (the exam season on a wide iPad, where it ended 170 pt
 * above the lists beside it, review o5): the rest of this week as the Lernplan has it (`restOfWeek`, in its two groups), open
 * chapters only. A chapter today's rows hold stands there alone: one today covers in part says so on its row ("heute 45 Min. von
 * 2 Std."), and its rest isn't listed a second time.
 */
export function todayRest(plan: PlanSnapshot): RestGroup[] {
  if (!plan.chart) return [];
  const rows = restOfWeek(plan.modules, plan.chart, [...plan.today, ...plan.done]).flatMap((rest) => {
    const module = plan.modules.find((m) => m.moduleCode === rest.moduleCode);
    const chapter = module?.chapters[rest.chapter];
    return module && chapter && rest.after === undefined && chapter.share < 1 - 1e-6 ? [{ module, chapter }] : [];
  });
  return (["late", "due"] as const).flatMap((key) => {
    const group = rows.filter((row) => row.chapter.flags.overdue === (key === "late"));
    return group.length ? [{ key, rows: group, minutes: restSummary(group).minutes }] : [];
  });
}

/** What Heute's learning lines read of a day's plan; the Lernen widget keeps one per day ahead. */
export interface PlanTotals {
  /** The open rows. */
  today: readonly { minutes: number }[];
  /** Minutes of the rows checked that day. */
  spent: number;
  /** The Lernplan still asks where the student stands (`asksForStand`), so its empty day says nothing. */
  asks?: boolean;
}

/** The line under "Lernzeit heute": what is done of today's time, or that the day is done. */
export function todayProgress(plan: PlanTotals): { text: string; done: boolean } {
  if (plan.spent > 0 && !plan.today.length) return { text: "Für heute geschafft", done: true };
  if (plan.spent > 0) return { text: `${minutes(plan.spent)} geschafft`, done: false };
  return { text: plan.today.length ? "noch nichts abgehakt" : "nichts eingeplant", done: false };
}

/**
 * Heute's "Lernen" tile in the Lernplan's own words: the time today's open rows still need, with what is done and the cards due;
 * else the cards due; else that the day is done or nothing is planned. Cards alone never call the day done while chapters wait,
 * and checked chapters never do while cards are due: the line under the cards then says what is checked.
 */
export function learningTile(plan: PlanTotals, cards: number): { value: string; sub?: string } {
  const open = plan.today.reduce((sum, pick) => sum + pick.minutes, 0);
  const due = cards > 0 ? count(cards, "Karte", "Karten") : null;
  const progress = todayProgress(plan).text;
  if (open > 0) return { value: minutes(open), sub: joinParts(progress, due) };
  if (due) return plan.spent > 0 ? { value: due, sub: `${minutes(plan.spent)} abgehakt` } : { value: due };
  return plan.spent > 0
    ? { value: "geschafft", sub: `${minutes(plan.spent)} abgehakt` }
    : { value: "nichts eingeplant" };
}

/**
 * Heute's tile for a programme the app doesn't have yet, whose Lernplan (by module) stays away: the cards due, opening
 * Karteikarten.
 */
export function cardsTile(cards: number): { value: string; sub: string } {
  return { value: cards > 0 ? count(cards, "Karte", "Karten") : "keine", sub: "fällig" };
}
