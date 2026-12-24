import type { IsoDate } from "@studium-autopilot/core";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  displayLineHeight,
  Icon,
  ICON,
  PRESSED_OPACITY,
  RADIUS,
  SPACE,
  TAP,
  textScale,
  Txt,
  TYPE,
  TYPE_COMPACT,
  useLayout,
  useTheme,
} from "../../ui";
import { openPageLink } from "../../runtime/navigation";
import { todayHead } from "./todayHead";

export interface TodayGreetingProps {
  today: IsoDate;
  /** Berlin minutes after midnight. */
  minute: number;
  name?: string;
  /** The study semester's forms under the date, longest first; none where the page names it elsewhere (an iPad's strip). */
  second?: readonly string[];
  /** The magnifier, on a phone: a sidebar has the search itself. */
  search?: boolean;
  /** The round button to Mensa, Kontakte & Orte and Einstellungen, where the bar has no tab for them. */
  more?: boolean;
}

/** The search button as `PageHead` draws a page's action: 40 pt wide, its padding reaching past the margin where it stands last. */
const SEARCH = 40;
const SEARCH_OVER = SPACE.xs;
/** The round button and the gap before it. */
const ROUND = 36;
const ROUND_ROOM = ROUND + SPACE.xs;

/**
 * Heute's head (`todayHead`): the greeting's first line with the date beside it as one row, the rest of the name under that row
 * across the whole line, so a name breaks only where it is wider than the line (broken at the date's column, it read "Maria" /
 * "Johanna" / "Katharina" with half the line empty beside it, review 22.11.). Where the date and the semester are taller than
 * the first line (the accessibility sizes on an iPhone), the row is as tall as they are and the name's lines start under it.
 * At the first line's end a phone's magnifier opens the app's search, the one Studium's head opens (UI review 22.12.: the page a
 * student starts on had no way to it). VoiceOver reads one heading, the whole sentence.
 */
export function TodayGreeting({ today, minute, name, second, search, more }: TodayGreetingProps) {
  const { width, regular, margin } = useLayout();
  const { fontScale } = useWindowDimensions();
  const { colors } = useTheme();
  const displaySize = regular ? TYPE.display : TYPE_COMPACT.display;
  const titleSize = displaySize * textScale("display", fontScale);
  const over = search && !more ? SEARCH_OVER : 0;
  const head = todayHead({
    date: today,
    minute,
    name,
    second,
    width: width - 2 * margin,
    aside: (search ? SEARCH - over : 0) + (more ? ROUND_ROOM : 0),
    greetingSize: titleSize,
    dateSize: TYPE.meta * textScale("meta", fontScale),
    secondSize: TYPE.small * textScale("small", fontScale),
  });
  const size = displaySize * (head.greetingSize / titleSize);
  const type = size !== displaySize ? { fontSize: size, lineHeight: displayLineHeight(size) } : null;
  /** A greeting line as drawn: `Txt` sets the unscaled size's line, and Dynamic Type grows it as far as the serif grows. */
  const line = displayLineHeight(size) * textScale("display", fontScale);
  // The largest text sizes: the date under the greeting, as a row's state goes under its title (`stateBeside`).
  const under = head.beside === 0;
  const lines = head.greeting.split("\n");
  const rest = lines.slice(1);
  const slop = Math.max(0, (TAP - line) / 2);
  const date = (
    // Centred on the greeting's first line; taller (the accessibility sizes on an iPhone), it makes the row as tall as itself.
    <View style={under ? null : [styles.side, { minHeight: line }]}>
      <Txt variant="meta" tone="text" weight="semibold" fit={0.9} style={under ? null : styles.right}>
        {head.date}
      </Txt>
      {head.second ? (
        <Txt variant="small" tone="muted" fit={0.9} style={under ? null : styles.right}>
          {head.second}
        </Txt>
      ) : null}
    </View>
  );
  return (
    <View style={styles.head}>
      <View style={[styles.row, under ? null : styles.beside]}>
        {/* No line limit: where a font runs wider than the estimate, it wraps after the comma or between the name's words, never "…". */}
        <View accessible accessibilityRole="header" accessibilityLabel={sentence(head.greeting)} style={styles.grow}>
          <Txt variant="display" hyphens={false} style={[styles.greeting, type]}>
            {lines[0]}
          </Txt>
        </View>
        <View style={[styles.end, { marginRight: -over }]}>
          {under ? null : date}
          {search ? (
            <Pressable
              onPress={() => openPageLink("/studium/suche")}
              accessibilityRole="button"
              accessibilityLabel="Suchen"
              hitSlop={{ top: slop, bottom: slop, left: SPACE.xs, right: SPACE.xs }}
              style={({ pressed }) => [styles.search, { height: line }, pressed ? { opacity: PRESSED_OPACITY } : null]}
            >
              <Icon name="magnifyingglass" size={ICON.bar} color={colors.accentText} />
            </Pressable>
          ) : null}
          {more ? (
            <Pressable
              onPress={() => openPageLink("/einstellungen")}
              accessibilityRole="button"
              accessibilityLabel="Campus und Einstellungen"
              hitSlop={SPACE.xs}
              style={({ pressed }) => [
                styles.round,
                { backgroundColor: colors.card, borderColor: colors.frame, marginVertical: (line - ROUND) / 2 },
                pressed ? { opacity: PRESSED_OPACITY } : null,
              ]}
            >
              <Icon name="person" size={ICON.row} color={colors.accentText} />
            </Pressable>
          ) : null}
        </View>
      </View>
      {rest.length ? (
        <View aria-hidden>
          <Txt variant="display" hyphens={false} style={[styles.greeting, type]}>
            {rest.join("\n")}
          </Txt>
        </View>
      ) : null}
      {under ? date : null}
    </View>
  );
}

/** The greeting's lines as the sentence they say, a name broken after its hyphen whole again ("Friedrich-" over "Wilhelm"). */
function sentence(greeting: string): string {
  return greeting.replace(/-\n/g, "-").replace(/\s+/g, " ");
}

const styles = StyleSheet.create({
  head: { marginBottom: SPACE.xs },
  row: { flexDirection: "row", alignItems: "flex-start" },
  // Only before the date: `todayHead` gives a greeting without one all the room up to the search button.
  beside: { gap: SPACE.m },
  grow: { flex: 1, minWidth: 0 },
  // At the left edge whatever the name's script: a line starting with an Arabic or Hebrew letter would otherwise align to its own
  // start, the right, and stand under the date as a third line of it (review 22.11.). Its words in the order the name has them:
  // such a line took right to left as its direction too and drew "محمد علي Alexander" as "Alexander محمد علي". An Arabic or Hebrew
  // word's letters still run right to left.
  greeting: { textAlign: "left", writingDirection: "ltr" },
  end: { flexDirection: "row", alignItems: "flex-start", flexShrink: 0 },
  search: { width: SEARCH, alignItems: "center", justifyContent: "center" },
  round: {
    width: ROUND,
    height: ROUND,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    marginLeft: SPACE.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  side: { flexShrink: 0, alignItems: "flex-end", justifyContent: "center" },
  right: { textAlign: "right" },
});
