/** What the three designs draw with beside the serif (`Serif.tsx`): a room's door plate, a calendar leaf, boxes still to tick. */
import type { IsoDate } from "@studium-autopilot/core";
import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type Insets,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  displayWidth,
  mix,
  monthShort,
  ON_FIELD,
  PRESSED_OPACITY,
  RADIUS,
  SPACE,
  TAP,
  textScale,
  textWidth,
  Txt,
  TYPE,
  useTheme,
  weekdayShort,
} from "../../../ui";
import type { Door, Registration } from "./dayTypes";
import { Serif, serifFit } from "./Serif";

/** A block that opens something, or only stands there where it can't; words of one line reach their 44 pt through `reach`. */
export function Press({
  onPress,
  label,
  reach,
  expanded,
  style,
  children,
}: {
  onPress?: (() => void) | undefined;
  label?: string;
  reach?: Insets;
  /** For what folds and unfolds in place. */
  expanded?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  if (!onPress)
    return (
      <View {...(label ? { accessible: true, accessibilityLabel: label } : {})} style={style}>
        {children}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(expanded === undefined ? {} : { accessibilityState: { expanded } })}
      {...(reach ? { hitSlop: reach } : {})}
      style={({ pressed }) => [style, pressed ? { opacity: PRESSED_OPACITY } : null]}
    >
      {children}
    </Pressable>
  );
}

const PLATE = { least: 78, most: 132, pad: SPACE.m } as const;
const longestWord = (text: string) =>
  text.split(" ").reduce((a, b) => (displayWidth(b, 1) > displayWidth(a, 1) ? b : a));

const NUMBERS_GAP = 6;
/** The number the class usually has, where the plate strikes it out before the new one. */
const struckOf = (door: Door, before: Door | null | undefined) =>
  before && before.number !== door.number ? before.number : null;
const struckWidth = (number: string | null, fontScale: number) =>
  number === null ? 0 : textWidth(number, "regular", TYPE.body) * textScale("body", fontScale) + NUMBERS_GAP;

/** The number's size on the plate: words in its place ("online", "Neue Aula") at a name's size, none wider than the plate. */
function plateSize({ number }: Door, wanted: number, scale: number, taken: number): number {
  const size = number.length > 6 ? wanted * 0.57 : number.length > 4 ? wanted * 0.75 : wanted;
  return serifFit(longestWord(number), size, PLATE.most - 2 * PLATE.pad - taken, scale);
}

/** The least of its own size the new number keeps beside the struck old one. */
const KEPT = 0.7;

/** Whether the plate can strike the old number: beside a room of words ("Audimax") the new number would lose its size. */
export function strikes(door: Door, before: Door, number: number, fontScale: number): boolean {
  const scale = textScale("display", fontScale);
  const taken = struckWidth(struckOf(door, before), fontScale);
  return plateSize(door, number, scale, taken) >= KEPT * plateSize(door, number, scale, 0);
}

/** What the plate takes of its line, so that the name beside it knows its room. */
export function plateWidth(door: Door, number: number, fontScale: number, before?: Door | null): number {
  const taken = struckWidth(struckOf(door, before), fontScale);
  const size = plateSize(door, number, textScale("display", fontScale), taken);
  const words = [door.label ?? "", door.building ?? ""].map(
    (text) => textWidth(text, "semibold", TYPE.small) * textScale("small", fontScale),
  );
  const wide = Math.max(displayWidth(door.number, size) * textScale("display", fontScale) + taken, ...words);
  return Math.min(PLATE.most, Math.max(PLATE.least, Math.ceil(wide * 1.05) + 2 * PLATE.pad + 3));
}

/**
 * The room as the plate beside its door: what it is, its number, the building under it; after a move the old number struck out where
 * that leaves the new one its size (`strikes`).
 */
