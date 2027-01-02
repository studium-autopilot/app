import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { desktopScreens } from "../../native/desktopPlatform";
import { shallowEqual, useActions, useSnapshotSelector, type DatesView } from "../../state/store";
import { count, pageEnd, Screen, showActionSheet, SPACE, useLayout, useScreenRest } from "../../ui";
import { useRefresh } from "../model/useRefresh";
import { VpnNotice } from "../shared/VpnNotice";
import { Agenda } from "./Agenda";
import { Arrive } from "./Arrive";
import { hiddenCount } from "./calendarDates";
import { CalendarHead } from "./CalendarHead";
import { CalendarPages } from "./CalendarPages";
import { CalendarToolbar } from "./CalendarToolbar";
import { DayPanel } from "./DayPanel";
import { newDateOn } from "./openItem";
import { TopicSheet } from "./TopicSheet";
import { useCalendar } from "./useCalendar";
import { useCalendarPage } from "./useCalendarPage";
import { useDaySwipe } from "./useDaySwipe";
import { useWindowFocus } from "./useWindowFocus";

const RAIL = 320;
/** The least an iPad's canvas takes, and what an upright one leaves under it for the list to show that it goes on. */
const LEAST_CANVAS = 560;
const PEEK = 132;

/**
 * Termine: one calendar at three zooms (Philip, 29.12.: "best in class"). A phone's week shows a picture of each day over the
 * chosen day on its time axis; the month names what is due; the semester is the planner on the wall. Under it, or beside it on a
 * wide iPad, the agenda: open registrations, then week by week what comes.
 */
export function CalendarScreen() {
  const { interests, storedView } = useSnapshotSelector(
    (s) => ({ interests: s.interests, storedView: s.settings.datesView }),
    shallowEqual,
  );
  const actions = useActions();
  const [view, setView] = useState<DatesView>(storedView);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const calendar = useCalendar(view);
  const page = useCalendarPage(calendar.study.calendar);
  const refresh = useRefresh();
  const { regular, wide, gap, edge } = useLayout();
  const insets = useSafeAreaInsets();
  const rest = useScreenRest(regular);
  const { scale, selected } = page;
  const rail = wide && scale !== "semester";
  // Beside a week or a month the agenda scrolls in a column of its own, which begins below the status bar.
  const focus = useWindowFocus({ ready: !regular || rest.value !== null, covered: rail ? 0 : insets.top });
  const swipe = useDaySwipe(page.stepDay);
  const show = (next: DatesView) => {
    setView(next);
    void actions.settings.setDatesView(next);
  };
  const hidden = hiddenCount(calendar.all, calendar.semesterStart);
  const choose = () =>
    showActionSheet(
      {
        title: "Was Termine zeigt",
        options: [
          view === "required" ? "✓ Nur Pflicht" : "Nur Pflicht",
          `${view === "all" ? "✓ " : ""}Alles, auch ${count(hidden, "freiwilliger Termin", "freiwillige Termine")}`,
          "Themen und Gruppen",
          "Abbrechen",
        ],
        cancelButtonIndex: 3,
      },
      (index) => {
        if (index === 0) show("required");
        if (index === 1) show("all");
        if (index === 2) setTopicsOpen(true);
      },
    );

  const day = (
    <View {...swipe}>
      <Arrive id={selected} towards={page.towards} how="slide">
        <DayPanel
          day={selected}
          calendar={calendar}
          {...(regular ? {} : { onToday: page.toToday })}
          onShowAll={() => show("all")}
        />
      </Arrive>
    </View>
  );
  const agenda = (
    <Agenda calendar={calendar} selected={selected} panel={!(regular && scale === "week")} windowPlace={focus.place} />
  );
  // ≡ floats over the lower right corner. The planner ends above it, so no day of the last month lies under the button at rest;
  // beside a week or a month the rail keeps the room itself, and the page doesn't scroll by it.
  const menuRoom = pageEnd(insets.bottom, edge) - SPACE.l;
  const kept = scale === "semester" ? menuRoom : wide ? 0 : PEEK;
  const canvas = Math.max(LEAST_CANVAS, (rest.value ?? 0) - kept);

  return (
    <>
      <Screen
        {...refresh}
        {...(rail ? { endInside: menuRoom } : { scrollRef: focus.scroll })}
        {...(regular
          ? { ownHead: true, gap: SPACE.m, onScrollBeginDrag: rest.freeze }
          : {
              head: {
                title: "Termine",
                actions: [
                  {
                    icon:
                      view === "all"
                        ? ("line.3.horizontal.decrease.circle" as const)
                        : ("line.3.horizontal.decrease.circle.fill" as const),
                    label: view === "all" ? "Zeigt alles, auswählen" : "Zeigt nur Pflicht, auswählen",
                    onPress: choose,
                  },
                  { icon: "plus" as const, label: "Neuer Termin", onPress: () => newDateOn(selected) },
                ],
              },
            })}
      >
        {regular ? (
          <CalendarToolbar
            page={page}
            view={view}
            onView={show}
            topicsOff={interests.hiddenTopics.size}
            onTopics={() => setTopicsOpen(true)}
          />
        ) : null}
        <VpnNotice />
        {regular ? (
          <View style={[styles.body, { gap: SPACE.l }]} onLayout={rest.measure}>
            {rest.value === null ? null : (
              <>
                <View style={styles.canvas}>
                  <CalendarPages calendar={calendar} page={page} height={canvas} />
                </View>
                {rail ? (
                  <ScrollView
                    ref={focus.scroll}
                    style={{ width: RAIL, flexGrow: 0, height: canvas }}
                    contentContainerStyle={{ gap, paddingBottom: menuRoom }}
                    nestedScrollEnabled
                  >
                    {scale === "month" ? day : null}
                    {agenda}
                  </ScrollView>
                ) : null}
              </>
            )}
          </View>
        ) : (
          <View style={{ gap: SPACE.s }}>
            <CalendarHead
              title={page.title(false)}
              place={page.place}
              scale={scale}
              onScale={page.zoom}
              {...(desktopScreens() ? { onStep: page.step } : {})}
            />
            <CalendarPages calendar={calendar} page={page} />
          </View>
        )}
        {rail || scale === "semester" ? null : (
          <View style={{ gap: gap * 1.5 }}>
            {regular && scale === "week" ? null : day}
            {agenda}
          </View>
        )}
      </Screen>
      <TopicSheet visible={topicsOpen} onClose={() => setTopicsOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  body: { flexDirection: "row", alignItems: "flex-start" },
  canvas: { flex: 1, minWidth: 0 },
});
