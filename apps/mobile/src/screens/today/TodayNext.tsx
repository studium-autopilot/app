import {
  daysBetween,
  nextUp,
  planWeek,
  quietWeek,
  semesterOfDate,
  type EmptyWeek,
  type IsoDate,
  type NextItem,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import {
  AreaHead,
  DenseRow,
  distance,
  joinParts,
  RowGroup,
  shortDate,
  time,
  Txt,
  useKindColour,
  useLayout,
  useTheme,
} from "../../ui";
import { missingGroups } from "../dates/groups";
import { sessionParams } from "../dates/sessionRoute";
import { useOpenExam } from "../dates/useOpenExam";
import { useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";
import { NextCard } from "../shared/NextCard";
import { quietWeekText } from "../shared/quietWeekText";
import { nextWords } from "./nextText";
import { useMissingData } from "./useDataState";

/** An exam within a week waits for the student: its card is tinted, as on its module's page. */
const URGENT_DAYS = 7;

/**
 * Heute's answer to "what now?" on an iPhone (Philip, 23.12.: "Top: the running or next class with time and room … On exam days
 * the exam comes first. Today shows as a list"): "Als Nächstes" as on a module's page, the class that runs or comes next in the
 * lead card (parallel ones each with a row of it), over it what falls out before it, under it the rest of that day. After the
 * last class it is the next day's. `empty`: why the plan week has no classes, for the line when nothing is ahead.
 */
export function TodayNext({ empty }: { empty: EmptyWeek | null }) {
  const { study, timetable, courseGroups } = useSnapshotSelector(
    (s) => ({ study: s.study, timetable: s.timetable, courseGroups: s.courseGroups }),
    shallowEqual,
  );
  const { today, now } = useNow();
  const { regular, stack } = useLayout();
  const { colors } = useTheme();
  const missing = useMissingData();
  const moduleColour = useModuleColour();
  const kindColour = useKindColour();
  const openExam = useOpenExam();
  const unsure = useMemo(
    () =>
      new Map(
        missingGroups(courseGroups, semesterOfDate(today)).flatMap((course) =>
          course.offers.map((offer) => [offer.seriesId, course.key] as const),
        ),
      ),
    [courseGroups, today],
  );
  const { date, minute } = now;
  const next = useMemo(
    () => nextUp(study, timetable, { date, minute }, unsure),
    [study, timetable, date, minute, unsure],
  );
  const colourOf = (item: NextItem) =>
    item.kind === "exam" ? kindColour("exam") : moduleColour(item.series.moduleCode);
  const keyOf = (item: NextItem) =>
    item.kind === "exam" ? item.exam.event.id : `${item.series.id}${item.session.date}${item.session.startMinute}`;
  const open = (item: NextItem) =>
    item.kind === "exam"
      ? openExam(item.exam.event.id)
      : router.push({ pathname: "/sitzung", params: sessionParams(item.session) });

  /** A row says which day it means (`dated`) unless all of the list is of today, as its reader takes it to be. */
  const row = (item: NextItem, dated: boolean) => {
    const words = nextWords(item, study.catalog, regular, today, minute);
    const off = item.kind === "class" && item.session.status === "cancelled";
    const start = item.kind === "exam" ? item.exam.startMinute : item.session.startMinute;
    const colour = off ? colors.warn : colourOf(item);
    return (
      <DenseRow
        key={keyOf(item)}
        title={words.title}
        strike={off}
        states={words.states}
        meta={dated ? joinParts(dayWord(dateOf(item), today), words.row) : words.row}
        block={start === undefined ? { symbol: "calendar", color: colour } : { code: time(start), color: colour }}
        below={chatLine(words.chat)}
        end={{ kind: "chevron" }}
        onPress={() => open(item)}
      />
    );
  };

  const [first] = next?.lead ?? [];
  if (!next || !first)
    return (
      <View style={{ gap: stack }}>
        <AreaHead>Als Nächstes</AreaHead>
        <RowGroup>
          {missing.timetable || missing.central ? (
            <DenseRow title="Noch nicht geladen" meta="Stundenplan und Prüfungen" dimmed />
          ) : (
            <NothingNext empty={empty} today={today} />
          )}
        </RowGroup>
      </View>
    );
  const urgent = first.kind === "exam" && daysBetween(today, next.date) <= URGENT_DAYS;
  return (
    <View style={{ gap: stack }}>
      <AreaHead>Als Nächstes</AreaHead>
      <NextCard colour={colourOf(first)} urgent={urgent}>
        {[...next.cancelled, ...next.lead].map((item, index) => {
          const cancelled = index < next.cancelled.length;
          const words = nextWords(item, study.catalog, regular, today, minute);
          return (
            <View key={keyOf(item)}>
              {index > 0 ? <View style={[styles.hairline, { backgroundColor: colors.border }]} /> : null}
              {cancelled ? (
                row(item, true)
              ) : (
                <DenseRow
                  lead
                  date={{ date: next.date, color: colourOf(item), ...(urgent ? { fill: colors.card } : {}) }}
                  title={words.title}
                  states={words.states}
                  meta={words.lead}
                  below={chatLine(words.chat)}
                  end={{ kind: "chevron" }}
                  onPress={() => open(item)}
                />
              )}
            </View>
          );
        })}
      </NextCard>
      {next.rest.length ? <RowGroup>{next.rest.map((item) => row(item, next.date !== today))}</RowGroup> : null}
    </View>
  );
}

const dateOf = (item: NextItem) => (item.kind === "exam" ? item.exam.date : item.session.date);

/** "heute", "morgen", then the day itself: "in 14 Tagen" sends its reader counting, "Do 07.01." doesn't. */
const dayWord = (date: IsoDate, today: IsoDate) =>
  daysBetween(today, date) <= 1 ? distance(date, today) : shortDate(date, today);

const chatLine = (chat: string | null) =>
  chat ? (
    <Txt variant="meta" tone="info">
      {chat}
    </Txt>
  ) : undefined;

/** Nothing ahead in the timetable or the exams, and both are loaded: what the calendar says of the time, as the week's card does. */
function NothingNext({ empty, today }: { empty: EmptyWeek | null; today: IsoDate }) {
  const { timetable, study } = useSnapshotSelector((s) => ({ timetable: s.timetable, study: s.study }), shallowEqual);
  const { monday } = planWeek(today);
  const text = useMemo(
    () =>
      quietWeekText(
        empty ?? { kind: "noSessions" },
        quietWeek(timetable, study.calendar, monday, { date: today, minute: 0 }),
        today,
      ),
    [empty, timetable, study.calendar, monday, today],
  );
  return <DenseRow title={text.title} meta={text.meta || undefined} dimmed />;
}

const styles = StyleSheet.create({ hairline: { height: StyleSheet.hairlineWidth } });
