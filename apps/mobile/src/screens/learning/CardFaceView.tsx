import type { CardFace } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";

/** A card's front, and with `revealed` its answer; cloze cards hide the active gap as "[…]" (or its hint) until revealed. */
export function CardFaceView({ face, revealed, size = "large" }: { face: CardFace; revealed: boolean; size?: "large" | "small" }) {
  const theme = useTheme();
  const { colors } = theme;
  const variant = size === "large" ? "section" : "body";
  if (face.kind === "text") {
    return (
      <View style={styles.face}>
        <Txt variant={variant} center={size === "large"} selectable>
          {face.prompt}
        </Txt>
        {revealed ? (
          <>
            <View style={[styles.rule, { backgroundColor: colors.border }]} />
            <Txt variant={size === "large" ? "body" : "meta"} center={size === "large"} selectable style={size === "large" ? styles.answer : null}>
              {face.answer}
            </Txt>
          </>
        ) : null}
      </View>
    );
  }
  return (
    <View style={styles.face}>
      <Txt variant={variant} center={size === "large"} selectable>
        {face.segments.map((segment, i) => {
          if (segment.kind === "text") return segment.text;
          if (!segment.active) return segment.text;
          if (!revealed) {
            return (
              <Txt key={i} variant={variant} tone="accentText" style={styles.bold}>
                {segment.hint ? `[${segment.hint}]` : "[…]"}
              </Txt>
            );
          }
          return (
            <Txt key={i} variant={variant} style={[styles.bold, { backgroundColor: theme.tint(colors.accentText, "soft", colors.card) }]}>
              {segment.text}
            </Txt>
          );
        })}
      </Txt>
      {revealed && face.extra ? (
        <Txt variant="meta" tone="muted" center={size === "large"}>
          {face.extra}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { gap: SPACE.m },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: SPACE.s },
  answer: { fontSize: 19, lineHeight: 26 },
  bold: { fontWeight: "700" },
});
