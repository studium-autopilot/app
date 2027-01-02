/**
 * Props of the "Lernen" widget at one moment, from the plan and card counts the app computed ahead (`widgetLearning`): the day's
 * open study time, the cards due and what is done, in the words of Heute's Lernen tile. The plan turns over at midnight, the
 * cards at the learning day's start (4:00 by default), so each is looked up by its own clock.
 */
import { toBerlin } from "@studium-autopilot/core";
import { todayProgress, type PlanTotals } from "../src/screens/learning/todayModel";
import type { WidgetLearning } from "../src/services/widgetLearning";
import { count, joinParts, minutes } from "../src/ui/text";
import type { LearnProps, WidgetColours } from "./props";

const NOTHING: PlanTotals = { today: [], spent: 0 };
/** A student's plan always has today: no day at all means that nobody has set up the app, and "nichts eingeplant" would claim to know. */
const NOT_SET_UP: PlanTotals = { ...NOTHING, asks: true };

/**
 * Open study time as the line above the clock writes it: "2:35" from an hour on, "25 Min." below. The lock screen cuts that line
 * at about 25 characters: "Lernen: 2 Std. 35 Min. · 13 Karten" lost its cards ("13 Ka…", review 13.12.).
 */
export function clockMinutes(total: number): string {
  const rounded = Math.round(total);
  if (rounded < 60) return minutes(rounded);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

export function learnProps(plan: PlanTotals, cards: number, colours: WidgetColours): LearnProps {
  const open = plan.today.reduce((sum, row) => sum + row.minutes, 0);
  const due = cards > 0 ? count(cards, "Karte", "Karten") : "";
  const base = { colours, count: String(cards), route: open > 0 || !due ? "/lernplan" : "/karteikarten" };
  if (open > 0) {
    const line = joinParts(minutes(open), due);
    return {
      ...base,
      value: minutes(open),
      cards: due,
      progress: todayProgress(plan).text,
      line,
      inline: `Lernen: ${joinParts(clockMinutes(open), due)}`,
    };
  }
  if (due)
    return {
      ...base,
      value: due,
      cards: "",
      progress: plan.spent > 0 ? todayProgress(plan).text : "",
      line: due,
      inline: `Lernen: ${due}`,
    };
  if (plan.spent > 0)
    return {
      ...base,
      value: "geschafft",
      cards: "",
      progress: `${minutes(plan.spent)} abgehakt`,
      line: "Für heute geschafft",
      inline: "Lernen: geschafft",
    };
  if (plan.asks)
    return {
      ...base,
      value: "einrichten",
      cards: "",
      progress: "",
      line: "Wo stehst du?",
      inline: "Lernen: einrichten",
    };
  return {
    ...base,
    value: "nichts eingeplant",
    cards: "",
    progress: "",
    line: "nichts eingeplant",
    inline: "Lernen: nichts eingeplant",
  };
}

/** The plan of `ms`'s Berlin date and the cards of the learning day it falls in. */
export function learnAt(learning: WidgetLearning, ms: number, colours: WidgetColours): LearnProps {
  const date = toBerlin(ms).date;
  const plan = learning.plan.find((day) => day.date === date) ?? (learning.plan.length ? NOTHING : NOT_SET_UP);
  let cards = learning.cards[0]?.count ?? 0;
  for (const entry of learning.cards) if (entry.from <= ms) cards = entry.count;
  return learnProps(plan, cards, colours);
}
