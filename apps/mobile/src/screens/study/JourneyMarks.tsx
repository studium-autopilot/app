/**
 * The marks the Studienreise is drawn with (`JourneyPath` places them): a straight piece of the walked path, a semester's
 * station, a milestone's diamond, the goal, the pin on today and the labels under stations and the goal. `JourneyList` stacks
 * the same marks at the accessibility text sizes.
 */
import { Pressable, StyleSheet, View } from "react-native";
import { Icon, ICON, RADIUS, RingGauge, Txt, useTheme } from "../../ui";
import type { Box, Point } from "./journeyGeometry";
import type { DiamondState, StationView } from "./journeyModel";

const LINE = 3.5;
const RING = 30;
/** Today's marker, on the path and in the column. */
export const HERE = "Du bist hier";
/**
 * A label may be this much wider than its estimate, at either side: the estimate (`textWidth`) knows no font, and where the
 * figures run wider than it thinks the degree's date was cut to "30.09.…". The text is centred, so nothing moves.
 */
const LABEL_SLACK = 8;

/** A straight piece of the walked path. */
export function Stroke({ from, to, colour }: { from: Point; to: Point; colour: string }) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: (from.x + to.x) / 2 - (length + LINE) / 2,
          top: (from.y + to.y) / 2 - LINE / 2,
          width: length + LINE,
          height: LINE,
          borderRadius: LINE / 2,
          backgroundColor: colour,
          transform: [{ rotate: `${angle}rad` }],
        },
      ]}
    />
  );
}

export function Station({
  station,
  at,
  selected,
  onPress,
}: {
  station: StationView;
  at: Point;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={station.accessibilityLabel}
      style={[styles.abs, { left: at.x - 22, top: at.y - 22 }]}
    >
      <StationMark station={station} selected={selected} />
    </Pressable>
  );
}

/** A semester's ring with its number, 44 pt with its selection ring. */
export function StationMark({ station, selected }: { station: StationView; selected: boolean }) {
  const theme = useTheme();
  const { colors } = theme;
  const tone = station.extra ? colors.warn : colors.accentText;
  const current = station.when === "current";
  return (
    <View style={styles.station}>
      {current ? <View style={[styles.halo, { backgroundColor: colors.accentSoft }]} /> : null}
      {selected ? <View style={[styles.chosen, { borderColor: tone }]} /> : null}
      {station.leave ? (
        <View style={[styles.leave, { borderColor: colors.borderStrong, backgroundColor: colors.card }]}>
          <Txt variant="label" tone="faint">
            {station.number}
          </Txt>
        </View>
      ) : (
        <RingGauge
          size={RING}
          thickness={4}
          track={station.extra ? theme.tint(colors.warn, "chip", colors.card) : colors.border}
          layers={[
            { share: station.planned, colour: theme.tint(tone, "chip", colors.card) },
            { share: station.done, colour: station.extra ? colors.warn : colors.progress },
          ]}
          background={colors.card}
        >
          <Txt variant="label" tone={station.extra ? "warn" : current ? "accentText" : "text"} tabular fit={0.7}>
            {station.number}
          </Txt>
        </RingGauge>
      )}
    </View>
  );
}

/** A milestone's diamond: filled when done, grey when no result is entered, dashed when optional, its edge in the colour of its state. Also the key's swatch. */
export function Diamond({ state, open = false }: { state: DiamondState; open?: boolean }) {
  const { colors } = useTheme();
  const edge =
    state === "done"
      ? colors.good
      : state === "missed"
        ? colors.bad
        : state === "option" || state === "unentered"
          ? colors.muted
          : state === "passed"
            ? colors.faint
            : colors.accentText;
  const fill =
    state === "done"
      ? colors.good
      : open
        ? colors.accentSoft
        : state === "unentered"
          ? colors.borderStrong
          : colors.card;
  return (
    <View
      style={[
        styles.diamond,
        { borderColor: edge, backgroundColor: fill, borderStyle: state === "option" ? "dashed" : "solid" },
        open ? styles.diamondOpen : null,
      ]}
    />
  );
}

