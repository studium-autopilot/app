import { centralLine, MIN_WEEK_CARD, TodayLandscape } from "./TodayLandscape";
import {
  addDays,
  changeGroups,
  dashboardTiles,
  daysBetween,
  examsInChosenSitting,
  isOtherProgramme,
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
import { LOOK_TRIAL, TODAY_LOOK } from "../../runtime/todayLooks";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { dateRange, hourAtSize, Screen, Section, SPACE, textScale, useLayout, useScreenRest } from "../../ui";
import { useNow } from "../model/useNow";
import { useRefresh } from "../model/useRefresh";
import { LearningToday } from "../learning/LearningToday";
import { useFiveTabs } from "../shell/navShell";
import { WeekCard } from "../shared/WeekCard";
import { WeekSwitch } from "../shared/WeekSwitch";
import { examTime } from "./examTime";
import { DataAgeLine } from "./DataAgeLine";
import { ExamTimeCard } from "./ExamTimeCard";
import { LoginCard } from "./LoginCard";
import { RegistrationDueRows } from "./RegistrationDueRows";
import { SemesterStripCard } from "./SemesterStripCard";
import { StoreUpdateCard } from "./StoreUpdateCard";
import { TodayAgenda } from "./TodayAgenda";
import { TodayGreeting } from "./TodayGreeting";
import { TodayNext } from "./TodayNext";
import { TodayNotices } from "./TodayNotices";
import { TodayPhone } from "./TodayPhone";
import { TodayQuiet } from "./TodayQuiet";
import { TodayTiles } from "./TodayTiles";
import { LookPhone } from "./looks/LookPhone";
import { noticeRows } from "./notices";
import { listsFoot, sideBySide, tileWeights, weekEnd, weekGridWidth } from "./todayLayout";
import { semesterForms } from "./todayHead";
import { useMissingData } from "./useDataState";

/** Lower than this a wide window is a phone on its side: the lowest iPad window is twice as tall as the tallest phone is wide. */
const PHONE_ON_SIDE = 500;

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
  const pull = useRefresh();
  const { today, now } = useNow();
  const { width, wide, regular, margin, pad } = useLayout();
  const { height, fontScale } = useWindowDimensions();
  // A phone, upright or on its side (then as wide as a tablet but lower than any): it opens with what comes next.
  const phone = !regular || height < PHONE_ON_SIDE;
  const chosen = useSnapshotSelector((s) => s.settings.todayLook) ?? TODAY_LOOK;
  // The week's hours grow with its boxes' text, so a box holds as many lines at every text size (`hourAtSize`).
  const boxText = textScale("small", fontScale);
  const tiles = useMemo(() => dashboardTiles(study, today), [study, today]);
  const wideTiles = tileWeights(isOtherProgramme(study.profile), width, fontScale);
  const semester = useMemo(
    () => semesterWeeks(study.calendar, tiles.week.semester.name),
    [study.calendar, tiles.week.semester.name],
  );
  const week = planWeek(today);
  // Weeks away from the plan week, so the week shown moves on with the date.
  const [away, setAway] = useState(0);
  // The lists under the week hold their height across tabs; they let go once the extra lies below the screen.
  const release = useRef<((below: number) => void) | null>(null);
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
  const five = useFiveTabs();
  const landscape = sideBySide(width);
  const cardHeight = useScreenRest(landscape);
  // The week and the lists beside it reach the page's bottom margin, as wide as the sides'.
  const end = weekEnd({ margin, safeBottom: insets.bottom });
  // While the lists beside the week are closed the page is one screen without scrolling; opened, they run down the page.
  const [listOpen, setListOpen] = useState(false);
  const weekHeight = cardHeight.value !== null ? cardHeight.value - end : null;
  const fullWeek = weekHeight !== null && weekHeight >= MIN_WEEK_CARD ? weekHeight : null;
  // Beside the week the notices stand in a strip at the column's foot, and the tabbed card above them keeps one height.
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
  const notices = {
    groups: changes,
    ilias: iliasChanges,
    newDocuments: newCount,
    today,
    always: landscape,
    missing: useMissingData(),
  };
  // On a phone right under what comes next; else under the lists, beside the week in a strip of their own at the column's foot.
  const changed = noticeRows(notices).length > 0 ? <TodayNotices {...notices} /> : null;
  const footer = phone ? null : changed;
  const foot = listsFoot(footer ? stripHeight : 0);

  const second = regular ? undefined : semesterForms(tiles.studySemester, tiles.week.semester.name);
  // An iPad's semester strip names the semester; an iPhone's has no room for it, so it goes under the date.
  const greeting = (
    <TodayGreeting
      today={today}
      minute={now.minute}
      name={study.profile.firstName}
      search={five !== null}
      more={five === "c"}
      second={second}
    />
  );
  const quiet = <TodayQuiet central={notice} />;
  const phoneWeek = (
    <WeekCard
      monday={monday}
      label={weekLabel}
      accessory={weekRange}
      hourHeight={hourAtSize(38, boxText)}
      compact
      gridWidth={gridWidth}
      onShowWeek={showWeek}
    />
  );
  if (LOOK_TRIAL && !regular)
    return (
      <LookPhone
        look={chosen}
        pull={pull}
        greeting={greeting}
        name={study.profile.firstName}
        semesterForms={second ?? []}
        notices={
          <>
            <StoreUpdateCard />
            {quiet}
          </>
        }
        tiles={tiles}
        semester={semester}
        today={today}
        examCard={examCard}
        replaced={replaced}
        release={release}
        week={phoneWeek}
      />
    );
  return (
    <>
      <Screen
        ownHead
        keyboard
        {...pull}
        gap={regular ? SPACE.m : SPACE.s}
        onScrollBeginDrag={cardHeight.freeze}
        onScroll={(below) => release.current?.(below)}
        endInside={landscape && !listOpen ? -end : 0}
      >
        {greeting}
        <RegistrationDueRows today={today} />
        <DataAgeLine />
        {phone ? (
          <>
            <TodayNext empty={planEmpty} />
            {changed}
          </>
        ) : null}
        <StoreUpdateCard />
        <LoginCard />
        {quiet}
        {landscape ? (
          <TodayLandscape
            tiles={tiles}
            wideTiles={wideTiles}
            semester={semester}
            today={today}
            monday={monday}
            weekLabel={weekLabel}
            weekRange={weekRange}
            boxText={boxText}
            weekCardHeight={weekCardHeight}
            fullWeek={fullWeek}
            leadHeight={leadHeight}
            gridWidth={gridWidth}
            examCard={examCard}
            above={above}
            replaced={replaced}
            shownEmpty={shownEmpty}
            level={level}
            listOpen={listOpen}
            footer={footer}
            foot={foot}
            onMeasureMain={cardHeight.measure}
            onLeadHeight={setLeadHeight}
            onAboveHeight={setAboveHeight}
            onStripHeight={setStripHeight}
            onExpanded={setListOpen}
            onShowWeek={showWeek}
          />
        ) : regular ? (
          <Section sections>
            <Section>
              {wide ? (
                <>
                  <TodayTiles
                    tiles={tiles}
                    today={today}
                    columns={wideTiles.length}
                    weights={wideTiles}
                    semester={false}
                  />
                  <SemesterStripCard
                    weeks={semester}
                    position={tiles.week}
                    studySemester={tiles.studySemester}
                    today={today}
                  />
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
                <WeekCard
                  monday={monday}
                  label={weekLabel}
                  accessory={weekRange}
                  hourHeight={hourAtSize(44, boxText)}
                  gridWidth={gridWidth}
                  onShowWeek={showWeek}
                />
              )}
            </Section>
            <TodayAgenda today={today} footer={footer} release={release} />
          </Section>
        ) : (
          <TodayPhone
            tiles={tiles}
            semester={semester}
            today={today}
            examCard={examCard}
            replaced={replaced}
            release={release}
            week={phoneWeek}
          />
        )}
      </Screen>
    </>
  );
}
