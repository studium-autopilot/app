import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { DeviceSettings } from "../../state/store";
import { CATEGORY_COLOURS, type Look, lookOf, PALETTES, RADIUS, SPACE, Txt, useLayout, useTheme } from "../../ui";

type Appearance = DeviceSettings["appearance"];

const CHOICES: readonly { key: Appearance; label: string }[] = [
  { key: "light", label: "Hell" },
  { key: "dark", label: "Dunkel" },
  { key: "system", label: "Automatisch" },
];

/** A page in miniature: the page colour, a card with an accent bar, two lines of text and three category colours. */
function MiniPage({ look, style }: { look: Look; style?: object }) {
  const palette = PALETTES[look];
  const { teaching, exam, deadline } = CATEGORY_COLOURS[look];
  return (
    <View style={[styles.page, { backgroundColor: palette.bg }, style]}>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.frame }]}>
        <View style={[styles.bar, { backgroundColor: palette.accentText }]} />
        <View style={[styles.line, { backgroundColor: palette.borderStrong }]} />
        <View style={styles.dots}>
          {[teaching, exam, deadline].map((colour) => (
            <View key={colour} style={[styles.dot, { backgroundColor: colour }]} />
          ))}
        </View>
      </View>
    </View>
  );
}

/**
 * One preview and its name, centred in a third of the row; the chosen one framed in the accent, the others in `borderStrong`, so
 * a dark preview on a dark page keeps its edge.
 */
function Choice({
  label,
  chosen,
  onPress,
  height,
  children,
}: {
  label: string;
  chosen: boolean;
  onPress: () => void;
  height: number;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.third}>
      <Pressable
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected: chosen }}
        accessibilityLabel={label}
        style={styles.choice}
      >
        <View
          style={[
            styles.frame,
            { height, borderColor: chosen ? colors.accentText : colors.borderStrong, borderWidth: chosen ? 2 : 1 },
          ]}
        >
          {children}
        </View>
        <Txt variant={chosen ? "rowTitle" : "body"} tone={chosen ? "accentText" : "muted"} center fit>
          {label}
        </Txt>
      </Pressable>
    </View>
  );
}

/**
 * Darstellung as Obsidian showed it: three previews of the app in miniature, the chosen one framed in the accent. "Automatisch"
 * shows both halves. The previews wear the colour set in use, so the switch under them ("Farben wie das App-Symbol") repaints them
 * with the page. The previews are the control; a tap chooses. In its group's card, three equal columns across it, as iOS
 * sets its appearance choices: on an iPad previews at a control's size from the left left the row's right half empty, and
 * centred on the bare page they lost the left edge the cards share (review o3).
 */
export function AppearancePicker({
  value,
  onChange,
}: {
  value: Appearance;
  onChange: (appearance: Appearance) => void;
}) {
  const { pad } = useLayout();
  const { colourSet } = useTheme();
  const light = lookOf("light", colourSet);
  const dark = lookOf("dark", colourSet);
  return (
    <View style={[styles.row, { padding: pad }]} accessibilityRole="radiogroup" accessibilityLabel="Darstellung">
      {CHOICES.map(({ key, label }) => (
        <Choice key={key} label={label} chosen={value === key} onPress={() => onChange(key)} height={64}>
          {key === "system" ? (
            <View style={styles.split}>
              <MiniPage look={light} style={styles.half} />
              <MiniPage look={dark} style={styles.half} />
            </View>
          ) : (
            <MiniPage look={key === "dark" ? dark : light} />
          )}
        </Choice>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: SPACE.m },
  third: { flex: 1, alignItems: "center" },
  // A control's size, not the page's: on an iPad three previews of 500 pt each were oversized (review o2).
  choice: { width: "100%", maxWidth: 240, gap: SPACE.xs, minHeight: 44 },
  frame: { borderRadius: RADIUS.card, overflow: "hidden" },
  split: { flex: 1, flexDirection: "row" },
  half: { flex: 1 },
  page: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACE.s },
  card: { width: "78%", borderRadius: RADIUS.chip, borderWidth: StyleSheet.hairlineWidth, padding: 6, gap: 4 },
  bar: { height: 4, width: "45%", borderRadius: RADIUS.pill },
  line: { height: 3, width: "85%", borderRadius: RADIUS.pill },
  dots: { flexDirection: "row", gap: 3 },
  dot: { width: 5, height: 5, borderRadius: RADIUS.pill },
});
