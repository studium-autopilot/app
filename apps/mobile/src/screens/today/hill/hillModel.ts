/** What the Gesamtnote's card says and where its grades stand on the hill. */
import {
  asGoodAs,
  bestGrade,
  passLimit,
  truncateDecimals,
  type GradeScale,
  type OverallGrade,
} from "@studium-autopilot/core";
import { gradeDraft, joinParts, typedGrade } from "../../../ui/text";
import { gradeTile } from "../gradeTile";
import { GATE, placeOf } from "./trail";

/** Punkte: the grades' lower ends ("ausreichend" from 4, "sehr gut" from 16) and the best. */
const POINT_STEPS = [4, 7, 10, 13, 16, 18];

/** The grades that mark the path, from the last that passes to the best. */
function marks(scale: GradeScale): readonly number[] {
  const [limit, best] = [passLimit(scale), bestGrade(scale)];
  if (scale.kind === "points") return [limit, ...POINT_STEPS.filter((step) => step > limit && step < best), best];
  return Array.from({ length: Math.floor(limit - best) + 1 }, (_, i) =>
    i === Math.floor(limit - best) ? best : limit - i,
  );
}

export interface HillView {
  title: string;
  /** No grade yet: the title is words, set smaller than a number. */
  inWords: boolean;
  /** What the title is, where it doesn't say so itself, and what is still missing. */
  lines: readonly string[];
  /** The Zielnote's line, behind its flag. */
  goalLine: string | null;
  /** The whole for a screen reader. */
  label: string;
  /** Where the student stands. */
  here: number;
  /** Where the flag stands; null without a Zielnote or with nothing it measures. */
  goal: number | null;
  reached: boolean;
  signs: readonly { place: number; text: string }[];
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
    lines: [...(grade.mixedScales ? [] : ["Gesamtnote"]), ...(lacking === undefined ? [] : [lacking])],
    goalLine: goal === null ? null : reached ? `${goal} ✓` : goal,
    label: joinParts(
      grade.mixedScales ? value : `Gesamtnote ${value}`,
      lacking,
      goal === null ? undefined : reached ? `${goal} erreicht` : goal,
    ),
    here: shown === null ? GATE : placeOf(shown, scale),
    goal: aim === null ? null : placeOf(aim, scale),
    reached,
    signs: marks(scale).map((mark) => ({ place: placeOf(mark, scale), text: gradeDraft(mark, scale) })),
  };
}
