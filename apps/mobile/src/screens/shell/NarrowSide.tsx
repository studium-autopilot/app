import type { SFSymbol } from "expo-symbols";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { BARS } from "../../runtime/bars";
import { pageOfTab, type Tab } from "../../runtime/pages";
import { useActions, useSnapshotSelector } from "../../state/store";
import { BarWord, RADIUS, SPACE, useTheme } from "../../ui";
import { NARROW_WIDTH } from "./navForm";
import { barNews, pageMark, spokenPage, useNavCounts, type Mark } from "./navCounts";
import { MarkedIcon, useNavColours } from "./NavParts";
import { SideEntries } from "./SideEntries";
import { SideToggle } from "./SideToggle";
import type { PagesNav } from "./usePagesNav";

interface Entry {
  symbol: SFSymbol;
  filled: SFSymbol;
  word: string;
  spoken: string;
  open: boolean;
  mark: Mark;
  onPress: () => void;
  height: number;
  /** One of a phone's five tabs, not a page of the sidebar. */
  tab?: boolean;
  busy?: boolean;
}

function SideCell({ symbol, filled, word, spoken, open, mark, onPress, height, tab, busy }: Entry) {
  const { colors } = useTheme();
  const nav = useNavColours();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={tab ? "tab" : "button"}
      accessibilityLabel={spoken}
      accessibilityState={{ selected: open }}
      aria-selected={tab ? open : undefined}
      aria-current={!tab && open ? "page" : undefined}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.cell,
        { height },
        open ? { backgroundColor: nav.open } : hovered || pressed ? { backgroundColor: nav.hover } : null,
      ]}
    >
      {open ? <View style={[styles.edge, { backgroundColor: colors.accentText }]} /> : null}
      {busy ? (
        <ActivityIndicator size="small" color={colors.muted} />
      ) : (
        <MarkedIcon symbol={symbol} filled={filled} size={22} open={open} mark={mark} />
      )}
      <BarWord size={10} strong={open} colour={open ? colors.accentText : colors.muted}>
        {word}
      </BarWord>
    </Pressable>
  );
}

/** The narrow sidebar: every page as a symbol over its word, in a phone's landscape the five tabs instead. */
export function NarrowSide({ nav }: { nav: PagesNav }) {
  const { colors } = useTheme();
  const counts = useNavCounts();
  const running = useSnapshotSelector((s) => s.connections.refresh.running);
  const actions = useActions();
  const { form, frame, place, shell, marked } = nav;
  const { window } = frame;
  const look = { backgroundColor: colors.surface2, borderColor: colors.border };
  if (form === "tabs")
    return (
      <View
        role="tablist"
        aria-label="Seiten"
        style={[styles.side, styles.tabs, look, { width: nav.side, paddingLeft: window.left }]}
      >
        {BARS[shell.version].tabs.map((tab) => {
          const { mark, spoken } = barNews(tab, { ...shell, counts });
          return (
            <SideCell
              key={tab.key}
              symbol={tab.symbol}
              filled={tab.filled}
              word={tab.label}
              spoken={spoken}
              open={tab.key === marked.key}
              mark={mark}
              onPress={() => nav.onBar(tab)}
              height={TAB_HEIGHT}
              tab
            />
          );
        })}
      </View>
    );
  const page = (tab: Tab) => {
    const { label, short, symbol, filled } = pageOfTab(tab);
    return (
      <SideCell
        key={tab}
        symbol={symbol}
        filled={filled}
        word={short ?? label}
        spoken={spokenPage({ tab, label }, counts)}
        open={place.page === tab && !place.search}
        mark={pageMark(tab, counts)}
        onPress={() => nav.onPage(tab)}
        height={CELL_HEIGHT}
      />
    );
  };
  return (
    <View
      role="navigation"
      aria-label="Seiten"
      style={[
        styles.side,
        look,
        {
          width: nav.side,
          paddingLeft: window.left,
          paddingTop: window.top + SPACE.s,
          paddingBottom: Math.max(SPACE.s, window.bottom),
        },
      ]}
    >
      {nav.onSide ? (
        <View style={styles.toggle}>
          <SideToggle wide={false} onPress={nav.onSide} />
        </View>
      ) : null}
      <SideEntries gap={2}>
        <SideCell
          symbol="magnifyingglass"
          filled="magnifyingglass"
          word="Suche"
          spoken="Suche"
          open={place.search}
          mark={null}
          onPress={nav.onSearch}
          height={CELL_HEIGHT}
        />
        {nav.pages.map(page)}
      </SideEntries>
      {desktopScreens() ? (
        <SideCell
          symbol="arrow.clockwise"
          filled="arrow.clockwise"
          word="Aktualisieren"
          spoken="Aktualisieren"
          open={false}
          mark={null}
          onPress={() => void actions.account.refresh("all")}
          height={CELL_HEIGHT}
          busy={running}
        />
      ) : null}
      {page("einstellungen")}
    </View>
  );
}

const CELL_HEIGHT = 56;
/** Five over a phone's 375 pt on its side. */
const TAB_HEIGHT = 54;

const styles = StyleSheet.create({
  side: { width: NARROW_WIDTH, borderRightWidth: StyleSheet.hairlineWidth },
  tabs: { justifyContent: "center", gap: SPACE.s },
  toggle: { alignItems: "center", marginBottom: 2 },
  cell: {
    marginHorizontal: 1.5,
    borderRadius: RADIUS.card,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  edge: { position: "absolute", left: 0, top: SPACE.l, bottom: SPACE.l, width: 3, borderRadius: RADIUS.pill },
});
