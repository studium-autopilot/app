import { courseToPick, eventStateOf, isAllowedLink, lastDay, registrationRow, SOURCE_LINK_DOMAINS } from "@studium-autopilot/core";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Linking, StyleSheet, View } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { EmptyState } from "../../ui/EmptyState";
import { Footnote } from "../../ui/Footnote";
import { useKindColour } from "../../ui/EventChip";
import { dateRange, fullDate, joinParts, longDay, partRuns, timeRange } from "../../ui/format";
import { CATEGORY_LABEL, EVENT_KIND_LABEL, eventKindOf, TONE_TEXT } from "../../ui/labels";
import { RowGroup } from "../../ui/RowGroup";
import { Screen } from "../../ui/Screen";
import { SwitchRow } from "../../ui/SwitchRow";
import { Txt } from "../../ui/Text";
import { TextField } from "../../ui/TextField";
import { RADIUS, SPACE } from "../../ui/theme";
import { goBack } from "../../ui/navigation";
import { useToast } from "../../ui/Toast";
import { UnofficialMark } from "../../ui/UnofficialMark";
import { eventDistance, eventPills, eventTitle } from "../model/events";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { deviceWord } from "../settings/deviceWord";
import { AlmaRegistrationRow } from "./AlmaRegistrationRow";
import { almaRegistration } from "./almaRegistration";
import { calendarEvents } from "./calendarModel";
import { registrationLine } from "./eventText";
import { eventTick, tickDetail } from "./eventTick";
import { noteSaver } from "./noteSaver";

const SOURCE_LABEL = { central: "Zentrale Daten", ilias: "ILIAS-Kalender", own: "Eigener Termin" } as const;

/**
 * One event: the title with kind · module under it (as every detail page puts its second line), the day, time · place, pills,
 * description, "In Alma angemeldet" (an exam of a module still ahead,
 * `almaRegistration`), Erledigt, note, Ausblenden. A date for one weekday's groups while the student's group isn't known ("je
 * nach Gruppe") offers "Gruppe wählen": the picker opens over the list, which then keeps that group's date only (the date shown
 * here may be another group's). "Quelle öffnen" stands among the actions; the footnote says where it comes from: the source, the
 * organising group, the source's own words ("Rundmail … vom …"). The title is a page's title like every other and the page's one serif: a serif day under it
 * outranked a smaller title (review o4) and competed with a larger one (review 18.11.). The head stays put and only the rest
 * scrolls (`pinned`): in the scroll view, focusing "Meine Notiz" moved the page up by the status bar's height and took the
 * chevron and the title under the band (review o4).
 */
