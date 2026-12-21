import { isOtherProgramme, semesterModules } from "@studium-autopilot/core";
import { usePathname } from "expo-router";
import type { SFSymbol } from "expo-symbols";
import { useMemo, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { menuPages, openInMenu, SETTINGS_PAGE } from "../../runtime/pages";
import { useActions, useSnapshot } from "../../state/store";
import { concentric, Icon, ICON, RADIUS, SPACE, TAP, Txt, useTheme } from "../../ui";
import { moduleShort, useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";
import { MENU_PADDING } from "./menuHeight";

const LEAD = 24;
const SWATCH = 6;
const EDGE_WIDTH = 3;

/**
 * The list of navigation pages, semester module disclosure row, and settings row shared by the floating panel and bottom sheet
 * in `NavControls.tsx`.
 */
export function PageMenuList({ container, onOpen }: { container: number; onOpen: (href: string) => void }) {
  const { colors } = useTheme();
  const { study, timetable, settings } = useSnapshot();
  const actions = useActions();
  const { today } = useNow();
  const active = openInMenu(usePathname());
  const modules = useMemo(() => semesterModules(study, today, timetable), [study, timetable, today]);
  const unfolded = settings.menuModulesOpen;
  const pages = menuPages(isOtherProgramme(study.profile));
  const colourOf = useModuleColour();
  const rowRadius = concentric(container, MENU_PADDING);

  const row = (
    key: string,
    label: string,
    isActive: boolean,
    onPress: () => void,
    lead: ReactNode,
    end?: { trailing: ReactNode; expanded: boolean },
  ) => (
    <Pressable
      key={key}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.row,
        { borderRadius: rowRadius },
        isActive ? { backgroundColor: colors.accentSoft } : hovered || pressed ? { backgroundColor: colors.surface2 } : null,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive, ...(end ? { expanded: end.expanded } : {}) }}
      aria-pressed={isActive}
      aria-expanded={end?.expanded}
      onPress={onPress}
    >
      <View style={[styles.edge, isActive ? { backgroundColor: colors.accentText } : null]} />
      <View style={styles.lead}>{lead}</View>
      <Txt variant={isActive ? "rowTitle" : "title500"} tone={isActive ? "accentText" : "text"} style={styles.label}>
        {end ? "Module" : label}
      </Txt>
      {end?.trailing}
    </Pressable>
  );

  const pageRow = (page: { href: string; label: string; symbol: SFSymbol }) =>
    row(
      page.href,
      page.label,
      active.page === page.href,
      () => onOpen(page.href),
      <Icon name={page.symbol} size={ICON.row} color={active.page === page.href ? colors.accentText : colors.muted} />,
    );

  return (
    <ScrollView contentContainerStyle={styles.list}>
      {[...pages.study, ...pages.campus].map(pageRow)}
      {modules.length ? (
        <>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          {row(
            "modules",
            `Module ${modules.length}`,
            !unfolded && active.module !== null,
            () => void actions.setMenuModulesOpen(!unfolded),
            <ModuleSwatches colours={modules.map(colourOf)} />,
            {
              expanded: unfolded,
              trailing: (
                <View style={styles.moduleTrail}>
                  <Txt tone="muted" tabular>
                    {String(modules.length)}
                  </Txt>
                  <Icon name={unfolded ? "chevron.down" : "chevron.right"} size={ICON.chevron} color={colors.faint} />
                </View>
              ),
            },
          )}
          {unfolded
            ? modules.map((code) =>
                row(
                  code,
                  `${code} ${moduleShort(study.catalog, code)}`.trim(),
                  active.module === code,
                  () => onOpen(`/studium/${encodeURIComponent(code)}`),
                  <View style={[styles.square, { backgroundColor: colourOf(code) }]} />,
                ),
              )
            : null}
        </>
      ) : null}
      <View style={[styles.divider, { backgroundColor: colors.border }]} />
      {pageRow(SETTINGS_PAGE)}
    </ScrollView>
  );
}

function ModuleSwatches({ colours }: { colours: readonly string[] }) {
  const lines = [colours.slice(0, 3), colours.slice(3, 6)].filter((line) => line.length);
  return (
    <View style={styles.swatches}>
      {lines.map((line, index) => (
        <View key={index} style={styles.swatchLine}>
          {line.map((colour, at) => (
            <View key={at} style={[styles.swatch, { backgroundColor: colour }]} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: MENU_PADDING },
  row: {
    minHeight: TAP,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    paddingRight: SPACE.m,
    paddingLeft: SPACE.s,
  },
  edge: { width: EDGE_WIDTH, height: 18, borderRadius: RADIUS.pill },
  lead: { width: LEAD, alignItems: "center" },
  label: { flex: 1 },
  moduleTrail: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  square: { width: 12, height: 12, borderRadius: RADIUS.cell },
  swatches: { width: LEAD, gap: 2 },
  swatchLine: { flexDirection: "row", gap: 2 },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: RADIUS.mark },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: SPACE.s, marginHorizontal: SPACE.m },
});
