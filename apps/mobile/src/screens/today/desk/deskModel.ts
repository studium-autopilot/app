/** What Heute's Lernen card says, and what lies on its desk. */
import type { ModuleCode, ProgrammeCatalog, TodayPick } from "@studium-autopilot/core";
import { count, joinParts, minutes } from "../../../ui/text";
import type { PlanTotals } from "../../learning/todayModel";
import { moduleShort } from "../../model/moduleNames";
import { NOT_LOADED } from "../emptyTiles";
import type { Book } from "./pileShapes";

export interface DeskInput {
  plan: PlanTotals;
  /** Cards due. */
  cards: number;
  /** The chapter lists aren't there yet: nothing can be said to be planned or not. */
  unloaded: boolean;
  /** The Lernplan still asks where the student stands (`asksForStand`), so its empty day says nothing. */
  asks: boolean;
  /** A programme without a Lernplan in the app: the card counts its cards alone. */
  cardsOnly: boolean;
}

export interface DeskView {
  title: string;
  /** The title is words, set smaller than a number. */
  inWords: boolean;
  line: string | null;
  /** The cards' line behind their mark, where the title is the time. */
  cardsLine: string | null;
  /** The whole for a screen reader. */
  label: string;
  /** Nothing is planned, and that is known. */
  idle: boolean;
  /** Something is left for today. */
  working: boolean;
}

/** A number stays with its unit: "2 Std." and "35 Min." each keep to one line. */
const joined = (text: string) => text.replace(/(\d) /g, "$1\u00a0");

/**
 * The time today's open rows still need; else the cards due; else that the day is done or nothing is planned. Cards alone never
 * call the day done while chapters wait, and checked chapters never do while cards are due.
 */
export function deskView({ plan, cards, unloaded, asks, cardsOnly }: DeskInput): DeskView {
  const open = cardsOnly ? 0 : plan.today.reduce((sum, pick) => sum + pick.minutes, 0);
  const spent = cardsOnly ? 0 : plan.spent;
  const due = cards > 0 ? count(cards, "Karte", "Karten") : null;
  const say = (title: string, line: string | null, more: Partial<DeskView> = {}): DeskView => ({
    title: joined(title),
    inWords: !/^\d/.test(title),
    line,
    cardsLine: null,
    label: joinParts(cardsOnly ? "Karteikarten" : "Lernen", joinParts(title, line, more.cardsLine)),
    idle: false,
    working: open > 0 || cards > 0,
    ...more,
  });
  const left = spent > 0 ? "heute noch" : "heute lernen";
  if (open > 0) return say(minutes(open), left, { cardsLine: due });
  if (due) return say(due, left);
  if (cardsOnly) return say("keine Karten", "heute fällig", { idle: true });
  if (spent > 0) return say("geschafft", `${minutes(spent)} gelernt`);
  if (unloaded) return say(NOT_LOADED, null);
  if (asks) return say("Wo stehst du?", "Lernplan einrichten", { idle: true });
  return say("nichts eingeplant", "heute im Lernplan", { idle: true });
}

/** Today's rows as books: the open ones first, each in its module's colour; a to-do is a plain notebook. */
export function booksOf(
  plan: { today: readonly TodayPick[]; done: readonly TodayPick[] },
  catalog: ProgrammeCatalog,
  colourOf: (code: ModuleCode | null | undefined) => string,
): readonly Book[] {
  const book = (pick: TodayPick, done: boolean): Book => ({
    key: pick.id,
    name: pick.moduleCode ? moduleShort(catalog, pick.moduleCode) : "To-do",
    colour: colourOf(pick.moduleCode),
    done,
  });
  return [...plan.today.map((pick) => book(pick, false)), ...plan.done.map((pick) => book(pick, true))];
}
