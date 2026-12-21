import { daysBetween, type IsoDate, type Registration } from "@studium-autopilot/core";
import { count, dateRange, distance, joinParts, shortDate } from "../../ui/text";

/**
 * A registration window's days and where it stands: "07.12. – 18.01." and "in 2 Tagen", "läuft · noch 5 Tage", "läuft · endet
 * heute", "vorbei". A window may name only its first or only its last day.
 */
export function windowText(window: Registration, today: IsoDate): { span: string; state: string } {
  const { from, until } = window;
  const span =
    from && until
      ? dateRange(from, until, today)
      : from
        ? `ab ${shortDate(from, today)}`
        : until
          ? `bis ${shortDate(until, today)}`
          : "";
  const left = until ? daysBetween(today, until) : null;
  const state =
    window.phase === "upcoming"
      ? distance(from ?? window.event.start, today)
      : window.phase === "open"
        ? left === null
          ? "läuft"
          : left === 0
            ? joinParts("läuft", "endet heute")
            : joinParts("läuft", `noch ${count(left, "Tag", "Tage")}`)
        : "vorbei";
  return { span, state };
}
