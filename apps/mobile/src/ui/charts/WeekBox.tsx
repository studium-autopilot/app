import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Hatch } from "./Hatch";
import { RADIUS } from "../tokens/radius";

/** How one week looks: every colour comes from the caller, which takes it from the theme. */
export interface WeekLook {
  /** Fill; absent, the week stands on the card. */
  fill?: string;
  /** A 1 pt line round the week (a hatched week). */
  outline?: string;
  /** The outline at 1.5 pt: a week drawn by its line alone, in a colour that fills other weeks. */
  heavy?: boolean;
  /** Diagonal stripes in this colour (a break). */
  hatch?: string;
  /** A line through the week's middle and no box (a week in which nothing stands). */
  rule?: string;
}

/**
 * The drawing of one calendar week, at any size (a cell of Heute's semester strip, its legend's swatch); the caller's style clips
 * it to its corners.
 */
export function WeekBox({
  look,
  style,
  children,
}: {
  look: WeekLook;
  style: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  return (
    <View
      style={[
        style,
        { backgroundColor: look.fill },
        look.outline ? { borderWidth: look.heavy ? 1.5 : 1, borderColor: look.outline } : null,
      ]}
    >
      {look.hatch ? <Hatch colour={look.hatch} step={5} /> : null}
      {look.rule ? (
        <View style={styles.centre}>
          <View style={[styles.rule, { backgroundColor: look.rule }]} />
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  centre: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  rule: { alignSelf: "stretch", height: 1.5, borderRadius: RADIUS.pill },
});
