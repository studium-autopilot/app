import { Alert, Pressable, StyleSheet, View, type StyleProp, type TextStyle } from "react-native";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { Txt } from "./Text";
import { SHRINK } from "../text/textWidth";
import { PRESSED_OPACITY, TAP } from "../tokens/theme";
import { UNOFFICIAL_TEXT, UNOFFICIAL_TITLE, withoutMark } from "../text/unofficial";
import { useTheme } from "../tokens/useTheme";

/**
 * What the cohort's chat says, with ⓘ after it ("inoffiziell: ab 08:30 ⓘ", "Inoffiziell ⓘ"): a tap shows what that means and
 * the official word (`showUnofficial`). Drawn as a line of the card it stands in, tapped as a 44 pt target.
 */
export function UnofficialMark({ text, official }: { text: string; official?: string | null }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={/inoffiziell/i.test(text) ? text : `${text}, inoffiziell`}
      accessibilityHint="Zeigt, was inoffiziell heißt"
      onPress={() => showUnofficial(official)}
      hitSlop={{ top: SLOP, bottom: SLOP, left: 8, right: 8 }}
      style={({ pressed }) => [styles.mark, pressed ? styles.pressed : null]}
    >
      <Txt style={styles.bold}>{text}</Txt>
      <Icon name="info.circle" size={ICON.row} color={colors.info} />
    </Pressable>
  );
}

/**
 * A week box's line that may end in the ⓘ mark (`UNOFFICIAL_MARK`, set with the line so its width counted): the text, then the
 * symbol in its colour. The box opens the session sheet, where the mark is tapped; here it only says "inoffiziell".
 */
export function MarkedLine({ line, colour, style }: { line: string; colour: string; style?: StyleProp<TextStyle> }) {
  const { text, marked } = withoutMark(line);
  const words = (
    <Txt variant="small" fit={SHRINK} style={[style, { color: colour }, marked ? styles.shrink : null]}>
      {text}
    </Txt>
  );
  if (!marked) return words;
  return (
    <View style={styles.line}>
      {words}
      <Icon name="info.circle" size={ICON.inline} color={colour} />
    </View>
  );
}

/** The popup the ⓘ opens, with the official word under the note where there is one. */
export function showUnofficial(official?: string | null): void {
  Alert.alert(UNOFFICIAL_TITLE, official ? `${UNOFFICIAL_TEXT}\n\n${official}` : UNOFFICIAL_TEXT);
}

/** A line is about 22 pt high; the slop above and below makes it a 44 pt target. */
const SLOP = Math.ceil((TAP - 22) / 2);

const styles = StyleSheet.create({
  mark: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" },
  pressed: { opacity: PRESSED_OPACITY },
  bold: { fontWeight: "600" },
  line: { flexDirection: "row", alignItems: "center", gap: 2 },
  shrink: { flexShrink: 1 },
});
