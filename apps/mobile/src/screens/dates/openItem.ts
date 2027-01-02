import type { IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { time } from "../../ui/text";
import { eventHref } from "../model/events";
import type { TimedItem } from "./dayItems";

/** A block's details: a session's sheet, as from the week on Heute, or the date's page. */
export function openItem({ lecture, date }: TimedItem) {
  if (date) router.push(eventHref(date.id));
  if (lecture)
    router.push({
      pathname: "/sitzung",
      params: {
        series: lecture.ids.join(","),
        date: lecture.session.date,
        start: String(lecture.session.startMinute),
      },
    });
}

/** What VoiceOver says of a block: what it is, when, where, and what differs. */
export function itemLabel({ title, word, start, end, date, place, states }: TimedItem): string {
  const until = date && date.endMinute === undefined ? "" : ` bis ${time(end)}`;
  return [title, word, `${time(start)}${until}`, place, ...states.map((state) => state.label)]
    .filter(Boolean)
    .join(", ");
}

/** "Neuer Termin" on `day`, from a free stretch with its start. */
export function newDateOn(day: IsoDate, minute?: number) {
  router.push({
    pathname: "/termin-neu",
    params: { datum: day, ...(minute !== undefined ? { um: String(minute) } : {}) },
  });
}
