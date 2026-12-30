/**
 * `mensa`: one canteen's meals on one day from the Studierendenwerk's feed; public data, no student data involved. The feed lists
 * meals on closed days too, so the opening hours go first, and an answer without them says so.
 *
 * A real day is about 3 KB; whatever the feed holds, the answer is cut by whole meals to the byte cap, and only the meals that can
 * still fit are cleaned, so a broken day of a thousand meals costs a request no more than a full answer.
 */
import { berlinToday } from "@studium-autopilot/core";
import {
  CANTEENS,
  canteenOf,
  closedForNow,
  closureOn,
  DEFAULT_CANTEEN,
  nextOpenDay,
  opensOn,
  type CanteenId,
  type Meal,
} from "@studium-autopilot/uni";
import { dayLabel, instant, weekdayOf } from "../format";
import { cleanJson } from "../sanitize";
import { ERRORS, FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import { fitList, MAX_RESULT_BYTES, toolError, utf8Length, type Json } from "./result";
import { A, B, compact, O, output, S } from "./rows";
import type { ToolDefinition } from "./types";

const diet = (meal: Meal) => [
  ...(meal.vegan ? ["vegan"] : meal.vegetarian ? ["vegetarian"] : []),
  ...meal.meats,
  ...(meal.alcohol ? ["alcohol"] : []),
];

const mealRow = (meal: Meal): Json =>
  compact({
    counter: meal.line,
    name: meal.parts.join(", "),
    price_student: meal.studentPrice === null ? undefined : meal.studentPrice / 100,
    diet: diet(meal),
    allergens: [...meal.allergens, ...meal.otherAllergens],
    side: meal.side,
  });

/** The day's rows, cleaned, until they alone pass the byte cap: `fitList` then cuts the last ones and says so. */
function rowsUpToCap(meals: readonly Meal[]): Json[] {
  const rows: Json[] = [];
  let bytes = 0;
  for (const meal of meals) {
    const row = cleanJson(mealRow(meal));
    rows.push(row);
    bytes += utf8Length(JSON.stringify(row));
    if (bytes > MAX_RESULT_BYTES) break;
  }
  return rows;
}

export const mensa: ToolDefinition = {
  name: "mensa",
  ...TOOL_TEXT.mensa,
  personal: false,
  openWorld: true,
  params: {
    canteen: {
      kind: "choice",
      values: CANTEENS.map((canteen) => canteen.id),
      fallback: DEFAULT_CANTEEN,
      description: FIELD_TEXT.canteen,
    },
    date: { kind: "day", description: FIELD_TEXT.mensaDate },
  },
  outputSchema: output({ fetched_at: S, canteen: O, date: S, weekday: S, note: S, meals: A, truncated: B, next: S }, [
    "fetched_at",
    "canteen",
    "date",
    "meals",
  ]),
  async run(args, { clock, mensa: source }) {
    const id = args.choice("canteen") as CanteenId;
    const canteen = canteenOf(id);
    const date = args.day("date") ?? berlinToday(clock);
    if (!canteen)
      return {
        ok: false,
        error: toolError(
          "invalid_argument",
          ERRORS.badChoice(
            "canteen",
            id,
            CANTEENS.map((c) => c.id),
          ),
        ),
      };
    const plan = await source.plan(id);
    const { opening } = plan;
    if (closedForNow(canteen, opening)) {
      const others = CANTEENS.filter((c) => c !== canteen && !c.closed).map((c) => c.id);
      return { ok: false, error: toolError("not_available", ERRORS.canteenClosed(canteen.name, others)) };
    }
    if (!opensOn(canteen, opening, date)) {
      const closure = closureOn(opening, date);
      const nextDay = nextOpenDay(canteen, opening, date);
      const day = dayLabel(date);
      const next = nextDay ? dayLabel(nextDay.date) : null;
      const text = opening
        ? ERRORS.canteenClosedOn(canteen.name, day, closure ? `${closure.start} to ${closure.end}` : null, next)
        : ERRORS.canteenClosedWeekday(canteen.name, day, next);
      return { ok: false, error: toolError("not_available", text) };
    }
    if (plan.kind === "unavailable") return { ok: false, error: toolError("upstream_unavailable", ERRORS.mensaDown) };
    if (plan.kind === "busy") return { ok: false, error: toolError("upstream_unavailable", ERRORS.mensaBusy) };
    const day = plan.days.find((entry) => entry.date === date);
    if (!day?.meals.length) {
      const first = plan.days[0]?.date;
      const last = plan.days[plan.days.length - 1]?.date;
      return {
        ok: false,
        error: toolError(
          "not_available",
          ERRORS.noMeals(canteen.name, dayLabel(date), first && last ? `${first} to ${last}` : null),
        ),
      };
    }
    const head = cleanJson({
      fetched_at: instant(plan.fetchedAt),
      canteen: { id, name: canteen.name },
      date,
      weekday: weekdayOf(date),
      ...(opening ? {} : { note: NEXT.canteenHoursUnread }),
    });
    const value = { ...head, meals: rowsUpToCap(day.meals) };
    return { ok: true, value: fitList(value, "meals", () => NEXT.mensaRest) };
  },
};
