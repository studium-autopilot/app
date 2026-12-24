import { isOtherProgramme, semesterModules } from "@studium-autopilot/core";
import { usePathname, useSegments } from "expo-router";
import type { SFSymbol } from "expo-symbols";
import { useMemo, useRef, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { openFromMenu, openModule } from "../../runtime/navigation";
import { menuPages, openInMenu, SETTINGS_PAGE, STUDY_PAGES, type Tab } from "../../runtime/pages";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { concentric, Icon, ICON, NewsBadge, NewsDot, RADIUS, SPACE, TAP, Txt, useTheme } from "../../ui";
import { moduleShort, useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";
import { MENU_PADDING, type RowSpan } from "./menuHeight";
import { spokenModule, spokenPage, useNavCounts } from "./navCounts";

const LEAD = 24;
const SWATCH = 6;
const EDGE_WIDTH = 3;

export interface DrawnMenuMetrics {
  rows: readonly RowSpan[];
  line: number;
}

/**
 * The list of navigation pages, semester module disclosure row, and settings row shared by the floating panel and bottom sheet
 * in `NavControls.tsx`. When `onMeasure` is provided (regular-width floating panel), reports the actual rendered row spans and
 * single-line label height so `menuPlacement` cuts overflowing lists halfway through a drawn line at any `fontScale`.
 */
export function PageMenuList({
  container,
  onOpen,
  onMeasure,
}: {
  container: number;
  /** Closes the list, then opens the page. */
  onOpen: (open: () => void) => void;
  onMeasure?: (metrics: DrawnMenuMetrics) => void;
}) {
  const { colors } = useTheme();
  const { study, timetable, settings } = useSnapshotSelector(
    (s) => ({ study: s.study, timetable: s.timetable, settings: s.settings }),
    shallowEqual,
  );
  const actions = useActions();
  const { today } = useNow();
  const active = openInMenu(useSegments(), usePathname());
  const counts = useNavCounts();
  const modules = useMemo(() => semesterModules(study, today, timetable), [study, timetable, today]);
  const unfolded = settings.menuModulesOpen;
  const pages = menuPages(isOtherProgramme(study.profile));
  const colourOf = useModuleColour();
  const rowRadius = concentric(container, MENU_PADDING);
  // Folded away, the modules' new files are one step further in.
  const folded = !unfolded && modules.some((code) => counts.modules.has(code));

  const rowOrder = [
    ...[...pages.study, ...pages.campus].map((p) => p.href),
    ...(modules.length ? ["modules"] : []),
    ...(modules.length && unfolded ? modules : []),
    SETTINGS_PAGE.href,
  ];
  const sampleKey = STUDY_PAGES[0].href;
  const spansRef = useRef(new Map<string, { top: number; height: number }>());
  const textRef = useRef(new Map<string, number>());
  const reportedRef = useRef("");

  const flushMeasurements = () => {
    if (!onMeasure) return;
    const line = textRef.current.get(sampleKey);
    if (!line || line <= 0) return;
    const rows: RowSpan[] = [];
    for (const id of rowOrder) {
      const box = spansRef.current.get(id);
      if (!box) return;
      const textHeight = textRef.current.get(id);
      const lines = textHeight && textHeight > 0 ? Math.max(1, Math.round(textHeight / line)) : undefined;
      rows.push({ top: box.top, end: box.top + box.height, ...(lines ? { lines } : {}) });
    }
    const sig = `${Math.round(line)}:${rows.map((r) => `${Math.round(r.top)}-${Math.round(r.end)}-${r.lines ?? 0}`).join(",")}`;
    if (sig === reportedRef.current) return;
    reportedRef.current = sig;
    onMeasure({ rows, line });
  };

  const row = (
    key: string,
    label: string,
    spoken: string,
    isActive: boolean,
    onPress: () => void,
    lead: ReactNode,
    end?: { trailing: ReactNode; expanded?: boolean },
  ) => (
    <Pressable
      key={key}
      onLayout={
        onMeasure
          ? (e) => {
              const { y, height } = e.nativeEvent.layout;
              spansRef.current.set(key, { top: y, height });
              flushMeasurements();
            }
          : undefined
      }
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.row,
        { borderRadius: rowRadius },
        isActive
          ? { backgroundColor: colors.accentSoft }
          : hovered || pressed
            ? { backgroundColor: colors.surface2 }
            : null,
      ]}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ selected: isActive, ...(end?.expanded === undefined ? {} : { expanded: end.expanded }) }}
      aria-pressed={isActive}
      aria-expanded={end?.expanded}
      onPress={onPress}
    >
      <View style={[styles.edge, isActive ? { backgroundColor: colors.accentText } : null]} />
      <View style={styles.lead}>{lead}</View>
      <View
        style={styles.label}
        onLayout={
          onMeasure
            ? (e) => {
                textRef.current.set(key, e.nativeEvent.layout.height);
                flushMeasurements();
              }
            : undefined
        }
      >
        <Txt variant={isActive ? "rowTitle" : "title500"} tone={isActive ? "accentText" : "text"}>
          {label}
        </Txt>
      </View>
      {end?.trailing}
    </Pressable>
  );

  /** What waits on a page at its row's end. */
  const mark = (tab: Tab): ReactNode => {
    const n = counts.pages[tab];
    if (n) return <NewsBadge news={n} />;
    return tab === "heute" && counts.today ? <NewsDot /> : null;
  };
  const pageRow = (page: { href: string; label: string; symbol: SFSymbol; tab: Tab }) =>
    row(
      page.href,
      page.label,
      spokenPage(page, counts),
      active.page === page.href,
      () => onOpen(() => openFromMenu(page.href)),
      <Icon name={page.symbol} size={ICON.row} color={active.page === page.href ? colors.accentText : colors.muted} />,
      { trailing: mark(page.tab) },
    );

  return (
    <ScrollView contentContainerStyle={styles.list}>
      {[...pages.study, ...pages.campus].map(pageRow)}
      {modules.length ? (
        <>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          {row(
            "modules",
            "Module",
            `Module ${modules.length}${folded ? ", neue Dateien" : ""}`,
            !unfolded && active.module !== null,
            () => void actions.settings.setMenuModulesOpen(!unfolded),
            <ModuleSwatches colours={modules.map(colourOf)} />,
            {
              expanded: unfolded,
              trailing: (
                <View style={styles.moduleTrail}>
                  {folded ? <NewsDot /> : null}
                  <Txt tone="muted" tabular>
                    {String(modules.length)}
                  </Txt>
                  <Icon name={unfolded ? "chevron.down" : "chevron.right"} size={ICON.chevron} color={colors.faint} />
                </View>
              ),
            },
          )}
          {unfolded
            ? modules.map((code) => {
                const name = `${code} ${moduleShort(study.catalog, code)}`.trim();
                const files = counts.modules.get(code) ?? 0;
                return row(
                  code,
                  name,
                  spokenModule(name, files),
                  active.module === code,
                  () => onOpen(() => openModule(code)),
                  <View style={[styles.square, { backgroundColor: colourOf(code) }]} />,
                  { trailing: files ? <NewsBadge news={files} /> : null },
                );
              })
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
