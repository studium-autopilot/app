import { useWindowDimensions } from "react-native";
import { SPACE, textScale, useLayout, useTheme } from "../../../../ui";
import { hourAtSize, hourAxis } from "../../../../ui/charts/pure";
import { useNow } from "../../../model/useNow";
import { sideBySide, weekGridWidth } from "../../../today/todayLayout";
import { townHigh } from "../world/scenery";

/** The latest hour the week's axis has to hold: two digits, as every evening's. */
const EVENING = 20;
/** How much of the town's height its roofs take, without the church's spire. */
const ROOFS = 0.66;

/** What the ground is measured by: the page, the light, and Heute's week, so that the week can come down on it. */
export function useMeasures() {
  const theme = useTheme();
  const { width, margin, pad, regular } = useLayout();
  const { height, fontScale } = useWindowDimensions();
  const { now, ms } = useNow();
  const grow = textScale("small", fontScale);
  const grid = weekGridWidth({ width, margin, pad, gap: SPACE.m, landscape: sideBySide(width) });
  return {
    ...{ theme, width, height },
    light: { ms, month: Number(now.date.slice(5, 7)), minute: now.minute },
    roofs: townHigh({ width, height }) * ROOFS,
    column: (grid - hourAxis(EVENING, !regular, grow).width) / 5,
    hour: hourAtSize(regular ? 44 : 38, grow),
    codes: regular,
    /** Changes with the look: what lies on the road is made anew. */
    key: `${theme.look} ${width} ${height} ${fontScale}`,
  };
}
