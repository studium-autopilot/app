/** What Heute says about Lernen, and what the boat carries of it in its picture. */
import type { ModuleCode, TodayPick } from "@studium-autopilot/core";
import { count, joinParts, minutes } from "../../../ui/text";
import type { PlanTotals } from "../../learning/todayModel";
import { NOT_LOADED } from "../emptyTiles";
import type { Book, Cargo } from "../river/art/Cargo";

export interface DeskInput {
  plan: PlanTotals;
  /** Cards due. */
  cards: number;
  /** The chapter lists aren't there yet: nothing can be said to be planned or not. */
  unloaded: boolean;
  /** The Lernplan still asks where the student stands (`asksForStand`), so its empty day says nothing. */
  asks: boolean;
  /** A programme without a Lernplan in the app: only its cards count. */
  cardsOnly: boolean;
}

export interface DeskView {
  title: string;
  /** The title is words, set smaller than a number. */
  inWords: boolean;
  line: string | null;
  /** The cards due, where the title is the time. */
  cardsLine: string | null;
  /** The whole for a screen reader. */
  label: string;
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
    ...more,
  });
  const left = spent > 0 ? "heute noch" : "heute lernen";
  if (open > 0) return say(minutes(open), left, { cardsLine: due });
  if (due) return say(due, left);
  if (cardsOnly) return say("keine Karten", "heute fällig");
  if (spent > 0) return say("geschafft", `${minutes(spent)} gelernt`);
  if (unloaded) return say(NOT_LOADED, null);
  if (asks) return say("Wo stehst du?", "Lernplan einrichten");
  return say("nichts eingeplant", "heute im Lernplan");
}

/** Today's rows as books: the open ones first, each in its module's colour; a to-do is a plain notebook. */
export function booksOf(
  plan: { today: readonly TodayPick[]; done: readonly TodayPick[] },
  colourOf: (code: ModuleCode | null | undefined) => string,
): readonly Book[] {
  const book = (pick: TodayPick, done: boolean): Book => ({
    key: pick.id,
    colour: colourOf(pick.moduleCode),
    done,
  });
  return [...plan.today.map((pick) => book(pick, false)), ...plan.done.map((pick) => book(pick, true))];
}

/** The books while one is open, then the cards that are due; when all is done, pennants in the books' colours. */
export function cargoOf(books: readonly Book[], cardsDue: boolean): Cargo {
  if (books.some((book) => !book.done)) return { kind: "books", books };
  if (cardsDue) return { kind: "cards" };
  return books.length
    ? { kind: "pennants", colours: [...new Set(books.map(({ colour }) => colour))] }
    : { kind: "nothing" };
}
