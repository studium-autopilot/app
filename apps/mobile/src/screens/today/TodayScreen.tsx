import { centralLine, MIN_WEEK_CARD, TodayLandscape } from "./TodayLandscape";
import {
  addDays,
  changeGroups,
  dashboardTiles,
  daysBetween,
  examsInChosenSitting,
  isoWeek,
  lectureFreeDays,
  planWeek,
  semesterWeeks,
  weekGrid,
  type IsoDate,
} from "@studium-autopilot/core";
import { useMemo, useRef, useState } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeldBack } from "../../runtime/startGate";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import {
  dateRange,
  hourAtSize,
  NAV_BUTTON,
  Screen,
  Section,
  SPACE,
  textScale,
  Txt,
  useLayout,
  useScreenRest,
} from "../../ui";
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
import { DataAgeLine } from "./DataAgeLine";
import { ExamTimeCard } from "./ExamTimeCard";
import { LoginCard } from "./LoginCard";
import { RegistrationDueRows } from "./RegistrationDueRows";
import { PanoramaCard } from "./panorama/PanoramaCard";
import { StoreUpdateCard } from "./StoreUpdateCard";
import { TodayAgenda } from "./TodayAgenda";
import { TodayNotices } from "./TodayNotices";
import { noticeRows } from "./notices";
import { landscapeEnds, leadWidth, listsFoot, sideBySide, weekGridWidth } from "./todayLayout";
import { useMissingData } from "./useDataState";

