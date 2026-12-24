import { Pressable, StyleSheet, View } from "react-native";
import { openPageLink } from "../../runtime/navigation";
import { pageOfTab } from "../../runtime/pages";
import { Icon, ICON, NewsBadge, RowGroup, SettingSymbol, SPACE, TAP, Txt, useLayout, useTheme } from "../../ui";
import { spokenPage, useNavCounts } from "./navCounts";
import { useListedPages } from "./navShell";

/** On top of Einstellungen on a phone: the pages the bar has no tab for, each with what waits there. None beside a sidebar. */
export function ListedPages() {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const counts = useNavCounts();
  const listed = useListedPages();
  if (!listed) return null;
  return (
    <RowGroup>
      {listed.pages.map((tab) => {
        const { href, label, symbol } = pageOfTab(tab);
        const news = counts.pages[tab];
        return (
          <Pressable
            key={tab}
            onPress={() => openPageLink(href)}
            accessibilityRole="button"
            accessibilityLabel={spokenPage({ tab, label }, counts)}
            style={({ pressed }) => [
              styles.row,
              { paddingHorizontal: pad },
              pressed ? { backgroundColor: colors.surface2 } : null,
            ]}
          >
            <SettingSymbol name={symbol} tone="accent" />
            <View style={styles.name}>
              <Txt variant="title500">{label}</Txt>
            </View>
            {news ? <NewsBadge news={news} /> : null}
            <Icon name="chevron.right" size={ICON.chevron} color={colors.faint} weight="semibold" />
          </Pressable>
        );
      })}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.xs },
  name: { flex: 1, minWidth: 0 },
});
