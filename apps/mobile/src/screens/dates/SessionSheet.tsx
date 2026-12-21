import { entriesBetween, sameSlot, type Session } from "@studium-autopilot/core";
import { router, useLocalSearchParams } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import {
  Button,
  Card,
  count,
  dayMonth,
  distance,
  EmptyState,
  joinParts,
  longDay,
  officialWords,
  partRuns,
  Row,
  RowGroup,
  sessionSlotParts,
  sessionStyle,
  SheetScreen,
  shortDate,
  SPACE,
  StyleSample,
  time,
  timeRange,
  Txt,
  unofficialLabel,
  UnofficialMark,
  useToast,
} from "../../ui";
import { useModuleColour } from "../model/modules";
import { useNow } from "../model/useNow";
import { almaBookmarked } from "./almaEnrollments";
import { enrollmentEvents, enrollmentLine, registeredWindows } from "./enrollment";
import { EnrollmentRow } from "./EnrollmentRow";
import { courseOfSeries, groupFixed, myGroupOf } from "./groups";
import { parallelRows } from "./parallelRows";
import { sessionHead } from "./sessionHead";
import { laterRemark, sessionWords } from "./sessionRemark";
import { dateParam, sessionOn, sessionParams, startParam } from "./sessionRoute";
import { goBack } from "../../runtime/navigation";

/** One session, or a list to choose from when the week grid merged sessions running side by side ("a,b,c"). */
export function SessionSheet() {
  const { series, date, start } = useLocalSearchParams<{ series: string; date: string; start?: string }>();
  const ids = (series ?? "").split(",").filter(Boolean);
  const at = startParam(start);
  const day = dateParam(date);
  if (!day) {
    return (
      <SheetScreen title="Lehrveranstaltung">
        <EmptyState text="Diese Lehrveranstaltung gibt es nicht mehr." />
      </SheetScreen>
    );
  }
  return ids.length > 1 ? (
    <ParallelSessions seriesIds={ids} date={day} start={at} />
  ) : (
    <OneSession seriesId={ids[0] ?? ""} date={day} start={at} />
  );
}

/**
 * Sessions at the same time on one day; a tap shows that one. A course that begins later, which the week's shared box names
 * with its start, is listed with it and opens its first session (`parallelRows`).
 */
function ParallelSessions({
  seriesIds,
  date,
  start,
}: {
  seriesIds: readonly string[];
  date: string;
  start: number | undefined;
}) {
  const { timetable, study } = useSnapshotSelector((s) => ({ timetable: s.timetable, study: s.study }), shallowEqual);
  const { today } = useNow();
  const colourOf = useModuleColour();
  const rows = parallelRows(timetable, seriesIds, date, start);
  return (
    <SheetScreen title={count(rows.length, "Lehrveranstaltung", "Lehrveranstaltungen")} gap={SPACE.l}>
      <Txt tone="muted">{longDay(date)}</Txt>
      <RowGroup>
        {rows.map(({ series, session, later }) => {
          // Each row named as the sheet it opens is headed (`sessionHead`), led by its box as the week draws it.
          const head = sessionHead(study.catalog, series);
          return (
            <Row
              key={series.id}
              title={head.title}
              leading={
                <StyleSample style={sessionStyle(series.kind, session.online)} colour={colourOf(series.moduleCode)} />
              }
              meta={joinParts(
                head.kind,
                ...head.facts,
                later ? `ab ${dayMonth(session.date)}` : null,
                sessionSlotParts(session),
                session.status === "cancelled" ? "fällt aus" : null,
              )}
              below={later ? undefined : <ChatLine session={session} />}
              strike={session.status === "cancelled" && session.cancelledBy !== "break"}
              end={{ kind: "chevron" }}
              onPress={() => router.setParams(sessionParams(session))}
            />
          );
        })}
      </RowGroup>
      {!rows.length ? (
        <EmptyState text={`Am ${shortDate(date, today)} gibt es diese Lehrveranstaltungen nicht mehr.`} />
      ) : null}
    </SheetScreen>
  );
}

