import type { GridItem } from "@studium-autopilot/core";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { RoomStyle } from "./boxLines";
import { moreLine, PARALLEL_LINE, parallelFrame, parallelLayout } from "./parallelLines";
import { textScale, Txt } from "../primitives/Text";
import { SHRINK } from "../text/textWidth";
import { MarkedLine } from "../primitives/UnofficialMark";
import { useTheme } from "../tokens/useTheme";
import { parallelEntries, sharedBoxLabel } from "./weekBoxes";
import { RADIUS } from "../tokens/radius";

export interface ParallelBoxProps {
  items: readonly GridItem[];
  /** The module's short name for a session (`WeekGridView`'s `nameOf`). */
  nameOf: (item: GridItem) => string;
  /** Names without codes (an iPhone's week). */
  named: boolean;
  /** How the grid writes its rooms, the same in every box (`roomStyleFor`). */
  roomStyle: RoomStyle;
  top: number;
  left: number;
  width: number;
  height: number;
  onPress?: (items: readonly GridItem[]) => void;
}

/**
 * Sessions running side by side that would only get strips (three exercise groups at once, or two on an iPhone): one box
 * listing them by module, each with its colour as a bar down its lines (as a box's edge), its name and its rooms
 * (`parallelLayout`); a tap opens the list of them. A cancelled session has the change's amber bar and says "Fällt aus", a
 * course that begins later a dashed bar and "ab 13.01.", each under its own name (the later course, where lines run short,
 * its start alone). Where not every name fits, the names that do, then "+2 weitere" (or "+2") as a name is set, not as a room
 * (`moreLine`). All of it measured at the size the box draws its text (`textScale`), as `GridBox` does.
 */
export function ParallelBox({ items, nameOf, named, roomStyle, top, left, width, height, onPress }: ParallelBoxProps) {
  const theme = useTheme();
  const { colors } = theme;
  const scale = textScale("small", useWindowDimensions().fontScale);
  const { groups } = parallelLayout(parallelEntries(items, nameOf, named, roomStyle), width, height, roomStyle, scale);
  const frame = parallelFrame(width);
  // Its line spans the box inside its frame, measured at 12 pt as `textWidth`. The box's VoiceOver name lists every session, those
  // it doesn't name too.
  const more = moreLine(groups, items.length, (width - 2 * frame.pad - 2) / scale);
  return (
    <Pressable
      onPress={onPress ? () => onPress(items) : undefined}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={sharedBoxLabel(items, nameOf)}
      // A neutral fill like the other boxes have theirs; on the card's own colour it read as a white hole in the light grid.
      style={[
        styles.box,
        {
          top,
          left,
          width,
          height,
          paddingHorizontal: frame.pad,
          backgroundColor: colors.surface2,
          borderColor: colors.borderStrong,
        },
      ]}
    >
      {groups.map(({ members, content, details }) => {
        const first = items[members[0] ?? 0]!;
        const sessions = members.map((i) => items[i]!);
        const quiet = sessions.every((item) => item.cancelReason === "break" || item.cancelReason === "dayOff");
        const struck = sessions.every((item) => item.cancelReason !== null) && !quiet;
        // A course that begins later: a dashed bar in the muted tone, as its own box's dashed edge and the style line's sample.
        const later = sessions.every((item) => item.placeholder);
        const pale = quiet || later;
        const changed = sessions.some((item) => item.exception);
        const colour = changed ? colors.warn : quiet ? colors.faint : theme.moduleColour(first.colour);
        const lead = pale || changed ? null : theme.leadColour(theme.moduleColour(first.colour));
        const roomColour = colors.muted;
        // A cancelled session says so where its room would stand, in the change's amber (muted for a break or a free day).
        const noteStyle = first.cancelReason
          ? [
              styles.bold,
              first.cancelReason === "cancelled" ? { color: theme.ink(colors.warn, colors.surface2) } : null,
            ]
          : null;
        const inline = content.roomInline ? (
          <Text style={[styles.inline, { color: roomColour }]}>{content.roomInline}</Text>
        ) : null;
        const tone = pale ? "muted" : "text";
        return (
          <View key={`${first.seriesId}-${members[0]}`} style={[styles.group, { gap: frame.gap }]}>
            <View
              style={[
                styles.bar,
                later ? [styles.laterBar, { borderColor: colors.muted }] : { backgroundColor: colour },
              ]}
            />
            <View style={styles.lines}>
              {content.code ? (
                <Txt
                  variant="label"
                  fit={SHRINK}
                  strike={struck}
                  tone={tone}
                  style={[styles.line, lead ? { color: lead } : null]}
                >
                  {content.shortCode ?? first.moduleCode}
                  {content.head ? ` ${content.head}` : ""}
                  {content.head ? inline : null}
                </Txt>
              ) : null}
              {content.name.map((line, i) => (
                <Txt
                  key={`n${i}`}
                  variant="label"
                  fit={SHRINK}
                  strike={struck}
                  tone={tone}
                  style={[styles.line, lead ? { color: lead } : null]}
                >
                  {line}
                  {!content.head && i === content.name.length - 1 ? inline : null}
                </Txt>
              ))}
              {(content.note ?? []).map((line, i) =>
                // The chat's word (`GridItem.unofficial`) in the text colour, with its ⓘ.
                first.unofficial && !first.cancelReason ? (
                  <MarkedLine key={`e${i}`} line={line} colour={colors.text} style={[styles.line, styles.bold]} />
                ) : (
                  <Txt key={`e${i}`} variant="small" tone="muted" fit={SHRINK} style={[styles.line, noteStyle]}>
                    {line}
                  </Txt>
                ),
              )}
              {[...(content.room ?? []), ...details.flat()].map((line, i) => (
                <Txt key={`r${i}`} variant="small" tone="muted" fit={SHRINK} style={styles.line}>
                  {line}
                </Txt>
              ))}
            </View>
          </View>
        );
      })}
      {more ? (
        <Txt variant="label" fit={SHRINK} style={styles.line}>
          {more.text}
        </Txt>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    borderRadius: RADIUS.box,
    borderWidth: 1,
    paddingVertical: 3,
    overflow: "hidden",
    gap: 0,
  },
  group: { flexDirection: "row" },
  // A session's colour down its lines, as the 3 pt edge of a box of its own.
  bar: { width: 3, borderRadius: RADIUS.pill, marginVertical: 2 },
  // iOS draws a dashed edge only where all four sides match.
  laterBar: { borderWidth: 1, borderStyle: "dashed", backgroundColor: "transparent" },
  lines: { flex: 1, minWidth: 0 },
  line: { lineHeight: PARALLEL_LINE },
  inline: { fontWeight: "400" },
  bold: { fontWeight: "600" },
});
