import { weekGrid, withShortCodes, type GridItem, type IsoDate } from "@studium-autopilot/core";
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
  TAP,
  textLine,
  Txt,
  useTheme,
  WeekGridView,
} from "../../ui";
import { useMissingGroups } from "../dates/useMissingGroups";
import { moduleShort, weekModuleName } from "../model/modules";
import { useNow } from "../model/useNow";
import { QuietWeek } from "./QuietWeek";
import { weekFill } from "./weekFill";

/**
 * The hours grow, all alike, until every box names its module (`crowdedScale`; the Thursday box of three sessions in two hours
 * showed codes only, 12.11.). Philip's open question: `false` keeps the hours at `hourHeight`, and a box that can't hold its
 * name shows its first words.
 */
const GROW_CROWDED_HOURS = true;

/** The title line's height until it is measured. */
const HEAD = 34;

/** From this width on an iPad's title line has room for the legend and the button for a missing group beside ‹ ›. */
const ONE_LINE = 780;

export interface WeekCardProps {
  monday: IsoDate;
  label: string;
  /** ‹ › at the end of the title line. */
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
 * The week under one line of title and one of days, every box naming its module (no legend of the modules, Philip 16.11.); a tap
 * on a box opens the session sheet. Which exercise group is the student's, Alma and ILIAS say (`courseGroups`). Only for a course
 * neither names one for, its classes would be missing here, and "Gruppe wählen" opens the picker, or with several such courses
 * their buttons right under it (`useMissingGroups`). It shares a line with what filled, outlined and dashed boxes mean
 * (`StyleLegend`): the title's on a wide card, else one under the hours, so neither costs the hours a line of their own. On an
 * iPhone (`compact`) the boxes carry the module's short name and room instead of its code, as Obsidian's week does.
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
  const { timetable, study } = useSnapshotSelector((s) => ({ timetable: s.timetable, study: s.study }), shallowEqual);
  const { today, now } = useNow();
  const grid = useMemo(
    () => {
      const g = withShortCodes(weekGrid(timetable, study.calendar, monday, now), study.catalog);
      const one = g.items.find((i) => i.lanes === 1 && i.column === 1) ?? g.items[0];
      if (!one) return g;
      const off = [0, 1, 2].map((lane) => ({ ...one, seriesId: one.seriesId + lane, moduleCode: undefined, title: ["Internationales Management", "Unternehmensbesteuerung", "Wirtschaftsinformatik"][lane]!, lane, lanes: 3, blockEnd: one.blockStart + 60, endMinute: one.blockStart + 60, status: "cancelled" as const, cancelReason: "cancelled" as const, exception: true }));
      return { ...g, items: [...g.items.filter((i) => i !== one), ...off] };
    },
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
  const asked = useMissingGroups(today);
  const missing = grid.empty ? [] : asked;
  const [missingOpen, setMissingOpen] = useState(false);
  const [headHeight, setHeadHeight] = useState(HEAD);
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const boxStyles = useMemo(() => styleLegend(grid.items), [grid.items]);
  const oneLine = !compact && gridWidth !== undefined && gridWidth >= ONE_LINE;
  // The hours fill the card where each keeps its usual height at least, else the page scrolls (`weekFill`).
  const room = weekFill({
    cardHeight,
    hours: (grid.endMinute - grid.startMinute) / 60,
    hourHeight,
    head: headHeight,
    foot: !oneLine,
  });
  const nameOf = (item: GridItem) => (item.moduleCode ? moduleShort(study.catalog, item.moduleCode) : item.title);
  // A course as the week's boxes name its module: "Jahresabschluss Tutorium" on an iPhone, "B180 Jahresabschluss Tutorium"
  // on an iPad.
  const courseName = (course: (typeof missing)[number]) =>
    `${weekModuleName(study.catalog, course.moduleCode, !compact)} ${COURSE_KIND_LABEL[course.kind]}`;
  // The last course left is the button's own: listed under it as well, it stood there twice.
  const choices =
    missingOpen && missing.length > 1 ? (
      <View style={styles.missing}>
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
  const missingWords = missing.length > 1 ? `Gruppe wählen (${missing.length})` : "Gruppe wählen";
  const missingChip = missing.length ? (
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
      style={[styles.missingChip, { marginVertical: (textLine("meta", fontScale) - TAP) / 2 }]}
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
  const about = grid.empty ? null : (
    <>
      <View style={oneLine ? styles.grow : styles.title}>
        <StyleLegend entries={boxStyles} />
      </View>
      {missingChip}
    </>
  );
  return (
    <Card
      style={[cardHeight !== undefined && !grid.empty ? { minHeight: cardHeight } : null, fill ? styles.fill : null]}
    >
      <View style={styles.block} onLayout={(event) => setHeadHeight(event.nativeEvent.layout.height)}>
        <View style={styles.line}>
          <Txt variant="metric" style={styles.title}>
            {label}
          </Txt>
          {oneLine && about ? about : <View style={styles.grow} />}
          {accessory}
        </View>
        {oneLine ? choices : null}
      </View>
      {grid.empty ? (
        <QuietWeek key={monday} monday={monday} empty={grid.empty} today={today} onShowWeek={onShowWeek} />
      ) : (
        <>
          <WeekGridView
            grid={grid}
            today={today}
            minute={now.minute}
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
          {oneLine ? null : (
            <View style={styles.block}>
              <View style={[styles.line, styles.foot]}>{about}</View>
              {choices}
            </View>
          )}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  block: { gap: SPACE.s },
  line: { flexDirection: "row", alignItems: "center", columnGap: SPACE.l },
  title: { flexShrink: 1 },
  // A phone's button for a missing group goes under the legend where one line can't hold both.
  foot: { flexWrap: "wrap", rowGap: SPACE.xs },
  grow: { flex: 1, minWidth: 0 },
  missing: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s },
  // 44 pt high for a finger, its margins taking back what its text doesn't need, so the card grows by no more than a line.
  missingChip: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, marginLeft: "auto", minHeight: TAP },
});
