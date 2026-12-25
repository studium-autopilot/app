import { StyleSheet, useWindowDimensions, View } from "react-native";
import {
  displayWidth,
  LINE_GAP,
  RADIUS,
  SPACE,
  TAP,
  textScale,
  textWidth,
  Txt,
  useTheme,
  type TextTone,
} from "../../../../ui";
import { Press } from "../parts";
import { Serif } from "../Serif";
import type { Entry, EntryTone } from "./entryList";

const GAP = SPACE.m;
const TICK = { width: 13, height: 3, gap: 3.6 };
const TICKS = 6;
/** The piece of the ring and the gap after it. */
const PIECE = TICK.width + SPACE.s;
/** Times and dates are figures of the face, so they stand in its serif. */
const WHEN = 18;
const BESIDE = 6;
/** What the estimate of two texts side by side may be short of. */
const SPARE = 6;
/** The name's sizes (`denseTitle`, `meta`). */
const NAME = 15;
const SMALL = 13;

const NO_BREAK = String.fromCharCode(0xa0);
/** "Übungsblatt 4": a number or a letter at the end stays with its word. */
const kept = (name: string) => name.replace(/ (\S{1,2})$/, `${NO_BREAK}$1`);

/** Under the face, in two columns where every word has its room: each entry with its piece of the ring before it. */
export function Entries({ groups, room }: { groups: readonly (readonly Entry[])[]; room: number }) {
  const { fontScale } = useWindowDimensions();
  const half = (room - GAP) / 2;
  const own = half - PIECE;
  const all = groups.flat();
  const longest =
    Math.max(0, ...all.flatMap(({ name }) => kept(name).split(" ")).map((word) => textWidth(word, "semibold", NAME))) *
    textScale("denseTitle", fontScale);
  const dates = Math.max(0, ...all.map(({ when }) => displayWidth(when, WHEN))) * textScale("display", fontScale);
  // A word a little too wide for half a small phone is set a step smaller before the entries take the whole line.
  const two = longest * (SMALL / NAME) <= own && dates <= own;
  return groups.map((group, i) => (
    <View key={i} style={styles.group}>
      {group.map((entry) => (
        <EntryView key={entry.key} entry={entry} width={two ? half : room} small={two && longest > own} />
      ))}
    </View>
  ));
}

function EntryView({ entry, width, small }: { entry: Entry; width: number; small: boolean }) {
  const { when, tone, beside, besideTone, name, off, notes, mark, label, open } = entry;
  const { fontScale } = useWindowDimensions();
  const left = width - PIECE - BESIDE - SPARE - displayWidth(when, WHEN) * textScale("display", fontScale);
  const place = beside.find((text) => textWidth(text, "regular", SMALL) * textScale("meta", fontScale) <= left);
  const under = place === undefined && beside[0] ? [{ text: beside[0], tone: besideTone }] : [];
  return (
    <Press onPress={open} label={label} style={[styles.entry, { width }]}>
      <Piece mark={mark} />
      <View style={styles.words}>
        <View style={styles.top}>
          <When tone={tone}>{when}</When>
          {place ? (
            <Txt variant="meta" tone={TONE[besideTone]} hyphens={false}>
              {place}
            </Txt>
          ) : null}
        </View>
        {name ? (
          <Txt variant={small ? "meta" : "denseTitle"} weight="semibold" strike={off} hyphens={false}>
            {kept(name)}
          </Txt>
        ) : null}
        {[...under, ...notes].map((note) => (
          <Txt key={note.text} variant="meta" tone={TONE[note.tone]} hyphens={false}>
            {note.text}
          </Txt>
        ))}
      </View>
    </Press>
  );
}

const TONE: Readonly<Record<EntryTone, TextTone>> = { neutral: "text", quiet: "muted", warn: "warn", bad: "bad" };

function When({ tone, children }: { tone: EntryTone; children: string }) {
  const { colors } = useTheme();
  return (
    <Serif size={WHEN} leading={1.2} colour={colors[TONE[tone]]}>
      {children}
    </Serif>
  );
}

/** A piece of the ring as it stands at three o'clock, in its class's colour; only outlined for what falls out or is open. */
function Piece({ mark }: { mark: Entry["mark"] }) {
  const { colors } = useTheme();
  const colour = mark.colour ?? colors.faint;
  return (
    <View aria-hidden style={styles.piece}>
      {Array.from({ length: TICKS }, (_, i) => (
        <View
          key={i}
          style={[styles.tick, mark.hollow ? { borderWidth: 1, borderColor: colour } : { backgroundColor: colour }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: SPACE.s },
  entry: { flexDirection: "row", minHeight: TAP, gap: SPACE.s },
  piece: { width: TICK.width, gap: TICK.gap, paddingTop: SPACE.xs + LINE_GAP },
  tick: { width: TICK.width, height: TICK.height, borderRadius: RADIUS.pill },
  words: { flex: 1, minWidth: 0 },
  top: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: BESIDE },
});
