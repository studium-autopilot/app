import { semesterOfDate, type Registration } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSnapshot } from "../../state/store";
import { EmptyState } from "../../ui/EmptyState";
import { joinParts, keepParts } from "../../ui/format";
import { DenseRow } from "../../ui/DenseRow";
import { RowGroup } from "../../ui/RowGroup";
import { Screen, Section } from "../../ui/Screen";
import { SPACE } from "../../ui/theme";
import { axisBar, timeAxis, type TimeAxis } from "../../ui/timeline";
import { useLayout } from "../../ui/useLayout";
import { TimelineHead, WindowBar, WindowLegend, type WindowState } from "../../ui/WindowTimeline";
import { eventHref, eventTitle } from "../model/events";
import { useNow } from "../model/useNow";
import { useRefresh } from "../model/useRefresh";
import { VpnNotice } from "../shared/VpnNotice";
import { semesterRegistrations } from "./datesModel";
import { myGroupLabels } from "./groups";
import { axisWindows, closesSoon, mixesKinds, registrationGroups, windowStates, windowWhen } from "./registrationList";

/**
 * A window the student is in (ticked off, or Alma's window of a course whose ILIAS group they are in) is theirs already: green,
 * and never amber however soon it closes.
 */
function stateOf(r: Registration): WindowState {
  if (r.phase === "closed") return "closed";
  if (r.registered) return "registered";
  return r.phase === "open" ? "open" : "upcoming";
}

/** The bars' share of a wide list: what and when keep the left. */
const BAR_SHARE = 0.45;
const BAR_MAX = 640;
/** Narrower lists put the bar under the row's text. */
const WIDE_ROWS = 560;

const PHASE_WORD: Readonly<Record<Registration["phase"], string>> = { open: "offen", upcoming: "demnächst", closed: "vorbei" };

/**
 * Anmeldungen: registration windows that are open or coming, then the semester's closed ones (title dimmed, as Obsidian
 * greyed them), by phase ("offen", "demnächst", "vorbei"), each as "Für dein Studium · …" and "Freiwillig · …" (offers outside
 * the regulations); a window the student is in comes last in its group (`registrationGroups`), and the sign-up of an ILIAS
 * group they are in isn't one (`semesterRegistrations`: ILIAS shows it to its members only). Every row draws its window on
 * one time axis with today's line (Obsidian's table said when in words only): how long is left of an open window, what opens
 * next, what overlaps; the meta line ends with where to register (Obsidian's "Wo"). One row on every device (review o2: pills on
 * the iPad, words on the iPhone): the title in full, the states as coloured words in the meta line, and the bar on the right of a
 * wide list or thin under the row's text on a phone; the axis heads each group.
 */
export function RegistrationsScreen() {
  const { study, timetable } = useSnapshot();
  const { today } = useNow();
  const refresh = useRefresh();
  const list = useMemo(() => semesterRegistrations(study, today), [study, today]);
  const myGroups = useMemo(() => myGroupLabels(timetable.series, semesterOfDate(today)), [timetable.series, today]);
  const axis = useMemo(() => timeAxis(axisWindows(list, today), today), [list, today]);
  const { width, margin, largeText } = useLayout();
  const column = width - 2 * margin;
  // At an accessibility text size the title keeps the row's width and the bar goes under it, as on a phone.
  const barWidth = column >= WIDE_ROWS && !largeText ? Math.round(Math.min(BAR_MAX, column * BAR_SHARE)) : null;
  const compact = barWidth === null;
  const row = (r: Registration, mixed: boolean) => {
    const title = eventTitle(r.event);
    const states = windowStates(r, { mixed, group: r.event.moduleCode ? myGroups.get(r.event.moduleCode) : undefined });
    const when = windowWhen(r, today);
    // A window that closes within a week says so in amber, as a state: the meta line has one colour.
    const soon = closesSoon(r, today) && when !== null;
    // Where to register last, as Obsidian's "Wo" column: "Alma", "ILIAS-Kurs B110", "Online-Formular".
    const meta = joinParts(soon ? null : when, r.event.moduleCode, r.place);
    // A window that closed before the axis begins has no bar on it; its row says when it closed.
    const bar = r.closes !== undefined && r.closes < axis.start ? null : <WindowBar axis={axis} bar={axisBar(axis, r)} state={stateOf(r)} slim={compact} />;
    return (
      <DenseRow
        key={r.event.id}
        title={title}
        titleLines={0}
        states={soon ? [...states, { label: keepParts(when), tone: "warn" }] : states}
        meta={meta}
        metaLines={0}
        below={compact && bar ? <View style={styles.bar}>{bar}</View> : undefined}
        trailing={compact ? undefined : <View style={{ width: barWidth }}>{bar}</View>}
        dimmed={r.phase === "closed"}
        onPress={() => router.push(eventHref(r.event.id))}
      />
    );
  };
  const groups = registrationGroups(list);
  // One legend line under the first group's label names the bars' styles the page draws.
  const legend = <WindowLegend states={new Set(list.map(stateOf))} />;
  // Phases a section apart; the two halves of a phase as cards of one topic.
  const phases = (["open", "upcoming", "closed"] as const).map((phase) => {
    const inPhase = groups.filter((group) => group.phase === phase);
    return inPhase.length ? (
      <Section key={phase}>
        {inPhase.map((group) => (
          <RowGroup key={String(group.optional)} label={joinParts(group.optional ? "Freiwillig" : "Für dein Studium", PHASE_WORD[phase])}>
            <AxisRow key="axis" axis={axis} width={barWidth} legend={group === groups[0] ? legend : undefined} />
            {group.items.map((r) => row(r, mixesKinds(group.items)))}
          </RowGroup>
        ))}
      </Section>
    ) : null;
  });
  return (
    <Screen {...refresh} head={{ title: "Anmeldungen" }}>
      {/* As on Termine: while ILIAS or Alma are closed to this network, it says why the page shows their last state. */}
      <VpnNotice />
      {list.length ? null : <EmptyState text="Gerade keine Anmeldungen offen oder angekündigt." />}
      {phases}
    </Screen>
  );
}

/**
 * The axis over a group's bars, aligned with them: on the right at the bars' width, the legend beside it on the left; or across
 * the row on a phone, the legend above it.
 */
function AxisRow({ axis, width, legend }: { axis: TimeAxis; width: number | null; legend?: ReactNode }) {
  const { pad } = useLayout();
  if (width !== null)
    return (
      <View style={[styles.axis, styles.axisWide, { paddingHorizontal: pad }]}>
        <View style={styles.axisLegend}>{legend}</View>
        <View style={{ width }}>
          <TimelineHead axis={axis} />
        </View>
      </View>
    );
  return (
    <View style={[styles.axis, { paddingHorizontal: pad }]}>
      {legend ? <View style={styles.legendLine}>{legend}</View> : null}
      <TimelineHead axis={axis} />
    </View>
  );
}

const styles = StyleSheet.create({
  axis: { paddingTop: SPACE.s, paddingBottom: SPACE.xs },
  axisWide: { flexDirection: "row", alignItems: "flex-end" },
  axisLegend: { flex: 1, paddingRight: SPACE.l },
  legendLine: { paddingBottom: SPACE.s },
  bar: { marginTop: 4 },
});
