import type { SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { endAction, endState } from "./endAction";
import { Icon } from "../primitives/Icon";
import { ICON } from "../tokens/iconSize";
import type { Tone } from "../text/labels";
import { keepParts } from "../text/format";
import { Pill } from "../primitives/Pill";
import { Txt, type TextTone } from "../primitives/Text";
import { LINE_GAP, RADIUS, SPACE, TAP } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

export type RowEnd =
  | { kind: "chevron" }
  | { kind: "value"; text: string; tone?: TextTone }
  /** Done or not (a passed course, a ticked to-do): the check circle in `good`. */
  | { kind: "check"; checked: boolean; onToggle: () => void; label: string }
  /** Chosen or not (a group followed, a leave semester, a file picked for an action): the circle in the accent, not done's green. */
  | { kind: "select"; checked: boolean; onToggle: () => void; label: string }
  /** One of several (iOS single choice): a checkmark on the chosen row only; pressing the row picks. */
  | { kind: "pick"; picked: boolean }
  | { kind: "node"; node: ReactNode };

export interface RowProps {
  title: string;
  /** At most two state pills; one may lead with its symbol instead of the dot. */
  pills?: readonly { label: string; tone?: Tone; symbol?: SFSymbol }[];
  /** At most one meta line. */
  meta?: string;
  metaTone?: TextTone;
  /** Under the meta line: the text a search found. */
  below?: ReactNode;
  /** A round symbol on the left (`SYMBOL_DISC`). */
  symbol?: { name: SFSymbol; color?: string };
  /** Anything else on the left (module swatch, date block). */
  leading?: ReactNode;
  end?: RowEnd;
  onPress?: () => void;
  onLongPress?: () => void;
  strike?: boolean;
  /** A line limit only where the row opens the same text in full (a card's front); otherwise a title is never cut. */
  titleLines?: number;
  accessibilityLabel?: string;
  /** The row whose details show next to the list (iPad). */
  selected?: boolean;
  /** A row that holds nothing (an empty ILIAS folder): muted title, less height. */
  dimmed?: boolean;
  /** Reading lists at least 560 pt wide: the meta line sits on the right, one line with the title where it fits. */
  inline?: boolean;
  /**
   * A long list of one kind (Studium's modules): 6 pt above and below and the meta line on one line, ~52 pt a row. Only where
   * the row opens the meta line's text in full.
   */
  dense?: boolean;
  /** A row that folds out rows under it (a group's channels): a chevron down or up before the end, and the state for VoiceOver. */
  expanded?: boolean;
}

/** Narrower screens (a phone) put the meta line under the title. */
const INLINE_MIN = 560;

/** The round symbol at a row's start, in every kind of row that has one (`Row`, `SettingRow`, `MenuRow`, a group's channels). */
export const SYMBOL_DISC = 28;

/** The main list row: symbol, title with pills, one meta line; on the right one chevron, value, check or button. */
export function Row({
  title,
  pills,
  meta,
  metaTone = "muted",
  below,
  symbol,
  leading,
  end,
  onPress,
  onLongPress,
  strike,
  titleLines,
  accessibilityLabel,
  selected,
  dimmed,
  inline,
  dense,
  expanded,
}: RowProps) {
  const theme = useTheme();
  const { colors } = theme;
  const { width, largeText, pad } = useLayout();
  const oneLine = Boolean(inline && width >= INLINE_MIN);
  const pillViews =
    pills && pills.length ? (
      <View style={styles.pills}>
        {pills.slice(0, 2).map((pill) => (
          <Pill
            key={pill.label}
            label={pill.label}
            tone={pill.tone}
            {...(pill.symbol ? { symbol: pill.symbol } : {})}
          />
        ))}
      </View>
    ) : null;
  const metaView = meta ? (
    <Txt
      variant="meta"
      tone={metaTone}
      numberOfLines={dense && !largeText ? 1 : undefined}
      style={oneLine ? styles.inlineMeta : null}
    >
      {keepParts(meta)}
    </Txt>
  ) : null;
  const content = (
    <View style={[styles.row, { paddingHorizontal: pad }, dimmed ? styles.dimmed : null, dense ? styles.dense : null]}>
      {/* The selected row's mark: the accent's tint alone reads as a pressed row, in dark most of all. */}
      {selected ? <View style={[styles.edge, { backgroundColor: colors.accentText }]} /> : null}
      {symbol ? (
        <View
          style={[styles.symbol, { backgroundColor: theme.tint(symbol.color ?? colors.muted, "soft", colors.card) }]}
        >
          <Icon name={symbol.name} size={ICON.symbol} color={symbol.color ?? colors.muted} />
        </View>
      ) : null}
      {leading}
      <View style={styles.body}>
        {/* The pills follow the title and wrap under it only when they don't fit beside it. */}
        <View style={styles.titleLine}>
          <Txt
            variant="rowTitle"
            tone={dimmed ? "muted" : selected ? "accentText" : "text"}
            numberOfLines={largeText ? undefined : titleLines}
            strike={strike}
            style={styles.title}
          >
            {title}
          </Txt>
          {pillViews}
        </View>
        {oneLine ? null : metaView}
        {below}
      </View>
      {oneLine ? metaView : null}
      {expanded === undefined ? null : (
        <Icon
          name={expanded ? "chevron.up" : "chevron.down"}
          size={ICON.chevron}
          color={colors.faint}
          weight="semibold"
        />
      )}
      {end ? <RowEndView end={end} /> : null}
    </View>
  );
  if (!onPress && !onLongPress) return content;
  const toggle = end?.kind === "check" || end?.kind === "select" ? endAction(end, true) : null;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ ...endState(end, selected), ...(expanded === undefined ? null : { expanded }) }}
      accessibilityActions={toggle?.accessibilityActions}
      onAccessibilityAction={toggle?.onAccessibilityAction}
      style={({ pressed }) =>
        pressed ? { backgroundColor: colors.surface2 } : selected ? { backgroundColor: colors.accentSoft } : null
      }
    >
      {content}
    </Pressable>
  );
}

