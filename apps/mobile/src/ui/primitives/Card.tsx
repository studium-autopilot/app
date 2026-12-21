import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { keepParts } from "../text/format";
import { Txt } from "./Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

export interface CardProps {
  /** Label title (tracked capitals, no symbol). */
  label?: string;
  /** Right end of the label line, e.g. a filter symbol or ‹ › buttons. */
  accessory?: ReactNode;
  children: ReactNode;
  /** No inner padding, for row lists and grids that draw edge to edge. */
  flush?: boolean;
  /** Tighter vertical padding for slim strip cards (`SPACE.s` on phone, `SPACE.m` on iPad). */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Things that belong together: card fill, the `frame` line, radius 10, the layout's `pad` inside (12 on an iPhone, 16 on an iPad). */
export function Card({ label, accessory, children, flush, compact, style }: CardProps) {
  const { colors } = useTheme();
  const { pad, regular } = useLayout();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.frame },
        flush
          ? null
          : [styles.padded, { padding: pad }, compact ? { paddingVertical: regular ? SPACE.m : SPACE.s } : null],
        style,
      ]}
    >
      {label !== undefined || accessory ? (
        <View style={[styles.header, flush ? [styles.flushHeader, { paddingHorizontal: pad }] : null]}>
          <Txt variant="caps" tone="muted" style={styles.label}>
            {keepParts(label ?? "")}
          </Txt>
          {accessory}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  padded: { gap: SPACE.s },
  header: { flexDirection: "row", alignItems: "center", minHeight: 20, gap: SPACE.s },
  flushHeader: { paddingTop: SPACE.m, paddingBottom: SPACE.xs },
  label: { flex: 1 },
});
