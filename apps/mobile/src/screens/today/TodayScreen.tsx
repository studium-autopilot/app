import { addDays, changeGroups, dashboardTiles, daysBetween, examsInChosenSitting, isOtherProgramme, isoWeek, lectureFreeDays, mondayOf, planWeek, semesterWeeks, weekGrid, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ConnectionsSnapshot } from "../../state/connections";
import { useSnapshot } from "../../state/store";
import { dateRange } from "../../ui/format";
import { DenseRow } from "../../ui/DenseRow";
import { RowGroup } from "../../ui/RowGroup";
import { Screen, Section } from "../../ui/Screen";
import { textScale, Txt } from "../../ui/Text";
import { NAV_BUTTON } from "../../ui/layout";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { useScreenRest } from "../../ui/useScreenRest";
import { hourAtSize } from "../../ui/weekPlacement";
import { useNow } from "../model/useNow";
import { useRefresh } from "../model/useRefresh";
import { AssistantChangesLine } from "../learning/AssistantChangesLine";
import { LearningToday } from "../learning/LearningToday";
import { useNavBar } from "../shell/NavControls";
import { VpnNotice } from "../shared/VpnNotice";
import { WeekCard } from "../shared/WeekCard";
import { WeekSwitch } from "../shared/WeekSwitch";
import { AssistantReminder } from "./AssistantReminder";
import { examTime } from "./examTime";
import { ExamTimeCard } from "./ExamTimeCard";
import { SemesterStripCard } from "./SemesterStripCard";
import { StoreUpdateCard } from "./StoreUpdateCard";
import { TodayAgenda } from "./TodayAgenda";
import { TodayGlance } from "./TodayGlance";
import { TodayGreeting } from "./TodayGreeting";
import { TodayTiles } from "./TodayTiles";
import { noticeRows } from "./notices";
import { landscapeEnds, listsFoot, sideBySide, WEEK_FLEX, weekGridWidth } from "./todayLayout";
import { semesterForms } from "./todayHead";

/** The deadline tile carries a title, the others a number: it gets the larger share of the one tile row (five tiles: the
 * semester strip below says what the semester tile would). */
const WIDE_TILE_WEIGHTS = [1.6, 1, 1, 1, 1] as const;
/** The same row for a programme the app doesn't have yet: the deadline and the cards (`TodayTiles`). */
const OTHER_TILE_WEIGHTS = [1.6, 1] as const;
/** Below this the week would be too cramped to reach the bottom of the screen; the page scrolls instead. */
const MIN_WEEK_CARD = 460;

/**
 * Heute: what matters today at one glance, as Obsidian's dashboard. The page draws its head itself right under the status bar
 * (the native bar left an empty band of ~55 pt above a large title), as Obsidian's: the greeting by the time of day with the
 * first name on the left in the display serif, the date on the right, on an iPhone the study semester under it (`TodayGreeting`). iPad landscape (IMG_1634; Philip, 11.11.:
 * "I like the Dashboard design way better with the timetable and Fristen etc next to each other"): the tiles in one row, the
 * semester strip, then the week reaching the bottom of the screen with the lists beside it, one screen in the common case; the
 * lists never scroll on their own but show what fits and name the rest. iPad portrait (13", 1000 pt and wider): the same top,
 * the week across the full width, the lists under it; a smaller iPad six tiles three a row and no strip. iPhone, at the density of Obsidian's dashboard on the same phone (Philip, 11.11., both side by side): the deadline across the width, two tiles a row (exam and Lernen, ECTS and Gesamtnote), the
 * semester strip, the week with names and rooms in columns as wide as Obsidian's, then the lists. The lists everywhere in rows
 * of about 48 pt. The week has ‹ › to the weeks before and after: it is the app's timetable (the Stundenplan page went on 11.11.).
 * In the exam season (feature 25: from the end of lectures, the plan week empty, an exam within six weeks) the exams to write
 * take the week's place, as a strip of days with a countdown and a row each with how ready the student is, and Lernplan › Heute
 * comes under them; ‹ › still reach the weeks. Before lectures end, once an exam is near (`examTime`), the same card stands
 * above the week, whose sessions still take place (P001: the winter's first exams come a week before lectures end); on a narrow
 * layout in its compact form, so the week's morning stays on the first screen.
 */
