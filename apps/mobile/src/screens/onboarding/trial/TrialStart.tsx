import { useMemo, type ReactNode } from "react";
import type { Animated, StyleProp, ViewStyle } from "react-native";
import { PageThemeProvider, useTheme } from "../../../ui";
import type { StartDesign } from "../startDesign";
import { coverTheme } from "./cover";
import type { FirstStart } from "./firstStart";
import { SheetStart } from "./SheetStart";
import { SlateStart } from "./SlateStart";

/** Everything under it on the slate page's colours. */
export function SlateTheme({ children }: { children: ReactNode }) {
  const own = useTheme();
  const theme = useMemo(() => coverTheme(own), [own]);
  return <PageThemeProvider value={theme}>{children}</PageThemeProvider>;
}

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
