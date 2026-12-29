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
import { entryIds } from "../../services/sharedWindows";
import { useToast } from "../../ui";
import { fullDate, joinParts } from "../../ui/text";
import { useNow } from "../model/useNow";
import { calendarEvents } from "./calendarDates";
import { eventTick } from "./eventTick";

const SOURCE_LABEL = { central: "Zentrale Daten", ilias: "ILIAS-Kalender", own: "Eigener Termin" } as const;

/** The page a date comes from, where the app may open it. */
export const sourceLink = (event: StudyEvent): string | null =>
  event.sourceUrl && isAllowedLink(event.sourceUrl, SOURCE_LINK_DOMAINS) ? event.sourceUrl : null;

/**
 * What a date offers wherever its details show (the event page, an exam's row opened on Prüfungen): the tick, hiding it, its
 * source's link, "Gruppe wählen" for a date one group of a course has, editing and deleting an own date, its stored note and
 * where it comes from.
 */
export function useEventActions(event: StudyEvent) {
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
  const setHidden = async (hidden: boolean) => {
    for (const id of entryIds(event)) await actions.study.setEventState(id, { hidden });
  };
  const hide = () => {
    void setHidden(true);
    toast({ text: "Ausgeblendet.", action: { label: "Rückgängig", onPress: () => void setHidden(false) } });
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
  // A shared window's entries each stand with their own link (`SharedEntries`).
  const link = event.sharedBy ? null : sourceLink(event);
  const course = courseToPick(event, courseGroups);
  const pickGroup = course ? () => router.push({ pathname: "/gruppe", params: { kurs: course.key } }) : null;
  const entries = event.sharedBy?.map((entry) => entry.event) ?? [event];
  const sourceOf = (entry: StudyEvent) =>
    joinParts(
      SOURCE_LABEL[entry.source],
      entry.groupId ? interests.groups.find((g) => g.id === entry.groupId)?.name : undefined,
      entry.sourceText ? `Quelle: ${entry.sourceText}` : null,
      entry.checkedOn ? `geprüft ${fullDate(entry.checkedOn)}` : null,
    );
  const source = entries.map(sourceOf).join("\n");
  // The field "Meine Notiz" is gone (Philip, 16.12.); a note written before, or an own date's from its sheet, still shows.
  const notes = entries.map((entry) => eventStateOf(study.eventStates, entry.id)?.note?.trim());
  const note = notes.filter(Boolean).join("\n") || null;
  return { tick, setDone, hide, edit, remove, link, pickGroup, source, note };
}
