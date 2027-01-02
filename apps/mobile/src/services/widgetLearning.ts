/**
 * What the Lernen widget needs for a week without the app: the study plan of today and each following day, and the cards due
 * from the start of each learning day. Today's numbers are the snapshot's, so the widget says what Heute says. Later days assume
 * nothing is studied before them: the plan from today's ticks, the cards by their schedule with no ratings yet that day. The app
 * writes again after every refresh and whenever it goes to the background, so a day of studying shows by the next glance.
 */
import { addDays, learningDay, learningDayStart, type IsoDate } from "@studium-autopilot/core";
import { asksForStand } from "../screens/learning/planSetupModel";
import type { PlanTotals } from "../screens/learning/todayModel";
import type { AppSnapshot } from "../state/store";
import type { CardFacts } from "./cardFacts";
import { cardIndex, planFor } from "./learningView";
import { buildPlans } from "./planView";
import type { Runtime } from "./runtime";

export interface WidgetPlanDay extends PlanTotals {
  date: IsoDate;
}

export interface WidgetLearning {
  /** From today on, one per Berlin date. */
  plan: readonly WidgetPlanDay[];
  /** From the current learning day on: when it starts (the current one: the moment of writing) and the cards due then. */
  cards: readonly { from: number; count: number }[];
}

/** Today and the week after it, like the other widgets' timelines. */
const DAYS = 8;

/** Today's plan and cards as the snapshot has them. */
export function learningToday(snapshot: AppSnapshot, today: IsoDate, now: number): WidgetLearning {
  const due = snapshot.learning.due;
  return {
    plan: [
      {
        date: today,
        today: snapshot.plan.today.map((pick) => ({ minutes: pick.minutes })),
        spent: snapshot.plan.spent,
        asks: asksForStand(snapshot.plan, false),
      },
    ],
    cards: [{ from: now, count: due.new + due.review + due.learning }],
  };
}

export function widgetLearning(
  rt: Runtime,
  snapshot: AppSnapshot,
  facts: CardFacts,
  today: IsoDate,
  now: number,
): WidgetLearning {
  const first = learningToday(snapshot, today, now);
  const options = snapshot.learning.options;
  const index = cardIndex(rt.learning.decks, rt.learning.notes);
  const day = learningDay(now, options.dayStartHour);
  const plan = [...first.plan];
  const cards = [...first.cards];
  for (let offset = 1; offset < DAYS; offset++) {
    const date = addDays(today, offset);
    const ahead = buildPlans(
      snapshot.study,
      snapshot.timetable,
      rt.reference.chapterLists,
      rt.user.ownLists,
      rt.user.ticks,
      rt.user.todos,
      rt.user.planSettings,
      null,
      date,
    );
    plan.push({
      date,
      today: ahead.today.map((pick) => ({ minutes: pick.minutes })),
      spent: 0,
      asks: asksForStand(ahead, false),
    });
    const from = learningDayStart(day + offset, options.dayStartHour);
    // "More new cards today" belongs to its day: `planFor` drops it for later ones.
    const due = planFor(index, facts.on(day + offset), [], rt.learning.extraNew, { kind: "all" }, from, options);
    cards.push({ from, count: due.new.length + due.due.length + due.learningNow.length });
  }
  return { plan, cards };
}