export function Goal({ at, reached, late, label }: { at: Point; reached: boolean; late: boolean; label: string }) {
  return (
    <View accessible accessibilityLabel={label} style={[styles.abs, { left: at.x - 22, top: at.y - 22 }]}>
      <GoalMark reached={reached} late={late} />
    </View>
  );
}

/** The degree's mark, 44 pt with its halo. */
export function GoalMark({ reached, late }: { reached: boolean; late: boolean }) {
  const theme = useTheme();
  const { colors } = theme;
  const tone = late ? colors.warn : reached ? colors.good : colors.accentText;
  return (
    <View style={[styles.goal, { backgroundColor: theme.tint(tone, "chip", colors.card) }]}>
      <View style={[styles.goalInner, { borderColor: tone, backgroundColor: reached ? tone : colors.card }]}>
        <Icon name="graduationcap.fill" size={ICON.row} color={reached ? colors.onAccent : tone} />
      </View>
    </View>
  );
}

/** The pin's tip on today; its pill over the pin's head, centred on its box, else reading from the side away from the pin. */
export function Pin({ at, pill, width }: { at: Point; pill: Box; width: number }) {
  const { colors } = useTheme();
  const over = pill.left < at.x && pill.left + pill.width > at.x;
  const right = pill.left >= at.x;
  return (
    <>
      <View
        pointerEvents="none"
        style={[styles.pinHalo, { left: at.x - 8, top: at.y - 8, backgroundColor: colors.accentSoft }]}
      />
      {/* The progress fill, not the accent: the dark Obsidian accent is a button's fill, below 3:1 on the card (review C1). Its eye
          is a hole in the card's colour, which reads on every look's pin. */}
      <View
        pointerEvents="none"
        style={[styles.pin, { left: at.x - 9, top: at.y - 9 * Math.SQRT2 - 9, backgroundColor: colors.progress }]}
      >
        <View style={[styles.pinEye, { backgroundColor: colors.card }]} />
      </View>
      <View
        pointerEvents="none"
        style={[
          styles.pill,
          { top: pill.top, height: pill.height, backgroundColor: colors.accent },
          over
            ? { left: pill.left, width: pill.width, alignItems: "center" }
            : right
              ? { left: pill.left }
              : { right: width - pill.left - pill.width },
        ]}
      >
        <Txt variant="label" tone="onAccent" numberOfLines={1}>
          {HERE}
        </Txt>
      </View>
    </>
  );
}

export function Label({
  box,
  lines,
  tone,
  onPress,
}: {
  box: Box;
  lines: readonly [string, string];
  tone: "text" | "accentText" | "warn" | "good";
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.abs,
        styles.label,
        { left: box.left - LABEL_SLACK, top: box.top, width: box.width + 2 * LABEL_SLACK },
      ]}
    >
      <Txt variant="label" tone={tone} fit={0.75}>
        {lines[0]}
      </Txt>
      <Txt variant="small" tone="muted" tabular fit={0.75}>
        {lines[1]}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  station: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  halo: { position: "absolute", width: 40, height: 40, borderRadius: RADIUS.pill },
  chosen: { position: "absolute", width: 42, height: 42, borderRadius: RADIUS.pill, borderWidth: 1.5 },
  leave: {
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 1.5,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  label: { alignItems: "center" },
  diamond: { width: 11, height: 11, borderWidth: 1.5, transform: [{ rotate: "45deg" }] },
  diamondOpen: { width: 13, height: 13, borderWidth: 2 },
  goal: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  goalInner: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  pinHalo: { position: "absolute", width: 16, height: 16, borderRadius: RADIUS.pill },
  pin: {
    position: "absolute",
    width: 18,
    height: 18,
    borderTopLeftRadius: RADIUS.pill,
    borderTopRightRadius: RADIUS.pill,
    borderBottomLeftRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "45deg" }],
  },
  pinEye: { width: 6, height: 6, borderRadius: RADIUS.pill },
  pill: { position: "absolute", paddingHorizontal: 8, borderRadius: RADIUS.pill, justifyContent: "center" },
});
