import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  atLuminance,
  mix,
  ON_FIELD,
  PRESSED_OPACITY,
  RADIUS,
  textScale,
  Txt,
  useTheme,
  type Theme,
} from "../../../../ui";
import type { Day } from "../dayTypes";
import { Serif } from "../Serif";
import { numberOf, type centreFit, type CentreWords } from "./centre";
import { countLabels, countMarks, handMarks, hourLabels, hourMarks, type RingPaint } from "./marks";
import { Ring, RingLabels } from "./Ring";

/** The colours of a face: paper for today, the night's slate for another day and for the days to come. */
function faceColours(theme: Theme, night: boolean) {
  const { colors, scheme } = theme;
  const fill = night ? colors.stage : colors.card;
  const ink = night ? colors.onStage : colors.text;
  // A dark appearance's colours are light already.
  const lift = (colour: string) => (night && scheme === "light" ? mix(colour, colors.onStage, 0.62) : colour);
  const paint: RingPaint = {
    rail: night ? colors.stageTrack : mix(colors.text, colors.card, 0.18),
    amber: night ? ON_FIELD.amber : colors.warnBar,
    exam: night && scheme === "light" ? atLuminance(colors.bad, 0.34) : colors.bad,
    now: ink,
    plain: night ? mix(lift(theme.eventKinds.uni), fill, 0.8) : colors.muted,
    lift,
    past: (colour) => mix(colour, fill, 0.36),
  };
  return {
    fill,
    ink,
    quiet: night ? colors.onStageMuted : colors.muted,
    // A room that isn't the usual one.
    moved: night ? ON_FIELD.amber : colors.warn,
    line: night ? fill : colors.border,
    paint,
  };
}

/**
 * The day as a clock's face. Lectures run from 8 to 20, one turn of the hour hand, so a class stands where the hand will be; every
 * five minutes a tick. Far from the next class the ring counts the days to it instead. VoiceOver reads the face as one element.
 */
export function Face({
  day,
  size,
  words,
  fit,
  label,
}: {
  day: Day;
  size: number;
  words: CentreWords;
  /** Null: the class stands under the face, which keeps the number (`centreFit`). */
  fit: ReturnType<typeof centreFit>;
  label: string;
}) {
  const theme = useTheme();
  const scale = textScale("small", useWindowDimensions().fontScale);
  const count = day.horizon.length + day.weeks.length > 0 && day.moment === "far";
  const { fill, ink, quiet, moved, line, paint } = faceColours(theme, day.away > 0);
  const labels = count ? countLabels(day, size, scale, paint) : hourLabels(day, scale);
  const open = day.lead?.open;
  const box = [styles.face, { width: size, height: size, backgroundColor: fill, borderColor: line }];
  const inside = (
    <>
      <Ring size={size} marks={count ? countMarks(day, size, scale, paint) : hourMarks(day, size, paint)} />
      <RingLabels size={size} labels={labels} scale={scale} ink={ink} quiet={quiet} />
      {count ? null : <Ring size={size} marks={handMarks(day, size, paint)} />}
      <Centre words={words} fit={fit} size={size} ink={ink} quiet={quiet} door={hasMoved(day) ? moved : ink} />
    </>
  );
  if (!open)
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={box}>
        {inside}
      </View>
    );
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [box, pressed ? { opacity: PRESSED_OPACITY } : null]}
    >
      {inside}
    </Pressable>
  );
}

const hasMoved = (day: Day) => day.moment !== "far" && Boolean(day.lead?.before);

function Centre({
  words,
  fit,
  size,
  ink,
  quiet,
  door,
}: {
  words: CentreWords;
  fit: ReturnType<typeof centreFit>;
  size: number;
  ink: string;
  quiet: string;
  /** The room's colour: amber where it isn't the usual one. */
  door: string;
}) {
  const { fontScale } = useWindowDimensions();
  const { before, value, unit, name, place, under } = words;
  // Sized by the face, not by the text: what `Txt` would grow is taken out again.
  const grown = textScale("display", fontScale);
  const number = (fit ? numberOf(value, size) : size * (value.length > 3 ? 0.17 : 0.24)) / grown;
  const small = fit ? 1 : Math.min(1, (size * 0.062) / (15 * textScale("denseTitle", fontScale)));
  const word = { fontSize: 15 * small, lineHeight: 19 * small };
  return (
    <View style={styles.centre} pointerEvents="none">
      {before ? (
        <Txt variant="denseTitle" weight="regular" center style={[word, { color: quiet }]}>
          {before}
        </Txt>
      ) : null}
      <View style={fit ? styles.number : styles.centre}>
        <Serif size={number} colour={ink} leading={1.02} center>
          {value}
        </Serif>
        {unit ? (
          <Txt variant="denseTitle" style={[word, { color: ink }]}>
            {unit}
          </Txt>
        ) : null}
      </View>
      {fit ? (
        <>
          {fit.lines.map((text) => (
            <Serif key={text} size={fit.nameSize} colour={ink} leading={1.2} center>
              {text}
            </Serif>
          ))}
          {name && place ? (
            <Txt variant="denseTitle" center style={{ color: door, marginTop: 1, fontSize: fit.placeSize }}>
              {place}
            </Txt>
          ) : null}
          {under ? (
            <Txt variant="meta" center style={{ color: quiet, maxWidth: fit.low }}>
              {under}
            </Txt>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  face: {
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  centre: { alignItems: "center" },
  number: { flexDirection: "row", alignItems: "baseline", gap: 5 },
});