export function TodayScreen() {
  const snapshot = useSnapshot();
  const pull = useRefresh();
  const { today, now } = useNow();
  const { width, wide, regular, margin, pad } = useLayout();
  // The week's hours grow with its boxes' text, so a box holds as many lines at every text size (`hourAtSize`).
  const boxText = textScale("small", useWindowDimensions().fontScale);
  const tiles = useMemo(() => dashboardTiles(snapshot.study, today), [snapshot.study, today]);
  const wideTiles = isOtherProgramme(snapshot.study.profile) ? OTHER_TILE_WEIGHTS : WIDE_TILE_WEIGHTS;
  const semester = useMemo(() => semesterWeeks(snapshot.study.calendar, tiles.week.semester.name), [snapshot.study.calendar, tiles.week.semester.name]);
  const week = planWeek(today);
  // Weeks away from the plan week, so the week shown moves on with the date.
  const [away, setAway] = useState(0);
  // The lists under the week hold their height across tabs; they let go once the extra lies below the screen.
  const release = useRef<((below: number) => void) | null>(null);
  const monday = addDays(week.monday, away * 7);
  // The exam season, from the plan week's emptiness: a day's "now" is enough, so it is worked out once a day.
  const planEmpty = useMemo(
    () => weekGrid(snapshot.timetable, snapshot.study.calendar, week.monday, { date: today, minute: 0 }).empty,
    [snapshot.timetable, snapshot.study.calendar, week.monday, today],
  );
  const season = useMemo(
    () => examTime(planEmpty, examsInChosenSitting(snapshot.study, today), today, lectureFreeDays(snapshot.study.calendar)(today)?.break !== undefined),
    [planEmpty, snapshot.study, today],
  );
  // Above a lecture week the card stays while ‹ › page the week under it (gone, it would move the arrows from under the finger);
  // in the week's place it belongs to the plan week.
  const exams = season && (season.aboveWeek || away === 0) ? season : null;
  const above = exams?.aboveWeek === true;
  const replaced = exams !== null && !above;
  // The week shown has no sessions (`QuietWeek`): beside the lists, Lernplan › Heute fills its column under it.
  const shownEmpty = useMemo(
    () => weekGrid(snapshot.timetable, snapshot.study.calendar, monday, { date: today, minute: 0 }).empty !== null,
    [snapshot.timetable, snapshot.study.calendar, monday, today],
  );
  const newCount = snapshot.documents.newFiles.length;
  const changes = useMemo(() => changeGroups(snapshot.timetableChanges), [snapshot.timetableChanges]);
  const iliasChanges = snapshot.documents.changes.length;
  const notice = centralLine(snapshot.connections.central);
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const bar = useNavBar();
  const landscape = sideBySide(width);
  const cardHeight = useScreenRest(landscape);
  // The week reaches the bottom margin, as wide as the sides'; the lists' card beside it ends above ≡, never under it.
  const ends = landscapeEnds({ width, margin, gap: SPACE.m, menuLeft: width - bar.right - NAV_BUTTON, clear: bar.clear, safeBottom: insets.bottom });
  // While the lists beside the week are closed they keep ≡'s room themselves, and the page is one screen without scrolling;
  // opened, they run down the page and its end keeps the room again.
  const [listOpen, setListOpen] = useState(false);
  const weekHeight = cardHeight.value !== null ? cardHeight.value - ends.week : null;
  const fullWeek = weekHeight !== null && weekHeight >= MIN_WEEK_CARD ? weekHeight : null;
  // Beside the week the notices stand in a strip at the column's foot, above ≡, and the tabbed card above them keeps one height.
  const [stripHeight, setStripHeight] = useState(0);
  // In the exam season the exams' card stands where the week begins (above it while lectures run), in a week without sessions
  // the week's own card; Lernplan › Heute gets what it leaves of the column.
  const [leadHeight, setLeadHeight] = useState<number | null>(null);
  // Above a lecture week the exams' card takes the top of the column, and the week reaches the bottom under it.
  const [aboveHeight, setAboveHeight] = useState(0);
  const weekCardHeight = fullWeek !== null && above ? fullWeek - aboveHeight - SPACE.m : fullWeek;
  // Opened, the lists make the row as tall as they need, and the week's card grows with them (its grid stays as it was): the two
  // columns end on one line, as the cards' edges do everywhere else on the page (the notices ended 5 pt under the week on a 13"
  // iPad, Philip 14.12.). A card as tall as its content (the exams', a week without sessions) keeps its height.
  const level = listOpen && !replaced && !shownEmpty;
  const gridWidth = weekGridWidth({ width, margin, pad, gap: SPACE.m, landscape });

  // A week without sessions leads to the next one with (`QuietWeek`).
  const showWeek = (shown: IsoDate) => setAway(Math.round(daysBetween(week.monday, shown) / 7));
  const weekLabel = away !== 0 ? `KW ${isoWeek(monday).week}` : week.shifted ? "Nächste Woche" : "Woche";
  const weekRange = (
    <WeekSwitch range={regular ? dateRange(monday, addDays(monday, 4), today) : undefined} away={away !== 0} onStep={(by) => setAway(away + by)} onHome={() => setAway(0)} />
  );
  // ‹ › open the week grid before and after: "Woche" names it (bare arrows said nothing, review o2; the week's dates read as the
  // exam period's span).
  const examCard = exams ? (
    <ExamTimeCard
      time={exams}
      today={today}
      stripWidth={gridWidth}
      compact={above && !regular}
      accessory={above ? null : <WeekSwitch range="Woche" away={false} onStep={(by) => setAway(by)} onHome={() => setAway(0)} />}
    />
  ) : null;
  // What changed in the timetable and in ILIAS since the student last looked (feature 27), one line opening Änderungen: in `warn`
  // while a session changed, else a history clock in grey, neither the new documents' teal page (review o3: one glyph for both)
  // nor the exams' pencil. A cancellation or room change the timetable had from its first read is no news: the week shows it
  // where it happens. Under the lists a notice stands only while it counts something; beside the week both always do, a zero
  // one muted, so the lists' card above them keeps one height whatever the data (`noticeRows`).
  const rows = noticeRows({ groups: changes, ilias: iliasChanges, newDocuments: newCount, today, always: landscape }).map((row) => (
    <DenseRow
      key={row.kind}
      title={row.title}
      meta={row.meta}
      dimmed={row.none}
      block={
        row.kind === "documents"
          ? { symbol: "doc.badge.plus", color: row.none ? theme.colors.muted : theme.categories.documents }
          : row.timetable
            ? { symbol: "calendar.badge.exclamationmark", color: theme.colors.warn }
            : { symbol: "clock.arrow.circlepath", color: theme.colors.muted }
      }
      end={{ kind: "chevron" }}
      onPress={() => router.push(row.kind === "changes" ? "/aenderungen" : "/unterlagen/neu")}
      accessibilityLabel={row.label}
    />
  ));
  // Under the lists; beside the week in a strip of their own at the column's foot.
  const footer = rows.length ? <RowGroup>{rows}</RowGroup> : null;
  const foot = listsFoot({ strip: footer ? stripHeight : 0, clear: ends.inset - ends.week });

  return (
    <>
      <Screen
        ownHead
        keyboard
        {...pull}
        gap={regular ? SPACE.m : SPACE.s}
        onScrollBeginDrag={cardHeight.freeze}
        onScroll={(below) => release.current?.(below)}
        endInside={landscape && !listOpen ? ends.page : 0}
      >
        {/* An iPad's semester strip names the semester; an iPhone's has no room for it, so it goes under the date. */}
        <TodayGreeting
          today={today}
          minute={now.minute}
          name={snapshot.study.profile.firstName}
          second={regular ? undefined : semesterForms(tiles.studySemester, tiles.week.semester.name)}
        />
        <StoreUpdateCard />
        <VpnNotice />
        <AssistantChangesLine />
        <AssistantReminder />
        {notice ? (
          <Txt variant="meta" tone="muted">
            {notice}
          </Txt>
        ) : null}
        {landscape ? (
          <>
            <TodayTiles tiles={tiles} today={today} columns={wideTiles.length} weights={wideTiles} semester={false} />
            <SemesterStripCard weeks={semester} position={tiles.week} studySemester={tiles.studySemester} today={today} />
            <View style={styles.main} onLayout={cardHeight.measure}>
              {/* The column holds the row as tall as the week would be, so the lists beside it reach down to ≡. The exams' card (the
                  exam season) and a week without sessions stay as tall as their content, and Lernplan › Heute follows them
                  (stretched, Lernplan › Heute stood 200 pt empty, review o3; a lecture-free week left 500 pt of bare page, review
                  18.11.), with the rest of the week after today's rows as far as the column has room (it ended 170 pt above the
                  lists, review o5). Under a week other than today's (paged, or next week's on a weekend) it carries its date, so it
                  doesn't read as that week's (it said "Heute lernen" under "Nächste Woche" on Sa 26.12., re-review 18.11.). */}
              <View style={[styles.week, examCard || shownEmpty ? styles.season : null, fullWeek !== null ? { minHeight: fullWeek } : null, level ? styles.level : null]}>
                <View style={[above ? styles.season : null, level ? styles.grow : null]} onLayout={(e) => setLeadHeight(e.nativeEvent.layout.height)}>
                  {above ? <View onLayout={(e) => setAboveHeight(e.nativeEvent.layout.height)}>{examCard}</View> : null}
                  {replaced ? (
                    examCard
                  ) : (
                    <WeekCard monday={monday} label={weekLabel} accessory={weekRange} hourHeight={hourAtSize(44, boxText)} cardHeight={weekCardHeight ?? undefined} fill={level} gridWidth={gridWidth} onShowWeek={showWeek} />
                  )}
                </View>
                {replaced || shownEmpty ? (
                  <LearningToday dated={!replaced && monday !== mondayOf(today)} room={fullWeek !== null && leadHeight !== null ? fullWeek - leadHeight - SPACE.m : undefined} />
                ) : null}
              </View>
              {/* The panel takes the week's height and lies over this column, so it never makes the row taller; the notices stand at
                  its foot above ≡, as wide as the panel, and follow the lists once those are opened, at the row's foot. */}
              <View style={styles.side}>
                <TodayAgenda today={today} panel endInset={foot.cardEnd} onExpanded={setListOpen} />
                {footer ? (
                  <View
                    style={listOpen ? styles.stripAfter : [styles.strip, { bottom: foot.stripEnd }]}
                    onLayout={(e) => setStripHeight(e.nativeEvent.layout.height)}
                  >
                    {footer}
                  </View>
                ) : null}
              </View>
            </View>
          </>
        ) : regular ? (
          <Section sections>
            <Section>
              {wide ? (
                <>
                  <TodayTiles tiles={tiles} today={today} columns={wideTiles.length} weights={wideTiles} semester={false} />
                  <SemesterStripCard weeks={semester} position={tiles.week} studySemester={tiles.studySemester} today={today} />
                </>
              ) : (
                <TodayTiles tiles={tiles} today={today} columns={3} />
              )}
              {above ? examCard : null}
              {replaced ? (
                <>
                  {examCard}
                  <LearningToday />
                </>
              ) : (
                <WeekCard monday={monday} label={weekLabel} accessory={weekRange} hourHeight={hourAtSize(44, boxText)} gridWidth={gridWidth} onShowWeek={showWeek} />
              )}
            </Section>
            <TodayAgenda today={today} footer={footer} release={release} />
          </Section>
        ) : (
          <Section sections>
            <Section gap={SPACE.s}>
              <TodayGlance tiles={tiles} today={today} />
              <SemesterStripCard weeks={semester} position={tiles.week} studySemester={tiles.studySemester} today={today} compact />
              {above ? examCard : null}
              {replaced ? (
                <>
                  {examCard}
                  <LearningToday />
                </>
              ) : (
                <WeekCard monday={monday} label={weekLabel} accessory={weekRange} hourHeight={hourAtSize(38, boxText)} compact gridWidth={gridWidth} onShowWeek={showWeek} />
              )}
            </Section>
            <TodayAgenda today={today} footer={footer} release={release} />
          </Section>
        )}
      </Screen>
    </>
  );
}

/** The central data's notice (manifest `hinweis`), or that central dates are paused; one quiet line, nothing to dismiss. */
function centralLine(central: ConnectionsSnapshot["central"]): string | null {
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