export function DoorPlate({
  door,
  before,
  ink,
  fill,
  line,
  number = 30,
}: {
  door: Door;
  before?: Door | null;
  ink: string;
  fill: string;
  line: string;
  /** The number's size. */
  number?: number;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const struck = struckOf(door, before);
  const size = plateSize(door, number, textScale("display", fontScale), struckWidth(struck, fontScale));
  return (
    <View style={[styles.plate, { backgroundColor: fill, borderColor: line }]}>
      {door.label ? (
        <Txt variant="small" weight="semibold" style={{ color: ink }}>
          {door.label}
        </Txt>
      ) : null}
      <View style={styles.numbers}>
        {struck !== null ? (
          <Txt strike style={{ color: colors.warn }}>
            {struck}
          </Txt>
        ) : null}
        <Serif size={size} colour={ink} leading={1.05} center wraps>
          {door.number}
        </Serif>
      </View>
      {door.building ? (
        <Txt variant="small" center style={{ color: ink }}>
          {door.building}
        </Txt>
      ) : null}
    </View>
  );
}

/** A leaf of a day calendar: its weekday on the coloured head, or its month where that is another one, the day large under it. */
export function Leaf({
  date,
  today,
  colour,
  fill,
  width = 46,
}: {
  date: IsoDate;
  today: IsoDate;
  colour: string;
  fill: string;
  width?: number;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.leaf, { minWidth: width, borderColor: colour, backgroundColor: fill }]}>
      <View style={[styles.leafHead, { backgroundColor: colour }]}>
        <Txt variant="small" weight="semibold" center style={{ color: colors.card }}>
          {date.slice(0, 7) === today.slice(0, 7) ? weekdayShort(date) : monthShort(Number(date.slice(5, 7)))}
        </Txt>
      </View>
      <Serif size={width * 0.5} center leading={1.25}>
        {String(Number(date.slice(8)))}
      </Serif>
    </View>
  );
}

/** Exams still to register, a bar to press: what is open, how long, a box per exam. Amber once it closes soon, else only paper. */
export function RegistrationBars({ due, style }: { due: readonly Registration[]; style?: StyleProp<ViewStyle> }) {
  return due.map((one) => (
    <Press
      key={one.key}
      onPress={one.open}
      label={[one.what, one.left].filter(Boolean).join(", ")}
      style={[
        styles.due,
        { backgroundColor: one.warn ? ON_FIELD.amber : mix(ON_FIELD.amber, ON_FIELD.paper, 0.35) },
        style,
      ]}
    >
      <View style={styles.dueText}>
        <Serif size={18} colour={ON_FIELD.print} leading={1.25} wraps>
          {one.what}
        </Serif>
        {one.left ? (
          <Txt variant="meta" weight="semibold" style={{ color: ON_FIELD.print }}>
            {one.left}
          </Txt>
        ) : null}
      </View>
      <OpenBoxes count={one.count} colour={ON_FIELD.print} size={14} />
    </Press>
  ));
}

/** One open box per exam still to register. */
export function OpenBoxes({ count, colour, size = 20 }: { count: number; colour: string; size?: number }) {
  return (
    <View style={styles.boxes} aria-hidden>
      {Array.from({ length: Math.min(count, 8) }, (_, i) => (
        <View key={i} style={[styles.box, { width: size, height: size, borderColor: colour }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  due: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACE.s,
    minHeight: TAP,
    paddingHorizontal: SPACE.m,
    paddingVertical: SPACE.s,
  },
  dueText: { flexShrink: 1 },
  plate: {
    borderWidth: 1.5,
    borderRadius: RADIUS.control,
    paddingHorizontal: PLATE.pad,
    paddingVertical: 6,
    minWidth: PLATE.least,
    maxWidth: PLATE.most,
    alignItems: "center",
  },
  numbers: { flexDirection: "row", alignItems: "center", gap: NUMBERS_GAP },
  leaf: { borderWidth: 1.5, borderRadius: RADIUS.control, overflow: "hidden" },
  leafHead: { paddingVertical: 1, paddingHorizontal: SPACE.xs },
  boxes: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  box: { borderWidth: 2, borderRadius: RADIUS.box },
});