function RowEndView({ end }: { end: RowEnd }) {
  const { colors } = useTheme();
  switch (end.kind) {
    case "chevron":
      return <Icon name="chevron.right" size={ICON.chevron} color={colors.faint} weight="semibold" />;
    case "value":
      return (
        <Txt variant="body" tone={end.tone ?? "muted"} tabular numberOfLines={1} style={styles.value}>
          {end.text}
        </Txt>
      );
    case "check":
    case "select":
      return (
        <Pressable
          onPress={end.onToggle}
          hitSlop={10}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: end.checked }}
          accessibilityLabel={end.label}
          style={styles.check}
        >
          <Icon
            name={end.checked ? "checkmark.circle.fill" : "circle"}
            size={ICON.check}
            color={!end.checked ? colors.faint : end.kind === "check" ? colors.good : colors.accentText}
          />
        </Pressable>
      );
    case "pick":
      return (
        <View style={styles.pick}>
          {end.picked ? <Icon name="checkmark" size={ICON.row} color={colors.accentText} weight="semibold" /> : null}
        </View>
      );
    case "node":
      return <>{end.node}</>;
  }
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingVertical: SPACE.m, minHeight: TAP + 8 },
  dimmed: { paddingVertical: SPACE.s, minHeight: TAP },
  dense: { paddingVertical: 6, minHeight: TAP },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
  symbol: {
    width: SYMBOL_DISC,
    height: SYMBOL_DISC,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, gap: LINE_GAP },
  titleLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: SPACE.s, rowGap: 3 },
  title: { flexShrink: 1 },
  inlineMeta: { maxWidth: "40%", textAlign: "right" },
  pills: { flexDirection: "row", gap: SPACE.xs, flexWrap: "wrap" },
  value: { maxWidth: 160 },
  check: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center", marginRight: -SPACE.s },
  pick: { width: ICON.check, alignItems: "center" },
});
