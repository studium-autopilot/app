/** Landscape two-column layout and central-data notice line for Heute. */
import type { ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { mondayOf, type IsoDate } from "@studium-autopilot/core";
import type { ConnectionsSnapshot } from "../../state/connections";
import { hourAtSize, SPACE } from "../../ui";
import { LearningToday } from "../learning/LearningToday";
import { WeekCard } from "../shared/WeekCard";
import { TodayAgenda } from "./TodayAgenda";
import { WEEK_FLEX } from "./todayLayout";

export interface TodayLandscapeProps {
  /** The picture with the greeting, and the page's notices under it. */
  lead: ReactNode;
  today: IsoDate;
  monday: IsoDate;
  weekLabel: string;
  weekRange: ReactNode;
  boxText: number;
  weekCardHeight: number | null;
  /** The height left for the week's block under the lead; null where it would be cramped and the page scrolls. */
  fullWeek: number | null;
  /** The height of the block's first card. */
  weekTop: number | null;
  gridWidth: number;
  examCard: ReactNode;
  above: boolean;
  replaced: boolean;
  shownEmpty: boolean;
  level: boolean;
  listOpen: boolean;
  footer: ReactNode;
  foot: { cardEnd: number; stripEnd: number };
  onMeasure: (e: LayoutChangeEvent) => void;
  onLeadHeight: (h: number) => void;
  onWeekTop: (h: number) => void;
  onAboveHeight: (h: number) => void;
  onStripHeight: (h: number) => void;
  onExpanded: (open: boolean) => void;
  onShowWeek: (shown: IsoDate) => void;
}

export function TodayLandscape(p: TodayLandscapeProps) {
  return (
    <View style={styles.page} onLayout={p.onMeasure}>
      <View style={[styles.main, p.level ? styles.level : null]}>
        <View style={styles.gap} onLayout={(e) => p.onLeadHeight(e.nativeEvent.layout.height)}>
          {p.lead}
        </View>
        <View
          style={[
            p.examCard || p.shownEmpty ? styles.gap : null,
            p.fullWeek !== null ? { minHeight: p.fullWeek } : null,
            p.level ? styles.grow : null,
          ]}
        >
          <View
            style={[p.above ? styles.gap : null, p.level ? styles.grow : null]}
            onLayout={(e) => p.onWeekTop(e.nativeEvent.layout.height)}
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
              room={p.fullWeek !== null && p.weekTop !== null ? p.fullWeek - p.weekTop - SPACE.m : undefined}
            />
          ) : null}
        </View>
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
  );
}

export function centralLine(central: ConnectionsSnapshot["central"]): string | null {
  if (central.notice) return central.notice;
  return central.state === "paused" ? "Zentrale Termine sind gerade angehalten. Du siehst den letzten Stand." : null;
}

const styles = StyleSheet.create({
  // 12 pt, not the other pages' 24: Heute fits an iPad landscape screen without scrolling (Philip, 13.12.).
  page: { flexDirection: "row", alignItems: "stretch", gap: SPACE.m },
  // The picture over the week, both as wide. The week keeps its own height when the opened lists make the row taller, unless its
  // card grows with them (`level`).
  main: { flex: WEEK_FLEX, minWidth: 0, alignSelf: "flex-start", gap: SPACE.m },
  level: { alignSelf: "stretch" },
  grow: { flexGrow: 1 },
  gap: { gap: SPACE.m },
  side: { flex: 1, minWidth: 0 },
  strip: { position: "absolute", left: 0, right: 0 },
  stripAfter: { marginTop: SPACE.m },
});

/** Below this the week would be too cramped to reach the bottom of the screen; the page scrolls instead. */
export const MIN_WEEK_CARD = 460;

/**
 * Heute: what matters today at one glance. The page opens with one picture of Tübingen (`PanoramaCard`, January 2027: four
 * pictures with a sky each didn't belong together and pushed the week off a phone's first screen): the greeting in its sky, the
 * semester as its river, Lernen, ECTS and the Gesamtnote as places in it with their numbers in one row below, and the next dates.
 * Under it the notices that need the student, then the week, then the lists. iPad landscape (IMG_1634; Philip, 11.11.:
 * "I like the Dashboard design way better with the timetable and Fristen etc next to each other"): the picture over the week,
 * which reaches the bottom of the screen, and the lists beside both at the page's full height, one screen in the common case;
 * the lists never scroll on their own but show what fits and name the rest, so the picture leaves the next dates to them.
 * The lists everywhere in rows of about 48 pt. The week has ‹ › to the weeks before and after: it is the app's timetable (the Stundenplan page went on 11.11.).
 * In the exam season (feature 25: from the end of lectures, the plan week empty, an exam within six weeks) the exams to write
 * take the week's place, as a strip of days with a countdown and a row each with how ready the student is, and Lernplan › Heute
 * comes under them; ‹ › still reach the weeks. Before lectures end, once an exam is near (`examTime`), the same card stands
 * above the week, whose sessions still take place (P001: the winter's first exams come a week before lectures end); on a narrow
 * layout in its compact form, so the week's morning stays on the first screen.
 */