/** Heute (`TodayLandscape` says what stands where, on which device, and why). */
export function TodayScreen() {
  const { study, timetable, documents, timetableChanges, central } = useSnapshotSelector(
    (s) => ({
      study: s.study,
      timetable: s.timetable,
      documents: s.documents,
      timetableChanges: s.timetableChanges,
      central: s.connections.central,
    }),
    shallowEqual,
  );
  const held = useHeldBack("lists");
  const pull = useRefresh();
  const { today } = useNow();
  const { width, regular, margin, pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  // The week's hours grow with its boxes' text, so a box holds as many lines at every text size (`hourAtSize`).
  const boxText = textScale("small", fontScale);
  const tiles = useMemo(() => dashboardTiles(study, today), [study, today]);
  const semester = useMemo(
    () => semesterWeeks(study.calendar, tiles.week.semester.name),
    [study.calendar, tiles.week.semester.name],
  );
  const week = planWeek(today);
  // Weeks away from the plan week, so the week shown moves on with the date.
  const [away, setAway] = useState(0);
  // The lists under the week hold their height across tabs; they let go once the extra lies below the screen.
  const release = useRef<((below: number) => void) | null>(null);
  const scrolled = useRef<((offset: number) => void) | null>(null);
  const monday = addDays(week.monday, away * 7);
  // The exam season, from the plan week's emptiness: a day's "now" is enough, so it is worked out once a day.
  const planEmpty = useMemo(
    () => weekGrid(timetable, study.calendar, week.monday, { date: today, minute: 0 }).empty,
    [timetable, study.calendar, week.monday, today],
  );
  const season = useMemo(
    () =>
      examTime(
        planEmpty,
        examsInChosenSitting(study, today),
        today,
        lectureFreeDays(study.calendar)(today)?.break !== undefined,
      ),
    [planEmpty, study, today],
  );
  // Above a lecture week the card stays while ‹ › page the week under it (gone, it would move the arrows from under the finger);
  // in the week's place it belongs to the plan week.
  const exams = season && (season.aboveWeek || away === 0) ? season : null;
  const above = exams?.aboveWeek === true;
  const replaced = exams !== null && !above;
  // The week shown has no sessions (`QuietWeek`): beside the lists, Lernplan › Heute fills its column under it.
  const shownEmpty = useMemo(
    () => weekGrid(timetable, study.calendar, monday, { date: today, minute: 0 }).empty !== null,
    [timetable, study.calendar, monday, today],
  );
  const newCount = documents.newFiles.length;
  const changes = useMemo(() => changeGroups(timetableChanges), [timetableChanges]);
  const iliasChanges = documents.changes.length;
  const notice = centralLine(central);
  const insets = useSafeAreaInsets();
  const bar = useNavBar();
  const landscape = sideBySide(width);
  const cardHeight = useScreenRest(landscape);
  // The week reaches the bottom margin, as wide as the sides'; the lists' card beside it ends above ≡, never under it.
  const ends = landscapeEnds({
    width,
    margin,
    gap: SPACE.m,
    menuLeft: width - bar.right - NAV_BUTTON,
    clear: bar.clear,
    safeBottom: insets.bottom,
  });
  // While the lists beside the week are closed they keep ≡'s room themselves, and the page is one screen without scrolling;
  // opened, they run down the page and its end keeps the room again.
  const [listOpen, setListOpen] = useState(false);
  // The picture and what stands under it take the top of the week's column.
  const [leadHeight, setLeadHeight] = useState<number | null>(null);
  const weekHeight =
    cardHeight.value !== null && leadHeight !== null ? cardHeight.value - ends.week - leadHeight - SPACE.m : null;
  const fullWeek = weekHeight !== null && weekHeight >= MIN_WEEK_CARD ? weekHeight : null;
  // Beside the week the notices stand in a strip at the column's foot, above ≡, and the tabbed card above them keeps one height.
  const [stripHeight, setStripHeight] = useState(0);
  // In the exam season the exams' card stands where the week begins (above it while lectures run), in a week without sessions
  // the week's own card; Lernplan › Heute gets what it leaves of the column.
  const [weekTop, setWeekTop] = useState<number | null>(null);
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
  const weekLabel = away !== 0 ? `KW ${isoWeek(monday).week}` : week.shifted ? "Nächste Woche" : "Diese Woche";
  const weekRange = (
    <WeekSwitch
      range={regular ? dateRange(monday, addDays(monday, 4), today) : undefined}
      away={away !== 0}
      onStep={(by) => setAway(away + by)}
      onHome={() => setAway(0)}
    />
  );
  // ‹ › open the week grid before and after: "Woche" names it (bare arrows said nothing, review o2; the week's dates read as the
  // exam period's span).
  const examCard = exams ? (
    <ExamTimeCard
      time={exams}
      today={today}
      stripWidth={gridWidth}
      compact={above && !regular}
      accessory={
        above ? null : <WeekSwitch range="Woche" away={false} onStep={(by) => setAway(by)} onHome={() => setAway(0)} />
      }
    />
  ) : null;
  const gap = regular ? SPACE.m : SPACE.s;
  // The picture with the greeting opens the page; what the app has to say for itself stands under it, over the week.
  const lead = (
    <>
      <PanoramaCard
        semester={semester}
        tiles={tiles}
        today={today}
        width={leadWidth({ width, margin, gap: SPACE.m, landscape })}
        listed={landscape}
        scrolled={scrolled}
      />
      <RegistrationDueRows today={today} />
      <DataAgeLine />
      <StoreUpdateCard />
      <LoginCard />
      <VpnNotice />
      <AssistantChangesLine />
      <AssistantReminder />
      {notice ? (
        <Txt variant="meta" tone="muted">
          {notice}
        </Txt>
      ) : null}
    </>
  );
  const notices = {
    groups: changes,
    ilias: iliasChanges,
    newDocuments: newCount,
    today,
    always: landscape,
    missing: useMissingData(),
  };
  // Under the lists; beside the week in a strip of their own at the column's foot.
  const footer = noticeRows(notices).length > 0 ? <TodayNotices {...notices} /> : null;
  const foot = listsFoot({ strip: footer ? stripHeight : 0, clear: ends.inset - ends.week });

  return (
    <>
      <Screen
        ownHead
        keyboard
        {...pull}
        gap={gap}
        onScrollBeginDrag={cardHeight.freeze}
        onScroll={(below, offset) => {
          release.current?.(below);
          scrolled.current?.(offset);
        }}
        endInside={landscape && !listOpen ? ends.page : 0}
      >
        {landscape ? (
          <TodayLandscape
            lead={lead}
            today={today}
            monday={monday}
            weekLabel={weekLabel}
            weekRange={weekRange}
            boxText={boxText}
            weekCardHeight={weekCardHeight}
            fullWeek={fullWeek}
            weekTop={weekTop}
            gridWidth={gridWidth}
            examCard={examCard}
            above={above}
            replaced={replaced}
            shownEmpty={shownEmpty}
            level={level}
            listOpen={listOpen}
            footer={footer}
            foot={foot}
            onMeasure={cardHeight.measure}
            onLeadHeight={setLeadHeight}
            onWeekTop={setWeekTop}
            onAboveHeight={setAboveHeight}
            onStripHeight={setStripHeight}
            onExpanded={setListOpen}
            onShowWeek={showWeek}
          />
        ) : (
          <>
            {lead}
            <Section sections>
              <Section gap={gap}>
                {above || replaced ? examCard : null}
                {replaced ? (
                  <LearningToday />
                ) : (
                  <WeekCard
                    monday={monday}
                    label={weekLabel}
                    accessory={weekRange}
                    hourHeight={hourAtSize(regular ? 44 : 38, boxText)}
                    compact={!regular}
                    gridWidth={gridWidth}
                    onShowWeek={showWeek}
                  />
                )}
              </Section>
              {held && !regular ? null : <TodayAgenda today={today} footer={footer} release={release} />}
            </Section>
          </>
        )}
      </Screen>
    </>
  );
}
