import { router } from "expo-router";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  displayLineHeight,
  Icon,
  ICON,
  PRESSED_OPACITY,
  SPACE,
  TAP,
  textScale,
  Txt,
  TYPE,
  TYPE_COMPACT,
  useLayout,
} from "../../../ui";
import { landingRef } from "../../../runtime/landing";
import { greetingIn } from "../todayHead";

export interface PanoramaHeadProps {
  /** Berlin minutes after midnight. */
  minute: number;
  name?: string;
  /** The card's width. */
  width: number;
  /** Under the greeting: the date and the week, or the week the student looks at and its days. */
  lines: readonly string[];
  ink: string;
  /** How far down the words reach, for the sky over the town. */
  onHeight: (height: number) => void;
}

/** The search button as `PageHead` draws a page's action: 40 pt wide, its padding reaching past the words' edge. */
const SEARCH = 40;
const SEARCH_OVER = SPACE.s;

/** What the head's measures are before it was measured, and where its words begin. */
export function usePanoramaHead(width: number, minute: number, name: string | undefined, lines: number) {
  const { regular, pad: inset } = useLayout();
  const { fontScale } = useWindowDimensions();
  const top = regular ? SPACE.m : SPACE.s;
  const display = regular ? TYPE.display : TYPE_COMPACT.display;
  const full = display * textScale("display", fontScale);
  const greeting = greetingIn({ minute, name, width: width - 2 * inset, aside: SEARCH - SEARCH_OVER, size: full });
  const size = display * (greeting.size / full);
  const line = displayLineHeight(size) * textScale("display", fontScale);
  const height = top + greeting.lines.length * line + lines * 18 * textScale("meta", fontScale);
  return { inset, top, size, line, lines: greeting.lines, height };
}

/**
 * Heute's head, in the picture's sky: the greeting in the display serif with the magnifier at its end, which opens the search
 * Studium's head opens, and under it the date and the week. VoiceOver reads the greeting as one heading.
 */
export function PanoramaHead({ minute, name, width, lines, ink, onHeight }: PanoramaHeadProps) {
  const head = usePanoramaHead(width, minute, name, lines.length);
  const type = { fontSize: head.size, lineHeight: displayLineHeight(head.size), color: ink };
  const slop = Math.max(0, (TAP - head.line) / 2);
  const [first = "", ...rest] = head.lines;
  return (
    <View
      style={[styles.head, { paddingTop: head.top, paddingHorizontal: head.inset }]}
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
    >
      <View style={styles.row}>
        {/* No line limit: where a font runs wider than the estimate, it wraps after the comma or between the name's words, never "…". */}
        <View
          ref={landingRef("greeting")}
          accessible
          accessibilityRole="header"
          accessibilityLabel={sentence(head.lines)}
          style={styles.grow}
        >
          <Txt variant="display" hyphens={false} style={[styles.greeting, type]}>
            {first}
          </Txt>
        </View>
        <Pressable
          onPress={() => router.push("/studium/suche")}
          accessibilityRole="button"
          accessibilityLabel="Suchen"
          hitSlop={{ top: slop, bottom: slop, left: SPACE.xs, right: SPACE.xs }}
          style={({ pressed }) => [styles.search, { height: head.line }, pressed ? { opacity: PRESSED_OPACITY } : null]}
        >
          <Icon name="magnifyingglass" size={ICON.bar} color={ink} />
        </Pressable>
      </View>
      {rest.length ? (
        <View aria-hidden style={styles.through}>
          <Txt variant="display" hyphens={false} style={[styles.greeting, type]}>
            {rest.join("\n")}
          </Txt>
        </View>
      ) : null}
      <View style={styles.through}>
        {lines.map((line) => (
          <Txt key={line} variant="meta" weight="semibold" fit={0.85} style={{ color: ink }}>
            {line}
          </Txt>
        ))}
      </View>
    </View>
  );
}

/** The greeting's lines as the sentence they say, a name broken after its hyphen whole again ("Friedrich-" over "Wilhelm"). */
function sentence(lines: readonly string[]): string {
  return lines.join("\n").replace(/-\n/g, "-").replace(/\s+/g, " ");
}

const styles = StyleSheet.create({
  // Only the magnifier takes a touch: anywhere else a finger moves the boat.
  head: { position: "absolute", left: 0, right: 0, top: 0, zIndex: 1, pointerEvents: "box-none" },
  row: { flexDirection: "row", alignItems: "flex-start", pointerEvents: "box-none" },
  through: { pointerEvents: "none" },
  grow: { flex: 1, minWidth: 0, pointerEvents: "none" },
  // At the left edge whatever the name's script: a line starting with an Arabic or Hebrew letter would otherwise align to its own
  // start, the right (review 22.11.). Its words in the order the name has them: such a line took right to left as its direction
  // too and drew "محمد علي Alexander" as "Alexander محمد علي". An Arabic or Hebrew word's letters still run right to left.
  greeting: { textAlign: "left", writingDirection: "ltr" },
  search: { width: SEARCH, marginRight: -SEARCH_OVER, alignItems: "center", justifyContent: "center" },
});
