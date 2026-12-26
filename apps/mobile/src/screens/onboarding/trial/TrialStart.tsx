import type { Animated, StyleProp, ViewStyle } from "react-native";
import type { StartDesign } from "../startDesign";
import type { FirstStart } from "./firstStart";
import { SheetStart } from "./SheetStart";
import { SlateStart } from "./SlateStart";
import { SlateTheme } from "./SlateTheme";

/** The first start in the design on trial. */
export function TrialStart({
  design,
  ...rest
}: {
  design: StartDesign;
  start: FirstStart;
  motion: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
}) {
  if (design === "blatt") return <SheetStart {...rest} />;
  return (
    <SlateTheme>
      <SlateStart {...rest} />
    </SlateTheme>
  );
}
