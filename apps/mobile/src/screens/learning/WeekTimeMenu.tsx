import { isoWeek, type IsoDate } from "@studium-autopilot/core";
import { useActions, useSnapshotSelector } from "../../state/store";
import { MenuButton } from "../../ui";
import { weekFactorsWith, WEEK_TIME } from "./modulePlanModel";

/**
 * A week's study time for all modules (volle · ¾ · halbe · ¼ · keine Zeit), at the end of the chart's line for the picked week,
 * also on a module's plan: one menu for every week instead of a clock on each week's head (review o4 #10). While the week has the
 * full time it is a faint clock, else it says the time ("halbe Zeit"). Nothing for a week at the full time in which no module has
 * work (exam preparation), where it would change nothing.
 */
export function WeekTimeMenu({ monday }: { monday: IsoDate }) {
  const plan = useSnapshotSelector((s) => s.plan);
  const actions = useActions();
  const factors = plan.settings.weekFactors;
  const factor = factors[monday] ?? 1;
  const work = plan.chart?.weeks.find((w) => w.monday === monday)?.minutes ?? 0;
  if (factor === 1 && work < 1) return null;
  const time = WEEK_TIME.find((t) => t.factor === factor) ?? WEEK_TIME[0]!;
  return (
    <MenuButton
      label={`Zeit in KW ${isoWeek(monday).week}`}
      value={time.key}
      quiet={WEEK_TIME[0]!.key}
      options={WEEK_TIME}
      onChange={(key) => void actions.learning.setPlanSettings({ weekFactors: weekFactorsWith(factors, monday, key) })}
    />
  );
}
