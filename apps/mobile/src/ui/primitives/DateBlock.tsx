import type { IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { dayMonth, weekdayShort } from "../text/format";
import { Txt } from "./Text";
import { RADIUS } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

/**
 * A day at the start of a row, weekday over "11.11.", tinted in the colour of what is due (deadline, exam, event): the date is
 * the first thing read, and the colour still tells the kind. Where the tint can't say the colour, a line in it does
 * (`softFrame`).
 */
export function DateBlock({ date, color }: { date: IsoDate; color: string }) {
  const theme = useTheme();
  const fill = theme.tint(color, "soft", theme.colors.card);
  const ink = theme.ink(color, fill);
  const frame = theme.softFrame(color);
  return (
    <View style={[styles.block, { backgroundColor: fill }]} accessible={false}>
      {frame ? <View style={[styles.frame, { borderColor: frame }]} /> : null}
      <Txt variant="small" style={{ color: ink }}>
        {weekdayShort(date)}
      </Txt>
      <Txt variant="label" tabular style={{ color: ink }}>
        {dayMonth(date)}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  // At least 52 pt; wider at large text sizes, where "13.11." broke into "13.1" and "1.".
  block: { minWidth: 52, paddingVertical: 4, paddingHorizontal: 4, borderRadius: RADIUS.control, alignItems: "center" },
  // Over the block, not a border of it: the block keeps its size with and without the line.
  frame: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderWidth: 1, borderRadius: RADIUS.control },
});
