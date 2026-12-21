import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Txt } from "./Text";
import { SPACE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";

/**
 * A page's quiet line (docs/design.md): one meta sentence, then its quiet buttons, beside it on an iPad and under it on a phone.
 * `VpnNotice`, the assistant's line on Heute and in the Lernplan and the deck line atop Karteikarten use it. `inset`: on a page
 * whose blocks bring no side padding of their own (the Lernplan), the line takes the page's.
 */
export function NoticeLine({
  text,
  tone,
  inset = false,
  children,
}: {
  text: string;
  tone?: "warn";
  inset?: boolean;
  children: ReactNode;
}) {
  const { regular, pad } = useLayout();
  return (
    <View style={[regular ? styles.line : styles.stack, inset ? { paddingHorizontal: pad } : null]}>
      <Txt variant="meta" tone={tone} style={regular ? styles.text : null}>
        {text}
      </Txt>
      <View style={[styles.buttons, regular ? null : styles.under]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  stack: { gap: SPACE.xs },
  text: { flex: 1 },
  buttons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.m },
  // Under the sentence the first label starts where the text does: a quiet button's label sits 8 pt inside its frame.
  under: { marginLeft: -SPACE.s },
});
