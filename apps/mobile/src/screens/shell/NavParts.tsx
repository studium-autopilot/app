import type { SFSymbol } from "expo-symbols";
import { StyleSheet, View } from "react-native";
import { BarWord, badgeText, Icon, NEWS_DOT, NewsDot, RADIUS, useTheme, withAlpha } from "../../ui";
import type { Mark } from "./navCounts";

/** The colours of an entry: the open page's soft field and a pointer's over another. */
export function useNavColours() {
  const { colors, scheme } = useTheme();
  return {
    open: withAlpha(colors.accentText, scheme === "dark" ? 0.16 : 0.12),
    hover: withAlpha(colors.accentText, 0.06),
  };
}

const BADGE = 17;

/** How many wait, on `info` itself: small, over a symbol, the soft tint of a row's `NewsBadge` didn't stand out. */
export function MarkBadge({ news }: { news: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: colors.info }]} accessible={false} aria-hidden>
      <BarWord size={11} strong colour={colors.card}>
        {badgeText(news)}
      </BarWord>
    </View>
  );
}

/** A page's symbol, filled and in the accent while it is open, with what waits there at its top right. */
export function MarkedIcon({
  symbol,
  filled,
  size,
  open,
  mark,
}: {
  symbol: SFSymbol;
  filled: SFSymbol;
  size: number;
  open: boolean;
  mark: Mark;
}) {
  const { colors } = useTheme();
  return (
    <View aria-hidden>
      <Icon
        name={open ? filled : symbol}
        size={size}
        color={open ? colors.accentText : colors.muted}
        weight={open ? "semibold" : "regular"}
      />
      {mark === null ? null : (
        <View style={[styles.mark, mark === "dot" ? { left: size, top: -1 } : { left: size - 3, top: -4 }]}>
          {mark === "dot" ? <NewsDot /> : <MarkBadge news={mark} />}
        </View>
      )}
    </View>
  );
}

/** A mark at a row's end in the wide sidebar, dots under the badges' middle. */
export function RowMark({ mark }: { mark: Mark }) {
  if (mark === null) return null;
  if (mark !== "dot") return <MarkBadge news={mark} />;
  return (
    <View style={styles.rowDot}>
      <NewsDot />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minWidth: BADGE,
    height: BADGE,
    paddingHorizontal: 4.5,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  mark: { position: "absolute" },
  rowDot: { width: BADGE, height: NEWS_DOT, alignItems: "center" },
});