function OneSession({ seriesId, date, start }: { seriesId: string; date: string; start: number | undefined }) {
  const { timetable, study, courseGroups, enrollments } = useSnapshotSelector(
    (s) => ({ timetable: s.timetable, study: s.study, courseGroups: s.courseGroups, enrollments: s.enrollments }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const colourOf = useModuleColour();
  const series = timetable.series.find((s) => s.id === seriesId);
  const session = sessionOn(timetable.sessions, seriesId, date, start);
  if (!series || !session) {
    return (
      <SheetScreen title="Lehrveranstaltung">
        <EmptyState text="Diese Lehrveranstaltung gibt es nicht mehr." />
      </SheetScreen>
    );
  }
  const code = series.moduleCode;
  const course = courseOfSeries(courseGroups, series.id);
  const via = course ? myGroupOf(course, series.id)?.via : undefined;
  // Alma's link is rebuilt from its ids (`almaCourseLink`), a central one checked when read.
  // The ILIAS calendar's session at this slot names it ("Vorlesung 9") and links its page in ILIAS.
  const ilias = study.events.find(
    (e) =>
      e.source === "ilias" &&
      e.category === "teaching" &&
      e.moduleCode === code &&
      e.start === session.date &&
      e.startMinute !== undefined &&
      sameSlot(
        { startMinute: e.startMinute, ...(e.endMinute !== undefined ? { endMinute: e.endMinute } : {}) },
        session,
      ),
  );
  const iliasUrl = ilias?.sourceUrl;
  const link = series.sourceUrl
    ? { url: series.sourceUrl, alma: series.sourceUrl.startsWith("https://alma.uni-tuebingen.de/") }
    : null;
  // Alma's "Belegungen" holds no course of this course's semester, at most exam registrations: the timetable has it only as bookmarked.
  const bookmarked = almaBookmarked(series, enrollments);
  const head = sessionHead(study.catalog, series, { bookmarked, ...(via ? { via } : {}) });
  const [kindRun, ...factRuns] = partRuns([head.kind, ...head.facts]);
  const cancelled = session.status === "cancelled";
  const quiet = session.cancelledBy === "break";
  const struck = cancelled && !quiet;
  const when = distance(session.date, today);
  const [dayRun, distanceRun] = partRuns([longDay(session.date), when]);
  // An online session's room says so ("online per Zoom"); without one, the word does.
  const place = session.room ?? (session.online ? "online" : null);
  // Alma's note on the course under the head, its remark on this date in the card; the same text from both once, in the card.
  const words = sessionWords(series, session, place);
  const usual = session.usual;
  const said = unofficialLabel(session.unofficial);
  // After this session: a later one the same day too (S100's lecture meets at 10:15 and 14:15).
  const after = (s: Session) =>
    s.date > session.date || (s.date === session.date && s.startMinute > session.startMinute);
  const next = entriesBetween({ ...timetable, hiddenSeries: new Set() }, today, "2099-12-31")
    .filter((e) => e.series.id === series.id && e.session.status !== "cancelled" && after(e.session))
    .slice(0, 3);
  // Alma's enrollment window of this course (or this group's own) while it is open or coming.
  const enrollment = enrollmentLine(
    enrollmentEvents(study.courseWindows ?? [], series),
    study.eventStates,
    registeredWindows(study, today),
    today,
  );
  const hide = () => {
    void actions.study.setSeriesHidden(series.id, true);
    toast({
      text: "Ausgeblendet.",
      action: { label: "Rückgängig", onPress: () => void actions.study.setSeriesHidden(series.id, false) },
    });
    goBack();
  };
  return (
    <SheetScreen title="" gap={SPACE.l}>
      {/* One title, the module; under it what kind of session this is, led by its box as the week draws it (`sessionHead`). */}
      <View style={styles.head}>
        <View accessible accessibilityRole="header">
          <Txt variant="metric">{head.title}</Txt>
        </View>
        <View style={styles.kindLine}>
          <View style={styles.sample}>
            <StyleSample style={sessionStyle(series.kind, session.online)} colour={colourOf(code)} />
          </View>
          <Txt style={styles.flex}>
            <Txt variant="rowTitle">{kindRun}</Txt>
            <Txt tone="muted">{factRuns.join("")}</Txt>
          </Txt>
        </View>
        {head.courseTitle ? <Txt tone="muted">{head.courseTitle}</Txt> : null}
        {words.note ? <Txt tone="muted">{words.note}</Txt> : null}
      </View>
      {/* The day in the text's weight, not a second serif: as a heading it outranked the title (review 18.11.). */}
      <Card>
        <Txt variant="rowTitle" strike={struck}>
          {dayRun}
          <Txt tone={when === "heute" ? "accentText" : "muted"} weight="regular">
            {distanceRun}
          </Txt>
        </Txt>
        <Txt tabular strike={struck}>
          {timeRange(session.startMinute, session.endMinute)}
        </Txt>
        {place ? <Txt>{place}</Txt> : null}
        {words.remark ? <Txt>{words.remark}</Txt> : null}
        {ilias ? <Txt tone="muted">{`In ILIAS: ${ilias.title}`}</Txt> : null}
        {cancelled ? (
          <Txt tone={quiet ? "muted" : "warn"} weight="semibold">
            Fällt aus{quiet ? " (vorlesungsfrei)" : ""}
          </Txt>
        ) : session.status === "changed" && usual ? (
          <Txt tone="warn" weight="semibold">
            {usual.startMinute !== session.startMinute
              ? `${time(session.startMinute)} statt ${time(usual.startMinute)}`
              : `${session.room ?? ""} statt ${usual.room ?? "sonst"}`}
          </Txt>
        ) : session.status === "extra" ? (
          <Txt tone="warn" weight="semibold">
            Zusätzlicher Termin
          </Txt>
        ) : null}
        {/* The chat's word under the official one, said as the rows say it ("inoffiziell: ab 14:30"; "ab 14:30" alone read as the
            change, review 18.11.); its ⓘ tells that no official source confirms it, and the official word. */}
        {said ? <UnofficialMark text={said} official={officialWords(session)} /> : null}
      </Card>
      {enrollment ? <EnrollmentRow line={enrollment} /> : null}
      {next.length ? (
        <RowGroup label="Nächste Termine">
          {next.map((e) => (
            <Row
              key={`${e.session.date}:${e.session.startMinute}`}
              title={shortDate(e.session.date, today)}
              meta={joinParts(sessionSlotParts(e.session), laterRemark(e.session, session))}
              below={<ChatLine session={e.session} />}
            />
          ))}
        </RowGroup>
      ) : null}
      <View style={styles.actions}>
        {code ? (
          <Button
            label="Zum Modul"
            icon="graduationcap"
            onPress={() => {
              goBack();
              router.push({ pathname: "/studium/[code]", params: { code } });
            }}
          />
        ) : null}
        {course && via && !groupFixed(course) ? (
          <Button
            label="Andere Gruppe wählen"
            icon="person.2"
            variant="quiet"
            onPress={() => {
              goBack();
              router.push({ pathname: "/gruppe", params: { kurs: course.key } });
            }}
          />
        ) : null}
        <Button label="Besuche ich nicht" icon="eye.slash" variant="quiet" onPress={hide} />
        {iliasUrl ? (
          <Button
            label="In ILIAS öffnen"
            icon="safari"
            variant="quiet"
            onPress={() => void Linking.openURL(iliasUrl)}
          />
        ) : null}
        {link ? (
          <Button
            label={link.alma ? "In Alma öffnen" : "Quelle öffnen"}
            icon="safari"
            variant="quiet"
            onPress={() => void Linking.openURL(link.url)}
          />
        ) : null}
      </View>
    </SheetScreen>
  );
}

/**
 * A row's line for what the cohort's chat says of its session, bound to the value it changes ("inoffiziell: ab 08:30"), in the
 * information colour; nothing where the chat says nothing. The word stands for ⓘ: a row has no tap that explains it.
 */
function ChatLine({ session }: { session: Session }) {
  const label = unofficialLabel(session.unofficial);
  return label ? (
    <Txt variant="meta" tone="info">
      {label}
    </Txt>
  ) : null;
}

const styles = StyleSheet.create({
  head: { gap: SPACE.xs },
  kindLine: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.s },
  // Centred on the kind's first line (22 pt), so facts that wrap leave the sample beside the kind.
  sample: { height: 22, justifyContent: "center" },
  flex: { flex: 1 },
  actions: { flexDirection: "row", gap: SPACE.s, flexWrap: "wrap" },
});
