import {
  courseToPick,
  eventStateOf,
  isAllowedLink,
  SOURCE_LINK_DOMAINS,
  type StudyEvent,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { Alert } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useToast } from "../../ui";
import { fullDate, joinParts } from "../../ui/text";
import { useNow } from "../model/useNow";
import { calendarEvents } from "./calendarDates";
import { eventTick } from "./eventTick";

const SOURCE_LABEL = {
  central: "Zentrale Daten",
  ilias: "ILIAS-Kalender",
  own: "Eigener Termin",
  alma: "Laut Alma",
} as const;

/**
 * What a date offers wherever its details show (the event page, an exam's row opened on Prüfungen): the tick, hiding it, its
 * source's link, "Gruppe wählen" for a date one group of a course has, editing and deleting an own date, its stored note and
 * where it comes from. `subject`: whose entry of a shared exam registration it is (`SharedEntries`), named once it is hidden.
 */
export function useEventActions(event: StudyEvent, subject?: string) {
  const { study, interests, courseGroups } = useSnapshotSelector(
    (s) => ({ study: s.study, interests: s.interests, courseGroups: s.courseGroups }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  // One submission is one tick, as Termine strikes it: the central data's and ILIAS's, a sheet's weekday dates (`eventTick`).
  const tick = eventTick(event, calendarEvents(study, today), study.eventStates, study.groupDates);
  // One after the other: each write replans the notifications.
  const setDone = async (done: boolean) => {
    for (const id of done ? tick.ticks : tick.clears) await actions.study.setEventState(id, { done });
  };
  const hide = () => {
    void actions.study.setEventState(event.id, { hidden: true });
    toast({
      text: subject ? `${subject} ausgeblendet.` : "Ausgeblendet.",
      action: { label: "Rückgängig", onPress: () => void actions.study.setEventState(event.id, { hidden: false }) },
    });
  };
  const edit = () => router.push({ pathname: "/termin-neu", params: { id: event.id } });
  // A deleted own event can't be undone: asked first, as removing a server or a device is. `then` once it is gone.
  const remove = (then?: () => void) =>
    Alert.alert("Termin löschen?", "Der Termin geht von all deinen Geräten.", [
      { text: "Abbrechen", style: "cancel" },
      {
        text: "Löschen",
        style: "destructive",
        onPress: () => {
          void actions.study.deleteOwnEvent(event.id);
          toast({ text: "Termin gelöscht." });
          then?.();
        },
      },
    ]);
  const link = event.sourceUrl && isAllowedLink(event.sourceUrl, SOURCE_LINK_DOMAINS) ? event.sourceUrl : null;
  const course = courseToPick(event, courseGroups);
  const pickGroup = course ? () => router.push({ pathname: "/gruppe", params: { kurs: course.key } }) : null;
  const group = event.groupId ? interests.groups.find((g) => g.id === event.groupId)?.name : undefined;
  const source = joinParts(
    SOURCE_LABEL[event.source],
    group,
    event.sourceText ? `Quelle: ${event.sourceText}` : null,
    event.checkedOn ? `geprüft ${fullDate(event.checkedOn)}` : null,
  );
  // The field "Meine Notiz" is gone (Philip, 16.12.); a note written before, or an own date's from its sheet, still shows.
  const note = eventStateOf(study.eventStates, event.id)?.note?.trim() || null;
  return { tick, setDone, hide, edit, remove, link, pickGroup, source, note };
}
