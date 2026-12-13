import { isOtherProgramme, semesterModules } from "@studium-autopilot/core";
import { usePathname } from "expo-router";
import type { SFSymbol } from "expo-symbols";
import { useMemo, useState, type ReactNode } from "react";
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useActions, useSnapshot } from "../../state/store";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { NAV_FOOTPRINT, navBar } from "../../ui/layout";
import { openPage } from "../../ui/navigation";
import { menuPages, openInMenu, SETTINGS_PAGE } from "../../ui/pages";
import { concentric, RADIUS, SYSTEM_RADIUS } from "../../ui/radius";
import { Txt } from "../../ui/Text";
import { SPACE, TAP } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { moduleShort, useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";

/** The symbol column of a row, and a module colour in the "Module" row: three and their gaps fill it, as on iOS. */
const LEAD = 24;
const SWATCH = 6;

/** Where ≡ sits, as on iOS (`NavControls.tsx`): pages end above `clear`. */
export function useNavBar() {
  const insets = useSafeAreaInsets();
  const { edge } = useLayout();
  return { right: insets.right + edge, ...navBar(insets.bottom, edge) };
}

/**
 * Android's stand-in for `NavControls` (SwiftUI's glass button and sheet): ≡ at the bottom right of every page, and the same list
 * of pages in a plain sheet from the bottom, closed by a page, a touch beside it or Android's back. Plain until Android's own look,
 * but each row with iOS's symbol, the "Module" row with the semester's colours, its count and a chevron.
 */
export function NavControls() {
  const { colors } = useTheme();
  const bar = useNavBar();
  const [open, setOpen] = useState(false);
  const go = (href: string) => {
    setOpen(false);
    openPage(href);
  };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable
        style={[styles.button, { right: bar.right, bottom: bar.bottom, backgroundColor: colors.card, borderColor: colors.border }]}
        accessibilityRole="button"
        accessibilityLabel="Seiten und Einstellungen"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          // A keyboard left up would cover the list's lower half.
          Keyboard.dismiss();
          setOpen(true);
        }}
      >
        <Icon name="line.3.horizontal" size={ICON.bar} color={colors.text} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.beside} accessibilityLabel="Schließen" onPress={() => setOpen(false)} />
        <PageList onOpen={go} />
      </Modal>
    </View>
  );
}

function PageList({ onOpen }: { onOpen: (href: string) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { study, timetable, settings } = useSnapshot();
  const actions = useActions();
  const { today } = useNow();
  const active = openInMenu(usePathname());
  const modules = useMemo(() => semesterModules(study, today, timetable), [study, timetable, today]);
  const unfolded = settings.menuModulesOpen;
  const pages = menuPages(isOtherProgramme(study.profile));
  const colourOf = useModuleColour();
  // As iOS's rows: a 24 pt column for the symbol (`accentText` on the open page, else `muted`), then the label.
  const row = (key: string, label: string, isActive: boolean, onPress: () => void, lead: ReactNode, end?: { trailing: ReactNode; expanded: boolean }) => (
    <Pressable
      key={key}
      style={[styles.row, isActive ? { backgroundColor: colors.accentSoft } : null]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive, ...(end ? { expanded: end.expanded } : {}) }}
      onPress={onPress}
    >
      {/* The open page's edge, as a selected row's (iOS: `MenuRow`). */}
      {isActive ? <View style={[styles.edge, { backgroundColor: colors.accentText }]} /> : null}
      <View style={styles.lead}>{lead}</View>
      <Txt variant={isActive ? "rowTitle" : "title500"} tone={isActive ? "accentText" : "text"} style={styles.label}>
        {end ? "Module" : label}
      </Txt>
      {end?.trailing}
    </Pressable>
  );
  // Einstellungen has no symbol (Philip, 11.11.: "no gear icon"); its title keeps the pages' left edge.
  const pageRow = (page: { href: string; label: string; symbol?: SFSymbol }) =>
    row(page.href, page.label, active.page === page.href, () => onOpen(page.href), page.symbol && page.href !== SETTINGS_PAGE.href ? <Icon name={page.symbol} size={ICON.row} color={active.page === page.href ? colors.accentText : colors.muted} /> : null);
  return (
    <View style={[styles.sheet, { backgroundColor: colors.bg, paddingBottom: insets.bottom + SPACE.s }]}>
      <ScrollView>
        {[...pages.study, ...pages.campus].map(pageRow)}
        {modules.length ? (
          <>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            {row("modules", `Module ${modules.length}`, !unfolded && active.module !== null, () => void actions.setMenuModulesOpen(!unfolded), <ModuleSwatches colours={modules.map(colourOf)} />, {
              expanded: unfolded,
              trailing: (
                <>
                  <Txt tone="muted" tabular>
                    {String(modules.length)}
                  </Txt>
                  <Icon name={unfolded ? "chevron.down" : "chevron.right"} size={ICON.chevron} color={colors.faint} weight="semibold" />
                </>
              ),
            })}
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
    </View>
  );
}

/** The semester's module colours, three to a line in the symbol column, as iOS's "Module" row shows what it folds. */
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
  button: {
    position: "absolute",
    width: NAV_FOOTPRINT,
    height: NAV_FOOTPRINT,
    borderRadius: NAV_FOOTPRINT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  beside: { flex: 1 },
  sheet: { maxHeight: "80%", borderTopLeftRadius: SYSTEM_RADIUS.sheet, borderTopRightRadius: SYSTEM_RADIUS.sheet, paddingTop: SPACE.s, paddingHorizontal: SPACE.s },
  // Inside the sheet's SPACE.s inset, its highlight follows the sheet's corner (docs/design.md › Corners).
  row: { minHeight: TAP, flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingHorizontal: SPACE.m, borderRadius: concentric(SYSTEM_RADIUS.sheet, SPACE.s) },
  lead: { width: LEAD, alignItems: "center" },
  // A short bar inside the rounded highlight, centred on the row.
  edge: { position: "absolute", left: SPACE.xs, top: "50%", marginTop: -10, width: 3, height: 20, borderRadius: 1.5 },
  label: { flex: 1 },
  square: { width: 12, height: 12, borderRadius: RADIUS.cell },
  swatches: { width: LEAD, gap: 2 },
  swatchLine: { flexDirection: "row", gap: 2 },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: RADIUS.mark },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: SPACE.s, marginHorizontal: SPACE.m },
});
