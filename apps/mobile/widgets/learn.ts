/**
 * Props of the "Lernen" widget at one moment, from the plan and card counts the app computed ahead (`widgetLearning`): the day's
 * open study time, the cards due and what is done, in the words of Heute's Lernen tile. The plan turns over at midnight, the
 * cards at the learning day's start (4:00 by default), so each is looked up by its own clock.
 */
import { toBerlin } from "@studium-autopilot/core";
import { todayProgress, type PlanTotals } from "../src/screens/learning/todayModel";
import type { WidgetLearning } from "../src/services/widgetLearning";
import { count, joinParts, minutes } from "../src/ui/format";
import type { LearnProps, WidgetColours } from "./props";

const NOTHING: PlanTotals = { today: [], spent: 0 };

export function learnProps(plan: PlanTotals, cards: number, colours: WidgetColours): LearnProps {
  const open = plan.today.reduce((sum, row) => sum + row.minutes, 0);
  const due = cards > 0 ? count(cards, "Karte", "Karten") : "";
  const base = { colours, count: String(cards) };
  if (open > 0) {
    const line = joinParts(minutes(open), due);
    return { ...base, value: minutes(open), cards: due, progress: todayProgress(plan).text, line };
  }
  if (due) return { ...base, value: due, cards: "", progress: plan.spent > 0 ? todayProgress(plan).text : "", line: due };
  if (plan.spent > 0) return { ...base, value: "geschafft", cards: "", progress: `${minutes(plan.spent)} abgehakt`, line: "Für heute geschafft" };
  return { ...base, value: "nichts eingeplant", cards: "", progress: "", line: "nichts eingeplant" };
}

/** The plan of `ms`'s Berlin date and the cards of the learning day it falls in. */
export function learnAt(learning: WidgetLearning, ms: number, colours: WidgetColours): LearnProps {
  const date = toBerlin(ms).date;
  const plan = learning.plan.find((day) => day.date === date) ?? NOTHING;
  let cards = learning.cards[0]?.count ?? 0;
  for (const entry of learning.cards) if (entry.from <= ms) cards = entry.count;
  return learnProps(plan, cards, colours);
}
