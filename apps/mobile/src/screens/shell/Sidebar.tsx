import { semesterModules } from "@studium-autopilot/core";
import { useMemo, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { pageOfTab, type Tab } from "../../runtime/pages";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { Icon, ICON, RADIUS, SPACE, Txt, useTheme } from "../../ui";
import { moduleShort, useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";
import { WIDE_WIDTH } from "./navForm";
import { pageMark, spokenModule, spokenPage, useNavCounts } from "./navCounts";
import { RowMark, useNavColours } from "./NavParts";
import { SideEntries } from "./SideEntries";
import { SideToggle } from "./SideToggle";
import { SyncNoteView } from "./SyncNote";
import type { PagesNav } from "./usePagesNav";

/** A finger's rows and a mouse's, which stand closer; the modules' under Studium lower than a page's. */
const ROW = { finger: { page: 44, module: 38 }, mouse: { page: 36, module: 30 } } as const;

interface Entry {
  label: ReactNode;
  spoken: string;
  open: boolean;
  onPress: () => void;
  lead: ReactNode;
  height: number;
  /** After the word: what waits there, or its shortcut. */
  end?: ReactNode;
}

function SideRow({ label, spoken, open, onPress, lead, height, end }: Entry) {
  const { colors } = useTheme();
  const nav = useNavColours();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ selected: open }}
      aria-current={open ? "page" : undefined}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.row,
        { minHeight: height },
        open ? { backgroundColor: nav.open } : hovered || pressed ? { backgroundColor: nav.hover } : null,
      ]}
    >
      {open ? <View style={[styles.edge, { backgroundColor: colors.accentText }]} /> : null}
      <View style={styles.lead}>{lead}</View>
      <View style={styles.label}>{label}</View>
      {end}
    </Pressable>
  );
}

/**
 * The wide sidebar: the search, every page with its name and what waits there, the semester's modules with their new files
 * under Studium, and at the foot what a refresh does and Einstellungen; in the Windows app, where a mouse can't pull,
 * "Aktualisieren" too.
 */
