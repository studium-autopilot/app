/** Landscape two-column layout and central-data notice line for Heute. */
import type { ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { mondayOf, type DashboardTiles, type IsoDate, type SemesterWeeks } from "@studium-autopilot/core";
import type { ConnectionsSnapshot } from "../../state/connections";
import { hourAtSize, SPACE } from "../../ui";
import { LearningToday } from "../learning/LearningToday";
import { WeekCard } from "../shared/WeekCard";
import { SemesterStripCard } from "./SemesterStripCard";
import { TodayAgenda } from "./TodayAgenda";
import { TodayTiles } from "./TodayTiles";
import { WEEK_FLEX } from "./todayLayout";

export interface TodayLandscapeProps {
  tiles: DashboardTiles;
  wideTiles: readonly number[];
  semester: SemesterWeeks;
  today: IsoDate;
  monday: IsoDate;
  weekLabel: string;
  weekRange: ReactNode;
  boxText: number;
  weekCardHeight: number | null;
  fullWeek: number | null;
  leadHeight: number | null;
  gridWidth: number;
  examCard: ReactNode;
  above: boolean;
  replaced: boolean;
  shownEmpty: boolean;
  level: boolean;
  listOpen: boolean;
  footer: ReactNode;
  foot: { cardEnd: number; stripEnd: number };
  onMeasureMain: (e: LayoutChangeEvent) => void;
  onLeadHeight: (h: number) => void;
  onAboveHeight: (h: number) => void;
  onStripHeight: (h: number) => void;
  onExpanded: (open: boolean) => void;
  onShowWeek: (shown: IsoDate) => void;
}

export function TodayLandscape(p: TodayLandscapeProps) {
  return (
    <>
      <TodayTiles tiles={p.tiles} today={p.today} columns={p.wideTiles.length} weights={p.wideTiles} semester={false} />
      <SemesterStripCard
        weeks={p.semester}
        position={p.tiles.week}
        studySemester={p.tiles.studySemester}
        today={p.today}
      />
      <View style={styles.main} onLayout={p.onMeasureMain}>
        <View
          style={[
            styles.week,
            p.examCard || p.shownEmpty ? styles.season : null,
            p.fullWeek !== null ? { minHeight: p.fullWeek } : null,
            p.level ? styles.level : null,
          ]}
        >
          <View
            style={[p.above ? styles.season : null, p.level ? styles.grow : null]}
            onLayout={(e) => p.onLeadHeight(e.nativeEvent.layout.height)}
          >
            {p.above ? <View onLayout={(e) => p.onAboveHeight(e.nativeEvent.layout.height)}>{p.examCard}</View> : null}
            {p.replaced ? (
              p.examCard
            ) : (
              <WeekCard
                monday={p.monday}
                label={p.weekLabel}
                accessory={p.weekRange}
                hourHeight={hourAtSize(44, p.boxText)}
                cardHeight={p.weekCardHeight ?? undefined}
                fill={p.level}
                gridWidth={p.gridWidth}
                onShowWeek={p.onShowWeek}
              />
            )}
          </View>
          {p.replaced || p.shownEmpty ? (
            <LearningToday
              dated={!p.replaced && p.monday !== mondayOf(p.today)}
              room={p.fullWeek !== null && p.leadHeight !== null ? p.fullWeek - p.leadHeight - SPACE.m : undefined}
            />
          ) : null}
        </View>
        <View style={styles.side}>
          <TodayAgenda today={p.today} panel endInset={p.foot.cardEnd} onExpanded={p.onExpanded} />
          {p.footer ? (
            <View
              style={p.listOpen ? styles.stripAfter : [styles.strip, { bottom: p.foot.stripEnd }]}
              onLayout={(e) => p.onStripHeight(e.nativeEvent.layout.height)}
            >
              {p.footer}
            </View>
          ) : null}
        </View>
      </View>
    </>
  );
}

export function centralLine(central: ConnectionsSnapshot["central"]): string | null {
  if (central.notice) return central.notice;
  return central.state === "paused" ? "Zentrale Termine sind gerade angehalten. Du siehst den letzten Stand." : null;
}

const styles = StyleSheet.create({
  // 12 pt, not the other pages' 24: Heute fits an iPad landscape screen without scrolling (Philip, 13.12.).
  main: { flexDirection: "row", alignItems: "stretch", gap: SPACE.m },
  // The week keeps its own height when the opened lists make the row taller, unless its card grows with them (`level`).
  week: { flex: WEEK_FLEX, minWidth: 0, alignSelf: "flex-start" },
  level: { alignSelf: "stretch" },
  grow: { flexGrow: 1 },
  season: { gap: SPACE.m },
  side: { flex: 1, minWidth: 0 },
  strip: { position: "absolute", left: 0, right: 0 },
  stripAfter: { marginTop: SPACE.m },
});

export const WIDE_TILE_WEIGHTS = [1.6, 1, 1, 1, 1] as const;
/** The same row for a programme the app doesn't have yet: the deadline and the cards (`TodayTiles`). */
export const OTHER_TILE_WEIGHTS = [1.6, 1] as const;
/** Below this the week would be too cramped to reach the bottom of the screen; the page scrolls instead. */
export const MIN_WEEK_CARD = 460;

/**
 * Heute: what matters today at one glance, as Obsidian's dashboard. The page draws its head itself right under the status bar
 * (the native bar left an empty band of ~55 pt above a large title), as Obsidian's: the greeting by the time of day with the
 * first name on the left in the display serif, the date on the right, on an iPhone the study semester under it (`TodayGreeting`).
 * iPad landscape (IMG_1634; Philip, 11.11.: "I like the Dashboard design way better with the timetable and Fristen etc next to
 * each other"): the tiles in one row, the semester strip, then the week reaching the bottom of the screen with the lists beside
 * it, one screen in the common case; the lists never scroll on their own but show what fits and name the rest. iPad portrait
 * (13", 1000 pt and wider): the same top, the week across the full width, the lists under it; a smaller iPad six tiles three a
 * row and no strip. iPhone (Philip, 23.12.: "Top: the running or next class with time and room, then one line for changes … ECTS,
 * grade and semester strip move down"): "Als Nächstes" with the day as a list (`TodayNext`), the changes, the deadline, exam and
 * Lernen tiles, the week with names and rooms in columns as wide as Obsidian's, the lists, and at the end ECTS, Gesamtnote and
 * the strip (`TodayPhone`). A phone on its side keeps the wide layout with "Als Nächstes" and the changes above it. The lists
 * everywhere in rows of about 48 pt. The week has ‹ › to the weeks before and after: it is the app's timetable (the Stundenplan
 * page went on 11.11.). In the exam season (feature 25: from the end of lectures, the plan week empty, an exam within six weeks)
 * the exams to write take the week's place, as a strip of days with a countdown and a row each with how ready the student is, and
 * Lernplan › Heute comes under them; ‹ › still reach the weeks. Before lectures end, once an exam is near (`examTime`), the same
 * card stands above the week, whose sessions still take place (P001: the winter's first exams come a week before lectures end);
 * on a narrow layout in its compact form, so the week's morning stays on the first screen.
 */
