import { daysBetween, type IsoDate, type ProgrammeCatalog, type SessionChangeGroup } from "@studium-autopilot/core";
import { count, COURSE_KIND_LABEL, distance, shortDate, weekdayShort } from "../../../ui/text";
import { weekModuleName } from "../../model/moduleNames";
import { changeState } from "../changeText";
import type { News } from "./dayTypes";

/** A day as short as it stays clear: from a week on a weekday alone would name the wrong one. */
export function dayWord(date: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, date);
  if (days === 0 || days === 1) return distance(date, today);
  return days > 1 && days < 7 ? weekdayShort(date) : shortDate(date, today);
}

/** Every unseen change of the timetable, a course's same change on several days as one, by its first day still to come. */
export function newsOf(groups: readonly SessionChangeGroup[], catalog: ProgrammeCatalog, today: IsoDate): News[] {
  return groups
    .map((group) => {
      const { first } = group;
      const ahead = group.dates.filter((date) => date >= today);
      const date = ahead[0] ?? first.date;
      return {
        key: group.ids[0] ?? date,
        date,
        when: dayWord(date, today),
        more: ahead.length > 1 ? `+ ${count(ahead.length - 1, "Termin", "Termine")}` : null,
        name: first.moduleCode ? weekModuleName(catalog, first.moduleCode, false) : COURSE_KIND_LABEL[first.courseKind],
        word: changeState(group).label,
        off: first.kind === "cancelled",
      };
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
