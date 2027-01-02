import type { GridItem } from "@studium-autopilot/core";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { BoxContent } from "./boxContent";
import type { RoomStyle } from "./boxLines";
import { dayMonth, time } from "../text/format";
import { Icon } from "../primitives/Icon";
import { ICON } from "../tokens/iconSize";
import { COURSE_KIND_LABEL } from "../text/labels";
import { cappedLine, textScale, Txt } from "../primitives/Text";
import { SHRINK } from "../text/textWidth";
import { SPACE, TYPE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { pastLook } from "../tokens/pastLook";
import { boxFrame, gridBoxContent } from "./weekBoxes";
import { TINY } from "./weekPlacement";
import { exceptionText, struckRuns, type UsualSlot } from "./exceptionLines";
import { changeColour, roomLineColour } from "./boxLineColours";
import { unofficialLabel } from "../text/unofficial";
import { MarkedLine } from "../primitives/UnofficialMark";
import { RADIUS } from "../tokens/radius";

export interface GridBoxProps {
  item: GridItem;
  /** On a day gone by of the week shown (`pastLook`). */
  past?: boolean;
  name: string;
  top: number;
  left: number;
  width: number;
  height: number;
  /** Headed by the module's short name without its code (an iPhone's week, as in Obsidian). */
  named?: boolean;
  /** How the grid writes its rooms, the same in every box (`roomStyleFor`). */
  roomStyle: RoomStyle;
  /** Beside a box of its own module: its kind comes right after the name (`twinsOf`). */
  twin?: boolean;
  /** The series' usual room and time for a changed session. */
  usual?: UsualSlot;
  onPress?: (item: GridItem) => void;
}

const same = (colour: string) => colour;

/**
 * One session in the week grid, drawn by kind and state (lecture filled, exercise outlined, exception warn).
 * What it says follows `boxContent`: the module's name first, in every box (Philip, 16.11.: no legend of the modules), then a
 * change or later start, the room, the code (an iPad's), the kind.
 */
export function GridBox({
  item,
  past = false,
  name,
  top,
  left,
  width,
  height,
  named = false,
  roomStyle,
  twin = false,
  usual,
  onPress,
}: GridBoxProps) {
  const theme = useTheme();
  const { colors } = theme;
  const module = theme.moduleColour(item.colour);
  const quietCancel = item.cancelReason === "break" || item.cancelReason === "dayOff";
  const edge = item.exception ? colors.warn : quietCancel ? colors.faint : module;
  const filled = item.kind === "lecture";
  let background = filled ? theme.tint(module, "lecture") : theme.tint(module, "outlined");
  if (item.exception) background = theme.tint(colors.warn, "exception");
  if (quietCancel) background = colors.surface2;
  if (item.placeholder) background = "transparent";
  const { fill, edge: line } = past ? pastLook(colors.card) : { fill: same, edge: same };
  const outlined = !filled && !item.exception && !quietCancel;
  // A session as planned writes its module (code and name) as `leadColour` says: in dark in the module's colour, as the edge
  // beside it. A changed, cancelled or later one keeps the plain tones, its state is the message.
  const headColour = item.placeholder || item.exception || quietCancel || past ? null : theme.leadColour(module);
  const tiny = width < TINY;
  const fullException = exceptionText(item, usual);
  const scale = textScale("small", useWindowDimensions().fontScale);
  const content = useMemo(
    () => (tiny ? null : gridBoxContent(item, name, usual, width, height, named, roomStyle, twin, scale)),
    [tiny, item, name, usual, width, height, named, roomStyle, twin, scale],
  );
  // Padding, gap and line height as `boxContent` counted its lines (`boxFrame`): a box shorter than an hour may set them 14 pt apart.
  // `size`: under 1 where the box sets its text smaller than the drawn size to name its module at all (`gridBoxContent`).
  const size = content?.size ?? 1;
  const frame = boxFrame(item, width, named, height, scale * size);
  const label = [item.moduleCode ?? "", name].filter(Boolean).join(" ");
  return (
    <Pressable
      onPress={onPress ? () => onPress(item) : undefined}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${label}, ${COURSE_KIND_LABEL[item.kind]}, ${time(item.startMinute)} bis ${time(item.endMinute)}${item.room ? `, ${item.room}` : ""}${fullException ? `, ${fullException}` : ""}${item.unofficial ? `, ${unofficialLabel(item.unofficial)}` : ""}${item.placeholder && item.startsOn ? `, ab ${dayMonth(item.startsOn)}` : ""}`}
      style={[
        styles.box,
        {
          top,
          left,
          width,
          height,
          backgroundColor: fill(background),
          // A placeholder has no fill; its dashed edge in the muted text colour keeps it a box in dark too. iOS draws a dashed
          // border only when all four sides match, so its left side takes the same colour and width.
          borderLeftColor: item.placeholder ? colors.muted : line(edge),
          // An outlined box's frame is the quiet line (`edgeColour`); its left edge stays the module's colour, as a lecture's.
          borderColor: item.placeholder ? colors.muted : outlined ? line(theme.edgeColour(module)) : "transparent",
          borderStyle: item.placeholder || item.online ? "dashed" : "solid",
          borderWidth: item.placeholder || outlined || item.online ? 1 : 0,
          borderLeftWidth: item.placeholder ? 1 : 3,
        },
        item.now ? { borderColor: colors.accentText, borderWidth: 2, borderLeftWidth: 3 } : null,
        { paddingHorizontal: frame.padX, paddingVertical: frame.padY, gap: frame.gap },
      ]}
    >
      {content ? (
        <Lines
          item={item}
          past={past}
          content={content}
          headColour={headColour}
          lineHeight={frame.line}
          size={size}
          roomColour={roomLineColour(item, usual, theme)}
        />
      ) : null}
    </Pressable>
  );
}

/**
 * The box's lines as `boxContent` set them, each drawn on its own in one size (a line may shrink to `SHRINK`, never more), the room
 * in `roomColour` (`roomLineColour`: the change's after a moved time where the room changed too). `size`: the share of the drawn
 * size the lines are set at (`BoxContent.size`); `Txt` grows the style's size and line height with the text size.
 */
function Lines({
  item,
  past,
  content,
  headColour,
  lineHeight,
  size,
  roomColour,
}: {
  item: GridItem;
  past: boolean;
  content: BoxContent;
  headColour: string | null;
  lineHeight: number;
  size: number;
  roomColour: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const quietCancel = item.cancelReason === "break" || item.cancelReason === "dayOff";
  const struck = item.cancelReason !== null && !quietCancel;
  const tone = item.placeholder || quietCancel || past ? "muted" : "text";
  // Every line `lineHeight` points high; the text keeps its size, but where the box sets it smaller to name its module.
  const line = cappedLine("small", lineHeight * size, useWindowDimensions().fontScale);
  const height = size < 1 ? { lineHeight: line, fontSize: TYPE.small * size } : { lineHeight: line };
  const lead = headColour ? [{ color: headColour }, height] : height;
  const inline = content.roomInline ? (
    <Text style={[styles.regular, { color: roomColour }]}>{content.roomInline}</Text>
  ) : null;
  return (
    <>
      {content.code ? (
        <View style={styles.head}>
          <Txt variant="label" fit={SHRINK} strike={struck} tone={tone} style={[styles.code, lead]}>
            {content.shortCode ?? item.moduleCode}
            {content.head ? ` ${content.head}` : ""}
            {content.head ? inline : null}
          </Txt>
          {item.online ? <Icon name="video" size={ICON.inline} color={colors.muted} /> : null}
          {content.kind && !content.kind.ownLine ? <KindLabel label={content.kind.label} /> : null}
        </View>
      ) : null}
      {content.kind?.ownLine ? (
        <View style={styles.kindLine}>
          <KindLabel label={content.kind.label} ownLine />
        </View>
      ) : null}
      {/* Each line set by `boxContent` (`boxLines`, at German syllables where a word is wider than the box). */}
      {content.name.map((line, i) => (
        <Txt key={`n${i}`} variant="label" fit={SHRINK} strike={struck} tone={tone} style={lead}>
          {line}
          {!content.head && i === content.name.length - 1 ? inline : null}
        </Txt>
      ))}
      {content.note
        ? item.placeholder
          ? content.note.map((line, i) => (
              <Txt key={`l${i}`} variant="small" tone="muted" fit={SHRINK} style={height}>
                {line}
              </Txt>
            ))
          : item.unofficial
            ? // The chat's word in the box's own text colour, neutral: its ⓘ marks it, the box keeps its colours.
              content.note.map((line, i) => (
                <MarkedLine key={`u${i}`} line={line} colour={colors.text} style={[styles.bold, height]} />
              ))
            : // Each line set here, the rooms whole, what it was struck through: "Hörsaal / 10" tore (review o2).
              struckRuns(content.note).map((line, i) => (
                <Txt
                  key={`e${i}`}
                  variant="small"
                  fit={SHRINK}
                  tone="muted"
                  style={[styles.bold, quietCancel ? null : { color: changeColour(theme) }, height]}
                >
                  {line.map((part, j) =>
                    part.struck ? (
                      <Text key={j} style={styles.struck}>
                        {part.text}
                      </Text>
                    ) : (
                      part.text
                    ),
                  )}
                </Txt>
              ))
        : null}
      {(content.room ?? []).map((line, i) => (
        <Txt key={`r${i}`} variant="small" fit={SHRINK} tone="muted" style={[{ color: roomColour }, height]}>
          {line}
        </Txt>
      ))}
    </>
  );
}

function KindLabel({ label, ownLine }: { label: string; ownLine?: boolean }) {
  const { colors } = useTheme();
  const lineHeight = cappedLine("small", KIND_LINE, useWindowDimensions().fontScale);
  return (
    <View
      style={[
        styles.kind,
        { backgroundColor: colors.card, borderColor: colors.border },
        ownLine ? styles.kindOwnLine : null,
      ]}
    >
      <Txt variant="small" tone="muted" numberOfLines={1} style={[styles.kindText, { lineHeight }]}>
        {label}
      </Txt>
    </View>
  );
}

const KIND_LINE = 14;

const styles = StyleSheet.create({
  box: { position: "absolute", borderRadius: RADIUS.box, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  code: { flexShrink: 1 },
  kind: { marginLeft: "auto", borderRadius: RADIUS.pill, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 4 },
  // The caps size, the app's smallest; `boxContent` measures the pill at it.
  kindText: { fontSize: TYPE.caps },
  kindLine: { flexDirection: "row" },
  kindOwnLine: { marginLeft: 0 },
  bold: { fontWeight: "600" },
  regular: { fontWeight: "400" },
  struck: { textDecorationLine: "line-through" },
});