export function Sidebar({ nav }: { nav: PagesNav }) {
  const { colors } = useTheme();
  const { study, timetable, unfolded, running } = useSnapshotSelector(
    (s) => ({
      study: s.study,
      timetable: s.timetable,
      unfolded: s.settings.sidebarModules,
      running: s.connections.refresh.running,
    }),
    shallowEqual,
  );
  const actions = useActions();
  const counts = useNavCounts();
  const { today } = useNow();
  const colourOf = useModuleColour();
  const modules = useMemo(() => semesterModules(study, today, timetable), [study, timetable, today]);
  const mouse = desktopScreens();
  const rows = mouse ? ROW.mouse : ROW.finger;
  const { place, frame } = nav;
  const inStudy = unfolded && place.module !== null && modules.includes(place.module);

  const icon = (symbol: Parameters<typeof Icon>[0]["name"], open: boolean) => (
    <Icon name={symbol} size={ICON.bar} color={open ? colors.accentText : colors.muted} />
  );
  const name = (text: string, open: boolean) => (
    <Txt variant="denseTitle" weight={open ? "semibold" : "medium"} tone={open ? "accentText" : "text"}>
      {text}
    </Txt>
  );
  const key = (text: string) =>
    mouse ? (
      <Txt variant="small" tone="faint">
        {text}
      </Txt>
    ) : null;
  const page = (tab: Tab) => {
    const { label, symbol, filled } = pageOfTab(tab);
    const open = place.tab === tab && !place.search && !(tab === "studium" && inStudy);
    return (
      <SideRow
        label={name(label, open)}
        spoken={spokenPage({ tab, label }, counts)}
        open={open}
        onPress={() => nav.onPage(tab)}
        lead={icon(open ? filled : symbol, open)}
        height={rows.page}
        end={<RowMark mark={pageMark(tab, counts)} />}
      />
    );
  };
  const module = (code: string) => {
    const open = place.module === code;
    const short = moduleShort(study.catalog, code);
    const files = counts.modules.get(code) ?? 0;
    return (
      <SideRow
        key={code}
        label={
          <Txt variant="meta" weight={open ? "semibold" : "regular"} tone={open ? "accentText" : "text"}>
            {`${code} ${short}`.trim()}
          </Txt>
        }
        spoken={spokenModule(`${code} ${short}`.trim(), files)}
        open={open}
        onPress={() => nav.onModule(code)}
        lead={<View style={[styles.swatch, { backgroundColor: colourOf(code) }]} />}
        height={rows.module}
        end={
          files ? (
            <Txt variant="meta" weight="semibold" tone="info" tabular>
              {String(files)}
            </Txt>
          ) : null
        }
      />
    );
  };
  const fold = modules.length ? (
    <Pressable
      onPress={() => void actions.settings.setSidebarModules(!unfolded)}
      accessibilityRole="button"
      accessibilityLabel={unfolded ? "Module ausblenden" : "Module einblenden"}
      aria-expanded={unfolded}
      style={[styles.fold, { height: rows.page }]}
    >
      <Icon name={unfolded ? "chevron.down" : "chevron.right"} size={ICON.chevron} color={colors.muted} />
    </Pressable>
  ) : null;

  return (
    <View
      role="navigation"
      aria-label="Seiten"
      style={[
        styles.side,
        {
          paddingTop: frame.window.top + SPACE.s,
          paddingBottom: Math.max(SPACE.m, frame.window.bottom),
          backgroundColor: colors.surface2,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.head}>
        <View style={styles.label}>
          <Txt variant="section" fit={0.6}>
            Studium Autopilot
          </Txt>
        </View>
        {nav.onSide ? <SideToggle wide onPress={nav.onSide} /> : null}
      </View>
      <SideEntries gap={0}>
        <SideRow
          label={name("Suche", place.search)}
          spoken="Suche"
          open={place.search}
          onPress={nav.onSearch}
          lead={icon("magnifyingglass", place.search)}
          height={rows.page}
          end={key("Strg+K")}
        />
        <View style={styles.space} />
        {nav.pages.map((tab) => (
          <View key={tab}>
            {tab === "mensa" ? <View style={[styles.line, { backgroundColor: colors.border }]} /> : null}
            {tab === "studium" ? (
              <View style={styles.study}>
                <View style={styles.label}>{page(tab)}</View>
                {fold}
              </View>
            ) : (
              page(tab)
            )}
            {tab === "studium" && unfolded ? modules.map(module) : null}
          </View>
        ))}
      </SideEntries>
      <View style={styles.foot}>
        <SyncNoteView place={{ kind: "foot" }} />
        {mouse ? (
          <SideRow
            label={name("Aktualisieren", false)}
            spoken="Aktualisieren"
            open={false}
            onPress={() => void actions.account.refresh("all")}
            lead={running ? <ActivityIndicator size="small" color={colors.muted} /> : icon("arrow.clockwise", false)}
            height={rows.page}
            end={key("F5")}
          />
        ) : null}
        {page("einstellungen")}
      </View>
    </View>
  );
}

const FOLD = 32;
const styles = StyleSheet.create({
  side: { width: WIDE_WIDTH, borderRightWidth: StyleSheet.hairlineWidth, paddingHorizontal: 6 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 40,
    paddingLeft: SPACE.m,
    paddingRight: 2,
  },
  space: { height: SPACE.s },
  study: { flexDirection: "row" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
    paddingLeft: SPACE.m,
    paddingRight: SPACE.s,
    paddingVertical: SPACE.xs,
    borderRadius: RADIUS.control,
  },
  edge: { position: "absolute", left: 3, top: 9, bottom: 9, width: 3, borderRadius: RADIUS.pill },
  lead: { width: ICON.bar, alignItems: "center" },
  label: { flex: 1, minWidth: 0 },
  swatch: { width: 10, height: 10, borderRadius: RADIUS.cell },
  // Beside Studium's row, not in it: a button inside a button is out of VoiceOver's reach.
  fold: { width: FOLD, alignItems: "center", justifyContent: "center" },
  line: { height: StyleSheet.hairlineWidth, marginVertical: SPACE.s, marginHorizontal: SPACE.m },
  foot: { paddingTop: SPACE.s },
});
