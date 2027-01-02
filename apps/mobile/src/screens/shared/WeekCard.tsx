import {
  planWeek,
  semesterOfDate,
  weekGrid,
  withShortCodes,
  type GridItem,
  type IsoDate,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import {
  Button,
  Card,
  COURSE_KIND_LABEL,
  Icon,
  ICON,
  SPACE,
  styleLegend,
  StyleLegend,
  textScale,
  Txt,
  useLayout,
  useTheme,
  WeekGridView,
} from "../../ui";
import { missingGroups } from "../dates/groups";
import { moduleShort, weekModuleName } from "../model/modules";
import { planElsewhere } from "../model/planElsewhere";
import { useNow } from "../model/useNow";
import { ElsewhereNote } from "./ElsewhereNote";
import { QuietWeek } from "./QuietWeek";
import { MISSING_LINE, weekFill } from "./weekFill";
import { groupsInHead } from "./weekHead";

/**
 * The hours grow, all alike, until every box names its module (`crowdedScale`; the Thursday box of three sessions in two hours
 * showed codes only, 12.11.). Philip's open question: `false` keeps the hours at `hourHeight`, and a box that can't hold its
 * name shows its first words.
 */
const GROW_CROWDED_HOURS = true;

export interface WeekCardProps {
  monday: IsoDate;
  label: string;
  accessory?: ReactNode;
  hourHeight: number;
  /** Height of the whole card (Heute in iPad landscape: the card reaches the bottom of the screen); a week without sessions is as
   * tall as what it says (`QuietWeek`). */
  cardHeight?: number;
  /** The card grows to its column's height, the grid staying at its own (Heute's row in iPad landscape with the lists opened). */
  fill?: boolean;
  /** Shows another week (a week without sessions leads to the next one with). */
  onShowWeek?: (monday: IsoDate) => void;
  compact?: boolean;
  /** The grid's width as the page lays it out, so the sessions show from the first frame (`WeekGridView`'s `initialWidth`). */
  gridWidth?: number;
}

/**
 * The week grid in its card, every box naming its module (no legend of the modules, Philip 16.11.); a tap on a box opens the
 * session sheet. Above the grid, while there are any, this semester's courses whose exercise or tutorial group isn't known yet,
 * each opening the group picker: the grid shows every parallel group of those until one is chosen. On an iPhone (`compact`) that
 * is a button in the card's header, "Übungsgruppe wählen (5)" (on a line of its own where the header has no room,
 * `groupsInHead`), which opens the courses right under it (under the grid they opened off the screen, UI review 22.12.), and the
 * boxes carry the module's short name and room instead of its code, as Obsidian's week does. What filled, outlined and dashed
 * boxes mean (`StyleLegend`) stands in the card's head on an iPad, where it takes no room, and over the grid on a phone.
 */
export function WeekCard({
  monday,
  label,
  accessory,
  hourHeight,
  cardHeight,
  fill,
  compact,
  gridWidth,
  onShowWeek,
}: WeekCardProps) {
  const { timetable, study, courseGroups } = useSnapshotSelector(
    (s) => ({ timetable: s.timetable, study: s.study, courseGroups: s.courseGroups }),
    shallowEqual,
  );
  const { today, now } = useNow();
  const grid = useMemo(
    () => withShortCodes(weekGrid(timetable, study.calendar, monday, now), study.catalog),
    [timetable, study.calendar, study.catalog, monday, now],
  );
  const usual = useMemo(() => {
    const map = new Map<string, NonNullable<(typeof timetable.sessions)[number]["usual"]>>();
    for (const session of timetable.sessions)
      if (session.usual && session.date >= monday) map.set(`${session.seriesId}|${session.date}`, session.usual);
    return map;
  }, [timetable, monday]);
  // In a week without sessions the groups don't matter: its card leads to the next week with sessions, where they do (buttons
  // "Übungsgruppe fehlt" stood over "Vorlesungsfrei", re-review 18.11.).
  const missing = useMemo(
    () => (grid.empty ? [] : missingGroups(courseGroups, semesterOfDate(today))),
    [grid, courseGroups, today],
  );
  const [missingOpen, setMissingOpen] = useState(false);
  const [missingHeight, setMissingHeight] = useState(MISSING_LINE);
  const elsewhere = useMemo(() => {
    const { timetable: portal, partner } = planElsewhere(study.catalog);
    return (portal ?? partner) !== undefined;
  }, [study.catalog]);
  const [noteHeight, setNoteHeight] = useState(0);
  const { colors } = useTheme();
  const boxStyles = useMemo(() => styleLegend(grid.items), [grid.items]);
  // The hours fill the card where each keeps its usual height at least, else the page scrolls (`weekFill`).
  const room = weekFill({
    cardHeight,
    hours: (grid.endMinute - grid.startMinute) / 60,
    hourHeight,
    missing: (missing.length > 0 ? missingHeight : 0) + noteHeight,
  });
  const nameOf = (item: GridItem) => (item.moduleCode ? moduleShort(study.catalog, item.moduleCode) : item.title);
  // A course as the week's boxes name its module: "Jahresabschluss Tutorium" on an iPhone, "B180 Jahresabschluss Tutorium"
  // on an iPad.
  const courseName = (course: (typeof missing)[number]) =>
    `${weekModuleName(study.catalog, course.moduleCode, !compact)} ${COURSE_KIND_LABEL[course.kind]}`;
  // Above the grid; on an iPhone once opened from the header.
  const missingView =
    missing.length && (!compact || missingOpen) ? (
      <View style={styles.missing} onLayout={(e) => setMissingHeight(e.nativeEvent.layout.height)}>
        {compact ? null : (
          <Txt variant="label" tone="muted">
            Übungsgruppe fehlt
          </Txt>
        )}
        {missing.map((course) => (
          <Button
            key={course.key}
            label={courseName(course)}
            small
            onPress={() => router.push({ pathname: "/gruppe", params: { kurs: course.key } })}
          />
        ))}
      </View>
    ) : null;
  // Its name starts with the words shown, so Voice Control finds it by what it reads; a lone course follows them.
  const missingWords = missing.length > 1 ? `Übungsgruppe wählen (${missing.length})` : "Übungsgruppe wählen";
  const missingChip =
    compact && missing.length ? (
      <Pressable
        onPress={() =>
          missing.length === 1 && missing[0]
            ? router.push({ pathname: "/gruppe", params: { kurs: missing[0].key } })
            : setMissingOpen(!missingOpen)
        }
        accessibilityRole="button"
        accessibilityLabel={
          missing.length === 1 && missing[0] ? `${missingWords}: ${courseName(missing[0])}` : missingWords
        }
        accessibilityState={missing.length > 1 ? { expanded: missingOpen } : undefined}
        hitSlop={8}
        style={styles.missingChip}
      >
        <Txt variant="meta" tone="accentText" weight="semibold" numberOfLines={1}>
          {missingWords}
        </Txt>
        <Icon
          name={missing.length === 1 ? "chevron.right" : missingOpen ? "chevron.up" : "chevron.down"}
          size={ICON.inline}
          color={colors.accentText}
          weight="semibold"
        />
      </Pressable>
    ) : null;
  const { width, margin, pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  const chipInHead = groupsInHead({
    label,
    words: missingWords,
    away: monday !== planWeek(today).monday,
    room: width - 2 * margin - 2 * pad,
    scale: (variant) => textScale(variant, fontScale),
  });
  const switches =
    missingChip && chipInHead ? (
      <>
        {missingChip}
        {accessory}
      </>
    ) : (
      accessory
    );
  // An iPad's head has room beside the label: the legend follows it, as the semester strip's does above.
  const head = compact ? null : (
    <View style={styles.head}>
      <Txt variant="caps" tone="muted">
        {label}
      </Txt>
      <View style={styles.grow}>{grid.empty ? null : <StyleLegend entries={boxStyles} />}</View>
      {switches}
    </View>
  );
  return (
    <Card
      label={compact ? label : undefined}
      accessory={compact ? switches : undefined}
      style={[cardHeight !== undefined && !grid.empty ? { minHeight: cardHeight } : null, fill ? styles.fill : null]}
    >
      {head}
      {chipInHead ? null : missingChip}
      {missingView}
      {grid.empty ? (
        <QuietWeek key={monday} monday={monday} empty={grid.empty} today={today} onShowWeek={onShowWeek} />
      ) : (
        <>
          {compact ? <StyleLegend entries={boxStyles} /> : null}
          <WeekGridView
            grid={grid}
            today={today}
            nameOf={nameOf}
            hourHeight={hourHeight}
            fillHeight={room}
            compact={compact}
            names={compact}
            growCrowded={GROW_CROWDED_HOURS}
            // On an iPhone rooms don't grow the hours: on one scale they would grow all nine for one room.
            roomGrowth={compact ? 1 : undefined}
            initialWidth={gridWidth}
            usualOf={(item) => usual.get(`${item.seriesId}|${item.date}`) ?? null}
            // A course that begins later opens its first session.
            // With its start: a series can meet twice a day (`sessionOn`).
            onPressItem={(item) => {
              const date = item.placeholder ? item.startsOn : item.date;
              if (date)
                router.push({
                  pathname: "/sitzung",
                  params: { series: item.seriesId, date, start: String(item.startMinute) },
                });
            }}
            // The sheet lists every session of a shared box, a course that begins later with its start (`SessionSheet`).
            onPressGroup={(items) => {
              const real = items.find((i) => !i.placeholder);
              if (real)
                router.push({
                  pathname: "/sitzung",
                  params: {
                    series: items.map((i) => i.seriesId).join(","),
                    date: real.date,
                    start: String(real.startMinute),
                  },
                });
            }}
          />
        </>
      )}
      {elsewhere ? (
        <View style={styles.note} onLayout={(e) => setNoteHeight(e.nativeEvent.layout.height)}>
          <ElsewhereNote place="week" />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  // As `Card`'s own label line, with the legend between the label and the switches.
  head: { flexDirection: "row", alignItems: "center", minHeight: 20, gap: SPACE.l },
  grow: { flex: 1, minWidth: 0 },
  fill: { flexGrow: 1 },
  note: { paddingTop: SPACE.s },
  missing: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s },
  // The whole line is the button, 44 pt high, without making the card taller than its text.
  missingChip: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
});
