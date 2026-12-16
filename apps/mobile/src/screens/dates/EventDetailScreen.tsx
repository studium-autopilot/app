import { lastDay, registrationRow, type StudyEvent } from "@studium-autopilot/core";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { EmptyState } from "../../ui/EmptyState";
import { Footnote } from "../../ui/Footnote";
import { useKindColour } from "../../ui/EventChip";
import { dateRange, joinParts, longDay, partRuns, timeRange } from "../../ui/format";
import { CATEGORY_LABEL, EVENT_KIND_LABEL, eventKindOf, TONE_TEXT } from "../../ui/labels";
import { RowGroup } from "../../ui/RowGroup";
import { Screen } from "../../ui/Screen";
import { SwitchRow } from "../../ui/SwitchRow";
import { Txt } from "../../ui/Text";
import { RADIUS, SPACE } from "../../ui/theme";
import { goBack } from "../../ui/navigation";
import { UnofficialMark } from "../../ui/UnofficialMark";
import { eventDistance, eventPills, eventTitle, examPath } from "../model/events";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { deviceWord } from "../settings/deviceWord";
import { examsModel, listsExam } from "./datesModel";
import { registrationLine } from "./eventText";
import { tickDetail } from "./eventTick";
import { useEventActions } from "./useEventActions";

/**
 * One date: the title with kind · module under it (as every detail page puts its second line), the day, time · place, pills,
 * description, a note written before (no field any more, Philip, 16.12.), Erledigt, Ausblenden. An exam Prüfungen lists has no
 * page: its link opens its row there (`examPath`), where registration comes from Alma and the row says it. A date for one
 * weekday's groups while the student's group isn't known ("je nach Gruppe") offers "Gruppe wählen": the picker opens over the
 * list, which then keeps that group's date only (the date shown here may be another group's). "Quelle öffnen" stands among the
 * actions; the footnote says where it comes from: the source, the organising group, the source's own words ("Rundmail … vom …").
 * The title is a page's title like every other and the page's one serif: a serif day under it outranked a smaller title (review
 * o4) and competed with a larger one (review 18.11.).
 */
export function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { study } = useSnapshot();
  const { today } = useNow();
  // Alma's window of a course is no date in the lists, but Anmeldungen and the sheets open it here.
  const event = study.events.find((e) => e.id === id) ?? study.courseWindows?.find((e) => e.id === id);
  const listed = useMemo(() => event?.category === "exam" && listsExam(examsModel(study, today), event.id), [event, study, today]);

  if (!event) {
    return (
      <Screen head={{ title: "Termin", back: true }}>
        <EmptyState text="Diesen Termin gibt es nicht mehr." action={{ label: "Zurück", onPress: () => goBack("/termine") }} />
      </Screen>
    );
  }
  // A link that names an exam (a notification, Termine, a module's next date) opens its row on Prüfungen.
  if (listed) return <Redirect href={examPath(event.id)} />;
  return <EventDetail event={event} />;
}

function EventDetail({ event }: { event: StudyEvent }) {
  const { study } = useSnapshot();
  const { today } = useNow();
  const kindColour = useKindColour();
  const { tick, setDone, hide: hideEvent, edit, remove, link, pickGroup, source, note } = useEventActions(event);
  const kind = eventKindOf(event);
  const end = lastDay(event);
  const running = event.start < today && today <= end;
  const dayLine = end > event.start ? dateRange(event.start, end, today) : longDay(event.start);
  const when = running ? "läuft" : eventDistance(event, today);
  // "inoffiziell" gets a line of its own, where a tap tells what it means.
  const pills = eventPills(event).filter((p) => !(event.unofficial && p.symbol));
  const [dayRun, whenRun, ...pillRuns] = partRuns([dayLine, when, ...pills.map((p) => p.label)]);
  const timePlace = joinParts(timeRange(event.startMinute, event.endMinute), event.place);
  // An exam period is a stretch of the semester, not an exam to tick off.
  const doneable = event.category === "deadline" || (event.category === "exam" && kind !== "examPeriod");
  const registration = registrationLine(event, today, registrationRow(study, today, event.id));
  const hide = () => {
    hideEvent();
    goBack("/termine");
  };
  // The picker opens over the list, which then keeps the chosen group's date only.
  const chooseGroup = pickGroup
    ? () => {
        goBack("/termine");
        pickGroup();
      }
    : null;

  return (
    <Screen
      head={{
        title: eventTitle(event),
        back: true,
        selectable: true,
        below: (
          <View style={styles.kindLine}>
            <View style={[styles.dot, { backgroundColor: kindColour(kind) }]} />
            <Txt variant="meta" tone="muted" style={styles.flex}>
              {joinParts(kind === "examPeriod" ? EVENT_KIND_LABEL.examPeriod : CATEGORY_LABEL[event.category], event.moduleCode ? moduleLabel(study.catalog, event.moduleCode) : null)}
            </Txt>
          </View>
        ),
      }}
    >
      <Card>
        {/* The day in the text's weight: as a serif it was a second heading beside the title (review 18.11.). The distance
            follows it on its line, as a session's sheet writes it; the states ("geschätzt", "freiwillig") as coloured words after
            it, not as pills on a line of their own. */}
        <Txt variant="rowTitle">
          {dayRun}
          <Txt tone={running || event.start === today ? "accentText" : "muted"} style={styles.regular}>
            {whenRun}
          </Txt>
          {pills.map((p, i) => (
            <Txt key={p.label} tone={TONE_TEXT[p.tone]}>
              {pillRuns[i]}
            </Txt>
          ))}
        </Txt>
        {event.unofficial ? <UnofficialMark text="Inoffiziell" /> : null}
        {timePlace ? <Txt>{timePlace}</Txt> : null}
        {registration ? <Txt tone={registration.tone}>{registration.text}</Txt> : null}
        {event.info ? (
          <Txt tone="text" selectable>
            {event.info}
          </Txt>
        ) : null}
      </Card>
      {note ? (
        <Card>
          <Txt variant="meta" tone="muted">
            Notiz
          </Txt>
          <Txt selectable>{note}</Txt>
        </Card>
      ) : null}
      {doneable ? (
        <RowGroup>
          {/* Ticked, it leaves Heute, the reminders, the widgets and the month; Termine's lists keep it as "erledigt". */}
          <SwitchRow title="Erledigt" detail={tickDetail(tick, deviceWord())} value={tick.done} onChange={(done) => void setDone(done)} />
        </RowGroup>
      ) : null}
      <View style={styles.actions}>
        {chooseGroup ? <Button label="Gruppe wählen" icon="person.2" variant="quiet" onPress={chooseGroup} /> : null}
        {event.source === "own" ? (
          <>
            <Button label="Bearbeiten" icon="pencil" onPress={edit} />
            <Button label="Löschen" icon="trash" variant="quiet" destructive onPress={() => remove(() => goBack("/termine"))} />
          </>
        ) : (
          <Button label="Ausblenden" icon="eye.slash" variant="quiet" onPress={hide} />
        )}
        {link ? <Button label="Quelle öffnen" icon="safari" variant="quiet" onPress={() => void Linking.openURL(link)} /> : null}
      </View>
      {/* Where it comes from, as every page closes: the link stands among the actions, as on a session's sheet. */}
      <Footnote>{source}</Footnote>
    </Screen>
  );
}

const styles = StyleSheet.create({
  kindLine: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  dot: { width: 10, height: 10, borderRadius: RADIUS.pill },
  flex: { flex: 1 },
  regular: { fontWeight: "400" },
  actions: { flexDirection: "row", gap: SPACE.s, flexWrap: "wrap" },
});