export function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { study, interests, courseGroups } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const kindColour = useKindColour();
  // Alma's window of a course is no date in the lists, but Anmeldungen and the sheets open it here.
  const event = study.events.find((e) => e.id === id) ?? study.courseWindows?.find((e) => e.id === id);
  const state = event ? eventStateOf(study.eventStates, event.id) : undefined;

  if (!event) {
    return (
      <Screen head={{ title: "Termin", back: true }}>
        <EmptyState text="Diesen Termin gibt es nicht mehr." action={{ label: "Zurück", onPress: () => goBack("/termine") }} />
      </Screen>
    );
  }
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
  const alma = almaRegistration(event, study, today);
  // One submission is one tick, as Termine strikes it: the central data's and ILIAS's, a sheet's weekday dates (`eventTick`).
  const tick = eventTick(event, calendarEvents(study, today), study.eventStates, study.groupDates);
  // One after the other: each write replans the notifications.
  const setDone = async (done: boolean) => {
    for (const id of done ? tick.ticks : tick.clears) await actions.setEventState(id, { done });
  };
  const hide = () => {
    void actions.setEventState(event.id, { hidden: true });
    toast({ text: "Ausgeblendet.", action: { label: "Rückgängig", onPress: () => void actions.setEventState(event.id, { hidden: false }) } });
    goBack("/termine");
  };
  // A deleted own event can't be undone: asked first, as removing a server or a device is.
  const remove = () =>
    Alert.alert("Termin löschen?", "Der Termin geht von all deinen Geräten.", [
      { text: "Abbrechen", style: "cancel" },
      {
        text: "Löschen",
        style: "destructive",
        onPress: () => {
          void actions.deleteOwnEvent(event.id);
          toast({ text: "Termin gelöscht." });
          goBack("/termine");
        },
      },
    ]);
  const link = event.sourceUrl && isAllowedLink(event.sourceUrl, SOURCE_LINK_DOMAINS) ? event.sourceUrl : null;
  const group = event.groupId ? interests.groups.find((g) => g.id === event.groupId)?.name : undefined;
  const course = courseToPick(event, courseGroups);
  const pickGroup = (key: string) => {
    goBack("/termine");
    router.push({ pathname: "/gruppe", params: { kurs: key } });
  };
  const source = [SOURCE_LABEL[event.source], group, event.sourceText ? `Quelle: ${event.sourceText}` : null, event.checkedOn ? `geprüft ${fullDate(event.checkedOn)}` : null];

  return (
    <Screen
      keyboard
      pinned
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
      {doneable ? (
        <RowGroup>
          {/* Registered comes before written, as in an exam's life; the module page's Status stays the full control. */}
          {alma ? <AlmaRegistrationRow key="alma" registration={alma} /> : null}
          {/* Ticked, it leaves Heute, the reminders, the widgets and the month; Termine's lists keep it as "erledigt". */}
          <SwitchRow key="done" title="Erledigt" detail={tickDetail(tick, deviceWord())} value={tick.done} onChange={(done) => void setDone(done)} />
        </RowGroup>
      ) : null}
      <NoteField key={state?.note ?? ""} eventId={event.id} stored={state?.note ?? ""} />
      <View style={styles.actions}>
        {course ? <Button label="Gruppe wählen" icon="person.2" variant="quiet" onPress={() => pickGroup(course.key)} /> : null}
        {event.source === "own" ? (
          <>
            <Button label="Bearbeiten" icon="pencil" onPress={() => router.push({ pathname: "/termin-neu", params: { id: event.id } })} />
            <Button label="Löschen" icon="trash" variant="quiet" destructive onPress={remove} />
          </>
        ) : (
          <Button label="Ausblenden" icon="eye.slash" variant="quiet" onPress={hide} />
        )}
        {link ? <Button label="Quelle öffnen" icon="safari" variant="quiet" onPress={() => void Linking.openURL(link)} /> : null}
      </View>
      {/* Where it comes from, as every page closes: the link stands among the actions, as on a session's sheet. */}
      <Footnote>{joinParts(...source)}</Footnote>
    </Screen>
  );
}

/**
 * "Meine Notiz", saved when the field is left and when the screen closes with it still open (`noteSaver`). Keyed by the stored
 * note, so a note changed elsewhere (sync) replaces the field.
 */
function NoteField({ eventId, stored }: { eventId: string; stored: string }) {
  const actions = useActions();
  const [note, setNote] = useState(stored);
  const [saver] = useState(() => noteSaver(stored));
  const save = useRef(() => {});
  save.current = () => {
    const next = saver.flush();
    if (next !== undefined) void actions.setEventState(eventId, { note: next });
  };
  useEffect(() => () => save.current(), []);
  const change = (text: string) => {
    saver.type(text);
    setNote(text);
  };
  return <TextField label="Meine Notiz" value={note} onChangeText={change} onBlur={() => save.current()} onEndEditing={() => save.current()} multiline lines={3} placeholder="Notiz" />;
}

const styles = StyleSheet.create({
  kindLine: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  dot: { width: 10, height: 10, borderRadius: RADIUS.pill },
  flex: { flex: 1 },
  regular: { fontWeight: "400" },
  actions: { flexDirection: "row", gap: SPACE.s, flexWrap: "wrap" },
});
