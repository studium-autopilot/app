/** What the Gesamtnote's card says and where its grades stand on the hill. */
import { asGoodAs, truncateDecimals, type GradeScale, type OverallGrade } from "@studium-autopilot/core";
import { joinParts, typedGrade } from "../../../ui/text";
import { gradeTile } from "../gradeTile";
import { GATE, placeOf } from "./trail";

export interface HillView {
  title: string;
  /** No grade yet: the title is words, set smaller than a number. */
  inWords: boolean;
  /** What is still missing for a grade. */
  lacking: string | null;
  /** The Zielnote's line, behind its flag. */
  goalLine: string | null;
  /** The whole for a screen reader. */
  label: string;
  /** Where the student stands. */
  here: number;
  /** Where the flag stands; null without a Zielnote or with nothing it measures. */
  goal: number | null;
  reached: boolean;
}

export function hillView(grade: OverallGrade, target: number | null, scale: GradeScale): HillView {
  const { value, words } = gradeTile(grade, null, scale);
  // Measured as it is shown: cut to the scale's decimals, never rounded.
  const shown = grade.grade === null ? null : truncateDecimals(grade.grade, scale.decimals);
  const lacking = shown === null ? gradeTile(grade, null, scale).sub : undefined;
  const aim = target === null || lacking !== undefined || grade.mixedScales ? null : target;
  const reached = shown !== null && aim !== null && asGoodAs(scale, shown, aim);
  const goal = aim === null ? null : `Ziel ${typedGrade(aim, scale)}`;
  return {
    title: value,
    inWords: words,
    lacking: lacking ?? null,
    goalLine: goal === null ? null : reached ? `${goal} ✓` : goal,
    label: joinParts(
      grade.mixedScales ? value : `Gesamtnote ${value}`,
      lacking,
      goal === null ? undefined : reached ? `${goal} erreicht` : goal,
    ),
    here: shown === null ? GATE : placeOf(shown, scale),
    goal: aim === null ? null : placeOf(aim, scale),
    reached,
  };
}
