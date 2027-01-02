import type { GridItem } from "@studium-autopilot/core";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { RoomStyle } from "./boxLines";
import { allOffLine, moreLine, parallelFrame, parallelLayout, parallelLine } from "./parallelLines";
import { textScale, Txt } from "../primitives/Text";
import { SHRINK } from "../text/textWidth";
import { MarkedLine } from "../primitives/UnofficialMark";
import { useTheme } from "../tokens/useTheme";
import { pastLook } from "../tokens/pastLook";
import { parallelEntries, sharedBoxLabel } from "./weekBoxes";
import { RADIUS } from "../tokens/radius";

export interface ParallelBoxProps {
  items: readonly GridItem[];
  /** On a day gone by of the week shown (`pastLook`). */
  past?: boolean;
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
 * of a strip per module, each as wide as the column and drawn as a box of its own (filled, or outlined for an exercise), with
 * its name and its rooms (`parallelLayout`); a tap opens the list of them. A cancelled session has the change's amber and says
 * "Fällt aus", a course that begins later a dashed edge and "ab 13.01.", each under its own name (the later course, where lines run short,
 * its start alone). Where not every name fits, the names that do, then "+2 weitere" (or "+2") as a name is set, not as a room
 * (`moreLine`). All of it measured at the size the box draws its text (`textScale`), as `GridBox` does.
 */
export function ParallelBox({
  items,
  past = false,
  nameOf,
  named,
  roomStyle,
  top,
  left,
  width,
  height,
  onPress,
}: ParallelBoxProps) {
  const theme = useTheme();
  const { colors } = theme;
  const scale = textScale("small", useWindowDimensions().fontScale);
  const line = parallelLine(scale);
  const { groups } = parallelLayout(parallelEntries(items, nameOf, named, roomStyle), width, height, roomStyle, scale);
  const frame = parallelFrame(width);
  // Its line spans the box inside its frame, measured at 12 pt as `textWidth`. The box's VoiceOver name lists every session, those
  // it doesn't name too.
  // Three classes that all fall out: no name fits with its "Fällt aus", and "+3" alone said nothing.
  const off = !groups.length && items.every((item) => item.cancelReason !== null);
  const room = (width - frame.inset) / scale;
  const more = moreLine(groups, items.length, room);
  const paler = past ? pastLook(colors.card) : null;
  return (
    <Pressable
      onPress={onPress ? () => onPress(items) : undefined}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={sharedBoxLabel(items, nameOf)}
      style={[styles.box, { top, left, width, height, backgroundColor: colors.card }]}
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
        const outlined = first.kind !== "lecture" && !changed && !pale;
        const base = theme.moduleColour(first.colour);
        const ground = changed
          ? theme.tint(colors.warn, "exception")
          : pale
            ? colors.surface2
            : theme.tint(base, outlined ? "outlined" : "lecture");
        const edge = later ? colors.muted : (paler?.edge(colour) ?? colour);
        const frameLine = outlined ? theme.edgeColour(base) : "transparent";
        const lead = pale || changed || past ? null : theme.leadColour(theme.moduleColour(first.colour));
        const roomColour = colors.muted;
        // A cancelled session says so where its room would stand, in the change's amber (muted for a break or a free day).
        const noteStyle = first.cancelReason
          ? [styles.bold, first.cancelReason === "cancelled" ? { color: theme.ink(colors.warn, ground) } : null]
          : null;
        const inline = content.roomInline ? (
          <Text style={[styles.inline, { color: roomColour }]}>{content.roomInline}</Text>
        ) : null;
        const tone = pale || past ? "muted" : "text";
        return (
          <View
            key={`${first.seriesId}-${members[0]}`}
            style={[
              styles.strip,
              {
                paddingLeft: frame.gap,
                paddingRight: frame.pad,
                backgroundColor: paler?.fill(ground) ?? ground,
                borderColor: later ? colors.muted : (paler?.edge(frameLine) ?? frameLine),
                borderLeftColor: edge,
              },
              // iOS draws a dashed edge only where all four sides match.
              later ? styles.later : null,
            ]}
          >
            {content.code ? (
              <Txt
                variant="label"
                fit={SHRINK}
                strike={struck}
                tone={tone}
                style={[line, lead ? { color: lead } : null]}
              >
                {content.shortCode ?? first.moduleCode}
                {content.head ? ` ${content.head}` : ""}
                {content.head ? inline : null}
              </Txt>
            ) : null}
            {content.name.map((text, i) => (
              <Txt
                key={`n${i}`}
                variant="label"
                fit={SHRINK}
                strike={struck}
                tone={tone}
                style={[line, lead ? { color: lead } : null]}
              >
                {text}
                {!content.head && i === content.name.length - 1 ? inline : null}
              </Txt>
            ))}
            {(content.note ?? []).map((text, i) =>
              // The chat's word (`GridItem.unofficial`) in the text colour, with its ⓘ.
              first.unofficial && !first.cancelReason ? (
                <MarkedLine key={`e${i}`} line={text} colour={colors.text} style={[line, styles.bold]} />
              ) : (
                <Txt key={`e${i}`} variant="small" tone="muted" fit={SHRINK} style={[line, noteStyle]}>
                  {text}
                </Txt>
              ),
            )}
            {[...(content.room ?? []), ...details.flat()].map((text, i) => (
              <Txt key={`r${i}`} variant="small" tone="muted" fit={SHRINK} style={line}>
                {text}
              </Txt>
            ))}
          </View>
        );
      })}
      {more ? (
        <View
          style={[
            styles.more,
            groups.length ? null : styles.alone,
            { paddingLeft: 3 + frame.gap, backgroundColor: colors.surface2 },
          ]}
        >
          {off ? (
            // Larger text takes it onto a second line, as in a box of its own: `fit` would keep it on one and cut it.
            <Txt variant="label" tone="muted" style={line}>
              {allOffLine(items.length, room)}
            </Txt>
          ) : (
            <Txt variant="label" fit={SHRINK} style={line}>
              {more.text}
            </Txt>
          )}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { position: "absolute", borderRadius: RADIUS.box, overflow: "hidden", gap: 1 },
  // Each strip its lines and an even share of what the box leaves.
  strip: { flexGrow: 1, minWidth: 0, borderWidth: 1, borderLeftWidth: 3 },
  later: { borderStyle: "dashed", borderLeftWidth: 1 },
  more: { paddingVertical: 1 },
  alone: { flexGrow: 1, paddingVertical: 2 },
  inline: { fontWeight: "400" },
  bold: { fontWeight: "600" },
});
