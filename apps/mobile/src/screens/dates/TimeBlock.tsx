import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  linesHold,
  PRESSED_OPACITY,
  RADIUS,
  roomForms,
  SHRINK,
  SPACE,
  textLine,
  textScale,
  textWidth,
  TONE_TEXT,
  Txt,
  TYPE,
  withAlpha,
} from "../../ui";
import type { TimedItem } from "./dayItems";
import { itemLabel, openItem } from "./openItem";
import { shortState } from "./shortState";
import type { ItemColours } from "./useItemColour";

/** From this width a block has room for the module's code, its kind and the whole room. */
const ROOMY = 150;
/** From this width it writes the whole room with its building. */
const WHOLE_ROOM = 240;
const EDGE = 3;
/** The title's letters are this much wider than the regular ones `linesHold` measures. */
const SEMIBOLD = 1.04;
const PAD_Y = 4;
const PAD_X = 4;

/**
 * One thing that takes time, as tall as it lasts: what, when, where. Each line shows only where the block has room for it, the
 * name first; a tap has the rest. `narrow` columns name the module without its code and the room without its building. One
 * lower than a line with its paddings (`leastBlock`) has its name alone, in the middle.
 */
export function TimeBlock({
  item,
  colours,
  width,
  height,
  top,
  left,
  past,
  gone,
  timed = true,
}: {
  item: TimedItem;
  colours: ItemColours;
  width: number;
  height: number;
  top: number;
  left: number;
  /** Over today: it steps back behind what is still to come. */
  past?: boolean;
  /** Takes place now: how much of its height is over, shaded under its words, which a line across them would strike out. */
  gone?: number;
  /** Writes its times (a day); a week's axis says them. */
  timed?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const [pressed, setPressed] = useState(false);
  // How wide it is for its text, which grows with the system's.
  const wide = width / textScale("small", fontScale);
  const roomy = wide >= ROOMY;
  const low = height - 2 * PAD_Y < textLine(roomy ? "denseTitle" : "label", fontScale);
  const titleVariant = roomy && !low ? "denseTitle" : "label";
  const titleLine = textLine(titleVariant, fontScale);
  const small = textLine(roomy ? "meta" : "small", fontScale);
  const room = height - 2 * PAD_Y;
  const state = item.states[0];
  // White on an exam's red; one ticked off has lost its red (`useItemColour`).
  const stateTone = item.kind === "exam" && !item.struck ? "onAccent" : TONE_TEXT[state?.tone ?? "neutral"];
  const size = roomy ? TYPE.meta * textScale("meta", fontScale) : TYPE.small * textScale("small", fontScale);
  const line = { width: width - EDGE - 2 * (roomy ? SPACE.s : PAD_X), size };
  const place = roomFor(item.room, wide, (text) => linesHold(text, line, 1));
  const word = [item.word, wide >= WHOLE_ROOM ? item.group : null].filter(Boolean).join(", ");
  const timesAndWord = `${item.times}  ${word}`;
  // Four at once may leave no room for both times; the block's height still says when it ends.
  const [from, until] = item.times.split("–");
  const times = until && !linesHold(item.times, line, 1) ? `ab ${from}` : item.times;
  // A column too narrow for the name even at its syllables says the module's code; a date's title says more than its code, so
  // it is cut before it gives way.
  const holds = linesHold(item.short, line, item.date ? Number.POSITIVE_INFINITY : low ? 1 : 3);
  const name = roomy || !item.moduleCode || holds ? item.short : item.moduleCode;
  // The name first, in as many lines as it needs; then the facts, as long as each fits whole.
  const need = (text: string, most: number) =>
    Array.from({ length: most }, (_, i) => i + 1).find((lines) => linesHold(text, line, lines)) ?? most;
  // A roomy block's title shares its first line with the state.
  const beside = state ? textWidth(state.label, "semibold", TYPE.small * textScale("label", fontScale)) + SPACE.s : 0;
  const titleRoom = { width: line.width - beside, size: TYPE.dense * textScale("denseTitle", fontScale) * SEMIBOLD };
  const wanted = roomy ? (linesHold(item.title, titleRoom, 1) ? 1 : 2) : need(name, 4);
  const titleLines = Math.max(1, Math.min(wanted, Math.floor(room / titleLine)));
  let free = room - titleLines * titleLine;
  const stateLines = Math.min(3, Math.floor(free / small));
  const facts = [
    state && !roomy
      ? {
          key: "state",
          text: shortState(state.label, (text) => linesHold(text, line, stateLines)),
          tone: stateTone,
        }
      : null,
    timed
      ? {
          key: "times",
          text: roomy && word && linesHold(timesAndWord, line, 1) ? timesAndWord : times,
          tone: null,
        }
      : null,
    place && !item.struck ? { key: "place", text: place, tone: null } : null,
  ].filter((fact) => fact !== null);
  const shown: { fact: (typeof facts)[number]; lines: number }[] = [];
  for (const fact of facts) {
    const lines = fact.key === "state" ? Math.min(need(fact.text, 3), stateLines) : 1;
    if (lines < 1 || free < lines * small) break;
    shown.push({ fact, lines });
    free -= lines * small;
  }
  return (
    <Pressable
      onPress={() => openItem(item)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={itemLabel(item)}
      style={[
        styles.block,
        {
          top,
          left,
          width,
          height,
          backgroundColor: colours.fill,
          borderColor: colours.frame ?? colours.fill,
          borderLeftColor: colours.line,
          borderStyle: item.unsure && !item.date ? "dashed" : "solid",
          opacity: pressed ? PRESSED_OPACITY : past ? PAST_OPACITY : 1,
        },
        roomy ? styles.roomy : null,
        low ? styles.low : null,
      ]}
    >
      {gone !== undefined ? (
        <View style={[styles.gone, { height: gone, backgroundColor: withAlpha(colours.line, 0.18) }]} />
      ) : null}
      <View style={styles.head}>
        <Txt
          variant={titleVariant}
          strike={item.struck}
          numberOfLines={titleLines}
          style={[styles.title, { color: colours.text }]}
        >
          {roomy ? item.title : name}
        </Txt>
        {roomy && state ? (
          <Txt variant="label" tone={stateTone} numberOfLines={1} style={styles.state}>
            {state.label}
          </Txt>
        ) : null}
      </View>
      {shown.map(({ fact, lines }) => (
        <Txt
          key={fact.key}
          variant={roomy ? "meta" : "small"}
          tone={fact.tone ?? "muted"}
          tabular={fact.key === "times"}
          numberOfLines={lines}
          // Times are set in digits of one width, 7 % wider on iOS than `linesHold` counts them: "10:15–11:45" lost its end.
          {...(fact.key === "times" ? { fit: SHRINK } : {})}
          style={fact.tone ? null : { color: colours.muted }}
        >
          {fact.text}
        </Txt>
      ))}
    </Pressable>
  );
}

/** The room as whole as the block's line takes it: with its building, "Kupferbau, HS 21", "HS 21". */
export function roomFor(room: string | null, width: number, fits: (text: string) => boolean): string | null {
  if (!room) return null;
  if (width >= WHOLE_ROOM && fits(room)) return room;
  const forms = [...(width >= ROOMY ? roomForms(room, "short") : []), ...roomForms(room, "number")];
  return forms.find(fits) ?? forms[forms.length - 1] ?? room;
}

const PAST_OPACITY = 0.55;

const styles = StyleSheet.create({
  block: {
    position: "absolute",
    borderRadius: RADIUS.day,
    borderWidth: 1,
    borderLeftWidth: EDGE,
    paddingVertical: PAD_Y - 1,
    paddingHorizontal: PAD_X,
    overflow: "hidden",
  },
  gone: { position: "absolute", top: 0, left: 0, right: 0 },
  roomy: { paddingHorizontal: SPACE.s },
  low: { paddingVertical: 0, justifyContent: "center" },
  head: { flexDirection: "row", gap: SPACE.s },
  title: { flex: 1, minWidth: 0 },
  state: { flexShrink: 0 },
});
