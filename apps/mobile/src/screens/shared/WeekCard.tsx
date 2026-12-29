import { semesterOfDate, weekGrid, withShortCodes, type GridItem, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import {
  Button,
  Card,
  COURSE_KIND_LABEL,
  hourAxis,
  Icon,
  ICON,
  RADIUS,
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
import { useNow } from "../model/useNow";
import { QuietWeek } from "./QuietWeek";
import { ColumnMarks, ColumnTints } from "../today/houses/DayColumns";
import { WeekHead } from "../today/houses/WeekHead";
import { useSky } from "../today/scene/useSky";
import { weekFill } from "./weekFill";

/**
 * The hours grow, all alike, until every box names its module (`crowdedScale`; the Thursday box of three sessions in two hours
 * showed codes only, 12.11.). Philip's open question: `false` keeps the hours at `hourHeight`, and a box that can't hold its
 * name shows its first words.
 */
const GROW_CROWDED_HOURS = true;

/** The head's height until it is measured: an iPad's with a line of missing groups. */
const HEAD = 146;

export interface WeekCardProps {
  monday: IsoDate;
  label: string;
  /** ‹ › in the ink of the head's sky. */
  switches: (ink: string) => ReactNode;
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
 * The week grid under its street of houses (`WeekHead`), every box naming its module (no legend of the modules, Philip 16.11.);
 * a tap on a box opens the session sheet. In the head, while there are any, this semester's courses whose exercise or tutorial
 * group isn't known yet, each opening the group picker: the grid shows every parallel group of those until one is chosen. On an
 * iPhone (`compact`) that is one button, "Übungsgruppe wählen (5)", which opens the courses right under it (under the grid they
 * opened off the screen, UI review 22.12.), and the boxes carry the module's short name and room instead of its code, as
 * Obsidian's week does. What filled, outlined and dashed boxes mean (`StyleLegend`) stands in the head on an iPad, where it takes
 * no room, and under the grid on a phone.
 */
export function WeekCard({
  monday,
  label,
  switches,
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
  const { today, now, ms } = useNow();
  const sky = useSky(ms);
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
  const [headHeight, setHeadHeight] = useState(HEAD);
  const { colors } = useTheme();
  const { pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  const { ink } = sky.light;
  const boxStyles = useMemo(() => styleLegend(grid.items), [grid.items]);
  // The hours fill the card where each keeps its usual height at least, else the page scrolls (`weekFill`).
  const room = weekFill({
    cardHeight,
    hours: (grid.endMinute - grid.startMinute) / 60,
    hourHeight,
    head: headHeight,
  });
  const nameOf = (item: GridItem) => (item.moduleCode ? moduleShort(study.catalog, item.moduleCode) : item.title);
  // A course as the week's boxes name its module: "Jahresabschluss Tutorium" on an iPhone, "B180 Jahresabschluss Tutorium"
  // on an iPad.
  const courseName = (course: (typeof missing)[number]) =>
    `${weekModuleName(study.catalog, course.moduleCode, !compact)} ${COURSE_KIND_LABEL[course.kind]}`;
  // On an iPhone once opened from the button over them.
  const missingView =
    missing.length && (!compact || missingOpen) ? (
      <View style={styles.missing}>
        {compact ? null : (
          <Txt variant="label" style={{ color: ink }}>
            Übungsgruppe fehlt
          </Txt>
        )}
        {missing.map((course) => (
          // On the card's own ground: a button reads on every sky.
          <View key={course.key} style={[styles.plate, { backgroundColor: colors.card }]}>
            <Button
              label={courseName(course)}
              small
              onPress={() => router.push({ pathname: "/gruppe", params: { kurs: course.key } })}
            />
          </View>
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
        <Txt variant="meta" weight="semibold" numberOfLines={1} style={{ color: ink }}>
          {missingWords}
        </Txt>
        <Icon
          name={missing.length === 1 ? "chevron.right" : missingOpen ? "chevron.up" : "chevron.down"}
          size={ICON.inline}
          color={ink}
          weight="semibold"
        />
      </Pressable>
    ) : null;
  const axis = hourAxis(grid.endMinute / 60 - 1, compact === true, textScale("small", fontScale)).width;
  const legend = grid.empty ? null : <StyleLegend entries={boxStyles} />;
  const place = { grid, today };
  return (
    <Card
      flush
      style={[cardHeight !== undefined && !grid.empty ? { minHeight: cardHeight } : null, fill ? styles.fill : null]}
    >
      <WeekHead
        title={label}
        grid={grid}
        today={today}
        sky={sky}
        axis={axis}
        firstWidth={(gridWidth ?? 0) + 2 * pad}
        switches={switches(ink)}
        beside={
          compact || !legend ? null : (
            <View style={[styles.plate, styles.legend, { backgroundColor: colors.card }]}>{legend}</View>
          )
        }
        onHeight={setHeadHeight}
      >
        {missingChip}
        {missingView}
      </WeekHead>
      <View
        style={[styles.body, { paddingHorizontal: pad, paddingBottom: pad }, grid.empty ? { paddingTop: pad } : null]}
      >
        {grid.empty ? (
          <QuietWeek key={monday} monday={monday} empty={grid.empty} today={today} onShowWeek={onShowWeek} />
        ) : (
          <>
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
              behind={(spot) => <ColumnTints {...place} place={spot} />}
              over={(spot) => <ColumnMarks {...place} place={spot} minute={now.minute} />}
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
            {compact ? legend : null}
          </>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  body: { paddingTop: SPACE.s, gap: SPACE.s },
  missing: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s },
  plate: { borderRadius: RADIUS.control },
  legend: { paddingHorizontal: SPACE.s, paddingVertical: SPACE.xs },
  // The whole line is the button, 44 pt high, without making the card taller than its text.
  missingChip: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, alignSelf: "flex-start" },
});
